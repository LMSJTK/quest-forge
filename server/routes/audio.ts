import { Router } from 'express';
import {
  compileSlidersToZzfx,
  type MusicTrackRecord,
  type SfxPatchRecord,
} from '@shared/types/audio';
import { studioDb } from '../db/schema';
import { safeSegment } from '../paths';
import { generateMusicWithLyria, type LyriaModel } from '../ai/musicAi';
import { generateSfxWithGemini } from '../ai/sfxAi';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    music: studioDb.listMusic(),
    sfx: studioDb.listSfx(),
  });
});

router.post('/music/generate', async (req, res) => {
  try {
    const {
      name,
      prompt,
      mood = 'Heroic Overworld',
      instruments = ['Brass', 'Strings'],
      tempo = 116,
      model = 'lyria-3-clip-preview',
      assignedBiome = 'overworld',
      mapSnapshotBase64 = null,
      createdFromMapId = null,
    } = req.body as {
      name?: string;
      prompt?: string;
      mood?: string;
      instruments?: string[];
      tempo?: number;
      model?: LyriaModel;
      assignedBiome?: string;
      mapSnapshotBase64?: string | null;
      createdFromMapId?: string | null;
    };

    const trackId = safeSegment(name || mood, `track_${Date.now()}`) + '_' + Date.now().toString().slice(-4);
    const aiRes = await generateMusicWithLyria({
      id: trackId,
      prompt: prompt || `${mood} adventure loop`,
      mood,
      instruments,
      tempo,
      model,
      mapSnapshotBase64,
    });

    const record: MusicTrackRecord = {
      id: trackId,
      name: name?.trim() || `${mood} Theme`,
      prompt: prompt || `${mood} adventure loop`,
      mood,
      instruments,
      tempo,
      model,
      audioUrl: aiRes.audioUrl,
      durationSec: aiRes.durationSec,
      assignedBiome,
      lyricsOrStructure: aiRes.lyricsOrStructure,
      createdFromMapId,
      updatedAt: new Date().toISOString(),
    };

    const saved = studioDb.saveMusic(record);
    res.json({
      track: saved,
      aiMode: aiRes.aiMode,
      modelUsed: aiRes.modelUsed,
      note: aiRes.note,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.delete('/music/:id', (req, res) => {
  studioDb.deleteMusic(req.params.id);
  res.json({ ok: true });
});

router.post('/sfx/generate', async (req, res) => {
  try {
    const { prompt } = req.body as { prompt?: string };
    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }
    const generated = await generateSfxWithGemini(prompt.trim());
    const id = safeSegment(generated.name, `sfx_${Date.now()}`) + '_' + Date.now().toString().slice(-4);

    const record: SfxPatchRecord = {
      id,
      name: generated.name,
      prompt: prompt.trim(),
      category: generated.category,
      sliders: generated.sliders,
      zzfx: generated.zzfx,
      jingleNotes: generated.jingleNotes,
      updatedAt: new Date().toISOString(),
    };

    const saved = studioDb.saveSfx(record);
    res.json({
      sfx: saved,
      aiMode: generated.aiMode,
      note: generated.note,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.put('/sfx/:id', (req, res) => {
  const existing = studioDb.getSfx(req.params.id);
  const incoming = req.body as Partial<SfxPatchRecord>;
  const sliders = incoming.sliders || existing?.sliders || {
    pitch: 440,
    slide: 0,
    duration: 0.16,
    crunch: 0.2,
    echo: 0.05,
    waveform: 'triangle',
  };

  const record: SfxPatchRecord = {
    id: req.params.id,
    name: incoming.name || existing?.name || req.params.id,
    prompt: incoming.prompt || existing?.prompt || '',
    category: incoming.category || existing?.category || 'combat',
    sliders,
    zzfx: compileSlidersToZzfx(sliders),
    jingleNotes: incoming.jingleNotes ?? existing?.jingleNotes ?? [],
    updatedAt: new Date().toISOString(),
  };

  res.json(studioDb.saveSfx(record));
});

export default router;
