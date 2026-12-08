import sharp from 'sharp';

const MAGENTA: [number, number, number, number] = [255, 0, 255, 255];

interface PixelCanvas {
  w: number;
  h: number;
  data: Uint8Array;
}

function createCanvas(w: number, h: number, bg = MAGENTA): PixelCanvas {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = bg[0];
    data[i * 4 + 1] = bg[1];
    data[i * 4 + 2] = bg[2];
    data[i * 4 + 3] = bg[3];
  }
  return { w, h, data };
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function drawGrid(
  canvas: PixelCanvas,
  offsetX: number,
  offsetY: number,
  rows: string[],
  legend: Record<string, string>,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !legend[ch]) continue;
      const px = offsetX + x;
      const py = offsetY + y;
      if (px < 0 || py < 0 || px >= canvas.w || py >= canvas.h) continue;
      const [r, g, b, a] = hexToRgba(legend[ch]);
      const idx = (py * canvas.w + px) * 4;
      canvas.data[idx] = r;
      canvas.data[idx + 1] = g;
      canvas.data[idx + 2] = b;
      canvas.data[idx + 3] = a;
    }
  }
}

async function upscaleRawPng(canvas: PixelCanvas, scale = 4): Promise<Buffer> {
  const base = await sharp(canvas.data, {
    raw: { width: canvas.w, height: canvas.h, channels: 4 },
  })
    .png()
    .toBuffer();

  return sharp(base)
    .resize(canvas.w * scale, canvas.h * scale, { kernel: 'nearest' })
    .png()
    .toBuffer();
}

const HERO_PALETTE: Record<string, string> = {
  K: '#141418', // dark 1px outline
  G: '#2ea853', // tunic emerald
  g: '#1c6d36', // tunic shadow
  L: '#5de079', // tunic highlight
  Y: '#eab308', // gold buckle / trim
  H: '#d97706', // hair / belt
  S: '#f6c89f', // skin
  s: '#d89b72', // skin shadow
  E: '#1f2937', // eyes
  B: '#7c4a26', // boots / shield wood
  C: '#9ca3af', // shield rim / blade
};

const HERO_SOUTH_1 = [
  '.....KKKKKK.....',
  '....KLLLLLLK....',
  '...KLGGGGGGGK...',
  '...KGGGGGGGgK...',
  '..KHHHHHHHHHHK..',
  '..KHKKKKKKKKHK..',
  '..KSSSSSSSSSSK..',
  '..KSSEKSSEKSSK..',
  '..KSSsSSSSsSSK..',
  '...KKGGGGGGKK...',
  '..KGGYYYYYYGGK..',
  '..KBGGGGGGGgBK..',
  '..KBCGGGGGGGBK..',
  '..KCCKGGGGKBBK..',
  '...KK.KGGK.KK...',
  '......KGGK......',
  '.....KGGGGK.....',
  '....KGGGGGGK....',
  '....KggggggK....',
  '....KBB..BBK....',
  '....KBB..BBK....',
  '....KKK..KKK....',
  '................',
  '................',
];

const HERO_SOUTH_2 = [
  '.....KKKKKK.....',
  '....KLLLLLLK....',
  '...KLGGGGGGGK...',
  '...KGGGGGGGgK...',
  '..KHHHHHHHHHHK..',
  '..KHKKKKKKKKHK..',
  '..KSSSSSSSSSSK..',
  '..KSSEKSSEKSSK..',
  '..KSSsSSSSsSSK..',
  '...KKGGGGGGKK...',
  '..KGGYYYYYYGGK..',
  '..KBGGGGGGGgBK..',
  '..KBCGGGGGGGBK..',
  '..KCCKGGGGKBBK..',
  '...KK.KGGK.KK...',
  '......KGGK......',
  '.....KGGGGK.....',
  '....KGGGGGGK....',
  '....KggggggK....',
  '....KBB...KBBK..',
  '....KKK...KKKK..',
  '................',
  '................',
  '................',
];

const HERO_NORTH_1 = [
  '.....KKKKKK.....',
  '....KLLLLLLK....',
  '...KLGGGGGGGK...',
  '...KGGGGGGGGK...',
  '..KGGGGGGGGGGK..',
  '..KGGGGGGGGgGK..',
  '..KGGGGGGGGgGK..',
  '...KGGGGGGGGK...',
  '...KHHHHHHHHK...',
  '..KKGGGGGGGGKK..',
  '..KGGGGYYGGGGK..',
  '..KGGGGBBGGGGK..',
  '..KGGGBCCBGGGK..',
  '..KGGGBCCBGGGK..',
  '...KK.KGGK.KK...',
  '......KGGK......',
  '.....KGGGGK.....',
  '....KGGGGGGK....',
  '....KggggggK....',
  '....KBB..BBK....',
  '....KBB..BBK....',
  '....KKK..KKK....',
  '................',
  '................',
];

const HERO_EAST_1 = [
  '.....KKKKKK.....',
  '....KLLLLLLK....',
  '...KLGGGGGGGK...',
  '..KKGGGGGGGGK...',
  '.KGGGGHHHHHHK...',
  '..KKKHSSSSSSK...',
  '....KHSSSSEKSK..',
  '....KSSSSSSsSK..',
  '.....KSSSSSSK...',
  '....KKGGGGKK....',
  '...KGGYYYYGGK...',
  '...KGGGBCCGBK...',
  '...KGGGBCCGBK...',
  '...KGGGBBBGGK...',
  '....KKGGGGKK....',
  '.....KGGGGK.....',
  '.....KGGGGK.....',
  '....KGGGGGGK....',
  '....KggggggK....',
  '....KBB.KBBK....',
  '....KBB.KBBK....',
  '....KKK.KKKK....',
  '................',
  '................',
];

const OCTOROK_PALETTE: Record<string, string> = {
  K: '#141418',
  R: '#e13b3b',
  r: '#9e1c24',
  L: '#ff7a7a',
  Y: '#facc15',
  W: '#ffffff',
  S: '#fb923c',
};

const OCTOROK_1 = [
  '................',
  '.....KKKKKK.....',
  '...KKLLLLLLKK...',
  '..KLLRRRRRRRLK..',
  '.KLRRRRRRRRRRRK.',
  '.KRRRRRRRRRRRrk.',
  '.KRRKWKRRKWKRRK.',
  '.KRRKWRRRKWRRRK.',
  '.KRRRRSSSSRRRRK.',
  '..KRRRSSSSRRrK..',
  '..KrrrrrrrrrrK..',
  '..KRRKRRRRKRRK..',
  '.KRRKK.KK.KKRRK.',
  '.KKK........KKK.',
  '................',
  '................',
];

const OCTOROK_2 = [
  '................',
  '....KKKKKKKK....',
  '..KKLLLLLLLLKK..',
  '.KLLRRRRRRRRRLK.',
  '.KRRRRRRRRRRRRK.',
  '.KRRRRRRRRRRRrk.',
  '.KRRKWKRRKWKRRK.',
  '.KRRKWRRRKWRRRK.',
  '.KRRRSSSSSSRRRK.',
  '..KRRSSSSSSrrK..',
  '..KrrrrrrrrrrK..',
  '...KRRK..KRRK...',
  '..KRRK....KRRK..',
  '..KKK......KKK..',
  '................',
  '................',
];

const STALFOS_PALETTE: Record<string, string> = {
  K: '#141418',
  W: '#f1f5f9',
  w: '#cbd5e1',
  D: '#64748b',
  R: '#ef4444',
  B: '#92400e',
};

const STALFOS_1 = [
  '.....KKKKKK.....',
  '....KWWWWWWK....',
  '...KWWWWWWWWK...',
  '...KWWKKWWKKK...',
  '...KWWKRKWKRK...',
  '...KWWWWWWWWK...',
  '....KWKWWKWK....',
  '....KWWWWWWK....',
  '.....KKKKKK.....',
  '...KKWWWWWWKK...',
  '..KWWKWWWWKWWK..',
  '..KWwKWWWWKwWK..',
  '..KwwKWWWWKwwK..',
  '...KK.KWWK.KK...',
  '......KWWK......',
  '.....KWWWWK.....',
  '....KWW..WWK....',
  '....Kww..wwK....',
  '....KWW..WWK....',
  '....KWW..WWK....',
  '....KKK..KKK....',
  '................',
  '................',
  '................',
];

const SLIME_PALETTE: Record<string, string> = {
  K: '#141418',
  B: '#38bdf8',
  b: '#0284c7',
  L: '#bae6fd',
  W: '#ffffff',
};

const SLIME_1 = [
  '................',
  '................',
  '................',
  '.....KKKKKK.....',
  '...KKLLLLLLKK...',
  '..KLLBBBBBBBKK..',
  '.KLBBBBBBBBBBBK.',
  '.KBBBBWKKBBWKKK.',
  '.KBBBBWKKBBWKKK.',
  '.KBBBBBBBBBBBBK.',
  '.KbbbBBBBBBbbbK.',
  '.KbbbbbbbbbbbbK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
];

const POT_PALETTE: Record<string, string> = {
  K: '#141418',
  O: '#c2693a',
  o: '#8b4520',
  L: '#e59a64',
  D: '#3b1d0d',
};

const POT_GRID = [
  '................',
  '....KKKKKKKK....',
  '...KLLLLLLLLK...',
  '...KDDDDDDDDK...',
  '....KKKKKKKK....',
  '...KLLOOOOOOK...',
  '..KLOOOOOOOOOoK.',
  '..KOOOOOOOOOOoK.',
  '..KOOOOOOOOoooK.',
  '..KOOOOOOOOoooK.',
  '..KoooooooOoooK.',
  '...KoooooooooK..',
  '....KoooooooK...',
  '.....KKKKKKK....',
  '................',
  '................',
];

const BUSH_PALETTE: Record<string, string> = {
  K: '#141418',
  L: '#6ee787',
  G: '#2ea853',
  g: '#1a6833',
  F: '#facc15',
};

const BUSH_GRID = [
  '.....KKKKKK.....',
  '...KKLLLLLLKK...',
  '..KLLGGGGGGGLK..',
  '.KLGGFGGGGFGGGK.',
  '.KGGGGGGGGGGGGK.',
  'KLGGGGGGGGGGGGgK',
  'KGGGFGGGGGGFGGGk',
  'KGGGGGGGGGGGGggK',
  'KGGGgGGGGGGggggK',
  '.KggGGGGGGGGggK.',
  '.KggggggggggggK.',
  '..KKggggggggKK..',
  '....KKKKKKKK....',
  '................',
  '................',
  '................',
];

const CHEST_PALETTE: Record<string, string> = {
  K: '#141418',
  Y: '#facc15',
  y: '#ca8a04',
  B: '#b45309',
  b: '#78350f',
  L: '#fde047',
};

const CHEST_GRID = [
  '................',
  '..KKKKKKKKKKKK..',
  '.KYYYYYYYYYYYYK.',
  '.KYBBBBBBBBBBYK.',
  '.KYBBBBBBBBBBYK.',
  '.KYYYYLLLLYYYYK.',
  '.KBBBBYKKYBBBBK.',
  '.KBBBBYYYYBBBBK.',
  '.KbBBBBBBBBBBbK.',
  '.KbbbbbbbbbbbbK.',
  '.KYYYYbbbbYYYYK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
  '................',
];

const ELDER_PALETTE: Record<string, string> = {
  K: '#141418',
  B: '#4f46e5',
  b: '#312e81',
  W: '#f8fafc',
  w: '#cbd5e1',
  S: '#f6c89f',
  Y: '#facc15',
};

const ELDER_GRID = [
  '.....KKKKKK.....',
  '....KBBBBBBK....',
  '...KBBBBBBBBK...',
  '...KSSSSSSSSK...',
  '..KWSSKSSKSSWK..',
  '..KWWSSSSSSWWK..',
  '..KWWWWWWWWWWK..',
  '...KWWWWWWWWK...',
  '...KKYYYYYYKK...',
  '..KBBBBBBBBBBK..',
  '..KBBBBBBBBBbK..',
  '..KBbBBBBBBbbK..',
  '..KbbBBBBBBbbK..',
  '...KbbbbbbbbK...',
  '...KKKKKKKKKK...',
  '................',
];

const SMITH_PALETTE: Record<string, string> = {
  K: '#141418',
  R: '#dc2626',
  r: '#991b1b',
  S: '#f6c89f',
  H: '#57534e',
  C: '#94a3b8',
  B: '#78350f',
};

const SMITH_GRID = [
  '.....KKKKKK.....',
  '....KHHHHHHK....',
  '...KHHHHHHHHK...',
  '...KSSSSSSSSK...',
  '..KSSSKSSKSSSK..',
  '..KSSSSSSSSSSK..',
  '...KHHHHHHHHK...',
  '..KKRRRRRRRRKK..',
  '.KCCRRRRRRRRBBK.',
  '.KCCRRRRRRRRBBK.',
  '..KRRRRRRRRRRK..',
  '..KrrrrrrrrrrK..',
  '...KBBBBBBBBK...',
  '...KBB....BBK...',
  '...KKK....KKK...',
  '................',
];

const BLOCK_GRID = [
  'KKKKKKKKKKKKKKKK',
  'KLLLLLLLLLLLLLLK',
  'KLCCCCCCCCCCCCcK',
  'KLCKKKKKKKKKKCcK',
  'KLCKLLLLLLLLKCcK',
  'KLCKLCCCCCCcKCcK',
  'KLCKLCCCCCCcKCcK',
  'KLCKLCCCCCCcKCcK',
  'KLCKLCCCCCCcKCcK',
  'KLCKLCCCCCCcKCcK',
  'KLCKLccccccCKCcK',
  'KLCKKKKKKKKKKCcK',
  'KLCccccccccccCcK',
  'KccccccccccccccK',
  'KKKKKKKKKKKKKKKK',
  '................',
];

const SWITCH_GRID = [
  '................',
  '..KKKKKKKKKKKK..',
  '.KCCCCCCCCCCCCK.',
  '.KCYYYYYYYYYYCK.',
  '.KCYOOOOOOOOYCK.',
  '.KCYOLLLLLLOYCK.',
  '.KCYOLOOOOOLYCK.',
  '.KCYOLOOOOOLYCK.',
  '.KCYOOOOOOOYYCK.',
  '.KCYYYYYYYYYYCK.',
  '.KCCCCCCCCCCCCK.',
  '..KKKKKKKKKKKK..',
  '................',
  '................',
  '................',
  '................',
];

const SIGN_GRID = [
  '................',
  '..KKKKKKKKKKKK..',
  '.KLLLLLLLLLLLLK.',
  '.KLBBBBBBBBBBbK.',
  '.KBBDDDDDDDDBbK.',
  '.KBBBBBBBBBBBbK.',
  '.KBBDDDDDDDDBbK.',
  '.KbbbbbbbbbbbbK.',
  '..KKKKKKKKKKKK..',
  '......KBBK......',
  '......KBBK......',
  '......KbbK......',
  '......KKKK......',
  '................',
  '................',
  '................',
];

const HEART_GRID = [
  '................',
  '................',
  '..KKKK....KKKK..',
  '.KRRRRK..KRRRRK.',
  'KRLLRRRKRRRRRRRK',
  'KRLWRRRRRRRRRrrK',
  'KRRRRRRRRRRRRrrK',
  '.KRRRRRRRRRRrrK.',
  '..KRRRRRRRRrrK..',
  '...KRRRRRRrrK...',
  '....KRRRRrrK....',
  '.....KRRrrK.....',
  '......KrrK......',
  '.......KK.......',
  '................',
  '................',
];

const RUPEE_GRID = [
  '................',
  '.......KK.......',
  '......KLLK......',
  '.....KLGGGK.....',
  '....KLGGGGGK....',
  '...KLGGWWGGgK...',
  '...KGGWWWWGgK...',
  '...KGGGWWGGgK...',
  '...KGGGGGGGgK...',
  '...KggggggggK...',
  '....KggggggK....',
  '.....KggggK.....',
  '......KggK......',
  '.......KK.......',
  '................',
  '................',
];

const SMALL_KEY_GRID = [
  '................',
  '......KKKK......',
  '.....KYYYYK.....',
  '....KYYKKYYK....',
  '....KYYKKYYK....',
  '.....KYYYYK.....',
  '......KKKK......',
  '.......KYK......',
  '.......KYK......',
  '.......KYYYK....',
  '.......KYK......',
  '.......KYYK.....',
  '.......KYK......',
  '.......KK.......',
  '................',
  '................',
];

const BIG_KEY_GRID = [
  '................',
  '....KKKKKKKK....',
  '...KYYYYYYYYK...',
  '..KYYLLKKLLYYK..',
  '..KYYKKKKKKYYK..',
  '...KYYYYYYYYK...',
  '....KKKKKKKK....',
  '......KYYK......',
  '......KYYK......',
  '......KYYYYK....',
  '......KYYK......',
  '......KYYYYYK...',
  '......KYYK......',
  '......KKKK......',
  '................',
  '................',
];

const BOOMERANG_GRID = [
  '................',
  '.........KKKK...',
  '.......KKBBBBK..',
  '......KBBLLLLBK.',
  '.....KBBK....KK.',
  '....KBBK........',
  '...KBBK.........',
  '...KBK..........',
  '...KBBK.........',
  '....KBBK........',
  '.....KBBK....KK.',
  '......KBBLLLLBK.',
  '.......KKBBBBK..',
  '.........KKKK...',
  '................',
  '................',
];

export async function generateStarterRawSprite(id: string): Promise<Buffer> {
  if (id === 'hero_tunic') {
    const canvas = createCanvas(48, 24);
    drawGrid(canvas, 0, 0, HERO_SOUTH_1, HERO_PALETTE);
    drawGrid(canvas, 16, 0, HERO_NORTH_1, HERO_PALETTE);
    drawGrid(canvas, 32, 0, HERO_EAST_1, HERO_PALETTE);
    return upscaleRawPng(canvas, 4);
  }
  if (id === 'enemy_octorok') {
    const canvas = createCanvas(32, 16);
    drawGrid(canvas, 0, 0, OCTOROK_1, OCTOROK_PALETTE);
    drawGrid(canvas, 16, 0, OCTOROK_2, OCTOROK_PALETTE);
    return upscaleRawPng(canvas, 4);
  }
  if (id === 'enemy_stalfos') {
    const canvas = createCanvas(32, 24);
    drawGrid(canvas, 0, 0, STALFOS_1, STALFOS_PALETTE);
    drawGrid(canvas, 16, 0, STALFOS_1, STALFOS_PALETTE);
    return upscaleRawPng(canvas, 4);
  }
  if (id === 'enemy_slime') {
    const canvas = createCanvas(32, 16);
    drawGrid(canvas, 0, 0, SLIME_1, SLIME_PALETTE);
    drawGrid(canvas, 16, 0, SLIME_1, SLIME_PALETTE);
    return upscaleRawPng(canvas, 4);
  }
  if (id === 'boss_moss_golem') {
    const canvas = createCanvas(32, 32);
    // Draw a 32x32 moss stone boss with glowing ruby crystal core
    const pal: Record<string, string> = {
      K: '#141418',
      S: '#64748b',
      s: '#475569',
      L: '#94a3b8',
      G: '#2ea853',
      g: '#1a6833',
      R: '#ef4444',
      Y: '#facc15',
    };
    const rows = [
      '..........KKKKKKKKKKKK..........',
      '........KKGGGGGGGGGGGGKK........',
      '......KKGLLLLLLLLLLLLLLGKK......',
      '.....KGLSSSSSSSSSSSSSSSSGLK.....',
      '....KGSSSSSSSSSSSSSSSSSSSSGK....',
      '...KSSSSSSSSSSSSSSSSSSSSSSSSK...',
      '...KSSKKKKKKKKSSSSKKKKKKKKSSK...',
      '..KSSKLLLLLLLLKSSKLLLLLLLLKSSK..',
      '..KSSKLSSYYSSSKSSKSSSYYSSLKSSK..',
      '..KSSKLSSYYSSSKSSKSSSYYSSLKSSK..',
      '..KSSKSSSSSSSSSSSSSSSSSSSSKSSK..',
      '..KSSsSSSSSSKKKKKKKKSSSSSSsSSK..',
      '..KSSsSSSSSKRRRRRRRRKSSSSSsSSK..',
      '..KSSsSSSSKRRRRYYRRRRKSSSSsSSK..',
      '..KSSsSSSSKRRRRRRRRRRKSSSSsSSK..',
      '..KSSsSSSSSKRRRRRRRRKSSSSSsSSK..',
      '..KSSsSSSSSSKKKKKKKKSSSSSSsSSK..',
      '...KGGssssssssssssssssssssGGK...',
      '...KGssssssssssssssssssssssGK...',
      '....KGGGGssssssssssssssGGGGK....',
      '....KSSSSGGGGGGGGGGGGGGSSSSK....',
      '...KSSSSsKKKKKKKKKKKKKKsSSSSK...',
      '...KSSSSK..............KSSSSK...',
      '...KsssSK..............KsssSK...',
      '....KKKK................KKKK....',
      '....KSSK................KSSK....',
      '...KSSSSK..............KSSSSK...',
      '...KssssK..............KssssK...',
      '...KKKKKK..............KKKKKK...',
      '................................',
      '................................',
      '................................',
    ];
    drawGrid(canvas, 0, 0, rows, pal);
    return upscaleRawPng(canvas, 4);
  }

  const single16Map: Record<string, { grid: string[]; pal: Record<string, string> }> = {
    prop_pot: { grid: POT_GRID, pal: POT_PALETTE },
    prop_bush: { grid: BUSH_GRID, pal: BUSH_PALETTE },
    prop_chest: { grid: CHEST_GRID, pal: CHEST_PALETTE },
    prop_push_block: {
      grid: BLOCK_GRID,
      pal: { K: '#141418', L: '#cbd5e1', C: '#94a3b8', c: '#475569' },
    },
    prop_floor_switch: {
      grid: SWITCH_GRID,
      pal: { K: '#141418', C: '#64748b', Y: '#facc15', O: '#f97316', L: '#fed7aa' },
    },
    prop_sign: {
      grid: SIGN_GRID,
      pal: { K: '#141418', L: '#d97706', B: '#b45309', b: '#78350f', D: '#451a03' },
    },
    npc_elder: { grid: ELDER_GRID, pal: ELDER_PALETTE },
    npc_blacksmith: { grid: SMITH_GRID, pal: SMITH_PALETTE },
    item_heart: {
      grid: HEART_GRID,
      pal: { K: '#141418', R: '#ef4444', r: '#b91c1c', L: '#fca5a5', W: '#ffffff' },
    },
    item_rupee: {
      grid: RUPEE_GRID,
      pal: { K: '#141418', L: '#86efac', G: '#22c55e', g: '#15803d', W: '#ffffff' },
    },
    item_small_key: {
      grid: SMALL_KEY_GRID,
      pal: { K: '#141418', Y: '#facc15' },
    },
    item_big_key: {
      grid: BIG_KEY_GRID,
      pal: { K: '#141418', Y: '#eab308', L: '#fef08a' },
    },
    item_boomerang: {
      grid: BOOMERANG_GRID,
      pal: { K: '#141418', B: '#0284c7', L: '#38bdf8' },
    },
  };

  const entry = single16Map[id];
  if (entry) {
    const canvas = createCanvas(16, 16);
    drawGrid(canvas, 0, 0, entry.grid, entry.pal);
    return upscaleRawPng(canvas, 4);
  }

  return generateProceduralPromptSprite(id, 16, 16, 1);
}

/**
 * Fallback procedural pixel-art generator used when GEMINI_API_KEY is unset.
 * Deterministic hash of prompt creates symmetric 16-bit sprites with 1px dark outline
 * on a #FF00FF backdrop so the full rembg + quantizer pipeline runs cleanly.
 */
export async function generateProceduralPromptSprite(
  prompt: string,
  targetW = 16,
  targetH = 24,
  frameCount = 3,
): Promise<Buffer> {
  const lower = prompt.toLowerCase();
  if (lower.includes('knight') || lower.includes('hero') || lower.includes('link')) {
    const canvas = createCanvas(frameCount * 16, 24);
    for (let f = 0; f < frameCount; f++) {
      const grid = f === 1 ? HERO_NORTH_1 : f === 2 ? HERO_EAST_1 : f === 0 ? HERO_SOUTH_1 : HERO_SOUTH_2;
      drawGrid(canvas, f * 16, 0, grid, HERO_PALETTE);
    }
    return upscaleRawPng(canvas, 4);
  }
  if (lower.includes('octorok') || lower.includes('octopus') || lower.includes('fire')) {
    const canvas = createCanvas(frameCount * 16, 16);
    for (let f = 0; f < frameCount; f++) {
      drawGrid(canvas, f * 16, 0, f % 2 === 0 ? OCTOROK_1 : OCTOROK_2, OCTOROK_PALETTE);
    }
    return upscaleRawPng(canvas, 4);
  }
  if (lower.includes('skeleton') || lower.includes('stalfos')) {
    const canvas = createCanvas(frameCount * 16, 24);
    for (let f = 0; f < frameCount; f++) {
      drawGrid(canvas, f * 16, 0, STALFOS_1, STALFOS_PALETTE);
    }
    return upscaleRawPng(canvas, 4);
  }
  if (lower.includes('chest')) {
    const canvas = createCanvas(frameCount * 16, 16);
    for (let f = 0; f < frameCount; f++) {
      drawGrid(canvas, f * 16, 0, CHEST_GRID, CHEST_PALETTE);
    }
    return upscaleRawPng(canvas, 4);
  }

  // Generic deterministic pixel creature / object
  let seed = 2166136261;
  for (let i = 0; i < prompt.length; i++) {
    seed ^= prompt.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextRand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };

  const w = Math.min(32, Math.max(16, targetW));
  const h = Math.min(32, Math.max(16, targetH));
  const canvas = createCanvas(w * frameCount, h);

  const huePalette: Array<[number, number, number]> = lower.includes('fire') || lower.includes('lava')
    ? [[239, 68, 68], [249, 115, 22], [250, 204, 21]]
    : lower.includes('ice') || lower.includes('frost') || lower.includes('water')
      ? [[56, 189, 248], [14, 165, 233], [224, 242, 254]]
      : [[34, 197, 94], [250, 204, 21], [59, 130, 246]];

  const bodyMask: number[][] = Array.from({ length: h }, () => Array(w).fill(0));
  const halfW = Math.floor(w / 2);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < halfW; x++) {
      const dx = (halfW - x) / (halfW - 2);
      const dy = (y - h / 2) / (h / 2 - 2);
      const prob = 0.85 - (dx * dx + dy * dy) * 0.75;
      if (nextRand() < prob) {
        bodyMask[y][x] = 1;
        bodyMask[y][w - 1 - x] = 1;
      }
    }
  }

  for (let f = 0; f < frameCount; f++) {
    const bob = f % 2 === 1 ? -1 : 0;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const py = y + bob;
        if (py < 0 || py >= h) continue;
        const idx = (py * canvas.w + (f * w + x)) * 4;
        if (bodyMask[y][x] === 1) {
          const c = y < h * 0.4 ? huePalette[0] : huePalette[1];
          canvas.data[idx] = c[0];
          canvas.data[idx + 1] = c[1];
          canvas.data[idx + 2] = c[2];
          canvas.data[idx + 3] = 255;
        } else {
          const hasNeighbor =
            bodyMask[y - 1]?.[x] ||
            bodyMask[y + 1]?.[x] ||
            bodyMask[y]?.[x - 1] ||
            bodyMask[y]?.[x + 1];
          if (hasNeighbor) {
            canvas.data[idx] = 20;
            canvas.data[idx + 1] = 20;
            canvas.data[idx + 2] = 28;
            canvas.data[idx + 3] = 255;
          }
        }
      }
    }
    // Eyes
    const eyeY = Math.max(3, Math.floor(h * 0.35) + bob);
    for (const ex of [halfW - 3, halfW + 2]) {
      const idx = (eyeY * canvas.w + (f * w + ex)) * 4;
      canvas.data[idx] = 255;
      canvas.data[idx + 1] = 255;
      canvas.data[idx + 2] = 255;
      canvas.data[idx + 3] = 255;
    }
  }

  return upscaleRawPng(canvas, 4);
}
