import {
  compileSlidersToZzfx,
  type JingleStep,
  type SfxPatchRecord,
  type SfxSliders,
} from '@shared/types/audio';
import { getAiClient } from './client';

const SFX_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short 2-3 word retro SFX title' },
    category: {
      type: 'string',
      enum: ['combat', 'ui', 'puzzle', 'pickup', 'hazard'],
    },
    sliders: {
      type: 'object',
      properties: {
        pitch: { type: 'number', description: 'Base frequency in Hz (60 to 1500)' },
        slide: { type: 'number', description: 'Frequency slide (-20 to 20)' },
        duration: { type: 'number', description: 'Duration in seconds (0.06 to 0.7)' },
        crunch: { type: 'number', description: 'Bitcrush/noise intensity (0 to 1)' },
        echo: { type: 'number', description: 'Echo delay in seconds (0 to 0.5)' },
        waveform: { type: 'string', enum: ['sine', 'triangle', 'sawtooth', 'noise'] },
      },
      required: ['pitch', 'slide', 'duration', 'crunch', 'echo', 'waveform'],
    },
    jingleNotes: {
      type: 'array',
      description: 'Optional 0-8 note sequencer pattern for chimes or fanfares',
      items: {
        type: 'object',
        properties: {
          step: { type: 'integer' },
          midiNote: { type: ['integer', 'null'] },
          durationMs: { type: 'integer' },
        },
        required: ['step', 'midiNote', 'durationMs'],
      },
    },
  },
  required: ['name', 'category', 'sliders', 'jingleNotes'],
};

function proceduralSfxFromPrompt(prompt: string): {
  name: string;
  category: SfxPatchRecord['category'];
  sliders: SfxSliders;
  jingleNotes: JingleStep[];
} {
  const lower = prompt.toLowerCase();

  if (lower.includes('gate') || lower.includes('slam') || lower.includes('heavy') || lower.includes('door')) {
    return {
      name: 'Iron Gate Slam',
      category: 'puzzle',
      sliders: { pitch: 90, slide: -8, duration: 0.36, crunch: 0.72, echo: 0.22, waveform: 'noise' },
      jingleNotes: [],
    };
  }
  if (lower.includes('boomerang') || lower.includes('whoosh') || lower.includes('spin')) {
    return {
      name: 'Boomerang Whoosh',
      category: 'combat',
      sliders: { pitch: 660, slide: 6, duration: 0.18, crunch: 0.12, echo: 0.16, waveform: 'triangle' },
      jingleNotes: [],
    };
  }
  if (lower.includes('chime') || lower.includes('secret') || lower.includes('puzzle') || lower.includes('chest')) {
    return {
      name: 'Secret Discovery',
      category: 'puzzle',
      sliders: { pitch: 780, slide: 2, duration: 0.22, crunch: 0, echo: 0.18, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 67, durationMs: 90 },
        { step: 1, midiNote: 66, durationMs: 90 },
        { step: 2, midiNote: 63, durationMs: 90 },
        { step: 3, midiNote: 57, durationMs: 90 },
        { step: 4, midiNote: 56, durationMs: 90 },
        { step: 5, midiNote: 64, durationMs: 90 },
        { step: 6, midiNote: 68, durationMs: 90 },
        { step: 7, midiNote: 72, durationMs: 240 },
      ],
    };
  }
  if (lower.includes('explosion') || lower.includes('bomb') || lower.includes('blast')) {
    return {
      name: 'Bomb Blast',
      category: 'combat',
      sliders: { pitch: 115, slide: -14, duration: 0.48, crunch: 0.85, echo: 0.25, waveform: 'noise' },
      jingleNotes: [],
    };
  }
  if (lower.includes('pickup') || lower.includes('coin') || lower.includes('rupee') || lower.includes('heart')) {
    return {
      name: 'Sparkle Pickup',
      category: 'pickup',
      sliders: { pitch: 920, slide: 8, duration: 0.14, crunch: 0, echo: 0.08, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 76, durationMs: 70 },
        { step: 1, midiNote: 83, durationMs: 130 },
      ],
    };
  }
  if (lower.includes('laser') || lower.includes('magic') || lower.includes('spell')) {
    return {
      name: 'Arcane Beam',
      category: 'combat',
      sliders: { pitch: 880, slide: -16, duration: 0.26, crunch: 0.22, echo: 0.14, waveform: 'sawtooth' },
      jingleNotes: [],
    };
  }

  return {
    name: '16-Bit Action Cue',
    category: 'combat',
    sliders: { pitch: 480, slide: -10, duration: 0.16, crunch: 0.3, echo: 0.06, waveform: 'sawtooth' },
    jingleNotes: [],
  };
}

export async function generateSfxWithGemini(prompt: string): Promise<{
  name: string;
  category: SfxPatchRecord['category'];
  sliders: SfxSliders;
  zzfx: number[];
  jingleNotes: JingleStep[];
  aiMode: 'gemini' | 'procedural_fallback';
  note?: string;
}> {
  const ai = getAiClient();

  if (ai) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an SNES 16-bit sound designer. Convert the requested sound effect into clean Web Audio / ZzFX synth parameters. Only include jingleNotes when the prompt describes a musical chime, pickup jingle, or fanfare.',
        input: `Design a crisp retro 16-bit SFX for: "${prompt}"`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SFX_RESPONSE_SCHEMA,
        },
      });

      if (interaction.output_text) {
        const parsed = JSON.parse(interaction.output_text);
        const sliders: SfxSliders = {
          pitch: Number(parsed.sliders?.pitch) || 440,
          slide: Number(parsed.sliders?.slide) || 0,
          duration: Math.max(0.05, Math.min(0.8, Number(parsed.sliders?.duration) || 0.18)),
          crunch: Math.max(0, Math.min(1, Number(parsed.sliders?.crunch) || 0)),
          echo: Math.max(0, Math.min(0.6, Number(parsed.sliders?.echo) || 0)),
          waveform: ['sine', 'triangle', 'sawtooth', 'noise'].includes(parsed.sliders?.waveform)
            ? parsed.sliders.waveform
            : 'triangle',
        };
        const jingleNotes: JingleStep[] = Array.isArray(parsed.jingleNotes) ? parsed.jingleNotes : [];
        return {
          name: parsed.name || 'Gemini SFX',
          category: parsed.category || 'combat',
          sliders,
          zzfx: compileSlidersToZzfx(sliders),
          jingleNotes,
          aiMode: 'gemini',
        };
      }
    } catch (err) {
      const fallback = proceduralSfxFromPrompt(prompt);
      return {
        ...fallback,
        zzfx: compileSlidersToZzfx(fallback.sliders),
        aiMode: 'procedural_fallback',
        note: `Gemini SFX fallback (${(err as Error).message}) — generated procedural ZzFX patch.`,
      };
    }
  }

  const fallback = proceduralSfxFromPrompt(prompt);
  return {
    ...fallback,
    zzfx: compileSlidersToZzfx(fallback.sliders),
    aiMode: 'procedural_fallback',
    note: 'GEMINI_API_KEY not set — generated tuned local ZzFX synth patch.',
  };
}
