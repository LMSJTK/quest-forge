import type { JingleStep, SfxPatchRecord } from '@shared/types/audio';

export class ZzfxPlayer {
  private ctx: AudioContext | null = null;
  private sfxBank: Record<string, SfxPatchRecord> = {};
  public muted = false;

  setBank(patches: Record<string, SfxPatchRecord>): void {
    this.sfxBank = patches;
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playPatch(patchId: string): void {
    const patch = this.sfxBank[patchId];
    if (!patch) return;
    if (patch.jingleNotes && patch.jingleNotes.length > 0) {
      this.playJingle(patch.jingleNotes, patch.sliders.waveform);
      return;
    }
    this.playZzfx(patch.zzfx);
  }

  playZzfx(params: number[]): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const [
      volume = 0.7,
      ,
      frequency = 440,
      attack = 0.005,
      sustain = 0.08,
      release = 0.1,
      shape = 1,
      ,
      slide = 0,
      ,
      ,
      ,
      ,
      noise = 0,
      ,
      bitCrush = 0,
      delay = 0,
    ] = params;

    const sampleRate = ctx.sampleRate;
    const totalDuration = Math.max(0.05, attack + sustain + release + delay);
    const length = Math.floor(totalDuration * sampleRate);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let phase = 0;
    let freq = Math.max(30, frequency);
    let heldSample = 0;
    const crushStep = bitCrush > 0 ? Math.max(1, Math.floor(bitCrush * 18)) : 1;

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const coreEnd = attack + sustain + release;
      let env = 0;
      if (t < attack) {
        env = t / Math.max(0.001, attack);
      } else if (t < attack + sustain) {
        env = 1;
      } else if (t < coreEnd) {
        env = Math.max(0, 1 - (t - attack - sustain) / Math.max(0.001, release));
      }

      freq = Math.max(25, freq + slide * 0.25);
      phase = (phase + freq / sampleRate) % 1;

      let sample = 0;
      if (shape === 0) {
        sample = Math.sin(phase * Math.PI * 2);
      } else if (shape === 1) {
        sample = 1 - 4 * Math.abs(phase - 0.5);
      } else if (shape === 2) {
        sample = phase * 2 - 1;
      } else {
        sample = Math.random() * 2 - 1;
      }

      if (noise > 0) {
        sample = sample * (1 - noise) + (Math.random() * 2 - 1) * noise;
      }

      if (i % crushStep === 0) {
        heldSample = sample;
      }

      let out = heldSample * env * volume * 0.35;

      // Simple feedback echo
      if (delay > 0.02) {
        const delaySamples = Math.floor(delay * sampleRate);
        if (i >= delaySamples) {
          out += data[i - delaySamples] * 0.42;
        }
      }

      data[i] = Math.max(-0.95, Math.min(0.95, out));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start();
  }

  playJingle(
    notes: JingleStep[],
    waveform: 'sine' | 'triangle' | 'sawtooth' | 'noise' = 'triangle',
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    let offsetSec = 0;
    const oscType: OscillatorType = waveform === 'noise' ? 'square' : waveform;

    for (const step of notes) {
      const durSec = Math.max(0.04, step.durationMs / 1000);
      if (step.midiNote !== null && step.midiNote > 0) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const freq = 440 * Math.pow(2, (step.midiNote - 69) / 12);
        osc.type = oscType;
        osc.frequency.setValueAtTime(freq, ctx.currentTime + offsetSec);

        gain.gain.setValueAtTime(0.001, ctx.currentTime + offsetSec);
        gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + offsetSec + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offsetSec + durSec);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offsetSec);
        osc.stop(ctx.currentTime + offsetSec + durSec + 0.01);
      }
      offsetSec += durSec * 0.92;
    }
  }
}
