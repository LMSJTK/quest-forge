import { Router } from 'express';
import type { WorldBible } from '@shared/types/worldBible';
import { studioDb } from '../db/schema';
import { getActiveProjectId, listProjectMetas, upsertProjectMeta } from '../paths';

const router = Router();

router.get('/', (_req, res) => {
  const bible = studioDb.getWorldBible();
  if (!bible) return res.status(404).json({ error: 'World Bible not initialized' });
  res.json(bible);
});

router.put('/', (req, res) => {
  const existing = studioDb.getWorldBible();
  if (!existing) return res.status(404).json({ error: 'World Bible not initialized' });
  const activeId = getActiveProjectId();
  const updated: WorldBible = {
    ...existing,
    ...req.body,
    id: 'default',
    projectId: existing.projectId || activeId,
    updatedAt: new Date().toISOString(),
  };
  const saved = studioDb.saveWorldBible(updated);
  const currentMeta = listProjectMetas().find(p => p.id === activeId);
  upsertProjectMeta({
    id: activeId,
    name: saved.title,
    subtitle: saved.subtitle,
    createdAt: currentMeta?.createdAt || saved.updatedAt,
    updatedAt: saved.updatedAt,
  });
  res.json(saved);
});

export default router;
