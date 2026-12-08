import { useEffect, useState } from 'react';
import type { MusicTrackRecord, SfxPatchRecord } from '@shared/types/audio';
import type { RoomData } from '@shared/types/maps';
import { LyriaComposer } from './LyriaComposer';
import { SfxSynthBench } from './SfxSynthBench';

interface Props {
  music: MusicTrackRecord[];
  sfx: SfxPatchRecord[];
  rooms: RoomData[];
  selectedSfxId: string;
  onSelectSfx: (id: string) => void;
  pendingSnapshot: { imageDataUrl: string; room: RoomData } | null;
  onClearSnapshot: () => void;
  onAudioChanged: () => Promise<void>;
  onSaveRoom: (room: RoomData) => Promise<void>;
  onToast: (msg: string) => void;
}

export function SoundDesignerView({
  music,
  sfx,
  rooms,
  selectedSfxId,
  onSelectSfx,
  pendingSnapshot,
  onClearSnapshot,
  onAudioChanged,
  onSaveRoom,
  onToast,
}: Props) {
  const [subTab, setSubTab] = useState<'music' | 'sfx'>(pendingSnapshot ? 'music' : 'music');

  useEffect(() => {
    if (pendingSnapshot) setSubTab('music');
  }, [pendingSnapshot]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
      <div className="row-between">
        <div className="pill-grid">
          <button
            type="button"
            id="btn-audio-tab-music"
            className={`pill ${subTab === 'music' ? 'active' : ''}`}
            onClick={() => setSubTab('music')}
          >
            Music Composer (Lyria 3.5)
          </button>
          <button
            type="button"
            id="btn-audio-tab-sfx"
            className={`pill ${subTab === 'sfx' ? 'active' : ''}`}
            onClick={() => setSubTab('sfx')}
          >
            16-Bit SFX Synth Bench (ZzFX)
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0 }}>
        {subTab === 'music' ? (
          <LyriaComposer
            tracks={music}
            rooms={rooms}
            pendingSnapshot={pendingSnapshot}
            onClearSnapshot={onClearSnapshot}
            onAudioChanged={onAudioChanged}
            onSaveRoom={onSaveRoom}
            onToast={onToast}
          />
        ) : (
          <SfxSynthBench
            patches={sfx}
            selectedSfxId={selectedSfxId}
            onSelectSfx={onSelectSfx}
            onAudioChanged={onAudioChanged}
            onToast={onToast}
          />
        )}
      </div>
    </div>
  );
}
