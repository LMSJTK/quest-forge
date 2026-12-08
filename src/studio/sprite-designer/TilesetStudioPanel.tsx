import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Upload, Trash2, Check, Layers } from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ROOM_COLS,
  ROOM_ROWS,
  type CanopyTileId,
  type GroundTerrainId,
  type RoomData,
  type WallTileId,
} from '@shared/types/maps';
import type { TilesetAssetRecord, TilesetBiomePreset } from '@shared/types/tilesets';
import {
  drawCanopyLayer,
  drawGroundLayer,
  drawWallLayer,
} from '@game/systems/tileRenderer';
import { studioApi } from '../api/studioClient';

interface Props {
  tilesets: TilesetAssetRecord[];
  activeRoomName?: string;
  onTilesetsChanged: () => Promise<void>;
  onApplyToActiveRoom: (tilesetId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const BIOME_PRESETS: Array<{ value: TilesetBiomePreset; label: string }> = [
  { value: 'ice', label: 'Frost Cavern / Ice' },
  { value: 'overworld', label: 'Emerald Overworld' },
  { value: 'dungeon', label: 'Ancient Sanctum / Dungeon' },
  { value: 'lava', label: 'Volcanic Ember Core' },
  { value: 'desert', label: 'Sunlit Dune Ruins' },
  { value: 'village', label: 'Village Courtyard' },
];

function buildSamplePreviewRoom(tilesetId: string): RoomData {
  const ground: GroundTerrainId[][] = Array.from({ length: ROOM_ROWS }, (_, y) =>
    Array.from({ length: ROOM_COLS }, (_, x) => {
      if (y >= 10 && x >= 11 && x <= 17) return 'water';
      if ((y === 7 && x >= 2 && x <= 11) || (x === 11 && y >= 3 && y <= 7)) return 'dirt_path';
      if (x <= 8 && y <= 5) return 'stone_floor';
      if (y === 12 && x <= 5) return 'sand';
      return (x + y) % 9 === 0 ? 'tall_grass' : 'grass';
    }),
  );

  const walls: WallTileId[][] = Array.from({ length: ROOM_ROWS }, (_, y) =>
    Array.from({ length: ROOM_COLS }, (_, x) => {
      if (y === 0 || y === ROOM_ROWS - 1 || x === 0 || x === ROOM_COLS - 1) {
        return y === 0 && (x === 9 || x === 10) ? 'door_north' : 'stone_wall';
      }
      if (x >= 3 && x <= 5 && y >= 2 && y <= 3) return 'stone_wall';
      if (x === 16 && y === 3) return 'tree_wall';
      if (x >= 13 && x <= 15 && y === 6) return 'ledge_south';
      return 'none';
    }),
  );

  const canopy: CanopyTileId[][] = Array.from({ length: ROOM_ROWS }, (_, y) =>
    Array.from({ length: ROOM_COLS }, (_, x) => {
      if (x === 16 && y === 2) return 'treetop';
      if (y === 0 && (x === 9 || x === 10)) return 'archway';
      if (x === 10 && y === 11) return 'bridge_overhead';
      return 'none';
    }),
  );

  return {
    id: 'preview_sample',
    name: 'Autotile Sample Showcase',
    biome: 'overworld',
    gridX: 0,
    gridY: 0,
    dungeonId: null,
    musicTrackId: null,
    tilesetId,
    ground,
    walls,
    entities: [],
    canopy,
    portals: [],
    connections: {},
    triggers: [],
    updatedAt: '',
  };
}

export function TilesetStudioPanel({
  tilesets,
  activeRoomName,
  onTilesetsChanged,
  onApplyToActiveRoom,
  onToast,
}: Props) {
  const [selectedId, setSelectedId] = useState<string>(tilesets[0]?.id || '');
  const [name, setName] = useState('Frost Cavern Ice Tileset');
  const [biomePreset, setBiomePreset] = useState<TilesetBiomePreset>('ice');
  const [model, setModel] = useState<'gemini-3-pro-image' | 'gemini-nano-banana-2.1'>('gemini-3-pro-image');
  const [prompt, setPrompt] = useState(
    '16-bit SNES frost cavern tileset with snowy cobblestone paths, shimmering sapphire ice water pools, and crystal stone walls',
  );
  const [snapToPalette, setSnapToPalette] = useState(false);
  const [busy, setBusy] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [atlasImg, setAtlasImg] = useState<HTMLImageElement | null>(null);
  const [animTick, setAnimTick] = useState(0);

  useEffect(() => {
    if (!tilesets.some(t => t.id === selectedId)) {
      setSelectedId(tilesets[0]?.id || '');
    }
  }, [tilesets, selectedId]);

  const selected = useMemo(
    () => tilesets.find(t => t.id === selectedId) || tilesets[0] || null,
    [tilesets, selectedId],
  );

  useEffect(() => {
    if (!selected?.previewPath) {
      setAtlasImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setAtlasImg(img);
    img.onerror = () => setAtlasImg(null);
    img.src = selected.previewPath;
  }, [selected?.id, selected?.previewPath]);

  useEffect(() => {
    const t = setInterval(() => setAnimTick(v => v + 8), 220);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !selected) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const sampleRoom = buildSamplePreviewRoom(selected.id);
    const tex = atlasImg ? { record: selected, image: atlasImg } : null;

    drawGroundLayer(ctx, sampleRoom, animTick, tex);
    drawWallLayer(ctx, sampleRoom, undefined, false, tex);
    drawCanopyLayer(ctx, sampleRoom, undefined, undefined, tex);
  }, [selected, atlasImg, animTick]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await studioApi.generateTileset({
        name: name.trim() || 'Custom Tileset',
        prompt: prompt.trim() || name.trim(),
        biomePreset,
        model,
        snapToPalette,
      });
      await onTilesetsChanged();
      setSelectedId(res.tileset.id);
      onToast(res.note ? `${res.tileset.name} created (${res.note})` : `Generated tileset "${res.tileset.name}"!`);
    } catch (err) {
      onToast(`Tileset generation failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleImportPng = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await studioApi.importTilesetPng({
        name: file.name.replace(/\.[^.]+$/, ''),
        biomePreset,
        pngBase64: dataUrl,
      });
      await onTilesetsChanged();
      setSelectedId(res.tileset.id);
      onToast(`Imported custom sheet "${res.tileset.name}"!`);
    } catch (err) {
      onToast(`Import failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      await studioApi.deleteTileset(id);
      await onTilesetsChanged();
      onToast('Deleted tileset.');
    } catch (err) {
      onToast(`Delete failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="workspace-grid">
      {/* Left: Tileset Catalog */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Autotile Sheets ({tilesets.length})</h2>
        </div>
        <div className="panel-body">
          <div className="asset-list">
            {tilesets.map(ts => (
              <button
                key={ts.id}
                type="button"
                id={`tileset-item-${ts.id}`}
                className={`asset-row ${selected?.id === ts.id ? 'selected' : ''}`}
                onClick={() => setSelectedId(ts.id)}
              >
                <img
                  src={ts.previewPath}
                  alt={ts.name}
                  className="asset-thumb"
                  style={{ width: 48, height: 24, objectFit: 'cover' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {ts.name}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {ts.biomePreset} • 4-bit + 3f water
                  </div>
                </div>
                <span className={`badge ${ts.state}`}>{ts.state === 'approved' ? 'OK' : 'DRF'}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Center: Packed Atlas & Animated 4-Bit Sample Scene */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            4-Bit Autotile Atlas {selected ? `— ${selected.name}` : ''}
          </h2>
          {selected && (
            <button
              type="button"
              id="btn-apply-tileset-to-room"
              className="btn btn-sm btn-emerald"
              disabled={busy}
              onClick={() => onApplyToActiveRoom(selected.id)}
            >
              <Check size={12} /> Apply to {activeRoomName || 'Active Room'}
            </button>
          )}
        </div>
        <div className="panel-body" style={{ alignItems: 'center' }}>
          {selected ? (
            <>
              <div style={{ width: '100%' }}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span className="field-label">
                    Live 4-Bit Connection &amp; 3-Frame Water Preview
                  </span>
                  <span className="text-muted-sm">20×15 Sample Room</span>
                </div>
                <div className="canvas-well">
                  <canvas
                    ref={previewCanvasRef}
                    id="tileset-live-preview-canvas"
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    className="game-canvas-scaled"
                    style={{ maxWidth: 480 }}
                  />
                </div>
              </div>

              <div style={{ width: '100%' }}>
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <span className="field-label">Packed Sprite Sheet ({selected.atlasWidth}×{selected.atlasHeight})</span>
                  <span className="text-muted-sm">Rows: Path(0-15) • Water×3 • Wall(0-15) • Singles • Canopy</span>
                </div>
                <div className="canvas-well">
                  <img
                    id="tileset-atlas-preview-img"
                    src={selected.previewPath}
                    alt={selected.name}
                    className="tileset-atlas-img"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="text-muted-sm">Select or generate a tileset to inspect its 4-bit autotile sheet.</div>
          )}
        </div>
      </section>

      {/* Right: AI Tileset Generator & PNG Importer */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Layers size={13} /> Autotile Builder
          </h2>
        </div>

        <form onSubmit={handleGenerate} className="panel-body">
          <div className="field-group">
            <label className="field-label" htmlFor="input-tileset-name">
              Tileset Name
            </label>
            <input
              id="input-tileset-name"
              className="input"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g., Frost Cavern Ice Tileset"
            />
          </div>

          <div className="row-gap">
            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="select-tileset-biome">
                Biome Theme
              </label>
              <select
                id="select-tileset-biome"
                className="select"
                value={biomePreset}
                onChange={e => setBiomePreset(e.target.value as TilesetBiomePreset)}
              >
                {BIOME_PRESETS.map(b => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group" style={{ flex: 1 }}>
              <label className="field-label" htmlFor="select-tileset-model">
                Gemini Model
              </label>
              <select
                id="select-tileset-model"
                className="select"
                value={model}
                onChange={e => setModel(e.target.value as 'gemini-3-pro-image' | 'gemini-nano-banana-2.1')}
              >
                <option value="gemini-3-pro-image">Gemini 3 Pro Image</option>
                <option value="gemini-nano-banana-2.1">Nano Banana 2.1</option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="textarea-tileset-prompt">
              Tileset Visual Prompt
            </label>
            <textarea
              id="textarea-tileset-prompt"
              className="textarea"
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
            />
          </div>

          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
            <input
              id="toggle-tileset-palette-snap"
              type="checkbox"
              checked={snapToPalette}
              onChange={e => setSnapToPalette(e.target.checked)}
            />
            Snap Atlas Colors to World Bible 32 Palette
          </label>

          <button
            type="submit"
            id="btn-generate-tileset"
            className="btn btn-gold"
            disabled={busy}
          >
            <Sparkles size={14} />
            {busy ? 'Generating 4-Bit Atlas...' : 'Generate 4-Bit Autotile Sheet'}
          </button>

          <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', width: '100%' }} />

          <div className="field-group">
            <span className="field-label">Import Custom Tileset Sheet (256×112 PNG)</span>
            <label className="btn btn-sm btn-sapphire" style={{ cursor: 'pointer', justifyContent: 'center' }}>
              <Upload size={13} /> Import Custom Sheet PNG
              <input
                id="input-import-tileset-png"
                type="file"
                accept="image/png,image/*"
                disabled={busy}
                onChange={handleImportPng}
                style={{ display: 'none' }}
              />
            </label>
          </div>

          {selected && !selected.id.startsWith('tileset_emerald_') && (
            <button
              type="button"
              id="btn-delete-tileset"
              className="btn btn-sm btn-ruby"
              disabled={busy}
              onClick={() => handleDelete(selected.id)}
            >
              <Trash2 size={12} /> Delete Tileset
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
