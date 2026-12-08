import { Eye, EyeOff, Trash2 } from 'lucide-react';
import type { PlacedEntity, RoomData } from '@shared/types/maps';
import type { MusicTrackRecord } from '@shared/types/audio';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import type { MapLayerName } from './RoomTileCanvas';

interface Props {
  room: RoomData;
  music: MusicTrackRecord[];
  tilesets: TilesetAssetRecord[];
  activeLayer: MapLayerName;
  onSelectLayer: (layer: MapLayerName) => void;
  visibleLayers: Record<MapLayerName, boolean>;
  onToggleLayerVisibility: (layer: MapLayerName) => void;
  showOverlays: boolean;
  onToggleOverlays: () => void;
  selectedEntity: PlacedEntity | null;
  onUpdateRoom: (next: RoomData) => void;
  onDeleteEntity: (entityId: string) => void;
}

const LAYERS: Array<{ id: MapLayerName; label: string; hint: string }> = [
  { id: 'ground', label: '1. Ground', hint: 'Autotiled grass, path, water, stone' },
  { id: 'walls', label: '2. Walls & Ledges', hint: 'Blockers, pits & one-way hop ledges' },
  { id: 'entities', label: '3. Props & Entities', hint: 'Pots, bushes, chests, NPCs, foes' },
  { id: 'canopy', label: '4. Overhead Canopy', hint: 'Treetops, roofs & bridge arches' },
];

export function LayerInspector({
  room,
  music,
  tilesets,
  activeLayer,
  onSelectLayer,
  visibleLayers,
  onToggleLayerVisibility,
  showOverlays,
  onToggleOverlays,
  selectedEntity,
  onUpdateRoom,
  onDeleteEntity,
}: Props) {
  return (
    <div className="panel-body">
      <div className="field-group">
        <span className="field-label">4-Layer Tile Stack</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {LAYERS.map(layer => (
            <div
              key={layer.id}
              className={`asset-row ${activeLayer === layer.id ? 'selected' : ''}`}
              style={{ justifyContent: 'space-between', padding: '6px 8px' }}
            >
              <button
                type="button"
                id={`btn-layer-${layer.id}`}
                onClick={() => onSelectLayer(layer.id)}
                style={{
                  background: 'transparent',
                  border: 0,
                  textAlign: 'left',
                  flex: 1,
                  padding: 0,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600 }}>{layer.label}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{layer.hint}</div>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => onToggleLayerVisibility(layer.id)}
                title={visibleLayers[layer.id] ? 'Hide layer' : 'Show layer'}
              >
                {visibleLayers[layer.id] ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
            </div>
          ))}
        </div>
      </div>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
        <input
          id="map-toggle-overlays"
          type="checkbox"
          checked={showOverlays}
          onChange={onToggleOverlays}
        />
        Show 16×16 Grid &amp; Portal Links
      </label>

      <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', width: '100%' }} />

      <div className="field-group">
        <label className="field-label" htmlFor="room-name-input">
          Room Name
        </label>
        <input
          id="room-name-input"
          className="input"
          value={room.name}
          onChange={e => onUpdateRoom({ ...room, name: e.target.value })}
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="room-tileset-select">
          Room Tileset Sheet (4-Bit Autotile)
        </label>
        <select
          id="room-tileset-select"
          className="select"
          value={room.tilesetId || ''}
          onChange={e => onUpdateRoom({ ...room, tilesetId: e.target.value || null })}
        >
          <option value="">Procedural 16-Bit Colors (Default)</option>
          {tilesets.map(ts => (
            <option key={ts.id} value={ts.id}>
              {ts.name} ({ts.biomePreset})
            </option>
          ))}
        </select>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="room-music-select">
          Room Soundtrack
        </label>
        <select
          id="room-music-select"
          className="select"
          value={room.musicTrackId || ''}
          onChange={e => onUpdateRoom({ ...room, musicTrackId: e.target.value || null })}
        >
          <option value="">Silent / Ambient</option>
          {music.map(m => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.tempo} BPM)
            </option>
          ))}
        </select>
      </div>

      {selectedEntity ? (
        <div
          style={{
            padding: 10,
            borderRadius: 6,
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div className="row-between">
            <span className="field-label">Selected: {selectedEntity.kind}</span>
            <button
              type="button"
              className="btn btn-sm btn-ruby"
              onClick={() => onDeleteEntity(selectedEntity.id)}
            >
              <Trash2 size={11} /> Remove
            </button>
          </div>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
            Tile ({selectedEntity.tx}, {selectedEntity.ty}) • {selectedEntity.spriteId}
          </div>
          {selectedEntity.kind === 'chest' && (
            <label className="field-group">
              <span className="field-label">Chest Reward Item</span>
              <input
                className="input"
                value={selectedEntity.contentsItemId || ''}
                onChange={e => {
                  const next = room.entities.map(ent =>
                    ent.id === selectedEntity.id ? { ...ent, contentsItemId: e.target.value } : ent,
                  );
                  onUpdateRoom({ ...room, entities: next });
                }}
              />
            </label>
          )}
          {(selectedEntity.kind === 'sign' || selectedEntity.kind === 'npc') && (
            <label className="field-group">
              <span className="field-label">Dialog Lines (1 per line)</span>
              <textarea
                className="textarea"
                value={(selectedEntity.dialogLines || []).join('\n')}
                onChange={e => {
                  const lines = e.target.value.split('\n');
                  const next = room.entities.map(ent =>
                    ent.id === selectedEntity.id ? { ...ent, dialogLines: lines } : ent,
                  );
                  onUpdateRoom({ ...room, entities: next });
                }}
              />
            </label>
          )}
        </div>
      ) : (
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          Room Entities: {room.entities.length} • Portals: {room.portals.length} • Rules: {room.triggers.length}
        </div>
      )}
    </div>
  );
}
