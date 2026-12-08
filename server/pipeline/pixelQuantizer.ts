import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type {
  QuantizeOptions,
  SpriteAssetRecord,
  SpriteCategory,
  SpriteFrameSlice,
} from '@shared/types/sprites';
import { getActivePaths, safeSegment } from '../paths';
import { removeBackground } from './rembgClient';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function nearestPaletteColor(
  r: number,
  g: number,
  b: number,
  paletteRgb: Array<[number, number, number]>,
): [number, number, number] {
  let best = paletteRgb[0];
  let bestDist = Infinity;
  for (const col of paletteRgb) {
    const dr = r - col[0];
    const dg = g - col[1];
    const db = b - col[2];
    const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
    if (dist < bestDist) {
      bestDist = dist;
      best = col;
    }
  }
  return best;
}

async function trimOpaqueBounds(pngBuffer: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(pngBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * channels + 3];
      if (alpha > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return pngBuffer;
  }

  return sharp(pngBuffer)
    .extract({
      left: minX,
      top: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    })
    .png()
    .toBuffer();
}

async function quantizeSinglePanel(params: {
  panelPng: Buffer;
  targetW: number;
  targetH: number;
  options: QuantizeOptions;
  paletteRgb: Array<[number, number, number]>;
}): Promise<{ buffer: Buffer; usedRembgService: boolean }> {
  const { targetW, targetH, options, paletteRgb } = params;
  const alphaCutoff = Math.max(1, Math.min(254, Math.round(options.alphaThreshold ?? 128)));

  const rembgResult = await removeBackground(params.panelPng, options.stripMagenta);
  let panel = rembgResult.buffer;

  if (options.trimBounds) {
    panel = await trimOpaqueBounds(panel);
  }

  const resized = await sharp(panel)
    .resize(targetW, targetH, {
      fit: 'contain',
      position: 'south',
      kernel: 'nearest',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = Buffer.from(resized.data);
  for (let p = 0; p < pixels.length; p += 4) {
    const a = pixels[p + 3];
    if (a < alphaCutoff) {
      pixels[p] = 0;
      pixels[p + 1] = 0;
      pixels[p + 2] = 0;
      pixels[p + 3] = 0;
    } else {
      pixels[p + 3] = 255;
      if (options.snapToPalette && paletteRgb.length > 0) {
        const [sr, sg, sb] = nearestPaletteColor(
          pixels[p],
          pixels[p + 1],
          pixels[p + 2],
          paletteRgb,
        );
        pixels[p] = sr;
        pixels[p + 1] = sg;
        pixels[p + 2] = sb;
      }
    }
  }

  const buffer = await sharp(pixels, {
    raw: { width: targetW, height: targetH, channels: 4 },
  })
    .png()
    .toBuffer();

  return { buffer, usedRembgService: rembgResult.usedRembgService };
}

const DEFAULT_FRAME_LABELS: Record<number, string[]> = {
  1: ['idle'],
  2: ['idle', 'action'],
  3: ['south', 'north', 'east'],
  4: ['south', 'north', 'east', 'action'],
  6: ['south_1', 'south_2', 'north_1', 'north_2', 'east_1', 'east_2'],
};

export async function quantizeSpriteSheet(params: {
  id: string;
  category: SpriteCategory;
  rawBuffer: Buffer;
  options: QuantizeOptions;
  palette: string[];
}): Promise<{
  previewPath: string;
  absolutePath: string;
  frames: SpriteFrameSlice[];
  usedRembgService: boolean;
}> {
  const { id, category, rawBuffer, options, palette } = params;
  const frameCount = Math.max(1, Math.min(8, Math.round(options.frameCount || 1)));
  const targetW = Math.max(8, Math.min(128, Math.round(options.targetWidth)));
  const targetH = Math.max(8, Math.min(128, Math.round(options.targetHeight)));

  const meta = await sharp(rawBuffer).metadata();
  const rawW = meta.width || targetW * frameCount;
  const rawH = meta.height || targetH;
  const panelW = Math.max(1, Math.floor(rawW / frameCount));

  const paletteRgb = palette.map(hexToRgb);
  const frameBuffers: Buffer[] = [];
  let usedRembgService = false;

  for (let i = 0; i < frameCount; i++) {
    const left = i * panelW;
    const width = i === frameCount - 1 ? Math.max(1, rawW - left) : panelW;

    const panel = await sharp(rawBuffer)
      .extract({ left, top: 0, width, height: rawH })
      .png()
      .toBuffer();

    const quantized = await quantizeSinglePanel({
      panelPng: panel,
      targetW,
      targetH,
      options,
      paletteRgb,
    });
    if (quantized.usedRembgService) usedRembgService = true;
    frameBuffers.push(quantized.buffer);
  }

  const sheetBuffer = await sharp({
    create: {
      width: targetW * frameCount,
      height: targetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(
      frameBuffers.map((buf, index) => ({
        input: buf,
        left: index * targetW,
        top: 0,
      })),
    )
    .png()
    .toBuffer();

  const safeCat = safeSegment(category, 'prop');
  const safeId = safeSegment(id, `sprite_${Date.now()}`);
  const outDir = path.join(getActivePaths().draftPreviewsDir, safeCat);
  fs.mkdirSync(outDir, { recursive: true });
  const absolutePath = path.join(outDir, `${safeId}.png`);
  fs.writeFileSync(absolutePath, sheetBuffer);

  const labels = DEFAULT_FRAME_LABELS[frameCount] || [];
  const frames: SpriteFrameSlice[] = Array.from({ length: frameCount }, (_, i) => ({
    index: i,
    label: labels[i] || `frame_${i}`,
    x: i * targetW,
    y: 0,
    w: targetW,
    h: targetH,
  }));

  return {
    previewPath: `/draft-previews/${safeCat}/${safeId}.png`,
    absolutePath,
    frames,
    usedRembgService,
  };
}

export async function writeEditedSpritePixels(params: {
  id: string;
  category: SpriteCategory;
  pngBase64: string;
  expectedWidth: number;
  expectedHeight: number;
}): Promise<{ previewPath: string; absolutePath: string }> {
  const cleanB64 = params.pngBase64.replace(/^data:image\/[^;]+;base64,/, '');
  const rawBuf = Buffer.from(cleanB64, 'base64');
  const meta = await sharp(rawBuf).metadata();

  if (meta.width !== params.expectedWidth || meta.height !== params.expectedHeight) {
    throw new Error(
      `Sprite pixel PNG dimensions (${meta.width}×${meta.height}) must match sheet size (${params.expectedWidth}×${params.expectedHeight}).`,
    );
  }

  const pngBuffer = await sharp(rawBuf).ensureAlpha().png().toBuffer();
  const safeCat = safeSegment(params.category, 'prop');
  const safeId = safeSegment(params.id, `sprite_${Date.now()}`);
  const outDir = path.join(getActivePaths().draftPreviewsDir, safeCat);
  fs.mkdirSync(outDir, { recursive: true });
  const absolutePath = path.join(outDir, `${safeId}.png`);
  fs.writeFileSync(absolutePath, pngBuffer);

  return {
    previewPath: `/draft-previews/${safeCat}/${safeId}.png?v=${Date.now()}`,
    absolutePath,
  };
}

function setPixel(buf: Uint8Array, w: number, h: number, x: number, y: number, r: number, g: number, b: number, a: number): void {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const idx = (y * w + x) * 4;
  buf[idx] = r;
  buf[idx + 1] = g;
  buf[idx + 2] = b;
  buf[idx + 3] = a;
}

function synthesizeCompanionVariantFrame(
  frame0Rgba: Buffer,
  fw: number,
  fh: number,
  variantKind: 'open' | 'broken' | 'walk' | 'attack' | 'custom',
): Buffer {
  const out = Buffer.alloc(fw * fh * 4);

  if (variantKind === 'open') {
    const splitY = Math.floor(fh * 0.54);
    const openTopY = Math.max(1, Math.floor(fh * 0.28));
    // Copy bottom base as-is
    for (let y = splitY; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const sIdx = (y * fw + x) * 4;
        setPixel(
          out,
          fw,
          fh,
          x,
          y,
          frame0Rgba[sIdx],
          frame0Rgba[sIdx + 1],
          frame0Rgba[sIdx + 2],
          frame0Rgba[sIdx + 3],
        );
      }
    }
    // Lift lid upward by 2px
    for (let y = 0; y < splitY; y++) {
      for (let x = 0; x < fw; x++) {
        const sIdx = (y * fw + x) * 4;
        if (frame0Rgba[sIdx + 3] < 128) continue;
        setPixel(
          out,
          fw,
          fh,
          x,
          Math.max(0, y - 2),
          frame0Rgba[sIdx],
          frame0Rgba[sIdx + 1],
          frame0Rgba[sIdx + 2],
          frame0Rgba[sIdx + 3],
        );
      }
    }
    // Dark interior hollow + golden treasure sparkle inside chest gap
    const leftBound = Math.max(2, Math.floor(fw * 0.18));
    const rightBound = Math.min(fw - 3, Math.ceil(fw * 0.82));
    for (let y = openTopY; y <= splitY; y++) {
      for (let x = leftBound; x <= rightBound; x++) {
        const isWall = x === leftBound || x === rightBound || y === openTopY || y === splitY;
        if (isWall) {
          setPixel(out, fw, fh, x, y, 20, 20, 28, 255);
        } else if (y === openTopY + 1 || (y === splitY - 1 && x > leftBound + 1 && x < rightBound - 1)) {
          setPixel(out, fw, fh, x, y, 253, 224, 71, 255);
        } else {
          setPixel(out, fw, fh, x, y, 30, 22, 42, 255);
        }
      }
    }
    return out;
  }

  if (variantKind === 'broken') {
    const midX = Math.floor(fw / 2);
    const midY = Math.floor(fh / 2);
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const sIdx = (y * fw + x) * 4;
        if (frame0Rgba[sIdx + 3] < 128) continue;
        // Skip upper center chunks so it splits open cleanly
        if (Math.abs(x - midX) <= 2 && y < midY) continue;
        const dx = x < midX ? -2 : 2;
        const dy = y < midY ? 4 : 1;
        setPixel(
          out,
          fw,
          fh,
          Math.max(1, Math.min(fw - 2, x + dx)),
          Math.min(fh - 2, y + dy),
          frame0Rgba[sIdx],
          frame0Rgba[sIdx + 1],
          frame0Rgba[sIdx + 2],
          255,
        );
      }
    }
    return out;
  }

  if (variantKind === 'walk') {
    const legCutY = Math.floor(fh * 0.68);
    const midX = Math.floor(fw / 2);
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const sIdx = (y * fw + x) * 4;
        if (frame0Rgba[sIdx + 3] < 128) continue;
        if (y < legCutY) {
          setPixel(
            out,
            fw,
            fh,
            x,
            Math.max(0, y - 1),
            frame0Rgba[sIdx],
            frame0Rgba[sIdx + 1],
            frame0Rgba[sIdx + 2],
            255,
          );
        } else {
          const shiftX = x < midX ? -1 : 1;
          setPixel(
            out,
            fw,
            fh,
            Math.max(0, Math.min(fw - 1, x + shiftX)),
            Math.max(0, y - (x >= midX ? 1 : 0)),
            frame0Rgba[sIdx],
            frame0Rgba[sIdx + 1],
            frame0Rgba[sIdx + 2],
            255,
          );
        }
      }
    }
    return out;
  }

  // 'attack' or 'custom': lean body forward +1px and add bright slash/action arc
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const sIdx = (y * fw + x) * 4;
      if (frame0Rgba[sIdx + 3] < 128) continue;
      setPixel(
        out,
        fw,
        fh,
        Math.min(fw - 1, x + 1),
        y,
        frame0Rgba[sIdx],
        frame0Rgba[sIdx + 1],
        frame0Rgba[sIdx + 2],
        255,
      );
    }
  }
  const bladeY = Math.floor(fh * 0.62);
  for (let bx = Math.max(1, fw - 6); bx < fw - 1; bx++) {
    setPixel(out, fw, fh, bx, bladeY, 254, 240, 138, 255);
    setPixel(out, fw, fh, bx, Math.max(0, bladeY - 1), 226, 232, 240, 255);
  }
  return out;
}

export async function appendVariantFrameToSprite(params: {
  sprite: SpriteAssetRecord;
  variantKind: 'open' | 'broken' | 'walk' | 'attack' | 'custom';
  label: string;
  palette: string[];
  aiRawFrameBuffer?: Buffer | null;
}): Promise<{
  previewPath: string;
  rawCachePath: string | null;
  frameCount: number;
  frames: SpriteFrameSlice[];
  newFrameIndex: number;
}> {
  const { sprite, variantKind, label, palette, aiRawFrameBuffer } = params;
  const fw = sprite.frameWidth;
  const fh = sprite.frameHeight;
  const oldCount = Math.max(1, sprite.frameCount);
  const safeCat = safeSegment(sprite.category, 'prop');
  const safeId = safeSegment(sprite.id, `sprite_${Date.now()}`);
  const paths = getActivePaths();

  const existingClean = sprite.previewPath.split('?')[0];
  let existingFile = path.join(paths.draftPreviewsDir, safeCat, `${safeId}.png`);
  if (existingClean.startsWith('/draft-previews/')) {
    existingFile = path.join(paths.draftPreviewsDir, existingClean.replace('/draft-previews/', ''));
  }
  if (!fs.existsSync(existingFile)) {
    throw new Error(`Existing preview sheet missing on disk: ${existingFile}`);
  }

  const existingBuffer = await sharp(existingFile)
    .ensureAlpha()
    .resize(fw * oldCount, fh, { kernel: 'nearest', fit: 'fill' })
    .png()
    .toBuffer();

  const frame0Rgba = await sharp(existingBuffer)
    .extract({ left: 0, top: 0, width: fw, height: fh })
    .ensureAlpha()
    .raw()
    .toBuffer();

  let newFramePng: Buffer;
  if (aiRawFrameBuffer) {
    const q = await quantizeSinglePanel({
      panelPng: aiRawFrameBuffer,
      targetW: fw,
      targetH: fh,
      options: sprite.quantize,
      paletteRgb: palette.map(hexToRgb),
    });
    newFramePng = q.buffer;
  } else {
    const synthRgba = synthesizeCompanionVariantFrame(frame0Rgba, fw, fh, variantKind);
    newFramePng = await sharp(synthRgba, {
      raw: { width: fw, height: fh, channels: 4 },
    })
      .png()
      .toBuffer();
  }

  const nextCount = oldCount + 1;
  const nextSheetBuffer = await sharp({
    create: {
      width: fw * nextCount,
      height: fh,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: existingBuffer, left: 0, top: 0 },
      { input: newFramePng, left: oldCount * fw, top: 0 },
    ])
    .png()
    .toBuffer();

  const outDir = path.join(paths.draftPreviewsDir, safeCat);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${safeId}.png`), nextSheetBuffer);

  // Align raw-cache horizontally so future Re-Quantize slices nextCount frames cleanly
  let updatedRawCachePath = sprite.rawCachePath;
  if (sprite.rawCachePath) {
    const rawFile = path.join(paths.rawCacheDir, path.basename(sprite.rawCachePath));
    if (fs.existsSync(rawFile)) {
      const rawMeta = await sharp(rawFile).metadata();
      const rawW = rawMeta.width || fw * oldCount;
      const rawH = rawMeta.height || fh;
      const panelW = Math.max(fw, Math.floor(rawW / oldCount));
      const scaledNewRaw = await sharp(aiRawFrameBuffer || newFramePng)
        .ensureAlpha()
        .resize(panelW, rawH, { kernel: 'nearest', fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();

      const nextRawBuf = await sharp({
        create: {
          width: rawW + panelW,
          height: rawH,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite([
          { input: fs.readFileSync(rawFile), left: 0, top: 0 },
          { input: scaledNewRaw, left: rawW, top: 0 },
        ])
        .png()
        .toBuffer();
      fs.writeFileSync(rawFile, nextRawBuf);
      updatedRawCachePath = `/raw-cache/${path.basename(rawFile)}`;
    }
  }

  const baseFrames = Array.from({ length: oldCount }, (_, i) => ({
    index: i,
    label: sprite.frames[i]?.label || `frame_${i}`,
    x: i * fw,
    y: 0,
    w: fw,
    h: fh,
  }));
  const newFrameIndex = oldCount;
  baseFrames.push({
    index: newFrameIndex,
    label,
    x: newFrameIndex * fw,
    y: 0,
    w: fw,
    h: fh,
  });

  return {
    previewPath: `/draft-previews/${safeCat}/${safeId}.png?v=${Date.now()}`,
    rawCachePath: updatedRawCachePath,
    frameCount: nextCount,
    frames: baseFrames,
    newFrameIndex,
  };
}
