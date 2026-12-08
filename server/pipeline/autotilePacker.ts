import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  ATLAS_ROW_CANOPY,
  ATLAS_ROW_PATH_AUTOTILE,
  ATLAS_ROW_SINGLES,
  ATLAS_ROW_WALL_AUTOTILE,
  ATLAS_ROW_WATER_F0,
  ATLAS_ROW_WATER_F1,
  ATLAS_ROW_WATER_F2,
  TILESET_ATLAS_HEIGHT,
  TILESET_ATLAS_WIDTH,
  TILESET_TILE_SIZE,
  type TilesetBiomePreset,
} from '@shared/types/tilesets';
import type { WorldBible } from '@shared/types/worldBible';
import { getAiClient } from '../ai/client';
import { getActivePaths, safeSegment } from '../paths';

type RGBA = [number, number, number, number];

interface BiomeThemePalette {
  preset: TilesetBiomePreset;
  turfBase: RGBA;
  turfDark: RGBA;
  turfLight: RGBA;
  flowerAccent: RGBA;
  pathBase: RGBA;
  pathLight: RGBA;
  pathSpeck: RGBA;
  pathEdge: RGBA;
  waterDeep: RGBA;
  waterMid: RGBA;
  waterCrest: RGBA;
  waterBank: RGBA;
  wallDark: RGBA;
  wallFace: RGBA;
  wallHighlight: RGBA;
  wallMortar: RGBA;
  floorBase: RGBA;
  floorInset: RGBA;
  woodBase: RGBA;
  woodLine: RGBA;
  sandBase: RGBA;
  sandRipple: RGBA;
  canopyDark: RGBA;
  canopyMid: RGBA;
  canopyLight: RGBA;
  trunk: RGBA;
  roofDark: RGBA;
  roofMid: RGBA;
  roofLight: RGBA;
}

function hexToRgba(hex: string): RGBA {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

function resolveBiomePalette(prompt: string, presetHint: TilesetBiomePreset): BiomeThemePalette {
  const lower = prompt.toLowerCase();
  let preset = presetHint;
  if (lower.includes('ice') || lower.includes('frost') || lower.includes('snow') || lower.includes('glacier')) {
    preset = 'ice';
  } else if (lower.includes('lava') || lower.includes('magma') || lower.includes('volcan') || lower.includes('ember') || lower.includes('fire')) {
    preset = 'lava';
  } else if (lower.includes('desert') || lower.includes('dune') || lower.includes('pyramid')) {
    preset = 'desert';
  } else if (lower.includes('dungeon') || lower.includes('crypt') || lower.includes('sanctum') || lower.includes('cave')) {
    preset = 'dungeon';
  }

  if (preset === 'ice') {
    return {
      preset,
      turfBase: hexToRgba('#cfe8f7'),
      turfDark: hexToRgba('#a2cbe6'),
      turfLight: hexToRgba('#eef8ff'),
      flowerAccent: hexToRgba('#38bdf8'),
      pathBase: hexToRgba('#8ab8d8'),
      pathLight: hexToRgba('#b8ddf2'),
      pathSpeck: hexToRgba('#6292b5'),
      pathEdge: hexToRgba('#3d6687'),
      waterDeep: hexToRgba('#0c4a6e'),
      waterMid: hexToRgba('#0284c7'),
      waterCrest: hexToRgba('#bae6fd'),
      waterBank: hexToRgba('#082f49'),
      wallDark: hexToRgba('#1e293b'),
      wallFace: hexToRgba('#6495bd'),
      wallHighlight: hexToRgba('#d0edff'),
      wallMortar: hexToRgba('#3b6285'),
      floorBase: hexToRgba('#90b9d6'),
      floorInset: hexToRgba('#b4d7ed'),
      woodBase: hexToRgba('#6b7280'),
      woodLine: hexToRgba('#475569'),
      sandBase: hexToRgba('#dbeafe'),
      sandRipple: hexToRgba('#93c5fd'),
      canopyDark: hexToRgba('#155e75'),
      canopyMid: hexToRgba('#22a3c4'),
      canopyLight: hexToRgba('#a5f3fc'),
      trunk: hexToRgba('#475569'),
      roofDark: hexToRgba('#1d4ed8'),
      roofMid: hexToRgba('#3b82f6'),
      roofLight: hexToRgba('#93c5fd'),
    };
  }

  if (preset === 'lava') {
    return {
      preset,
      turfBase: hexToRgba('#3b2c2a'),
      turfDark: hexToRgba('#261a19'),
      turfLight: hexToRgba('#57413d'),
      flowerAccent: hexToRgba('#f97316'),
      pathBase: hexToRgba('#6e4e44'),
      pathLight: hexToRgba('#8c675b'),
      pathSpeck: hexToRgba('#4a322b'),
      pathEdge: hexToRgba('#1f1210'),
      waterDeep: hexToRgba('#b91c1c'),
      waterMid: hexToRgba('#ea580c'),
      waterCrest: hexToRgba('#fde047'),
      waterBank: hexToRgba('#291311'),
      wallDark: hexToRgba('#140d0c'),
      wallFace: hexToRgba('#4d3834'),
      wallHighlight: hexToRgba('#85635c'),
      wallMortar: hexToRgba('#2b1d1b'),
      floorBase: hexToRgba('#4a3735'),
      floorInset: hexToRgba('#614946'),
      woodBase: hexToRgba('#5c3c2e'),
      woodLine: hexToRgba('#382218'),
      sandBase: hexToRgba('#785546'),
      sandRipple: hexToRgba('#54392e'),
      canopyDark: hexToRgba('#451a14'),
      canopyMid: hexToRgba('#7c2d12'),
      canopyLight: hexToRgba('#fb923c'),
      trunk: hexToRgba('#291d1b'),
      roofDark: hexToRgba('#7f1d1d'),
      roofMid: hexToRgba('#b91c1c'),
      roofLight: hexToRgba('#f97316'),
    };
  }

  if (preset === 'desert') {
    return {
      preset,
      turfBase: hexToRgba('#e2bf6e'),
      turfDark: hexToRgba('#c79d4b'),
      turfLight: hexToRgba('#f5db93'),
      flowerAccent: hexToRgba('#22c55e'),
      pathBase: hexToRgba('#c48f47'),
      pathLight: hexToRgba('#dfae68'),
      pathSpeck: hexToRgba('#9c6b2d'),
      pathEdge: hexToRgba('#6e481a'),
      waterDeep: hexToRgba('#0e7490'),
      waterMid: hexToRgba('#06b6d4'),
      waterCrest: hexToRgba('#cffafe'),
      waterBank: hexToRgba('#92400e'),
      wallDark: hexToRgba('#3d2511'),
      wallFace: hexToRgba('#b47d44'),
      wallHighlight: hexToRgba('#eac086'),
      wallMortar: hexToRgba('#7a4e24'),
      floorBase: hexToRgba('#c79b5c'),
      floorInset: hexToRgba('#dfb87b'),
      woodBase: hexToRgba('#92400e'),
      woodLine: hexToRgba('#5c2807'),
      sandBase: hexToRgba('#ebd087'),
      sandRipple: hexToRgba('#caa554'),
      canopyDark: hexToRgba('#166534'),
      canopyMid: hexToRgba('#22c55e'),
      canopyLight: hexToRgba('#86efac'),
      trunk: hexToRgba('#78350f'),
      roofDark: hexToRgba('#9a3412'),
      roofMid: hexToRgba('#ea580c'),
      roofLight: hexToRgba('#fdba74'),
    };
  }

  if (preset === 'dungeon') {
    return {
      preset,
      turfBase: hexToRgba('#3c4557'),
      turfDark: hexToRgba('#29303d'),
      turfLight: hexToRgba('#546078'),
      flowerAccent: hexToRgba('#4ade80'),
      pathBase: hexToRgba('#5c667a'),
      pathLight: hexToRgba('#7a879e'),
      pathSpeck: hexToRgba('#3b4252'),
      pathEdge: hexToRgba('#1c212b'),
      waterDeep: hexToRgba('#164e63'),
      waterMid: hexToRgba('#0ea5e9'),
      waterCrest: hexToRgba('#7dd3fc'),
      waterBank: hexToRgba('#141821'),
      wallDark: hexToRgba('#141721'),
      wallFace: hexToRgba('#525e75'),
      wallHighlight: hexToRgba('#8e9db8'),
      wallMortar: hexToRgba('#2f3747'),
      floorBase: hexToRgba('#4b5466'),
      floorInset: hexToRgba('#626d82'),
      woodBase: hexToRgba('#784c2c'),
      woodLine: hexToRgba('#4a2d18'),
      sandBase: hexToRgba('#6e685f'),
      sandRipple: hexToRgba('#524d45'),
      canopyDark: hexToRgba('#1e293b'),
      canopyMid: hexToRgba('#334155'),
      canopyLight: hexToRgba('#64748b'),
      trunk: hexToRgba('#3f291a'),
      roofDark: hexToRgba('#312e81'),
      roofMid: hexToRgba('#4338ca'),
      roofLight: hexToRgba('#818cf8'),
    };
  }

  // Overworld / Village default lush SNES emerald palette
  return {
    preset,
    turfBase: hexToRgba('#389b4d'),
    turfDark: hexToRgba('#287a3b'),
    turfLight: hexToRgba('#57c96d'),
    flowerAccent: hexToRgba('#facc15'),
    pathBase: hexToRgba('#c9975b'),
    pathLight: hexToRgba('#e3b77d'),
    pathSpeck: hexToRgba('#a6753d'),
    pathEdge: hexToRgba('#6e4820'),
    waterDeep: hexToRgba('#155e9e'),
    waterMid: hexToRgba('#2589d8'),
    waterCrest: hexToRgba('#93d9fc'),
    waterBank: hexToRgba('#0e3c66'),
    wallDark: hexToRgba('#1d2330'),
    wallFace: hexToRgba('#637087'),
    wallHighlight: hexToRgba('#9aa8bf'),
    wallMortar: hexToRgba('#3b4354'),
    floorBase: hexToRgba('#4f5769'),
    floorInset: hexToRgba('#667187'),
    woodBase: hexToRgba('#8c5730'),
    woodLine: hexToRgba('#5e371b'),
    sandBase: hexToRgba('#e3c174'),
    sandRipple: hexToRgba('#c79f4e'),
    canopyDark: hexToRgba('#184d27'),
    canopyMid: hexToRgba('#2ea853'),
    canopyLight: hexToRgba('#6ee787'),
    trunk: hexToRgba('#663e22'),
    roofDark: hexToRgba('#8c1d1d'),
    roofMid: hexToRgba('#c92a2a'),
    roofLight: hexToRgba('#f06565'),
  };
}

function nearestPaletteColor(rgba: RGBA, paletteRgb: Array<[number, number, number]>): RGBA {
  if (rgba[3] < 128) return [0, 0, 0, 0];
  let best = paletteRgb[0];
  let bestDist = Infinity;
  for (const col of paletteRgb) {
    const dr = rgba[0] - col[0];
    const dg = rgba[1] - col[1];
    const db = rgba[2] - col[2];
    const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
    if (dist < bestDist) {
      bestDist = dist;
      best = col;
    }
  }
  return [best[0], best[1], best[2], 255];
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function putPx(buf: Uint8Array, gx: number, gy: number, c: RGBA): void {
  if (gx < 0 || gy < 0 || gx >= TILESET_ATLAS_WIDTH || gy >= TILESET_ATLAS_HEIGHT) return;
  const idx = (gy * TILESET_ATLAS_WIDTH + gx) * 4;
  buf[idx] = c[0];
  buf[idx + 1] = c[1];
  buf[idx + 2] = c[2];
  buf[idx + 3] = c[3];
}

function fillTileRect(
  buf: Uint8Array,
  col: number,
  row: number,
  x: number,
  y: number,
  w: number,
  h: number,
  c: RGBA,
): void {
  const ox = col * TILESET_TILE_SIZE;
  const oy = row * TILESET_TILE_SIZE;
  for (let py = y; py < y + h; py++) {
    if (py < 0 || py >= TILESET_TILE_SIZE) continue;
    for (let px = x; px < x + w; px++) {
      if (px < 0 || px >= TILESET_TILE_SIZE) continue;
      putPx(buf, ox + px, oy + py, c);
    }
  }
}

function drawPathTile(buf: Uint8Array, col: number, row: number, mask: number, p: BiomeThemePalette, seed: number): void {
  const hasN = (mask & 1) !== 0;
  const hasE = (mask & 2) !== 0;
  const hasS = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;

  const top = hasN ? 0 : 2;
  const bottom = hasS ? 15 : 13;
  const left = hasW ? 0 : 2;
  const right = hasE ? 15 : 13;

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      // Round exposed corners cleanly so adjacent grass shows through
      if (!hasN && !hasW && x === left && y === top) continue;
      if (!hasN && !hasE && x === right && y === top) continue;
      if (!hasS && !hasW && x === left && y === bottom) continue;
      if (!hasS && !hasE && x === right && y === bottom) continue;

      const isEdge =
        (!hasN && y === top) ||
        (!hasS && y === bottom) ||
        (!hasW && x === left) ||
        (!hasE && x === right) ||
        (!hasN && !hasW && x === left + 1 && y === top + 1) ||
        (!hasN && !hasE && x === right - 1 && y === top + 1) ||
        (!hasS && !hasW && x === left + 1 && y === bottom - 1) ||
        (!hasS && !hasE && x === right - 1 && y === bottom - 1);

      let colVal = p.pathBase;
      if (isEdge) {
        colVal = p.pathEdge;
      } else {
        const h = ((x * 37 + y * 91 + seed) >>> 0) % 13;
        if (h === 0 || h === 5) colVal = p.pathLight;
        else if (h === 2 || h === 8) colVal = p.pathSpeck;
      }
      putPx(buf, col * 16 + x, row * 16 + y, colVal);
    }
  }
}

function drawWaterTile(
  buf: Uint8Array,
  col: number,
  row: number,
  mask: number,
  animFrame: number,
  p: BiomeThemePalette,
): void {
  const hasN = (mask & 1) !== 0;
  const hasE = (mask & 2) !== 0;
  const hasS = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;

  fillTileRect(buf, col, row, 0, 0, 16, 16, p.waterMid);

  // Darker deep water bands + animated shimmer crests per frame (0, 1, 2)
  const shift = animFrame * 3;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if ((y + Math.floor((x + shift) / 6)) % 4 === 0) {
        putPx(buf, col * 16 + x, row * 16 + y, p.waterDeep);
      }
    }
  }

  // Crisp wave glint dashes moving across frame 0 -> 1 -> 2
  const crestY1 = 4 + (animFrame % 2);
  const crestY2 = 10 + ((animFrame + 1) % 2);
  fillTileRect(buf, col, row, (2 + shift) % 11, crestY1, 4, 1, p.waterCrest);
  fillTileRect(buf, col, row, (8 + shift) % 10, crestY2, 5, 1, p.waterCrest);

  // Cardinal bank borders where not adjacent to water
  if (!hasN) {
    fillTileRect(buf, col, row, 0, 0, 16, 2, p.waterBank);
    fillTileRect(buf, col, row, 0, 2, 16, 1, p.waterCrest);
  }
  if (!hasS) {
    fillTileRect(buf, col, row, 0, 14, 16, 2, p.waterBank);
  }
  if (!hasW) {
    fillTileRect(buf, col, row, 0, 0, 2, 16, p.waterBank);
    fillTileRect(buf, col, row, 2, 0, 1, 16, p.waterCrest);
  }
  if (!hasE) {
    fillTileRect(buf, col, row, 14, 0, 2, 16, p.waterBank);
  }
}

function drawStoneWallTile(buf: Uint8Array, col: number, row: number, mask: number, p: BiomeThemePalette): void {
  const hasN = (mask & 1) !== 0;
  const hasE = (mask & 2) !== 0;
  const hasS = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;

  fillTileRect(buf, col, row, 0, 0, 16, 16, p.wallFace);

  // Brick mortar lines
  fillTileRect(buf, col, row, 0, 7, 16, 1, p.wallMortar);
  fillTileRect(buf, col, row, 8, 0, 1, 7, p.wallMortar);
  fillTileRect(buf, col, row, 3, 8, 1, 8, p.wallMortar);
  fillTileRect(buf, col, row, 12, 8, 1, 8, p.wallMortar);

  if (!hasN) {
    fillTileRect(buf, col, row, 0, 0, 16, 1, p.wallDark);
    fillTileRect(buf, col, row, 0, 1, 16, 2, p.wallHighlight);
  }
  if (!hasS) {
    fillTileRect(buf, col, row, 0, 12, 16, 3, p.wallMortar);
    fillTileRect(buf, col, row, 0, 15, 16, 1, p.wallDark);
  }
  if (!hasW) {
    fillTileRect(buf, col, row, 0, 0, 1, 16, p.wallDark);
    fillTileRect(buf, col, row, 1, 1, 1, 14, p.wallHighlight);
  }
  if (!hasE) {
    fillTileRect(buf, col, row, 15, 0, 1, 16, p.wallDark);
    fillTileRect(buf, col, row, 14, 1, 1, 14, p.wallMortar);
  }
}

function synthesizeAtlasBuffer(prompt: string, biomePreset: TilesetBiomePreset, palette: string[], snapToPalette: boolean): Uint8Array {
  const p = resolveBiomePalette(prompt, biomePreset);
  const seed = hashSeed(`${prompt}:${biomePreset}`);
  const buf = new Uint8Array(TILESET_ATLAS_WIDTH * TILESET_ATLAS_HEIGHT * 4);

  // Rows 0..4: 16 cardinal bitmask tiles (0..15)
  for (let mask = 0; mask < 16; mask++) {
    drawPathTile(buf, mask, ATLAS_ROW_PATH_AUTOTILE, mask, p, seed);
    drawWaterTile(buf, mask, ATLAS_ROW_WATER_F0, mask, 0, p);
    drawWaterTile(buf, mask, ATLAS_ROW_WATER_F1, mask, 1, p);
    drawWaterTile(buf, mask, ATLAS_ROW_WATER_F2, mask, 2, p);
    drawStoneWallTile(buf, mask, ATLAS_ROW_WALL_AUTOTILE, mask, p);
  }

  // Row 5: Singles
  // 0: grass
  fillTileRect(buf, 0, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.turfBase);
  fillTileRect(buf, 0, ATLAS_ROW_SINGLES, 3, 4, 2, 2, p.turfDark);
  fillTileRect(buf, 0, ATLAS_ROW_SINGLES, 10, 11, 2, 1, p.turfDark);
  fillTileRect(buf, 0, ATLAS_ROW_SINGLES, 6, 8, 2, 1, p.turfLight);

  // 1: grass_alt
  fillTileRect(buf, 1, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.turfBase);
  fillTileRect(buf, 1, ATLAS_ROW_SINGLES, 4, 3, 2, 2, p.turfLight);
  fillTileRect(buf, 1, ATLAS_ROW_SINGLES, 11, 6, 2, 2, p.flowerAccent);
  fillTileRect(buf, 1, ATLAS_ROW_SINGLES, 4, 11, 2, 2, p.flowerAccent);

  // 2: tall_grass
  fillTileRect(buf, 2, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.turfDark);
  for (let i = 0; i < 4; i++) {
    fillTileRect(buf, 2, ATLAS_ROW_SINGLES, 2 + i * 3, 3 + (i % 2) * 4, 2, 5, p.turfLight);
  }

  // 3: stone_floor
  fillTileRect(buf, 3, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.floorBase);
  fillTileRect(buf, 3, ATLAS_ROW_SINGLES, 1, 1, 14, 14, p.floorInset);
  fillTileRect(buf, 3, ATLAS_ROW_SINGLES, 1, 1, 13, 1, p.wallHighlight);
  fillTileRect(buf, 3, ATLAS_ROW_SINGLES, 0, 15, 16, 1, p.wallDark);
  fillTileRect(buf, 3, ATLAS_ROW_SINGLES, 15, 0, 1, 16, p.wallDark);

  // 4: deep_stone
  fillTileRect(buf, 4, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.wallMortar);
  fillTileRect(buf, 4, ATLAS_ROW_SINGLES, 2, 2, 12, 12, p.floorBase);
  fillTileRect(buf, 4, ATLAS_ROW_SINGLES, 5, 5, 6, 6, p.turfDark);

  // 5: wood_floor
  fillTileRect(buf, 5, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.woodBase);
  fillTileRect(buf, 5, ATLAS_ROW_SINGLES, 0, 7, 16, 1, p.woodLine);
  fillTileRect(buf, 5, ATLAS_ROW_SINGLES, 0, 15, 16, 1, p.woodLine);
  fillTileRect(buf, 5, ATLAS_ROW_SINGLES, 8, 0, 1, 7, p.woodLine);
  fillTileRect(buf, 5, ATLAS_ROW_SINGLES, 3, 8, 1, 7, p.woodLine);

  // 6: sand
  fillTileRect(buf, 6, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.sandBase);
  fillTileRect(buf, 6, ATLAS_ROW_SINGLES, 3, 5, 4, 1, p.sandRipple);
  fillTileRect(buf, 6, ATLAS_ROW_SINGLES, 9, 11, 4, 1, p.sandRipple);

  // 7: tree_wall
  fillTileRect(buf, 7, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.canopyDark);
  fillTileRect(buf, 7, ATLAS_ROW_SINGLES, 1, 1, 14, 11, p.canopyMid);
  fillTileRect(buf, 7, ATLAS_ROW_SINGLES, 3, 2, 10, 6, p.canopyLight);
  fillTileRect(buf, 7, ATLAS_ROW_SINGLES, 6, 12, 4, 4, p.trunk);

  // 8: cliff_wall
  fillTileRect(buf, 8, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.wallFace);
  fillTileRect(buf, 8, ATLAS_ROW_SINGLES, 0, 0, 16, 4, p.wallHighlight);
  fillTileRect(buf, 8, ATLAS_ROW_SINGLES, 0, 13, 16, 3, p.wallDark);

  // 9: pit
  fillTileRect(buf, 9, ATLAS_ROW_SINGLES, 0, 0, 16, 16, hexToRgba('#07090e'));
  fillTileRect(buf, 9, ATLAS_ROW_SINGLES, 0, 0, 16, 3, p.wallDark);

  // 10: ledge_south (transparent upper half)
  fillTileRect(buf, 10, ATLAS_ROW_SINGLES, 0, 8, 16, 6, p.woodBase);
  fillTileRect(buf, 10, ATLAS_ROW_SINGLES, 0, 14, 16, 2, p.woodLine);
  fillTileRect(buf, 10, ATLAS_ROW_SINGLES, 6, 10, 4, 2, p.wallHighlight);

  // 11: ledge_east
  fillTileRect(buf, 11, ATLAS_ROW_SINGLES, 9, 0, 5, 16, p.woodBase);
  fillTileRect(buf, 11, ATLAS_ROW_SINGLES, 14, 0, 2, 16, p.woodLine);
  fillTileRect(buf, 11, ATLAS_ROW_SINGLES, 11, 6, 2, 4, p.wallHighlight);

  // 12: ledge_west
  fillTileRect(buf, 12, ATLAS_ROW_SINGLES, 2, 0, 5, 16, p.woodBase);
  fillTileRect(buf, 12, ATLAS_ROW_SINGLES, 0, 0, 2, 16, p.woodLine);
  fillTileRect(buf, 12, ATLAS_ROW_SINGLES, 3, 6, 2, 4, p.wallHighlight);

  // 13: door_frame
  fillTileRect(buf, 13, ATLAS_ROW_SINGLES, 0, 0, 16, 16, p.wallDark);
  fillTileRect(buf, 13, ATLAS_ROW_SINGLES, 2, 2, 12, 12, p.floorBase);

  // Row 6: Overhead Canopy + Torches (partially transparent)
  // 0: treetop
  fillTileRect(buf, 0, ATLAS_ROW_CANOPY, 2, 1, 12, 14, p.canopyDark);
  fillTileRect(buf, 0, ATLAS_ROW_CANOPY, 1, 2, 14, 11, p.canopyMid);
  fillTileRect(buf, 0, ATLAS_ROW_CANOPY, 3, 2, 9, 6, p.canopyLight);

  // 1: archway
  fillTileRect(buf, 1, ATLAS_ROW_CANOPY, 0, 0, 16, 6, p.wallMortar);
  fillTileRect(buf, 1, ATLAS_ROW_CANOPY, 1, 1, 14, 3, p.wallHighlight);

  // 2: bridge_overhead
  fillTileRect(buf, 2, ATLAS_ROW_CANOPY, 0, 0, 16, 3, p.woodBase);
  fillTileRect(buf, 2, ATLAS_ROW_CANOPY, 0, 1, 16, 1, p.sandBase);
  fillTileRect(buf, 2, ATLAS_ROW_CANOPY, 0, 13, 16, 3, p.woodBase);
  fillTileRect(buf, 2, ATLAS_ROW_CANOPY, 0, 14, 16, 1, p.sandBase);

  // 3: roof_overhang
  fillTileRect(buf, 3, ATLAS_ROW_CANOPY, 0, 0, 16, 16, p.roofDark);
  fillTileRect(buf, 3, ATLAS_ROW_CANOPY, 1, 1, 14, 12, p.roofMid);
  fillTileRect(buf, 3, ATLAS_ROW_CANOPY, 2, 2, 12, 3, p.roofLight);

  // 4..6: flickering wall sconce torch frames
  for (let tf = 0; tf < 3; tf++) {
    const col = 4 + tf;
    fillTileRect(buf, col, ATLAS_ROW_CANOPY, 6, 8, 4, 6, p.wallMortar);
    fillTileRect(buf, col, ATLAS_ROW_CANOPY, 5, 7, 6, 2, p.wallHighlight);
    fillTileRect(buf, col, ATLAS_ROW_CANOPY, 6 + (tf % 2), 3, 4, 4, hexToRgba('#f97316'));
    fillTileRect(buf, col, ATLAS_ROW_CANOPY, 7, 2 + (tf === 1 ? 0 : 1), 2, 3, hexToRgba('#fde047'));
  }

  if (snapToPalette && palette.length > 0) {
    const paletteRgb: Array<[number, number, number]> = palette.map(h => {
      const [r, g, b] = hexToRgba(h);
      return [r, g, b];
    });
    for (let i = 0; i < buf.length; i += 4) {
      if (buf[i + 3] < 128) continue;
      const snapped = nearestPaletteColor([buf[i], buf[i + 1], buf[i + 2], 255], paletteRgb);
      buf[i] = snapped[0];
      buf[i + 1] = snapped[1];
      buf[i + 2] = snapped[2];
    }
  }

  return buf;
}

export async function generateTilesetAtlas(params: {
  id: string;
  name: string;
  prompt: string;
  biomePreset: TilesetBiomePreset;
  model?: 'gemini-3-pro-image' | 'gemini-nano-banana-2.1';
  snapToPalette: boolean;
  worldBible: WorldBible;
}): Promise<{
  rawCachePath: string;
  previewPath: string;
  modelUsed: string;
  aiMode: 'gemini' | 'procedural_fallback';
  note?: string;
}> {
  const safeId = safeSegment(params.id, `tileset_${Date.now()}`);
  const paths = getActivePaths();
  const previewDir = path.join(paths.draftPreviewsDir, 'tilesets');
  fs.mkdirSync(previewDir, { recursive: true });
  fs.mkdirSync(paths.rawCacheDir, { recursive: true });

  const model = params.model || 'gemini-3-pro-image';
  let aiMode: 'gemini' | 'procedural_fallback' = 'procedural_fallback';
  let modelUsed = 'procedural-16bit-autotile';
  let note: string | undefined =
    'GEMINI_API_KEY not set — synthesized 256×112 4-bit autotile & 3-frame animated water atlas locally.';

  const atlasRaw = synthesizeAtlasBuffer(
    `${params.name} ${params.prompt}`,
    params.biomePreset,
    params.worldBible.palette,
    params.snapToPalette,
  );

  // If Gemini is configured, optionally generate a reference terrain swatch into raw-cache
  const ai = getAiClient();
  if (ai) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: `${params.worldBible.artStylePrefix} Create a crisp 16-bit SNES top-down tileset reference grid for ${params.name}: ${params.prompt}.`,
      });
      const outImg = interaction.output_image;
      if (outImg?.data) {
        fs.writeFileSync(
          path.join(paths.rawCacheDir, `tileset_${safeId}.png`),
          Buffer.from(outImg.data, 'base64'),
        );
        aiMode = 'gemini';
        modelUsed = model;
        note = undefined;
      }
    } catch {
      // Retain deterministic 4-bit autotile synthesis cleanly on error
    }
  }

  const atlasPng = await sharp(atlasRaw, {
    raw: {
      width: TILESET_ATLAS_WIDTH,
      height: TILESET_ATLAS_HEIGHT,
      channels: 4,
    },
  })
    .png()
    .toBuffer();

  if (aiMode === 'procedural_fallback') {
    fs.writeFileSync(path.join(paths.rawCacheDir, `tileset_${safeId}.png`), atlasPng);
  }
  fs.writeFileSync(path.join(previewDir, `${safeId}.png`), atlasPng);

  return {
    rawCachePath: `/raw-cache/tileset_${safeId}.png`,
    previewPath: `/draft-previews/tilesets/${safeId}.png?v=${Date.now()}`,
    modelUsed,
    aiMode,
    note,
  };
}

export async function importTilesetAtlasPng(params: {
  id: string;
  biomePreset: TilesetBiomePreset;
  pngBase64: string;
}): Promise<{
  rawCachePath: string;
  previewPath: string;
}> {
  const safeId = safeSegment(params.id, `tileset_${Date.now()}`);
  const paths = getActivePaths();
  const previewDir = path.join(paths.draftPreviewsDir, 'tilesets');
  fs.mkdirSync(previewDir, { recursive: true });
  fs.mkdirSync(paths.rawCacheDir, { recursive: true });

  const cleanB64 = params.pngBase64.replace(/^data:image\/[^;]+;base64,/, '');
  const srcBuffer = Buffer.from(cleanB64, 'base64');
  const meta = await sharp(srcBuffer).metadata();

  let atlasBuffer: Buffer;
  if (meta.width === TILESET_ATLAS_WIDTH && meta.height === TILESET_ATLAS_HEIGHT) {
    atlasBuffer = await sharp(srcBuffer).ensureAlpha().png().toBuffer();
  } else {
    atlasBuffer = await sharp(srcBuffer)
      .ensureAlpha()
      .resize(TILESET_ATLAS_WIDTH, TILESET_ATLAS_HEIGHT, {
        kernel: 'nearest',
        fit: 'fill',
      })
      .png()
      .toBuffer();
  }

  fs.writeFileSync(path.join(paths.rawCacheDir, `tileset_${safeId}.png`), srcBuffer);
  fs.writeFileSync(path.join(previewDir, `${safeId}.png`), atlasBuffer);

  return {
    rawCachePath: `/raw-cache/tileset_${safeId}.png`,
    previewPath: `/draft-previews/tilesets/${safeId}.png?v=${Date.now()}`,
  };
}
