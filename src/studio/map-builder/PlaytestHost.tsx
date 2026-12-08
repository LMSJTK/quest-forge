import { useEffect, useRef, useState } from 'react';
import { Square, RotateCcw } from 'lucide-react';
import type { GameRuntimeManifest } from '@shared/types/manifest';
import type { RoomData } from '@shared/types/maps';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import type { WorldBible } from '@shared/types/worldBible';
import type { MusicTrackRecord, SfxPatchRecord } from '@shared/types/audio';
import { GameInstance } from '@game/GameInstance';

interface Props {
  room: RoomData;
  allRooms: RoomData[];
  sprites: SpriteAssetRecord[];
  tilesets: TilesetAssetRecord[];
  worldBible: WorldBible;
  music: MusicTrackRecord[];
  sfx: SfxPatchRecord[];
  spawnTile: { x: number; y: number };
  onExit: () => void;
}

export function PlaytestHost({
  room,
  allRooms,
  sprites,
  tilesets,
  worldBible,
  music,
  sfx,
  spawnTile,
  onExit,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameInstance | null>(null);
  const [hudSummary, setHudSummary] = useState<{
    roomName: string;
    hp: number;
    maxHp: number;
    rupees: number;
    smallKeys: number;
    flags: string[];
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const roomsRecord: Record<string, RoomData> = {};
    for (const r of allRooms) roomsRecord[r.id] = r;
    // Ensure live unsaved room edits win
    roomsRecord[room.id] = room;

    const spritesRecord: Record<string, SpriteAssetRecord> = {};
    for (const s of sprites) spritesRecord[s.id] = s;

    const tilesetsRecord: Record<string, TilesetAssetRecord> = {};
    for (const ts of tilesets) tilesetsRecord[ts.id] = ts;

    const sfxRecord: Record<string, SfxPatchRecord> = {};
    for (const patch of sfx) sfxRecord[patch.id] = patch;

    const manifest: GameRuntimeManifest = {
      version: 1,
      exportedAt: new Date().toISOString(),
      worldBible,
      sprites: spritesRecord,
      tilesets: tilesetsRecord,
      rooms: roomsRecord,
      dungeons: {},
      music,
      sfx: sfxRecord,
    };

    const instance = new GameInstance(canvas, {
      manifest,
      initialRoomId: room.id,
      spawnTile,
      useDraftPreviews: true,
      onStateChange: summary => setHudSummary(summary),
    });
    gameRef.current = instance;
    instance.start();

    return () => {
      instance.destroy();
      gameRef.current = null;
    };
  }, [room.id, spawnTile.x, spawnTile.y]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
      <div className="row-between">
        <div className="row-gap">
          <span className="badge approved">LIVE PLAYTEST</span>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {hudSummary?.roomName || room.name} • WASD/Arrows Move • Space/J Sword • K/X Boomerang • E Lift/Talk • Tab Exit
          </span>
        </div>
        <div className="row-gap">
          <button
            type="button"
            id="btn-playtest-reset"
            className="btn btn-sm"
            onClick={() => gameRef.current?.resetAdventure()}
          >
            <RotateCcw size={12} /> Reset
          </button>
          <button
            type="button"
            id="btn-exit-playtest"
            className="btn btn-sm btn-ruby"
            onClick={onExit}
          >
            <Square size={12} /> Exit Playtest (Tab)
          </button>
        </div>
      </div>

      <div className="canvas-well">
        <canvas
          ref={canvasRef}
          id="playtest-game-canvas"
          className="game-canvas-scaled"
          style={{ width: '100%', maxWidth: 640 }}
        />
      </div>
    </div>
  );
}
