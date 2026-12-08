import fs from 'node:fs';
import path from 'node:path';
import { getActivePaths, safeSegment } from '../paths';
import { getAiClient } from './client';
import { synthesizeChiptuneWav } from '../db/wavSynth';

export type LyriaModel = 'lyria-3-clip-preview' | 'lyria-3.5';

export interface MusicAiResult {
  audioUrl: string;
  durationSec: number;
  lyricsOrStructure: string;
  modelUsed: string;
  aiMode: 'gemini' | 'procedural_fallback';
  note?: string;
}

export async function generateMusicWithLyria(params: {
  id: string;
  prompt: string;
  mood: string;
  instruments: string[];
  tempo: number;
  model?: LyriaModel;
  mapSnapshotBase64?: string | null;
}): Promise<MusicAiResult> {
  const {
    id,
    prompt,
    mood,
    instruments,
    tempo,
    model = 'lyria-3-clip-preview',
    mapSnapshotBase64,
  } = params;

  const instrumentList = instruments.length > 0 ? instruments.join(', ') : 'SNES brass, strings, flute';
  const compiledPrompt =
    `Instrumental 16-bit SNES action-adventure video game soundtrack loop. ` +
    `Mood: ${mood}. Tempo: ${tempo} BPM. Featured instruments: ${instrumentList}. ` +
    `Seamless loop feel, zero vocals. ${prompt}`;

  const safeId = safeSegment(id, `track_${Date.now()}`);
  const { draftAudioDir } = getActivePaths();
  const ai = getAiClient();

  if (ai) {
    try {
      const cleanImageB64 = mapSnapshotBase64
        ? mapSnapshotBase64.replace(/^data:image\/\w+;base64,/, '')
        : null;

      const interaction = await ai.interactions.create({
        model,
        input: cleanImageB64
          ? [
              { type: 'text', text: compiledPrompt },
              { type: 'image', mime_type: 'image/png', data: cleanImageB64 },
            ]
          : compiledPrompt,
      });

      const audio = interaction.output_audio;
      if (audio?.data) {
        const mime = audio.mime_type || 'audio/mp3';
        const ext = mime.includes('wav') ? '.wav' : '.mp3';
        const outPath = path.join(draftAudioDir, `${safeId}${ext}`);
        fs.writeFileSync(outPath, Buffer.from(audio.data, 'base64'));
        return {
          audioUrl: `/draft-audio/${safeId}${ext}`,
          durationSec: model === 'lyria-3-clip-preview' ? 30 : 120,
          lyricsOrStructure: interaction.output_text || 'Instrumental Lyria composition',
          modelUsed: model,
          aiMode: 'gemini',
        };
      }
    } catch (err) {
      const msg = (err as Error).message || 'Lyria generation error';
      const wav = synthesizeChiptuneWav({ mood, tempo, durationSec: 16 });
      const outPath = path.join(draftAudioDir, `${safeId}.wav`);
      fs.writeFileSync(outPath, wav);
      return {
        audioUrl: `/draft-audio/${safeId}.wav`,
        durationSec: 16,
        lyricsOrStructure: `[Fallback Chiptune Loop @ ${tempo} BPM]`,
        modelUsed: `${model} (fallback)`,
        aiMode: 'procedural_fallback',
        note: `Lyria API fallback (${msg}) — synthesized local 16-bit SNES chiptune loop.`,
      };
    }
  }

  const wav = synthesizeChiptuneWav({ mood, tempo, durationSec: 16 });
  const outPath = path.join(draftAudioDir, `${safeId}.wav`);
  fs.writeFileSync(outPath, wav);

  return {
    audioUrl: `/draft-audio/${safeId}.wav`,
    durationSec: 16,
    lyricsOrStructure: `[16-Bit Chiptune Loop • ${mood} • ${tempo} BPM]`,
    modelUsed: 'snes-chiptune-synth',
    aiMode: 'procedural_fallback',
    note: 'GEMINI_API_KEY not set — synthesized playable 16-bit SNES WAV loop locally.',
  };
}
