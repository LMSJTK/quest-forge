export const TILESET_TILE_SIZE = 16;
export const TILESET_ATLAS_COLS = 16;
export const TILESET_ATLAS_ROWS = 7;
export const TILESET_ATLAS_WIDTH = 256;
export const TILESET_ATLAS_HEIGHT = 112;

export const ATLAS_ROW_PATH_AUTOTILE = 0; // 16 cols (4-bit cardinal mask 0..15) for dirt_path
export const ATLAS_ROW_WATER_F0 = 1; // 16 cols (mask 0..15) water animation frame 0
export const ATLAS_ROW_WATER_F1 = 2; // 16 cols (mask 0..15) water animation frame 1
export const ATLAS_ROW_WATER_F2 = 3; // 16 cols (mask 0..15) water animation frame 2
export const ATLAS_ROW_WALL_AUTOTILE = 4; // 16 cols (mask 0..15) for stone_wall
export const ATLAS_ROW_SINGLES = 5; // 0=grass,1=grass_alt,2=tall_grass,3=stone_floor,4=deep_stone,5=wood_floor,6=sand,7=tree_wall,8=cliff_wall,9=pit,10=ledge_s,11=ledge_e,12=ledge_w,13=door_frame
export const ATLAS_ROW_CANOPY = 6; // 0=treetop,1=archway,2=bridge_overhead,3=roof_overhang,4=torch_f0,5=torch_f1,6=torch_f2

export type TilesetBiomePreset =
  | 'overworld'
  | 'dungeon'
  | 'ice'
  | 'lava'
  | 'desert'
  | 'village';

export interface TilesetAssetRecord {
  id: string;
  name: string;
  prompt: string;
  biomePreset: TilesetBiomePreset;
  model: string;
  rawCachePath: string | null;
  previewPath: string;
  exportedPath: string | null;
  tileSize: 16;
  atlasWidth: number;
  atlasHeight: number;
  animatedWaterFrames: 3;
  snapToPalette: boolean;
  state: 'draft' | 'approved';
  updatedAt: string;
}

/**
 * Computes a 4-bit cardinal neighbor mask (N=1, E=2, S=4, W=8) for autotiling.
 * Out-of-bounds edges count as connected so paths, rivers, and walls join smoothly across screen seams.
 */
export function computeCardinalBitmask<T>(
  grid: T[][],
  x: number,
  y: number,
  matchValue: T,
): number {
  const rows = grid.length;
  const cols = grid[0]?.length || 20;
  const n = y <= 0 || grid[y - 1]?.[x] === matchValue ? 1 : 0;
  const e = x >= cols - 1 || grid[y]?.[x + 1] === matchValue ? 2 : 0;
  const s = y >= rows - 1 || grid[y + 1]?.[x] === matchValue ? 4 : 0;
  const w = x <= 0 || grid[y]?.[x - 1] === matchValue ? 8 : 0;
  return n | e | s | w;
}
