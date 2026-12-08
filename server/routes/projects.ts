import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import { unzipSync, zipSync } from 'fflate';
import type { ProjectSummary } from '@shared/types/projects';
import { closeProjectDb, getProjectDb } from '../db/connection';
import { studioDb } from '../db/schema';
import { seedBlankProject, seedIfEmpty } from '../db/seed';
import {
  ensureProjectDirectories,
  getActiveProjectId,
  getProjectPaths,
  listProjectMetas,
  removeProjectMeta,
  safeSegment,
  setActiveProjectId,
  upsertProjectMeta,
} from '../paths';
import { exportGameData } from '../pipeline/exporter';

const router = Router();

function buildRegistryResponse() {
  const activeProjectId = getActiveProjectId();
  const metas = listProjectMetas();
  const projects: ProjectSummary[] = metas.map(meta => {
    try {
      const counts = studioDb.getCountsForProject(meta.id);
      const bible = studioDb.getWorldBible('default', meta.id);
      return {
        ...meta,
        name: bible?.title || meta.name,
        subtitle: bible?.subtitle || meta.subtitle,
        spriteCount: counts.spriteCount,
        roomCount: counts.roomCount,
        dungeonCount: counts.dungeonCount,
      };
    } catch {
      return meta;
    }
  });

  return { activeProjectId, projects };
}

function collectFiles(dir: string, prefix: string, out: Record<string, Uint8Array>): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const key = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectFiles(full, key, out);
    } else if (entry.isFile()) {
      out[key] = new Uint8Array(fs.readFileSync(full));
    }
  }
}

router.get('/', (_req, res) => {
  res.json(buildRegistryResponse());
});

router.post('/', async (req, res) => {
  try {
    const {
      name = 'New Cartridge',
      subtitle = 'Custom 16-Bit Adventure',
      template = 'blank',
    } = req.body as {
      name?: string;
      subtitle?: string;
      template?: 'starter' | 'blank';
    };

    const baseId = safeSegment(name, 'cartridge');
    const uniqueId = `${baseId}_${Date.now().toString(36).slice(-4)}`;
    const now = new Date().toISOString();

    ensureProjectDirectories(uniqueId);
    upsertProjectMeta({
      id: uniqueId,
      name: name.trim() || 'New Cartridge',
      subtitle: subtitle.trim() || 'Custom 16-Bit Adventure',
      createdAt: now,
      updatedAt: now,
    });
    setActiveProjectId(uniqueId);

    if (template === 'starter') {
      await seedIfEmpty(name.trim() || 'New Cartridge', subtitle.trim());
    } else {
      await seedBlankProject(uniqueId, name.trim() || 'New Cartridge', subtitle.trim());
    }

    res.json(buildRegistryResponse());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post('/:id/activate', (req, res) => {
  try {
    const id = safeSegment(req.params.id, '');
    setActiveProjectId(id);
    exportGameData();
    res.json(buildRegistryResponse());
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.post('/:id/duplicate', async (req, res) => {
  try {
    const sourceId = safeSegment(req.params.id, '');
    const metas = listProjectMetas();
    const sourceMeta = metas.find(m => m.id === sourceId);
    if (!sourceMeta) return res.status(404).json({ error: 'Source cartridge not found' });

    const { name } = (req.body || {}) as { name?: string };
    const newName = (name || `${sourceMeta.name} Copy`).trim();
    const destId = `${safeSegment(newName, 'cartridge')}_${Date.now().toString(36).slice(-4)}`;
    const now = new Date().toISOString();

    const srcPaths = getProjectPaths(sourceId);
    const destPaths = ensureProjectDirectories(destId);

    // Safe WAL-consistent SQLite backup copy
    const srcDb = getProjectDb(sourceId);
    await srcDb.backup(destPaths.dbPath);

    for (const [srcDir, destDir] of [
      [srcPaths.rawCacheDir, destPaths.rawCacheDir],
      [srcPaths.draftPreviewsDir, destPaths.draftPreviewsDir],
      [srcPaths.draftAudioDir, destPaths.draftAudioDir],
      [srcPaths.projectGameDataDir, destPaths.projectGameDataDir],
    ]) {
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, destDir, { recursive: true, force: true });
      }
    }

    upsertProjectMeta({
      id: destId,
      name: newName,
      subtitle: sourceMeta.subtitle,
      createdAt: now,
      updatedAt: now,
    });
    setActiveProjectId(destId);

    const bible = studioDb.getWorldBible('default', destId);
    if (bible) {
      studioDb.saveWorldBible({ ...bible, projectId: destId, title: newName }, destId);
    }
    exportGameData();

    res.json(buildRegistryResponse());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const id = safeSegment(req.params.id, '');
    const metas = listProjectMetas();
    if (metas.length <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last remaining cartridge.' });
    }
    if (!metas.some(m => m.id === id)) {
      return res.status(404).json({ error: 'Cartridge not found.' });
    }

    const wasActive = getActiveProjectId() === id;
    closeProjectDb(id);
    const paths = getProjectPaths(id);
    fs.rmSync(paths.projectDir, { recursive: true, force: true });
    removeProjectMeta(id);

    if (wasActive) {
      exportGameData();
    }

    res.json(buildRegistryResponse());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.get('/:id/backup.zip', async (req, res) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qf-backup-'));
  try {
    const id = safeSegment(req.params.id, '');
    const metas = listProjectMetas();
    const meta = metas.find(m => m.id === id);
    if (!meta) return res.status(404).json({ error: 'Cartridge not found.' });

    const paths = getProjectPaths(id);
    const tmpDb = path.join(tmpDir, 'studio.db');
    await getProjectDb(id).backup(tmpDb);

    const files: Record<string, Uint8Array> = {
      'project-meta.json': Buffer.from(JSON.stringify(meta, null, 2), 'utf8'),
      'studio.db': new Uint8Array(fs.readFileSync(tmpDb)),
    };
    collectFiles(paths.rawCacheDir, 'raw-cache', files);
    collectFiles(paths.draftPreviewsDir, 'draft-previews', files);
    collectFiles(paths.draftAudioDir, 'draft-audio', files);

    const zipped = zipSync(files, { level: 6 });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${id}.questforge.zip"`);
    res.send(Buffer.from(zipped));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

router.post('/import', (req, res) => {
  try {
    const { zipBase64, name, fileName } = req.body as {
      zipBase64?: string;
      name?: string;
      fileName?: string;
    };
    if (!zipBase64) {
      return res.status(400).json({ error: 'zipBase64 is required' });
    }

    const cleanB64 = zipBase64.replace(/^data:[^;]+;base64,/, '');
    const archive = unzipSync(new Uint8Array(Buffer.from(cleanB64, 'base64')));
    if (!archive['studio.db']) {
      return res.status(400).json({ error: 'Invalid .questforge.zip backup (missing studio.db).' });
    }

    let metaName = name?.trim() || '';
    let metaSubtitle = 'Imported Quest Forge Cartridge';
    if (archive['project-meta.json']) {
      try {
        const parsedMeta = JSON.parse(Buffer.from(archive['project-meta.json']).toString('utf8'));
        if (!metaName && parsedMeta.name) metaName = `${parsedMeta.name} (Imported)`;
        if (parsedMeta.subtitle) metaSubtitle = parsedMeta.subtitle;
      } catch {
        // ignore optional metadata parse error
      }
    }
    if (!metaName) {
      metaName = fileName ? fileName.replace(/\.(questforge\.)?zip$/i, '') : 'Imported Cartridge';
    }

    const destId = `${safeSegment(metaName, 'imported')}_${Date.now().toString(36).slice(-4)}`;
    const destPaths = ensureProjectDirectories(destId);

    for (const [entryPath, bytes] of Object.entries(archive)) {
      const normalized = path.posix.normalize(entryPath).replace(/^\/+/, '');
      if (!normalized || normalized.startsWith('..') || normalized.includes('../')) {
        return res.status(400).json({ error: `Unsafe path inside archive: ${entryPath}` });
      }
      if (normalized.endsWith('/')) continue;

      let targetFile: string | null = null;
      if (normalized === 'studio.db') {
        targetFile = destPaths.dbPath;
      } else if (normalized.startsWith('raw-cache/')) {
        targetFile = path.join(destPaths.rawCacheDir, normalized.slice('raw-cache/'.length));
      } else if (normalized.startsWith('draft-previews/')) {
        targetFile = path.join(destPaths.draftPreviewsDir, normalized.slice('draft-previews/'.length));
      } else if (normalized.startsWith('draft-audio/')) {
        targetFile = path.join(destPaths.draftAudioDir, normalized.slice('draft-audio/'.length));
      }
      if (targetFile) {
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(targetFile, bytes);
      }
    }

    const now = new Date().toISOString();
    upsertProjectMeta({
      id: destId,
      name: metaName,
      subtitle: metaSubtitle,
      createdAt: now,
      updatedAt: now,
    });
    setActiveProjectId(destId);

    const bible = studioDb.getWorldBible('default', destId);
    if (bible) {
      studioDb.saveWorldBible({ ...bible, projectId: destId, title: metaName }, destId);
    }
    exportGameData();

    res.json(buildRegistryResponse());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
