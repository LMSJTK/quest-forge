import type Database from 'better-sqlite3';
import type { WorldBible } from '@shared/types/worldBible';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import type { RoomData } from '@shared/types/maps';
import type { DungeonGraph } from '@shared/types/dungeons';
import type { MusicTrackRecord, SfxPatchRecord } from '@shared/types/audio';
import type { AssistantChatMessage } from '@shared/types/assistant';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import { getActiveProjectId } from '../paths';
import { getProjectDb, onProjectDbClosed } from './connection';

interface PreparedBundle {
  stmtGetWorldBible: Database.Statement;
  stmtUpsertWorldBible: Database.Statement;
  stmtListSprites: Database.Statement;
  stmtGetSprite: Database.Statement;
  stmtUpsertSprite: Database.Statement;
  stmtDeleteSprite: Database.Statement;
  stmtListTilesets: Database.Statement;
  stmtGetTileset: Database.Statement;
  stmtUpsertTileset: Database.Statement;
  stmtDeleteTileset: Database.Statement;
  stmtListRooms: Database.Statement;
  stmtGetRoom: Database.Statement;
  stmtUpsertRoom: Database.Statement;
  stmtDeleteRoom: Database.Statement;
  stmtListDungeons: Database.Statement;
  stmtGetDungeon: Database.Statement;
  stmtUpsertDungeon: Database.Statement;
  stmtListMusic: Database.Statement;
  stmtGetMusic: Database.Statement;
  stmtUpsertMusic: Database.Statement;
  stmtDeleteMusic: Database.Statement;
  stmtListSfx: Database.Statement;
  stmtGetSfx: Database.Statement;
  stmtUpsertSfx: Database.Statement;
  stmtListChats: Database.Statement;
  stmtInsertChat: Database.Statement;
  stmtClearChats: Database.Statement;
  stmtCounts: Database.Statement;
}

const bundles = new Map<string, PreparedBundle>();

onProjectDbClosed(projectId => {
  bundles.delete(projectId);
});

function getBundle(projectId = getActiveProjectId()): PreparedBundle {
  const cached = bundles.get(projectId);
  const db = getProjectDb(projectId);
  if (cached) return cached;

  const bundle: PreparedBundle = {
    stmtGetWorldBible: db.prepare('SELECT json FROM world_bible WHERE id = ?'),
    stmtUpsertWorldBible: db.prepare(`
      INSERT INTO world_bible (id, json, updated_at)
      VALUES (@id, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at
    `),

    stmtListSprites: db.prepare('SELECT json FROM sprites ORDER BY category, name'),
    stmtGetSprite: db.prepare('SELECT json FROM sprites WHERE id = ?'),
    stmtUpsertSprite: db.prepare(`
      INSERT INTO sprites (id, name, category, state, json, updated_at)
      VALUES (@id, @name, @category, @state, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        category = excluded.category,
        state = excluded.state,
        json = excluded.json,
        updated_at = excluded.updated_at
    `),
    stmtDeleteSprite: db.prepare('DELETE FROM sprites WHERE id = ?'),

    stmtListTilesets: db.prepare('SELECT json FROM tilesets ORDER BY name'),
    stmtGetTileset: db.prepare('SELECT json FROM tilesets WHERE id = ?'),
    stmtUpsertTileset: db.prepare(`
      INSERT INTO tilesets (id, name, state, json, updated_at)
      VALUES (@id, @name, @state, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        state = excluded.state,
        json = excluded.json,
        updated_at = excluded.updated_at
    `),
    stmtDeleteTileset: db.prepare('DELETE FROM tilesets WHERE id = ?'),

    stmtListRooms: db.prepare('SELECT json FROM rooms ORDER BY id'),
    stmtGetRoom: db.prepare('SELECT json FROM rooms WHERE id = ?'),
    stmtUpsertRoom: db.prepare(`
      INSERT INTO rooms (id, name, biome, dungeon_id, json, updated_at)
      VALUES (@id, @name, @biome, @dungeon_id, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        biome = excluded.biome,
        dungeon_id = excluded.dungeon_id,
        json = excluded.json,
        updated_at = excluded.updated_at
    `),
    stmtDeleteRoom: db.prepare('DELETE FROM rooms WHERE id = ?'),

    stmtListDungeons: db.prepare('SELECT json FROM dungeons ORDER BY id'),
    stmtGetDungeon: db.prepare('SELECT json FROM dungeons WHERE id = ?'),
    stmtUpsertDungeon: db.prepare(`
      INSERT INTO dungeons (id, name, json, updated_at)
      VALUES (@id, @name, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        json = excluded.json,
        updated_at = excluded.updated_at
    `),

    stmtListMusic: db.prepare('SELECT json FROM music_tracks ORDER BY updated_at DESC'),
    stmtGetMusic: db.prepare('SELECT json FROM music_tracks WHERE id = ?'),
    stmtUpsertMusic: db.prepare(`
      INSERT INTO music_tracks (id, name, json, updated_at)
      VALUES (@id, @name, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        json = excluded.json,
        updated_at = excluded.updated_at
    `),
    stmtDeleteMusic: db.prepare('DELETE FROM music_tracks WHERE id = ?'),

    stmtListSfx: db.prepare('SELECT json FROM sfx_patches ORDER BY name'),
    stmtGetSfx: db.prepare('SELECT json FROM sfx_patches WHERE id = ?'),
    stmtUpsertSfx: db.prepare(`
      INSERT INTO sfx_patches (id, name, json, updated_at)
      VALUES (@id, @name, @json, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        json = excluded.json,
        updated_at = excluded.updated_at
    `),

    stmtListChats: db.prepare('SELECT json FROM assistant_chats ORDER BY created_at ASC'),
    stmtInsertChat: db.prepare(`
      INSERT OR REPLACE INTO assistant_chats (id, role, json, created_at)
      VALUES (@id, @role, @json, @created_at)
    `),
    stmtClearChats: db.prepare('DELETE FROM assistant_chats'),

    stmtCounts: db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM sprites) AS spriteCount,
        (SELECT COUNT(*) FROM rooms) AS roomCount,
        (SELECT COUNT(*) FROM dungeons) AS dungeonCount
    `),
  };

  bundles.set(projectId, bundle);
  return bundle;
}

export const studioDb = {
  getCountsForProject(projectId: string): { spriteCount: number; roomCount: number; dungeonCount: number } {
    const b = getBundle(projectId);
    return b.stmtCounts.get() as { spriteCount: number; roomCount: number; dungeonCount: number };
  },

  getWorldBible(id = 'default', projectId = getActiveProjectId()): WorldBible | null {
    const row = getBundle(projectId).stmtGetWorldBible.get(id) as { json: string } | undefined;
    if (!row) return null;
    const parsed = JSON.parse(row.json) as WorldBible;
    return { ...parsed, projectId: parsed.projectId || projectId };
  },

  saveWorldBible(bible: WorldBible, projectId = getActiveProjectId()): WorldBible {
    const now = new Date().toISOString();
    const updated: WorldBible = {
      ...bible,
      id: bible.id || 'default',
      projectId: bible.projectId || projectId,
      updatedAt: now,
    };
    getBundle(projectId).stmtUpsertWorldBible.run({
      id: updated.id,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },

  listSprites(): SpriteAssetRecord[] {
    return (getBundle().stmtListSprites.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  getSprite(id: string): SpriteAssetRecord | null {
    const row = getBundle().stmtGetSprite.get(id) as { json: string } | undefined;
    return row ? (JSON.parse(row.json) as SpriteAssetRecord) : null;
  },
  saveSprite(sprite: SpriteAssetRecord): SpriteAssetRecord {
    const now = new Date().toISOString();
    const updated: SpriteAssetRecord = { ...sprite, updatedAt: now };
    getBundle().stmtUpsertSprite.run({
      id: updated.id,
      name: updated.name,
      category: updated.category,
      state: updated.state,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },
  deleteSprite(id: string): void {
    getBundle().stmtDeleteSprite.run(id);
  },

  listTilesets(): TilesetAssetRecord[] {
    return (getBundle().stmtListTilesets.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  getTileset(id: string): TilesetAssetRecord | null {
    const row = getBundle().stmtGetTileset.get(id) as { json: string } | undefined;
    return row ? (JSON.parse(row.json) as TilesetAssetRecord) : null;
  },
  saveTileset(tileset: TilesetAssetRecord): TilesetAssetRecord {
    const now = new Date().toISOString();
    const updated: TilesetAssetRecord = { ...tileset, updatedAt: now };
    getBundle().stmtUpsertTileset.run({
      id: updated.id,
      name: updated.name,
      state: updated.state,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },
  deleteTileset(id: string): void {
    getBundle().stmtDeleteTileset.run(id);
  },

  listRooms(): RoomData[] {
    return (getBundle().stmtListRooms.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  getRoom(id: string): RoomData | null {
    const row = getBundle().stmtGetRoom.get(id) as { json: string } | undefined;
    return row ? (JSON.parse(row.json) as RoomData) : null;
  },
  saveRoom(room: RoomData): RoomData {
    const now = new Date().toISOString();
    const updated: RoomData = { ...room, updatedAt: now };
    getBundle().stmtUpsertRoom.run({
      id: updated.id,
      name: updated.name,
      biome: updated.biome,
      dungeon_id: updated.dungeonId,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },
  deleteRoom(id: string): void {
    getBundle().stmtDeleteRoom.run(id);
  },

  listDungeons(): DungeonGraph[] {
    return (getBundle().stmtListDungeons.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  getDungeon(id: string): DungeonGraph | null {
    const row = getBundle().stmtGetDungeon.get(id) as { json: string } | undefined;
    return row ? (JSON.parse(row.json) as DungeonGraph) : null;
  },
  saveDungeon(dungeon: DungeonGraph): DungeonGraph {
    const now = new Date().toISOString();
    const updated: DungeonGraph = { ...dungeon, updatedAt: now };
    getBundle().stmtUpsertDungeon.run({
      id: updated.id,
      name: updated.name,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },

  listMusic(): MusicTrackRecord[] {
    return (getBundle().stmtListMusic.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  getMusic(id: string): MusicTrackRecord | null {
    const row = getBundle().stmtGetMusic.get(id) as { json: string } | undefined;
    return row ? (JSON.parse(row.json) as MusicTrackRecord) : null;
  },
  saveMusic(track: MusicTrackRecord): MusicTrackRecord {
    const now = new Date().toISOString();
    const updated: MusicTrackRecord = { ...track, updatedAt: now };
    getBundle().stmtUpsertMusic.run({
      id: updated.id,
      name: updated.name,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },
  deleteMusic(id: string): void {
    getBundle().stmtDeleteMusic.run(id);
  },

  listSfx(): SfxPatchRecord[] {
    return (getBundle().stmtListSfx.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  getSfx(id: string): SfxPatchRecord | null {
    const row = getBundle().stmtGetSfx.get(id) as { json: string } | undefined;
    return row ? (JSON.parse(row.json) as SfxPatchRecord) : null;
  },
  saveSfx(patch: SfxPatchRecord): SfxPatchRecord {
    const now = new Date().toISOString();
    const updated: SfxPatchRecord = { ...patch, updatedAt: now };
    getBundle().stmtUpsertSfx.run({
      id: updated.id,
      name: updated.name,
      json: JSON.stringify(updated),
      updated_at: now,
    });
    return updated;
  },

  listChats(): AssistantChatMessage[] {
    return (getBundle().stmtListChats.all() as { json: string }[]).map(r => JSON.parse(r.json));
  },
  addChat(msg: AssistantChatMessage): AssistantChatMessage {
    getBundle().stmtInsertChat.run({
      id: msg.id,
      role: msg.role,
      json: JSON.stringify(msg),
      created_at: msg.createdAt,
    });
    return msg;
  },
  clearChats(): void {
    getBundle().stmtClearChats.run();
  },
};
