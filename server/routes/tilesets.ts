import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import {
  TILESET_ATLAS_HEIGHT,
  TILESET_ATLAS_WIDTH,
  type TilesetAssetRecord,
  type TilesetBiomePreset,
} from '@shared/types/tilesets';
import { studioDb } from '../db/schema';
import { getActivePaths, safeSegment } from '../paths';
import { generateTilesetAtlas, importTilesetAtlasPng } from '../pipeline/autotilePacker';

const router = Router();

router.get('/', (_req, res) => {
  res.json(studioDb.listTilesets());
});

router.post('/generate', async (req, res) => {
  try {
    const {
      id,
      name = 'Custom 16-Bit Tileset',
      prompt = 'Crystal cave ice tileset with shimmering blue water and snowy brick borders',
      biomePreset = 'ice',
      model = 'gemini-3-pro-image',
      snapToPalette = false,
    } = req.body as {
      id?: string;
      name?: string;
      prompt?: string;
      biomePreset?: TilesetBiomePreset;
      model?: 'gemini-3-pro-image' | 'gemini-nano-banana-2.1';
      snapToPalette?: boolean;
    };

    const bible = studioDb.getWorldBible();
    if (!bible) return res.status(500).json({ error: 'World Bible not initialized' });

    const cleanId = safeSegment(id || name || `tileset_${Date.now()}`, `tileset_${Date.now()}`);
    const packed = await generateTilesetAtlas({
      id: cleanId,
      name: name.trim() || 'Custom Tileset',
      prompt: prompt.trim() || name.trim(),
      biomePreset,
      model,
      snapToPalette,
      worldBible: bible,
    });

    const record: TilesetAssetRecord = {
      id: cleanId,
      name: name.trim() || cleanId.replace(/_/g, ' '),
      prompt: prompt.trim() || name.trim(),
      biomePreset,
      model: packed.modelUsed,
      rawCachePath: packed.rawCachePath,
      previewPath: packed.previewPath,
      exportedPath: null,
      tileSize: 16,
      atlasWidth: TILESET_ATLAS_WIDTH,
      atlasHeight: TILESET_ATLAS_HEIGHT,
      animatedWaterFrames: 3,
      snapToPalette,
      state: 'approved',
      updatedAt: new Date().toISOString(),
    };

    const saved = studioDb.saveTileset(record);
    res.json({ tileset: saved, aiMode: packed.aiMode, note: packed.note });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post('/import', async (req, res) => {
  try {
    const {
      name = 'Imported Tileset Sheet',
      biomePreset = 'overworld',
      pngBase64,
    } = req.body as {
      name?: string;
      biomePreset?: TilesetBiomePreset;
      pngBase64?: string;
    };

    if (!pngBase64) {
      return res.status(400).json({ error: 'pngBase64 is required' });
    }

    const cleanId = safeSegment(name || `tileset_${Date.now()}`, `tileset_${Date.now()}`);
    const packed = await importTilesetAtlasPng({
      id: cleanId,
      biomePreset,
      pngBase64,
    });

    const record: TilesetAssetRecord = {
      id: cleanId,
      name: name.trim() || 'Imported Tileset',
      prompt: 'Imported custom tileset sheet',
      biomePreset,
      model: 'custom-import',
      rawCachePath: packed.rawCachePath,
      previewPath: packed.previewPath,
      exportedPath: null,
      tileSize: 16,
      atlasWidth: TILESET_ATLAS_WIDTH,
      atlasHeight: TILESET_ATLAS_HEIGHT,
      animatedWaterFrames: 3,
      snapToPalette: false,
      state: 'approved',
      updatedAt: new Date().toISOString(),
    };

    const saved = studioDb.saveTileset(record);
    res.json({ tileset: saved });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.put('/:id', (req, res) => {
  const existing = studioDb.getTileset(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Tileset not found' });

  const merged: TilesetAssetRecord = {
    ...existing,
    ...req.body,
    id: existing.id,
    updatedAt: new Date().toISOString(),
  };
  res.json(studioDb.saveTileset(merged));
});

router.delete('/:id', (req, res) => {
  const id = req.params.id;
  const existing = studioDb.getTileset(id);
  studioDb.deleteTileset(id);

  // Detach from any rooms referencing this tileset
  for (const room of studioDb.listRooms()) {
    if (room.tilesetId === id) {
      studioDb.saveRoom({ ...room, tilesetId: null });
    }
  }

  if (existing) {
    const file = path.join(getActivePaths().draftPreviewsDir, 'tilesets', `${safeSegment(id, id)}.png`);
    if (fs.existsSync(file)) fs.rmSync(file, { force: true });
  }

  res.json({ ok: true });
});

export default router;
