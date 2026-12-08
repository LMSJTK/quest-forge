import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw, Save } from 'lucide-react';
import type { GameRuntimeManifest } from '@shared/types/manifest';
import { GameInstance } from '@game/GameInstance';

interface Props {
  title?: string;
  fallbackManifest?: GameRuntimeManifest;
}

export function StandaloneGameView({
  title,
  fallbackManifest,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameInstance | null>(null);
  const fallbackRef = useRef<GameRuntimeManifest | undefined>(fallbackManifest);
  fallbackRef.current = fallbackManifest;
  const [muted, setMuted] = useState(false);
  const [loadedTitle, setLoadedTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    roomName: string;
    hp: number;
    maxHp: number;
    rupees: number;
    smallKeys: number;
    bigKeys: number;
    flags: string[];
    items: string[];
    savedAt?: string | null;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;

    GameInstance.fromManifestUrl('./game-data/manifest.json', canvas, {
      enablePersistence: true,
      onStateChange: s => setStatus(s),
    })
      .then(instance => {
        if (disposed) {
          instance.destroy();
          return;
        }
        gameRef.current = instance;
        const worldTitle = instance.getWorldTitle();
        setLoadedTitle(worldTitle);
        if (!fallbackRef.current) {
          document.title = worldTitle;
        }
        instance.start();
      })
      .catch(err => {
        if (disposed) return;
        if (fallbackRef.current) {
          const instance = new GameInstance(canvas, {
            manifest: fallbackRef.current,
            useDraftPreviews: true,
            enablePersistence: true,
            onStateChange: s => setStatus(s),
          });
          gameRef.current = instance;
          const worldTitle = instance.getWorldTitle();
          setLoadedTitle(worldTitle);
          instance.start();
          return;
        }
        setError((err as Error).message);
      });

    return () => {
      disposed = true;
      gameRef.current?.destroy();
      gameRef.current = null;
    };
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameRef.current?.setMuted(next);
  };

  const displayTitle = title || loadedTitle || 'Quest Forge Cartridge';

  const savedLabel = status?.savedAt
    ? `Saved ${new Date(status.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
    : null;

  return (
    <div className="play-stage">
      <div className="row-between" style={{ width: 'min(820px, 100%)', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <strong
            id="standalone-game-title"
            style={{ fontFamily: 'var(--font-pixel)', fontSize: 14, color: 'var(--gold)' }}
          >
            {displayTitle}
          </strong>
          {status && (
            <span style={{ marginLeft: 12, fontSize: 12, color: 'var(--text-secondary)' }}>
              {status.roomName} • Items: {status.items.join(', ')}
              {savedLabel ? ` • ${savedLabel}` : ''}
            </span>
          )}
        </div>
        <div className="row-gap">
          <button type="button" id="btn-play-mute" className="btn btn-sm" onClick={toggleMute}>
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            {muted ? 'Unmute' : 'Audio On'}
          </button>
          <button
            type="button"
            id="btn-play-save"
            className="btn btn-sm btn-emerald"
            onClick={() => gameRef.current?.saveCheckpoint()}
          >
            <Save size={13} /> Save Now
          </button>
          <button
            type="button"
            id="btn-play-reset"
            className="btn btn-sm"
            onClick={() => gameRef.current?.resetAdventure()}
          >
            <RotateCcw size={13} /> New Adventure
          </button>
        </div>
      </div>

      {error ? (
        <div className="proposal-warning">Failed to load game bundle: {error}</div>
      ) : (
        <div className="game-screen-frame">
          <canvas ref={canvasRef} id="standalone-game-canvas" className="game-canvas-scaled" />
        </div>
      )}

      <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
        Controls: <strong>WASD / Arrow Keys</strong> Move &amp; Hop Ledges •{' '}
        <strong>Space / J</strong> Sword • <strong>K / X</strong> Boomerang •{' '}
        <strong>E / Enter</strong> Lift Pots, Open Chests &amp; Talk (Gamepad supported)
      </div>
    </div>
  );
}
