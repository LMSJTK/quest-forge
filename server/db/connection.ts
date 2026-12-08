import Database from 'better-sqlite3';
import { ensureProjectDirectories, getActiveProjectId } from '../paths';

const connections = new Map<string, Database.Database>();

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS world_bible (
    id TEXT PRIMARY KEY,
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sprites (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'draft',
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    biome TEXT NOT NULL,
    dungeon_id TEXT,
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS dungeons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS music_tracks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sfx_patches (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS assistant_chats (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tilesets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'approved',
    json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

const closeHooks: Array<(projectId: string) => void> = [];

export function onProjectDbClosed(cb: (projectId: string) => void): void {
  closeHooks.push(cb);
}

export function getProjectDb(projectId = getActiveProjectId()): Database.Database {
  const existing = connections.get(projectId);
  if (existing && existing.open) {
    return existing;
  }
  const paths = ensureProjectDirectories(projectId);
  const db = new Database(paths.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);
  connections.set(projectId, db);
  return db;
}

export function closeProjectDb(projectId: string): void {
  const existing = connections.get(projectId);
  if (existing && existing.open) {
    existing.close();
  }
  connections.delete(projectId);
  for (const hook of closeHooks) {
    hook(projectId);
  }
}
