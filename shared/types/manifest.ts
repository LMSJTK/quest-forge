import type { WorldBible } from './worldBible';
import type { SpriteAssetRecord } from './sprites';
import type { RoomData } from './maps';
import type { DungeonGraph } from './dungeons';
import type { SfxPatchRecord, MusicTrackRecord } from './audio';
import type { TilesetAssetRecord } from './tilesets';

export interface GameRuntimeManifest {
  version: number;
  exportedAt: string;
  worldBible: WorldBible;
  sprites: Record<string, SpriteAssetRecord>;
  tilesets?: Record<string, TilesetAssetRecord>;
  rooms: Record<string, RoomData>;
  dungeons: Record<string, DungeonGraph>;
  music: MusicTrackRecord[];
  sfx: Record<string, SfxPatchRecord>;
}
