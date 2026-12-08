export type WaveformType = 'sine' | 'triangle' | 'sawtooth' | 'noise';

export interface SfxSliders {
  pitch: number;    // Hz, e.g. 110..1400
  slide: number;    // -20..20
  duration: number; // seconds, e.g. 0.05..0.8
  crunch: number;   // 0..1 bitcrush / distortion
  echo: number;     // 0..0.6 delay
  waveform: WaveformType;
}

export interface JingleStep {
  step: number;           // 0..7
  midiNote: number | null; // e.g. 60 = C4, null = rest
  durationMs: number;
}

export interface SfxPatchRecord {
  id: string;
  name: string;
  prompt: string;
  category: 'combat' | 'ui' | 'puzzle' | 'pickup' | 'hazard';
  sliders: SfxSliders;
  zzfx: number[];
  jingleNotes: JingleStep[];
  updatedAt: string;
}

export interface MusicTrackRecord {
  id: string;
  name: string;
  prompt: string;
  mood: string;
  instruments: string[];
  tempo: number;
  model: 'lyria-3-clip-preview' | 'lyria-3.5';
  audioUrl: string;
  durationSec: number;
  assignedBiome?: string;
  lyricsOrStructure?: string;
  createdFromMapId?: string | null;
  updatedAt: string;
}

const WAVEFORM_INDEX: Record<WaveformType, number> = {
  sine: 0,
  triangle: 1,
  sawtooth: 2,
  noise: 4,
};

/**
 * Compiles kid-friendly synth sliders into a standard ZzFX parameter tuple:
 * [volume, randomness, frequency, attack, sustain, release, shape, shapeCurve,
 *  slide, deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation,
 *  bitCrush, delay, sustainVolume, decay, tremolo]
 */
export function compileSlidersToZzfx(sliders: SfxSliders): number[] {
  const shape = WAVEFORM_INDEX[sliders.waveform] ?? 1;
  const sustain = Math.max(0.02, Number((sliders.duration * 0.45).toFixed(3)));
  const release = Math.max(0.03, Number((sliders.duration * 0.55).toFixed(3)));
  const noiseAmount = sliders.waveform === 'noise'
    ? Number(Math.max(0.35, sliders.crunch).toFixed(2))
    : Number((sliders.crunch * 0.35).toFixed(2));
  const bitCrush = Number((sliders.crunch * 0.45).toFixed(2));
  const delay = Number(Math.max(0, Math.min(0.6, sliders.echo)).toFixed(2));

  return [
    0.75,
    0.04,
    Math.round(Math.max(40, Math.min(2000, sliders.pitch))),
    0.005,
    sustain,
    release,
    shape,
    1.2,
    Number(sliders.slide.toFixed(2)),
    0,
    0,
    0,
    0,
    noiseAmount,
    0,
    bitCrush,
    delay,
    0.7,
    0.01,
    0,
  ];
}
