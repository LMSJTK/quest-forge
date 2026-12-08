import sharp from 'sharp';

const REMBG_URL = process.env.REMBG_URL || 'http://localhost:5001';

/**
 * Removes solid/magenta studio backgrounds using a border flood-fill + chroma key.
 * Safe against punching holes in internal sprite colors.
 */
export async function stripBackgroundDeterministic(
  pngBuffer: Buffer,
  stripMagenta = true,
): Promise<Buffer> {
  const { data, info } = await sharp(pngBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const out = Buffer.from(data);

  // Sample top-left pixel as backdrop reference
  const bgR = out[0];
  const bgG = out[1];
  const bgB = out[2];
  const bgA = out[3];

  const isMagenta = (r: number, g: number, b: number) =>
    stripMagenta && r >= 195 && b >= 195 && g <= 105 && Math.abs(r - b) <= 65;

  const matchesCorner = (r: number, g: number, b: number, a: number) => {
    if (a < 20) return true;
    if (bgA < 20) return false;
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    return dist <= 65;
  };

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    const off = idx * channels;
    const r = out[off];
    const g = out[off + 1];
    const b = out[off + 2];
    const a = out[off + 3];
    if (isMagenta(r, g, b) || matchesCorner(r, g, b, a)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood fill from all 4 edges
  for (let x = 0; x < width; x++) {
    tryPush(x, 0);
    tryPush(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryPush(0, y);
    tryPush(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const off = idx * channels;
    out[off + 3] = 0;

    const x = idx % width;
    const y = (idx - x) / width;
    tryPush(x + 1, y);
    tryPush(x - 1, y);
    tryPush(x, y + 1);
    tryPush(x, y - 1);
  }

  // Also strip isolated interior pockets of pure chroma magenta if requested
  if (stripMagenta) {
    for (let i = 0; i < width * height; i++) {
      const off = i * channels;
      if (out[off + 3] > 0 && isMagenta(out[off], out[off + 1], out[off + 2])) {
        out[off + 3] = 0;
      }
    }
  }

  return sharp(out, {
    raw: { width, height, channels },
  })
    .png()
    .toBuffer();
}

/**
 * Calls the external rembg container if running, then enforces clean chroma-key/border cutout.
 */
export async function removeBackground(
  imageBuffer: Buffer,
  stripMagenta = true,
): Promise<{ buffer: Buffer; usedRembgService: boolean }> {
  let working = imageBuffer;
  let usedRembgService = false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${REMBG_URL}/api/remove`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: new Uint8Array(imageBuffer),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.ok) {
      const arr = await response.arrayBuffer();
      if (arr.byteLength > 0) {
        working = Buffer.from(arr);
        usedRembgService = true;
      }
    }
  } catch {
    // Expected when running outside Docker Compose without rembg container
  }

  working = await stripBackgroundDeterministic(working, stripMagenta);
  return { buffer: working, usedRembgService };
}
