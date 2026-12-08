import { useEffect, useMemo, useState } from 'react';
import { Volume2, Sparkles, Save } from 'lucide-react';
import {
  compileSlidersToZzfx,
  type JingleStep,
  type SfxPatchRecord,
  type SfxSliders,
  type WaveformType,
} from '@shared/types/audio';
import { ZzfxPlayer } from '@game/audio/zzfxPlayer';
import { studioApi } from '../api/studioClient';

interface Props {
  patches: SfxPatchRecord[];
  selectedSfxId: string;
  onSelectSfx: (id: string) => void;
  onAudioChanged: () => Promise<void>;
  onToast: (msg: string) => void;
}

const MIDI_OPTIONS: Array<{ label: string; midi: number | null }> = [
  { label: '—', midi: null },
  { label: 'C4', midi: 60 },
  { label: 'D4', midi: 62 },
  { label: 'E4', midi: 64 },
  { label: 'F4', midi: 65 },
  { label: 'G4', midi: 67 },
  { label: 'A4', midi: 69 },
  { label: 'B4', midi: 71 },
  { label: 'C5', midi: 72 },
  { label: 'D5', midi: 74 },
  { label: 'E5', midi: 76 },
  { label: 'G5', midi: 79 },
];

export function SfxSynthBench({
  patches,
  selectedSfxId,
  onSelectSfx,
  onAudioChanged,
  onToast,
}: Props) {
  const player = useMemo(() => new ZzfxPlayer(), []);
  const active = patches.find(p => p.id === selectedSfxId) || patches[0] || null;

  const [prompt, setPrompt] = useState('heavy iron dungeon gate slamming shut');
  const [name, setName] = useState(active?.name || 'Custom SFX');
  const [sliders, setSliders] = useState<SfxSliders>(
    active?.sliders || {
      pitch: 440,
      slide: 0,
      duration: 0.16,
      crunch: 0.2,
      echo: 0.05,
      waveform: 'triangle',
    },
  );
  const [jingle, setJingle] = useState<JingleStep[]>(active?.jingleNotes || []);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!active) return;
    setName(active.name);
    setSliders(active.sliders);
    setJingle(
      active.jingleNotes && active.jingleNotes.length > 0
        ? active.jingleNotes
        : Array.from({ length: 8 }, (_, step) => ({ step, midiNote: null, durationMs: 95 })),
    );
  }, [active?.id, active?.updatedAt]);

  const handlePlay = () => {
    const activeNotes = jingle.filter(j => j.midiNote !== null);
    if (activeNotes.length > 0) {
      player.playJingle(jingle, sliders.waveform);
    } else {
      player.playZzfx(compileSlidersToZzfx(sliders));
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await studioApi.generateSfx(prompt);
      await onAudioChanged();
      onSelectSfx(res.sfx.id);
      if (res.sfx.jingleNotes.length > 0) {
        player.playJingle(res.sfx.jingleNotes, res.sfx.sliders.waveform);
      } else {
        player.playZzfx(res.sfx.zzfx);
      }
      onToast(
        res.note ? `${res.sfx.name} synthesized (${res.note})` : `Synthesized "${res.sfx.name}"!`,
      );
    } catch (err) {
      onToast(`SFX generation failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!active) return;
    setBusy(true);
    try {
      const nonEmptyJingle = jingle.some(s => s.midiNote !== null) ? jingle : [];
      await studioApi.saveSfx(active.id, {
        name,
        sliders,
        jingleNotes: nonEmptyJingle,
      });
      await onAudioChanged();
      onToast(`Saved SFX "${name}"!`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="workspace-two-col">
      {/* Left: Prompt Generator + Synth Sliders + 8-Step Sequencer */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">16-Bit SFX Synth Bench (ZzFX + 8-Step Sequencer)</h2>
          <button
            type="button"
            id="btn-play-sfx"
            className="btn btn-sm btn-emerald"
            onClick={handlePlay}
          >
            <Volume2 size={13} /> Play Cue
          </button>
        </div>

        <div className="panel-body">
          <form onSubmit={handleGenerate} className="row-gap">
            <input
              id="sfx-prompt-input"
              className="input"
              style={{ flex: 1 }}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder="e.g., magical boomerang whoosh, heavy iron gate slam..."
            />
            <button
              type="submit"
              id="btn-generate-sfx"
              className="btn btn-gold"
              disabled={busy}
            >
              <Sparkles size={13} /> Generate SFX
            </button>
          </form>

          <div className="row-gap">
            <label className="field-group" style={{ flex: 1 }}>
              <span className="field-label">Patch Name</span>
              <input
                className="input"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </label>

            <label className="field-group" style={{ width: 160 }}>
              <span className="field-label">Waveform</span>
              <select
                id="sfx-waveform-select"
                className="select"
                value={sliders.waveform}
                onChange={e => setSliders({ ...sliders, waveform: e.target.value as WaveformType })}
              >
                <option value="triangle">Triangle (SNES Bell)</option>
                <option value="sawtooth">Sawtooth (Retro Synth)</option>
                <option value="sine">Sine (Pure Tone)</option>
                <option value="noise">Noise (Slash / Slam)</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            <label className="field-group">
              <div className="row-between">
                <span className="field-label">Pitch</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{sliders.pitch} Hz</span>
              </div>
              <input
                id="sfx-pitch-slider"
                type="range"
                min={60}
                max={1500}
                value={sliders.pitch}
                onChange={e => setSliders({ ...sliders, pitch: Number(e.target.value) })}
              />
            </label>

            <label className="field-group">
              <div className="row-between">
                <span className="field-label">Pitch Slide</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{sliders.slide}</span>
              </div>
              <input
                id="sfx-slide-slider"
                type="range"
                min={-20}
                max={20}
                value={sliders.slide}
                onChange={e => setSliders({ ...sliders, slide: Number(e.target.value) })}
              />
            </label>

            <label className="field-group">
              <div className="row-between">
                <span className="field-label">Duration</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{sliders.duration}s</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.7}
                step={0.01}
                value={sliders.duration}
                onChange={e => setSliders({ ...sliders, duration: Number(e.target.value) })}
              />
            </label>

            <label className="field-group">
              <div className="row-between">
                <span className="field-label">Crunch (Bitcrush)</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{sliders.crunch}</span>
              </div>
              <input
                id="sfx-crunch-slider"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sliders.crunch}
                onChange={e => setSliders({ ...sliders, crunch: Number(e.target.value) })}
              />
            </label>

            <label className="field-group">
              <div className="row-between">
                <span className="field-label">Echo</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{sliders.echo}s</span>
              </div>
              <input
                id="sfx-echo-slider"
                type="range"
                min={0}
                max={0.5}
                step={0.02}
                value={sliders.echo}
                onChange={e => setSliders({ ...sliders, echo: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="field-group">
            <div className="row-between">
              <span className="field-label">8-Step Jingle Sequencer (Optional Chime / Fanfare)</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setJingle(
                    Array.from({ length: 8 }, (_, step) => ({
                      step,
                      midiNote: null,
                      durationMs: 95,
                    })),
                  )
                }
              >
                Clear Steps
              </button>
            </div>
            <div className="jingle-grid">
              {Array.from({ length: 8 }, (_, stepIdx) => {
                const cell = jingle[stepIdx] || { step: stepIdx, midiNote: null, durationMs: 95 };
                return (
                  <div key={stepIdx} className="jingle-cell">
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>
                      #{stepIdx + 1}
                    </div>
                    <select
                      className="select"
                      style={{ padding: '4px 2px', fontSize: 11 }}
                      value={cell.midiNote ?? ''}
                      onChange={e => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        const next = Array.from({ length: 8 }, (_, i) => {
                          const existing = jingle[i] || { step: i, midiNote: null, durationMs: 95 };
                          return i === stepIdx ? { ...existing, midiNote: val } : existing;
                        });
                        setJingle(next);
                      }}
                    >
                      {MIDI_OPTIONS.map(opt => (
                        <option key={opt.label} value={opt.midi ?? ''}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            id="btn-save-sfx"
            className="btn btn-emerald"
            disabled={busy || !active}
            onClick={handleSave}
          >
            <Save size={13} /> Save Patch to Bank
          </button>
        </div>
      </section>

      {/* Right: SFX Bank List */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">SFX Bank ({patches.length})</h2>
        </div>
        <div className="panel-body">
          <div className="asset-list">
            {patches.map(p => (
              <button
                key={p.id}
                type="button"
                id={`sfx-item-${p.id}`}
                className={`asset-row ${active?.id === p.id ? 'selected' : ''}`}
                onClick={() => {
                  onSelectSfx(p.id);
                  if (p.jingleNotes.length > 0) {
                    player.playJingle(p.jingleNotes, p.sliders.waveform);
                  } else {
                    player.playZzfx(p.zzfx);
                  }
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{p.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {p.category} • {p.sliders.waveform} @ {p.sliders.pitch}Hz
                    {p.jingleNotes.length > 0 ? ' • 8-step jingle' : ''}
                  </div>
                </div>
                <Volume2 size={13} />
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
