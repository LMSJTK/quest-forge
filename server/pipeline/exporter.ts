import fs from 'node:fs';
import path from 'node:path';
import type { GameRuntimeManifest } from '@shared/types/manifest';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import { validateDungeonReachability } from '@shared/validators/dungeonReachability';
import { studioDb } from '../db/schema';
import {
  PUBLIC_GAME_DATA_DIR,
  getActivePaths,
  safeSegment,
  type ProjectPaths,
} from '../paths';

export interface ExportAuditReport {
  ok: boolean;
  exportedSprites: number;
  exportedTilesets: number;
  exportedRooms: number;
  exportedDungeons: number;
  exportedMusic: number;
  exportedSfx: number;
  warnings: string[];
  errors: string[];
  manifestPath: string;
}

function resolveDraftPreviewFile(previewPath: string, paths: ProjectPaths): string | null {
  const clean = previewPath.split('?')[0];
  if (clean.startsWith('/draft-previews/')) {
    const rel = clean.replace('/draft-previews/', '');
    const candidate = path.join(paths.draftPreviewsDir, rel);
    return fs.existsSync(candidate) ? candidate : null;
  }
  if (clean.startsWith('/game-data/')) {
    const rel = clean.replace('/game-data/', '');
    const candidate = path.join(paths.projectGameDataDir, rel);
    return fs.existsSync(candidate) ? candidate : null;
  }
  return null;
}

function resolveDraftAudioFile(audioUrl: string, paths: ProjectPaths): string | null {
  const clean = audioUrl.split('?')[0];
  if (clean.startsWith('/draft-audio/')) {
    const rel = clean.replace('/draft-audio/', '');
    const candidate = path.join(paths.draftAudioDir, rel);
    return fs.existsSync(candidate) ? candidate : null;
  }
  if (clean.startsWith('/game-data/')) {
    const rel = clean.replace('/game-data/', '');
    const candidate = path.join(paths.projectGameDataDir, rel);
    return fs.existsSync(candidate) ? candidate : null;
  }
  return null;
}

function emptyDirectoryContents(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of fs.readdirSync(dir)) {
    fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
}

export function mirrorProjectGameDataToPublic(projectGameDataDir = getActivePaths().projectGameDataDir): void {
  emptyDirectoryContents(PUBLIC_GAME_DATA_DIR);
  if (fs.existsSync(projectGameDataDir)) {
    for (const entry of fs.readdirSync(projectGameDataDir)) {
      fs.cpSync(
        path.join(projectGameDataDir, entry),
        path.join(PUBLIC_GAME_DATA_DIR, entry),
        { recursive: true, force: true },
      );
    }
  }
}

export function exportGameData(): ExportAuditReport {
  const paths = getActivePaths();
  const worldBible = studioDb.getWorldBible();
  if (!worldBible) {
    throw new Error('World Bible is missing; cannot export.');
  }

  const allSprites = studioDb.listSprites();
  const approvedSprites = allSprites.filter(s => s.state === 'approved');
  const spriteIndex = new Map(approvedSprites.map(s => [s.id, s]));

  const allTilesets = studioDb.listTilesets();
  const approvedTilesets = allTilesets.filter(t => t.state === 'approved');
  const tilesetIndex = new Map(approvedTilesets.map(t => [t.id, t]));

  const rooms = studioDb.listRooms();
  const roomIndex = new Map(rooms.map(r => [r.id, r]));

  const dungeons = studioDb.listDungeons();
  const musicTracks = studioDb.listMusic();
  const musicIndex = new Map(musicTracks.map(m => [m.id, m]));

  const sfxPatches = studioDb.listSfx();

  const warnings: string[] = [];
  const errors: string[] = [];

  for (const room of rooms) {
    if (room.musicTrackId && !musicIndex.has(room.musicTrackId)) {
      warnings.push(`Room "${room.name}" references missing music track "${room.musicTrackId}".`);
    }
    if (room.tilesetId && !tilesetIndex.has(room.tilesetId)) {
      warnings.push(`Room "${room.name}" references missing or draft tileset "${room.tilesetId}".`);
    }
    for (const entity of room.entities) {
      if (entity.spriteId && !spriteIndex.has(entity.spriteId)) {
        const draftExists = allSprites.find(s => s.id === entity.spriteId);
        if (draftExists) {
          warnings.push(
            `Room "${room.name}" uses sprite "${draftExists.name}" (${entity.spriteId}) which is still a Draft — approve it in Sprite Designer to include it in static builds.`,
          );
        } else {
          errors.push(`Room "${room.name}" places missing sprite ID "${entity.spriteId}".`);
        }
      }
    }
    for (const portal of room.portals) {
      if (!roomIndex.has(portal.targetRoomId)) {
        warnings.push(`Room "${room.name}" portal points to unknown room "${portal.targetRoomId}".`);
      }
    }
  }

  for (const dungeon of dungeons) {
    const res = validateDungeonReachability(dungeon);
    if (!res.valid) {
      for (const issue of res.issues) {
        warnings.push(`[Dungeon: ${dungeon.name}] ${issue.message}`);
      }
    }
  }

  // Rebuild active project game-data directory cleanly
  const targetDir = paths.projectGameDataDir;
  emptyDirectoryContents(targetDir);

  // Copy approved sprites
  const exportedSpritesRecord: Record<string, SpriteAssetRecord> = {};
  for (const sprite of approvedSprites) {
    const safeCat = safeSegment(sprite.category, 'prop');
    const safeId = safeSegment(sprite.id, 'sprite');
    const destDir = path.join(targetDir, 'sprites', safeCat);
    fs.mkdirSync(destDir, { recursive: true });
    const destFile = path.join(destDir, `${safeId}.png`);
    const srcFile = resolveDraftPreviewFile(sprite.previewPath, paths);
    if (srcFile) {
      fs.copyFileSync(srcFile, destFile);
    } else {
      warnings.push(`Sprite "${sprite.id}" preview file not found on disk.`);
    }

    const exportedPath = `/game-data/sprites/${safeCat}/${safeId}.png`;
    const updatedSprite: SpriteAssetRecord = { ...sprite, exportedPath };
    exportedSpritesRecord[sprite.id] = updatedSprite;
    studioDb.saveSprite(updatedSprite);
  }

  // Copy approved tilesets
  const exportedTilesetsRecord: Record<string, TilesetAssetRecord> = {};
  const tilesetsDestDir = path.join(targetDir, 'tilesets');
  fs.mkdirSync(tilesetsDestDir, { recursive: true });
  for (const ts of approvedTilesets) {
    const safeId = safeSegment(ts.id, 'tileset');
    const destFile = path.join(tilesetsDestDir, `${safeId}.png`);
    const srcFile = resolveDraftPreviewFile(ts.previewPath, paths);
    if (srcFile) {
      fs.copyFileSync(srcFile, destFile);
    } else {
      warnings.push(`Tileset "${ts.id}" preview atlas not found on disk.`);
    }

    const exportedPath = `/game-data/tilesets/${safeId}.png`;
    const updatedTs: TilesetAssetRecord = { ...ts, exportedPath };
    exportedTilesetsRecord[ts.id] = updatedTs;
    studioDb.saveTileset(updatedTs);
  }

  // Write individual room JSON files
  const roomsDir = path.join(targetDir, 'maps');
  fs.mkdirSync(roomsDir, { recursive: true });
  const exportedRoomsRecord: Record<string, typeof rooms[number]> = {};
  for (const room of rooms) {
    exportedRoomsRecord[room.id] = room;
    fs.writeFileSync(
      path.join(roomsDir, `${safeSegment(room.id, 'room')}.json`),
      JSON.stringify(room, null, 2),
    );
  }

  // Write individual dungeon JSON files
  const dungeonsDir = path.join(targetDir, 'dungeons');
  fs.mkdirSync(dungeonsDir, { recursive: true });
  const exportedDungeonsRecord: Record<string, typeof dungeons[number]> = {};
  for (const dungeon of dungeons) {
    exportedDungeonsRecord[dungeon.id] = dungeon;
    fs.writeFileSync(
      path.join(dungeonsDir, `${safeSegment(dungeon.id, 'dungeon')}.json`),
      JSON.stringify(dungeon, null, 2),
    );
  }

  // Copy music tracks
  const musicDestDir = path.join(targetDir, 'audio', 'music');
  fs.mkdirSync(musicDestDir, { recursive: true });
  const exportedMusic: typeof musicTracks = [];
  for (const track of musicTracks) {
    const ext = track.audioUrl.toLowerCase().endsWith('.mp3') ? '.mp3' : '.wav';
    const fileName = `${safeSegment(track.id, 'track')}${ext}`;
    const destFile = path.join(musicDestDir, fileName);
    const srcFile = resolveDraftAudioFile(track.audioUrl, paths);
    if (srcFile && srcFile !== destFile) {
      fs.copyFileSync(srcFile, destFile);
    }
    exportedMusic.push({
      ...track,
      audioUrl: `/game-data/audio/music/${fileName}`,
    });
  }

  fs.writeFileSync(
    path.join(targetDir, 'audio', 'playlist.json'),
    JSON.stringify(exportedMusic, null, 2),
  );

  // Write sfx-bank.json
  const exportedSfxRecord: Record<string, typeof sfxPatches[number]> = {};
  for (const patch of sfxPatches) {
    exportedSfxRecord[patch.id] = patch;
  }
  fs.writeFileSync(
    path.join(targetDir, 'audio', 'sfx-bank.json'),
    JSON.stringify(exportedSfxRecord, null, 2),
  );

  // Write world-bible.json
  fs.writeFileSync(
    path.join(targetDir, 'world-bible.json'),
    JSON.stringify(worldBible, null, 2),
  );

  // Write atomic manifest.json
  const manifest: GameRuntimeManifest = {
    version: 1,
    exportedAt: new Date().toISOString(),
    worldBible,
    sprites: exportedSpritesRecord,
    tilesets: exportedTilesetsRecord,
    rooms: exportedRoomsRecord,
    dungeons: exportedDungeonsRecord,
    music: exportedMusic,
    sfx: exportedSfxRecord,
  };

  const manifestPath = path.join(targetDir, 'manifest.json');
  const tmpManifestPath = path.join(targetDir, 'manifest.json.tmp');
  fs.writeFileSync(tmpManifestPath, JSON.stringify(manifest, null, 2));
  fs.renameSync(tmpManifestPath, manifestPath);

  mirrorProjectGameDataToPublic(targetDir);

  return {
    ok: errors.length === 0,
    exportedSprites: Object.keys(exportedSpritesRecord).length,
    exportedTilesets: Object.keys(exportedTilesetsRecord).length,
    exportedRooms: Object.keys(exportedRoomsRecord).length,
    exportedDungeons: Object.keys(exportedDungeonsRecord).length,
    exportedMusic: exportedMusic.length,
    exportedSfx: Object.keys(exportedSfxRecord).length,
    warnings,
    errors,
    manifestPath,
  };
}
