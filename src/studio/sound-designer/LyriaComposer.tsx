import { useEffect, useState } from 'react';
import { Music, Sparkles, X } from 'lucide-react';
import type { MusicTrackRecord } from '@shared/types/audio';
import type { RoomData } from '@shared/types/maps';
import { studioApi } from '../api/studioClient';

interface Props {
  tracks: MusicTrackRecord[];
  rooms: RoomData[];
  pendingSnapshot: { imageDataUrl: string; room: RoomData } | null;
  onClearSnapshot: () => void;
  onAudioChanged: () => Promise<void>;
  onSaveRoom: (room: RoomData) => Promise<void>;
  onToast: (msg: string) => void;
}

const MOOD_PILLS = [
  { label: 'Heroic Overworld', tempo: 118, instruments: ['Brass', 'Strings', 'Flute'] },
  { label: 'Mysterious Crystal Cave', tempo: 96, instruments: ['Crystal Bells', 'Harp', 'Pad'] },
  { label: 'Fast Final Boss Organ', tempo: 148, instruments: ['Pipe Organ', 'Timpani', 'Brass'] },
  { label: 'Cozy Village Flute', tempo: 104, instruments: ['Flute', 'Lute', 'Woodblock'] },
];

const INSTRUMENT_PILLS = [
  'Brass',
  'Flute',
  'Strings',
  'Crystal Bells',
  'Pipe Organ',
  'Lute',
  'Timpani',
  'SNES Pulse',
];

export function LyriaComposer({
  tracks,
  rooms,
  pendingSnapshot,
  onClearSnapshot,
  onAudioChanged,
  onSaveRoom,
  onToast,
}: Props) {
  const [name, setName] = useState('Sunlit Valley Theme');
  const [mood, setMood] = useState(MOOD_PILLS[0].label);
  const [instruments, setInstruments] = useState<string[]>(MOOD_PILLS[0].instruments);
  const [tempo, setTempo] = useState(118);
  const [model, setModel] = useState<'lyria-3-clip-preview' | 'lyria-3.5'>('lyria-3-clip-preview');
  const [prompt, setPrompt] = useState('Catchy SNES adventure melody with heroic horn fanfare.');
  const [mapSnapshot, setMapSnapshot] = useState<{ imageDataUrl: string; room: RoomData } | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!pendingSnapshot) return;
    setMapSnapshot(pendingSnapshot);
    setName(`${pendingSnapshot.room.name} Theme`);
    setModel('lyria-3.5');
    setPrompt(
      `Compose a 16-bit SNES game soundtrack inspired by this "${pendingSnapshot.room.name}" (${pendingSnapshot.room.biome}) map canvas.`,
    );
    onClearSnapshot();
  }, [pendingSnapshot, onClearSnapshot]);

  const toggleInstrument = (inst: string) => {
    setInstruments(prev =>
      prev.includes(inst) ? prev.filter(i => i !== inst) : [...prev, inst],
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await studioApi.generateMusic({
        name,
        prompt,
        mood,
        instruments,
        tempo,
        model,
        assignedBiome: mapSnapshot?.room.biome || 'overworld',
        mapSnapshotBase64: mapSnapshot?.imageDataUrl || null,
        createdFromMapId: mapSnapshot?.room.id || null,
      });
      await onAudioChanged();
      onToast(
        res.note
          ? `${res.track.name} ready (${res.note})`
          : `Composed "${res.track.name}" with ${res.modelUsed}!`,
      );
    } catch (err) {
      onToast(`Music generation failed: ${(err as Error).message}`);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="workspace-two-col">
      {/* Composer Controls */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Music size={12} /> Lyria Music Composer
          </h2>
          <span className="badge">44.1 kHz Stereo</span>
        </div>

        <form onSubmit={handleGenerate} className="panel-body">
          {mapSnapshot && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: 8,
                borderRadius: 6,
                border: '1px solid var(--sapphire)',
                background: 'var(--sapphire-dim)',
              }}
            >
              <img
                src={mapSnapshot.imageDataUrl}
                alt="Active map snapshot"
                style={{ width: 72, height: 54, borderRadius: 4, imageRendering: 'pixelated' }}
              />
              <div style={{ flex: 1, fontSize: 12 }}>
                <strong>Map Snapshot Attached: {mapSnapshot.room.name}</strong>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  Lyria 3.5 will score music matching this painted room!
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => setMapSnapshot(null)}
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div className="field-group">
            <span className="field-label">Mood Presets</span>
            <div className="pill-grid">
              {MOOD_PILLS.map(p => (
                <button
                  key={p.label}
                  type="button"
                  className={`pill ${mood === p.label ? 'active' : ''}`}
                  onClick={() => {
                    setMood(p.label);
                    setTempo(p.tempo);
                    setInstruments(p.instruments);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Instruments</span>
            <div className="pill-grid">
              {INSTRUMENT_PILLS.map(inst => (
                <button
                  key={inst}
                  type="button"
                  className={`pill sapphire ${instruments.includes(inst) ? 'active' : ''}`}
                  onClick={() => toggleInstrument(inst)}
                >
                  {inst}
                </button>
              ))}
            </div>
          </div>

          <div className="row-gap">
            <label className="field-group" style={{ flex: 1 }}>
              <span className="field-label">Track Name</span>
              <input
                id="music-name-input"
                className="input"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </label>
            <label className="field-group" style={{ flex: 1 }}>
              <span className="field-label">Lyria Model</span>
              <select
                id="music-model-select"
                className="select"
                value={model}
                onChange={e => setModel(e.target.value as 'lyria-3-clip-preview' | 'lyria-3.5')}
              >
                <option value="lyria-3-clip-preview">lyria-3-clip-preview (30s Loop)</option>
                <option value="lyria-3.5">lyria-3.5 (Full Soundtrack + Image)</option>
              </select>
            </label>
          </div>

          <div className="field-group">
            <div className="row-between">
              <span className="field-label">Tempo (BPM)</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{tempo} BPM</span>
            </div>
            <input
              id="music-tempo-slider"
              type="range"
              min={72}
              max={172}
              value={tempo}
              onChange={e => setTempo(Number(e.target.value))}
            />
          </div>

          <label className="field-group">
            <span className="field-label">Musical Notes / Prompt</span>
            <textarea
              id="music-prompt-textarea"
              className="textarea"
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
            />
          </label>

          <button
            type="submit"
            id="btn-generate-music"
            disabled={generating}
            className="btn btn-gold"
          >
            <Sparkles size={14} />
            {generating ? 'Composing Track...' : 'Compose Track with Lyria'}
          </button>
        </form>
      </section>

      {/* Soundtrack Playlist */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Soundtrack Library ({tracks.length})</h2>
        </div>
        <div className="panel-body">
          {tracks.map(track => (
            <div key={track.id} className="trigger-card">
              <div className="row-between">
                <strong>{track.name}</strong>
                <span className="badge">{track.tempo} BPM • {track.model}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {track.mood} • {track.instruments.join(', ')}
              </div>
              <audio
                controls
                loop
                src={track.audioUrl}
                style={{ width: '100%', height: 34 }}
              />
              <div className="row-between">
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Assign to room:</span>
                <select
                  className="select"
                  style={{ width: 170 }}
                  defaultValue=""
                  onChange={e => {
                    const room = rooms.find(r => r.id === e.target.value);
                    if (!room) return;
                    onSaveRoom({ ...room, musicTrackId: track.id })
                      .then(() => onToast(`Assigned "${track.name}" to ${room.name}`))
                      .catch(() => {});
                  }}
                >
                  <option value="">Choose room...</option>
                  {rooms.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
