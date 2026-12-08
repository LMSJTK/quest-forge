import type { DoorLockType, TriggerRuleCard } from './dungeons';

export const ROOM_COLS = 20;
export const ROOM_ROWS = 15;
export const TILE_SIZE = 16;
export const CANVAS_WIDTH = ROOM_COLS * TILE_SIZE; // 320
export const CANVAS_HEIGHT = ROOM_ROWS * TILE_SIZE; // 240

export type GroundTerrainId =
  | 'grass'
  | 'tall_grass'
  | 'dirt_path'
  | 'water'
  | 'stone_floor'
  | 'wood_floor'
  | 'sand'
  | 'deep_stone';

export type WallTileId =
  | 'none'
  | 'stone_wall'
  | 'tree_wall'
  | 'cliff_wall'
  | 'pit'
  | 'water_blocker'
  | 'ledge_south'
  | 'ledge_east'
  | 'ledge_west'
  | 'door_north'
  | 'door_south'
  | 'door_east'
  | 'door_west';

export type CanopyTileId =
  | 'none'
  | 'treetop'
  | 'archway'
  | 'bridge_overhead'
  | 'roof_overhang';

export type PlacedEntityKind =
  | 'pot'
  | 'bush'
  | 'chest'
  | 'push_block'
  | 'floor_switch'
  | 'sign'
  | 'npc'
  | 'enemy'
  | 'boss'
  | 'pickup'
  | 'door_lock';

export interface PlacedEntity {
  id: string;
  kind: PlacedEntityKind;
  spriteId: string;
  tx: number;
  ty: number;
  name?: string;
  npcId?: string;
  dialogLines?: string[];
  contentsItemId?: string;
  pickupKind?: 'heart' | 'rupee' | 'small_key' | 'big_key' | 'signature_item';
  dropTable?: string[];
  lockType?: DoorLockType;
  direction?: 'north' | 'south' | 'east' | 'west';
  targetRoomId?: string;
  targetTile?: { x: number; y: number };
}

export interface RoomPortal {
  id: string;
  tx: number;
  ty: number;
  direction: 'north' | 'south' | 'east' | 'west' | 'stairs';
  targetRoomId: string;
  targetTx: number;
  targetTy: number;
}

export interface RoomConnections {
  north?: string;
  south?: string;
  east?: string;
  west?: string;
}

export interface RoomData {
  id: string;
  name: string;
  biome: 'overworld' | 'dungeon' | 'village' | 'cave';
  gridX: number;
  gridY: number;
  dungeonId: string | null;
  musicTrackId: string | null;
  tilesetId?: string | null;
  ground: GroundTerrainId[][];
  walls: WallTileId[][];
  entities: PlacedEntity[];
  canopy: CanopyTileId[][];
  portals: RoomPortal[];
  connections: RoomConnections;
  triggers: TriggerRuleCard[];
  updatedAt: string;
}
