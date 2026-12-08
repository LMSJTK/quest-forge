import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import {
  PUBLIC_GAME_DATA_DIR,
  ROOT_DIR,
  ensureProjectsInitialized,
  getActivePaths,
} from './paths';
import { seedIfEmpty, ensureMilestone2Assets } from './db/seed';
import { hasGeminiKey } from './ai/client';
import projectsRouter from './routes/projects';
import spritesRouter from './routes/sprites';
import tilesetsRouter from './routes/tilesets';
import mapsRouter from './routes/maps';
import dungeonsRouter from './routes/dungeons';
import audioRouter from './routes/audio';
import worldBibleRouter from './routes/worldBible';
import assistantRouter from './routes/assistant';
import exportRouter from './routes/export';

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const app = express();
const PORT = Number(process.env.PORT || 3001);
const REMBG_URL = process.env.REMBG_URL || 'http://localhost:5001';

app.use(express.json({ limit: '50mb' }));

ensureProjectsInitialized();

const dynamicStatic = (resolveDir: () => string): express.RequestHandler => {
  return (req, res, next) => express.static(resolveDir())(req, res, next);
};

// Dynamic static serving routed to whichever cartridge is currently active
app.use('/raw-cache', dynamicStatic(() => getActivePaths().rawCacheDir));
app.use('/api/raw-cache', dynamicStatic(() => getActivePaths().rawCacheDir));
app.use('/draft-previews', dynamicStatic(() => getActivePaths().draftPreviewsDir));
app.use('/draft-audio', dynamicStatic(() => getActivePaths().draftAudioDir));
app.use('/game-data', dynamicStatic(() => PUBLIC_GAME_DATA_DIR));

app.get('/api/health', async (_req, res) => {
  let rembgOnline = false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const resp = await fetch(`${REMBG_URL}/health`, { signal: controller.signal });
    clearTimeout(timer);
    rembgOnline = resp.ok;
  } catch {
    rembgOnline = false;
  }

  res.json({
    ok: true,
    geminiConfigured: hasGeminiKey(),
    rembgUrl: REMBG_URL,
    rembgOnline,
  });
});

app.use('/api/projects', projectsRouter);
app.use('/api/world-bible', worldBibleRouter);
app.use('/api/sprites', spritesRouter);
app.use('/api/tilesets', tilesetsRouter);
app.use('/api/maps', mapsRouter);
app.use('/api/dungeons', dungeonsRouter);
app.use('/api/audio', audioRouter);
app.use('/api/assistant', assistantRouter);
app.use('/api/export', exportRouter);

async function start(): Promise<void> {
  await seedIfEmpty();
  await ensureMilestone2Assets();
  app.listen(PORT, () => {
    console.log(`Quest Forge Studio API listening on http://localhost:${PORT}`);
  });
}

start().catch(err => {
  console.error('Failed to start Quest Forge Studio API:', err);
  process.exit(1);
});
