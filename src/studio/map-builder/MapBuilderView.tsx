import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Save,
  Music,
  Plus,
  Paintbrush,
  PaintBucket,
  Eraser,
  Search,
  Undo2,
  Redo2,
} from 'lucide-react';
import {
  ROOM_COLS,
  ROOM_ROWS,
  type CanopyTileId,
  type GroundTerrainId,
  type PlacedEntity,
  type PlacedEntityKind,
  type RoomData,
  type WallTileId,
} from '@shared/types/maps';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import type { WorldBible } from '@shared/types/worldBible';
import type { MusicTrackRecord, SfxPatchRecord } from '@shared/types/audio';
import { studioApi } from '../api/studioClient';
import { useUndoHistory } from '../hooks/useUndoHistory';
import { LayerInspector } from './LayerInspector';
import { PlaytestHost } from './PlaytestHost';
import { RoomTileCanvas, type MapLayerName, type PaintTool } from './RoomTileCanvas';

interface Props {
  rooms: RoomData[];
  activeRoomId: string;
  onSelectRoom: (id: string) => void;
  onRoomsChanged: () => Promise<void>;
  sprites: SpriteAssetRecord[];
  tilesets: TilesetAssetRecord[];
  worldBible: WorldBible;
  music: MusicTrackRecord[];
  sfx: SfxPatchRecord[];
  onScoreMapSnapshot: (snapshotBase64: string, room: RoomData) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onToast: (msg: string) => void;
}

const GROUND_PALETTE: Array<{ id: GroundTerrainId; label: string }> = [
  { id: 'grass', label: 'Grass' },
  { id: 'tall_grass', label: 'Tall Grass' },
  { id: 'dirt_path', label: 'Dirt Path' },
  { id: 'water', label: 'Water' },
  { id: 'stone_floor', label: 'Dungeon Stone' },
  { id: 'deep_stone', label: 'Deep Tile' },
  { id: 'wood_floor', label: 'Wood Plank' },
  { id: 'sand', label: 'Sand' },
];

const WALL_PALETTE: Array<{ id: WallTileId; label: string }> = [
  { id: 'none', label: 'Open (Clear)' },
  { id: 'stone_wall', label: 'Stone Wall' },
  { id: 'tree_wall', label: 'Forest Tree' },
  { id: 'cliff_wall', label: 'Cliff Wall' },
  { id: 'pit', label: 'Pit' },
  { id: 'water_blocker', label: 'Water Blocker' },
  { id: 'ledge_south', label: 'Hop Ledge ↓' },
  { id: 'ledge_east', label: 'Hop Ledge →' },
  { id: 'ledge_west', label: 'Hop Ledge ←' },
];

const CANOPY_PALETTE: Array<{ id: CanopyTileId; label: string }> = [
  { id: 'none', label: 'Clear Canopy' },
  { id: 'treetop', label: 'Treetop' },
  { id: 'archway', label: 'Stone Arch' },
  { id: 'bridge_overhead', label: 'Bridge Rail' },
  { id: 'roof_overhang', label: 'Cottage Roof' },
];

const ENTITY_PALETTE: Array<{ kind: PlacedEntityKind; spriteId: string; label: string }> = [
  { kind: 'pot', spriteId: 'prop_pot', label: 'Clay Pot' },
  { kind: 'bush', spriteId: 'prop_bush', label: 'Berry Bush' },
  { kind: 'chest', spriteId: 'prop_chest', label: 'Treasure Chest' },
  { kind: 'push_block', spriteId: 'prop_push_block', label: 'Push Block' },
  { kind: 'floor_switch', spriteId: 'prop_floor_switch', label: 'Floor Switch' },
  { kind: 'sign', spriteId: 'prop_sign', label: 'Trail Sign' },
  { kind: 'enemy', spriteId: 'enemy_slime', label: 'Meadow Slime' },
  { kind: 'enemy', spriteId: 'enemy_octorok', label: 'Red Octorok' },
  { kind: 'enemy', spriteId: 'enemy_stalfos', label: 'Sanctum Stalfos' },
  { kind: 'boss', spriteId: 'boss_moss_golem', label: 'Boss Golem' },
  { kind: 'npc', spriteId: 'npc_elder', label: 'Elder Rowan' },
];

export function MapBuilderView({
  rooms,
  activeRoomId,
  onSelectRoom,
  onRoomsChanged,
  sprites,
  tilesets,
  worldBible,
  music,
  sfx,
  onScoreMapSnapshot,
  onDirtyChange,
  onToast,
}: Props) {
  const serverRoom = rooms.find(r => r.id === activeRoomId) || rooms[0];
  const {
    value: draftRoom,
    set: setDraftRoom,
    reset: resetDraftRoom,
    markSaved,
    undo,
    redo,
    canUndo,
    canRedo,
    isDirty,
  } = useUndoHistory<RoomData | null>(serverRoom ? structuredClone(serverRoom) : null, 50);
  const [activeLayer, setActiveLayer] = useState<MapLayerName>('ground');
  const [tool, setTool] = useState<PaintTool>('brush');
  const [groundBrush, setGroundBrush] = useState<GroundTerrainId>('dirt_path');
  const [wallBrush, setWallBrush] = useState<WallTileId>('ledge_south');
  const [canopyBrush, setCanopyBrush] = useState<CanopyTileId>('treetop');
  const [entityBrushIdx, setEntityBrushIdx] = useState(0);
  const [visibleLayers, setVisibleLayers] = useState<Record<MapLayerName, boolean>>({
    ground: true,
    walls: true,
    entities: true,
    canopy: true,
  });
  const [showOverlays, setShowOverlays] = useState(true);
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [playtesting, setPlaytesting] = useState(false);
  const [playtestSpawn, setPlaytestSpawn] = useState<{ x: number; y: number }>({ x: 9, y: 9 });
  const [saving, setSaving] = useState(false);
  const canvasExportRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (serverRoom) {
      resetDraftRoom(structuredClone(serverRoom));
      setSelectedEntityId(null);
    }
  }, [serverRoom?.id, serverRoom?.updatedAt, resetDraftRoom]);

  const saveRoomDraft = async (roomToSave: RoomData | null) => {
    if (!roomToSave) return;
    setSaving(true);
    try {
      const saved = await studioApi.saveRoom(roomToSave);
      markSaved(saved);
      await onRoomsChanged();
      onToast(`Saved "${roomToSave.name}"!`);
    } catch (err) {
      onToast(`Failed to save room: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  // Global Tab-to-Playtest & Undo/Redo/Save shortcuts when not editing a text field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Tab') {
        e.preventDefault();
        if (!playtesting) {
          setPlaytestSpawn(hoveredTile || { x: 9, y: 9 });
        }
        setPlaytesting(p => !p);
        return;
      }

      if (playtesting) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      } else if (key === 's') {
        e.preventDefault();
        void saveRoomDraft(draftRoom);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playtesting, hoveredTile, undo, redo, draftRoom]);

  if (!draftRoom) {
    return <div className="panel-body">Loading rooms...</div>;
  }

  const togglePlaytest = () => {
    if (!playtesting) {
      setPlaytestSpawn(hoveredTile || { x: 9, y: 9 });
    }
    setPlaytesting(p => !p);
  };

  const floodFillGrid = <T extends string>(grid: T[][], sx: number, sy: number, target: T, replacement: T): T[][] => {
    if (target === replacement) return grid;
    const copy = grid.map(row => [...row]);
    const queue: Array<[number, number]> = [[sx, sy]];
    const seen = new Set<string>();
    while (queue.length > 0) {
      const [x, y] = queue.shift()!;
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (x < 0 || y < 0 || x >= ROOM_COLS || y >= ROOM_ROWS) continue;
      if (copy[y][x] !== target) continue;
      copy[y][x] = replacement;
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return copy;
  };

  const handleTileAction = (tx: number, ty: number) => {
    if (tool === 'inspect') {
      const hit = draftRoom.entities.find(e => e.tx === tx && e.ty === ty);
      setSelectedEntityId(hit ? hit.id : null);
      return;
    }

    if (activeLayer === 'ground') {
      const val: GroundTerrainId = tool === 'erase' ? 'grass' : groundBrush;
      if (tool !== 'fill' && draftRoom.ground[ty][tx] === val) return;
      if (tool === 'fill' && draftRoom.ground[ty][tx] === val) return;
      const next =
        tool === 'fill'
          ? floodFillGrid(draftRoom.ground, tx, ty, draftRoom.ground[ty][tx], val)
          : draftRoom.ground.map((row, y) => (y === ty ? row.map((c, x) => (x === tx ? val : c)) : row));
      setDraftRoom(
        { ...draftRoom, ground: next },
        tool === 'fill' ? undefined : { coalesceKey: 'map-paint-ground' },
      );
    } else if (activeLayer === 'walls') {
      const val: WallTileId = tool === 'erase' ? 'none' : wallBrush;
      if (tool !== 'fill' && draftRoom.walls[ty][tx] === val) return;
      if (tool === 'fill' && draftRoom.walls[ty][tx] === val) return;
      const next =
        tool === 'fill'
          ? floodFillGrid(draftRoom.walls, tx, ty, draftRoom.walls[ty][tx], val)
          : draftRoom.walls.map((row, y) => (y === ty ? row.map((c, x) => (x === tx ? val : c)) : row));
      setDraftRoom(
        { ...draftRoom, walls: next },
        tool === 'fill' ? undefined : { coalesceKey: 'map-paint-walls' },
      );
    } else if (activeLayer === 'canopy') {
      const val: CanopyTileId = tool === 'erase' ? 'none' : canopyBrush;
      if (tool !== 'fill' && draftRoom.canopy[ty][tx] === val) return;
      if (tool === 'fill' && draftRoom.canopy[ty][tx] === val) return;
      const next =
        tool === 'fill'
          ? floodFillGrid(draftRoom.canopy, tx, ty, draftRoom.canopy[ty][tx], val)
          : draftRoom.canopy.map((row, y) => (y === ty ? row.map((c, x) => (x === tx ? val : c)) : row));
      setDraftRoom(
        { ...draftRoom, canopy: next },
        tool === 'fill' ? undefined : { coalesceKey: 'map-paint-canopy' },
      );
    } else if (activeLayer === 'entities') {
      if (tool === 'erase') {
        if (!draftRoom.entities.some(e => e.tx === tx && e.ty === ty)) return;
        setDraftRoom({
          ...draftRoom,
          entities: draftRoom.entities.filter(e => !(e.tx === tx && e.ty === ty)),
        });
        return;
      }
      const existing = draftRoom.entities.find(e => e.tx === tx && e.ty === ty);
      if (existing) {
        setSelectedEntityId(existing.id);
        return;
      }
      const spec = ENTITY_PALETTE[entityBrushIdx] || ENTITY_PALETTE[0];
      const newEnt: PlacedEntity = {
        id: `ent_${Date.now()}_${tx}_${ty}`,
        kind: spec.kind,
        spriteId: spec.spriteId,
        tx,
        ty,
        name: spec.label,
        dropTable: ['rupee', 'heart'],
        contentsItemId: spec.kind === 'chest' ? 'boomerang' : undefined,
        dialogLines: spec.kind === 'sign' || spec.kind === 'npc' ? ['Welcome, Adventurer!'] : undefined,
      };
      setDraftRoom({
        ...draftRoom,
        entities: [...draftRoom.entities, newEnt],
      });
      setSelectedEntityId(newEnt.id);
    }
  };

  const handleSaveRoom = () => saveRoomDraft(draftRoom);

  const handleCreateConnectedRoom = async (direction: 'north' | 'south' | 'east' | 'west') => {
    const newRoom = await studioApi.createRoom({
      name: `${draftRoom.name} (${direction.toUpperCase()})`,
      biome: draftRoom.biome,
      connectFromRoomId: draftRoom.id,
      direction,
    });
    await onRoomsChanged();
    onSelectRoom(newRoom.id);
    onToast(`Created connected room "${newRoom.name}"!`);
  };

  const handleScoreThisMap = () => {
    const canvas = canvasExportRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onScoreMapSnapshot(dataUrl, draftRoom);
  };

  // Combine standard entity palette with any custom draft sprites the kids created
  const customPlaceables = sprites
    .filter(s => !ENTITY_PALETTE.some(p => p.spriteId === s.id) && s.category !== 'tileset' && s.category !== 'hero')
    .map(s => ({
      kind: (s.category === 'boss' ? 'boss' : s.category === 'enemy' ? 'enemy' : s.category === 'npc' ? 'npc' : 'pot') as PlacedEntityKind,
      spriteId: s.id,
      label: s.name,
    }));
  const allEntityChoices = [...ENTITY_PALETTE, ...customPlaceables];

  const selectedEntity = draftRoom.entities.find(e => e.id === selectedEntityId) || null;

  return (
    <div className="workspace-grid">
      {/* Left: Room Selector & Tile/Entity Brushes */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">World Rooms ({rooms.length})</h2>
        </div>
        <div className="panel-body">
          <div className="asset-list" style={{ maxHeight: 165, overflowY: 'auto' }}>
            {rooms.map(r => (
              <button
                key={r.id}
                type="button"
                id={`room-list-${r.id}`}
                className={`asset-row ${r.id === draftRoom.id ? 'selected' : ''}`}
                onClick={() => {
                  setPlaytesting(false);
                  onSelectRoom(r.id);
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{r.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {r.biome} • grid ({r.gridX},{r.gridY})
                  </div>
                </div>
                <span className="badge">{r.entities.length}</span>
              </button>
            ))}
          </div>

          <div>
            <span className="field-label">+ Add Connected Room</span>
            <div className="pill-grid" style={{ marginTop: 6 }}>
              {(['north', 'south', 'east', 'west'] as const).map(dir => (
                <button
                  key={dir}
                  type="button"
                  id={`btn-add-room-${dir}`}
                  className="btn btn-sm"
                  disabled={Boolean(draftRoom.connections[dir])}
                  onClick={() => handleCreateConnectedRoom(dir)}
                >
                  <Plus size={11} /> {dir.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', width: '100%' }} />

          <div className="field-group">
            <span className="field-label">Tools</span>
            <div className="pill-grid">
              <button
                type="button"
                id="btn-tool-brush"
                className={`pill ${tool === 'brush' ? 'active' : ''}`}
                onClick={() => setTool('brush')}
              >
                <Paintbrush size={11} /> Brush
              </button>
              <button
                type="button"
                id="btn-tool-fill"
                className={`pill ${tool === 'fill' ? 'active' : ''}`}
                onClick={() => setTool('fill')}
              >
                <PaintBucket size={11} /> Fill
              </button>
              <button
                type="button"
                id="btn-tool-erase"
                className={`pill ${tool === 'erase' ? 'active' : ''}`}
                onClick={() => setTool('erase')}
              >
                <Eraser size={11} /> Erase
              </button>
              <button
                type="button"
                id="btn-tool-inspect"
                className={`pill ${tool === 'inspect' ? 'active' : ''}`}
                onClick={() => setTool('inspect')}
              >
                <Search size={11} /> Select
              </button>
            </div>
          </div>

          {activeLayer === 'ground' && (
            <div className="field-group">
              <span className="field-label">Ground Terrain (Autotiled)</span>
              <div className="pill-grid">
                {GROUND_PALETTE.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    id={`palette-ground-${t.id}`}
                    className={`pill ${groundBrush === t.id ? 'active' : ''}`}
                    onClick={() => {
                      setTool('brush');
                      setGroundBrush(t.id);
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeLayer === 'walls' && (
            <div className="field-group">
              <span className="field-label">Walls &amp; One-Way Ledges</span>
              <div className="pill-grid">
                {WALL_PALETTE.map(w => (
                  <button
                    key={w.id}
                    type="button"
                    id={`palette-wall-${w.id}`}
                    className={`pill ${wallBrush === w.id ? 'active' : ''}`}
                    onClick={() => {
                      setTool('brush');
                      setWallBrush(w.id);
                    }}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeLayer === 'canopy' && (
            <div className="field-group">
              <span className="field-label">Overhead Canopy</span>
              <div className="pill-grid">
                {CANOPY_PALETTE.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    id={`palette-canopy-${c.id}`}
                    className={`pill ${canopyBrush === c.id ? 'active' : ''}`}
                    onClick={() => {
                      setTool('brush');
                      setCanopyBrush(c.id);
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeLayer === 'entities' && (
            <div className="field-group">
              <span className="field-label">Props, NPCs &amp; Monsters</span>
              <div className="pill-grid">
                {allEntityChoices.map((ent, idx) => (
                  <button
                    key={`${ent.spriteId}-${idx}`}
                    type="button"
                    className={`pill ${entityBrushIdx === idx ? 'active' : ''}`}
                    onClick={() => {
                      setTool('brush');
                      setEntityBrushIdx(idx);
                    }}
                  >
                    {ent.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Center: Room Canvas or Live Tab Playtest */}
      <section className="panel">
        <div className="panel-header">
          <div className="row-gap">
            <h2 className="panel-title">
              {draftRoom.name} ({ROOM_COLS}×{ROOM_ROWS})
            </h2>
            {isDirty && (
              <span id="map-unsaved-badge" className="dirty-pill">
                ● Unsaved
              </span>
            )}
          </div>
          <div className="row-gap">
            <div className="undo-group">
              <button
                type="button"
                id="btn-map-undo"
                className="btn btn-sm btn-icon"
                disabled={!canUndo || playtesting}
                onClick={undo}
                title="Undo tile edit (Ctrl+Z)"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                id="btn-map-redo"
                className="btn btn-sm btn-icon"
                disabled={!canRedo || playtesting}
                onClick={redo}
                title="Redo tile edit (Ctrl+Shift+Z)"
              >
                <Redo2 size={13} />
              </button>
            </div>
            <button
              type="button"
              id="btn-score-map"
              className="btn btn-sm btn-sapphire"
              disabled={playtesting}
              onClick={handleScoreThisMap}
              title="Send a PNG snapshot of this room directly to Lyria 3.5"
            >
              <Music size={12} /> Score This Map!
            </button>
            <button
              type="button"
              id="btn-toggle-playtest"
              className={`btn btn-sm ${playtesting ? 'btn-ruby' : 'btn-emerald'}`}
              onClick={togglePlaytest}
            >
              <Play size={12} /> {playtesting ? 'Stop Playtest (Tab)' : 'Playtest Room (Tab)'}
            </button>
            <button
              type="button"
              id="btn-save-room"
              className="btn btn-sm btn-gold"
              disabled={saving}
              onClick={handleSaveRoom}
            >
              <Save size={12} /> {saving ? 'Saving...' : 'Save Room'}
            </button>
          </div>
        </div>

        <div className="panel-body">
          {playtesting ? (
            <PlaytestHost
              room={draftRoom}
              allRooms={rooms}
              sprites={sprites}
              tilesets={tilesets}
              worldBible={worldBible}
              music={music}
              sfx={sfx}
              spawnTile={playtestSpawn}
              onExit={() => setPlaytesting(false)}
            />
          ) : (
            <div className="canvas-well">
              <RoomTileCanvas
                room={draftRoom}
                sprites={sprites}
                tilesets={tilesets}
                activeLayer={activeLayer}
                tool={tool}
                visibleLayers={visibleLayers}
                showOverlays={showOverlays}
                hoveredTile={hoveredTile}
                onHoverTile={setHoveredTile}
                onTileAction={handleTileAction}
                canvasExportRef={canvasExportRef}
              />
              <div className="row-between" style={{ width: '100%', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>
                  Active Layer: <strong>{activeLayer}</strong> • Hover:{' '}
                  {hoveredTile ? `(${hoveredTile.x}, ${hoveredTile.y})` : '—'}
                </span>
                <span>Press Tab to drop Hero on hovered tile &amp; playtest instantly</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right: 4-Layer Inspector */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Layers &amp; Entities</h2>
        </div>
        <LayerInspector
          room={draftRoom}
          music={music}
          tilesets={tilesets}
          activeLayer={activeLayer}
          onSelectLayer={setActiveLayer}
          visibleLayers={visibleLayers}
          onToggleLayerVisibility={layer =>
            setVisibleLayers(prev => ({ ...prev, [layer]: !prev[layer] }))
          }
          showOverlays={showOverlays}
          onToggleOverlays={() => setShowOverlays(v => !v)}
          selectedEntity={selectedEntity}
          onUpdateRoom={setDraftRoom}
          onDeleteEntity={id => {
            setDraftRoom({
              ...draftRoom,
              entities: draftRoom.entities.filter(e => e.id !== id),
            });
            setSelectedEntityId(null);
          }}
        />
      </section>
    </div>
  );
}
