import { useCallback, useEffect, useState } from 'react';
import { Plus, Undo2, Redo2, Image as ImageIcon, Layers } from 'lucide-react';
import type { SpriteAssetRecord, SpriteCategory } from '@shared/types/sprites';
import type { TilesetAssetRecord } from '@shared/types/tilesets';
import type { WorldBible } from '@shared/types/worldBible';
import type { DraftSpriteProposal } from '@shared/types/assistant';
import { studioApi } from '../api/studioClient';
import { useUndoHistory } from '../hooks/useUndoHistory';
import { PromptWorkbench } from './PromptWorkbench';
import { PixelHitboxCanvas } from './PixelHitboxCanvas';
import { QuantizeControls } from './QuantizeControls';
import { TilesetStudioPanel } from './TilesetStudioPanel';

interface Props {
  worldBible: WorldBible;
  sprites: SpriteAssetRecord[];
  selectedSpriteId: string;
  onSelectSprite: (id: string) => void;
  onSpritesChanged: () => Promise<void>;
  tilesets: TilesetAssetRecord[];
  activeRoomName?: string;
  onTilesetsChanged: () => Promise<void>;
  onApplyTilesetToActiveRoom: (tilesetId: string) => Promise<void>;
  pendingProposal: DraftSpriteProposal | null;
  onClearProposal: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onToast: (msg: string) => void;
}

interface SpriteEditorDraft {
  sprite: SpriteAssetRecord;
  pendingSheetDataUrl: string | null;
}

const FILTER_TABS: Array<'all' | SpriteCategory> = [
  'all',
  'hero',
  'enemy',
  'boss',
  'npc',
  'prop',
  'item',
];

export function SpriteDesignerView({
  worldBible,
  sprites,
  selectedSpriteId,
  onSelectSprite,
  onSpritesChanged,
  tilesets,
  activeRoomName,
  onTilesetsChanged,
  onApplyTilesetToActiveRoom,
  pendingProposal,
  onClearProposal,
  onDirtyChange,
  onToast,
}: Props) {
  const [designerMode, setDesignerMode] = useState<'sprites' | 'tilesets'>('sprites');
  const [filter, setFilter] = useState<'all' | SpriteCategory>('all');
  const [rightTab, setRightTab] = useState<'prompt' | 'quantize'>(
    pendingProposal ? 'prompt' : 'quantize',
  );
  const [busy, setBusy] = useState(false);

  const serverSprite =
    sprites.find(s => s.id === selectedSpriteId) || sprites[0] || null;

  const {
    value: draft,
    set: setDraft,
    reset: resetDraft,
    markSaved,
    undo,
    redo,
    canUndo,
    canRedo,
    isDirty,
  } = useUndoHistory<SpriteEditorDraft | null>(
    serverSprite
      ? { sprite: structuredClone(serverSprite), pendingSheetDataUrl: null }
      : null,
    50,
  );

  const selectedSprite = draft?.sprite || null;
  const pendingSheetDataUrl = draft?.pendingSheetDataUrl || null;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    resetDraft(
      serverSprite
        ? { sprite: structuredClone(serverSprite), pendingSheetDataUrl: null }
        : null,
    );
  }, [serverSprite?.id, serverSprite?.updatedAt, resetDraft]);

  const filtered = filter === 'all' ? sprites : sprites.filter(s => s.category === filter);

  const handleGenerate = async (payload: Parameters<typeof studioApi.generateSprite>[0]) => {
    setBusy(true);
    try {
      const res = await studioApi.generateSprite(payload);
      await onSpritesChanged();
      onSelectSprite(res.sprite.id);
      setRightTab('quantize');
      onToast(
        res.note
          ? `${res.sprite.name} generated (${res.note})`
          : `${res.sprite.name} generated with ${res.sprite.model}!`,
      );
    } catch (err) {
      onToast(`Generation failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAppendVariant = async (payload: {
    variantKind: 'open' | 'broken' | 'walk' | 'attack' | 'custom';
    prompt?: string;
  }) => {
    if (!selectedSprite) return;
    setBusy(true);
    try {
      const res = await studioApi.appendSpriteVariant(selectedSprite.id, payload);
      markSaved({ sprite: res.sprite, pendingSheetDataUrl: null });
      await onSpritesChanged();
      setRightTab('quantize');
      onToast(
        res.note
          ? `Added frame #${res.sprite.frameCount} (${res.note})`
          : `Stitched companion ${payload.variantKind} frame onto ${res.sprite.name}!`,
      );
    } catch (err) {
      onToast(`Pose append failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRequantize = async (options: Parameters<typeof studioApi.quantizeSprite>[1]) => {
    if (!selectedSprite) return;
    setBusy(true);
    try {
      const res = await studioApi.quantizeSprite(selectedSprite.id, options);
      markSaved({ sprite: res.sprite, pendingSheetDataUrl: null });
      await onSpritesChanged();
      onToast(`Re-quantized ${selectedSprite.name} to ${options.targetWidth}×${options.targetHeight}!`);
    } catch (err) {
      onToast(`Re-quantize failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMetadata = useCallback(
    async (patch: Partial<SpriteAssetRecord> = {}) => {
      if (!selectedSprite) return;
      setBusy(true);
      try {
        if (pendingSheetDataUrl) {
          await studioApi.saveSpritePixels(selectedSprite.id, pendingSheetDataUrl);
        }
        const saved = await studioApi.saveSprite(selectedSprite.id, {
          footBox: selectedSprite.footBox,
          hurtBox: selectedSprite.hurtBox,
          hitBox: selectedSprite.hitBox,
          clips: selectedSprite.clips,
          handAnchors: selectedSprite.handAnchors,
          ...patch,
        });
        markSaved({ sprite: saved, pendingSheetDataUrl: null });
        await onSpritesChanged();
        onToast(`Saved ${saved.name} (${saved.state})`);
      } catch (err) {
        onToast(`Save failed: ${(err as Error).message}`);
      } finally {
        setBusy(false);
      }
    },
    [selectedSprite, pendingSheetDataUrl, markSaved, onSpritesChanged, onToast],
  );

  const handleSavePixelsOnly = useCallback(async () => {
    if (!selectedSprite || !pendingSheetDataUrl) return;
    setBusy(true);
    try {
      const res = await studioApi.saveSpritePixels(selectedSprite.id, pendingSheetDataUrl);
      markSaved({ sprite: res.sprite, pendingSheetDataUrl: null });
      await onSpritesChanged();
      onToast(`Saved touched-up pixels for ${res.sprite.name}!`);
    } catch (err) {
      onToast(`Pixel save failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }, [selectedSprite, pendingSheetDataUrl, markSaved, onSpritesChanged, onToast]);

  useEffect(() => {
    if (designerMode !== 'sprites') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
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
        void handleSaveMetadata({});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [designerMode, undo, redo, handleSaveMetadata]);

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      await studioApi.deleteSprite(id);
      await onSpritesChanged();
      onToast('Deleted sprite draft.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="designer-shell">
      <div className="designer-subbar">
        <div className="designer-subbar-tabs">
          <button
            type="button"
            id="btn-designer-mode-sprites"
            className={`btn btn-sm ${designerMode === 'sprites' ? 'btn-gold' : ''}`}
            onClick={() => setDesignerMode('sprites')}
          >
            <ImageIcon size={13} /> Sprites &amp; Pixel Touch-Up
          </button>
          <button
            type="button"
            id="btn-designer-mode-tilesets"
            className={`btn btn-sm ${designerMode === 'tilesets' ? 'btn-gold' : ''}`}
            onClick={() => setDesignerMode('tilesets')}
          >
            <Layers size={13} /> 4-Bit Autotile Tilesets ({tilesets.length})
          </button>
        </div>
        <span className="text-muted-sm">
          {designerMode === 'sprites'
            ? 'Paint 1px touch-ups, calibrate hitboxes & hand anchors, or append companion frames with Nano Banana 2.1.'
            : 'Generate or import 256×112 4-bit autotile & 3-frame animated water sheets and bind them to rooms.'}
        </span>
      </div>

      {designerMode === 'tilesets' ? (
        <TilesetStudioPanel
          tilesets={tilesets}
          activeRoomName={activeRoomName}
          onTilesetsChanged={onTilesetsChanged}
          onApplyToActiveRoom={onApplyTilesetToActiveRoom}
          onToast={onToast}
        />
      ) : (
        <div className="workspace-grid">
          {/* Left: Asset Browser */}
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Sprite Catalog ({sprites.length})</h2>
              <button
                type="button"
                id="btn-new-sprite-tab"
                className="btn btn-sm btn-gold"
                onClick={() => setRightTab('prompt')}
              >
                <Plus size={12} /> Create
              </button>
            </div>

            <div className="panel-body">
              <div className="pill-grid">
                {FILTER_TABS.map(t => (
                  <button
                    key={t}
                    type="button"
                    className={`pill ${filter === t ? 'active' : ''}`}
                    onClick={() => setFilter(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="asset-list">
                {filtered.map(s => (
                  <button
                    key={s.id}
                    type="button"
                    id={`sprite-item-${s.id}`}
                    className={`asset-row ${selectedSprite?.id === s.id ? 'selected' : ''}`}
                    onClick={() => onSelectSprite(s.id)}
                  >
                    <img src={s.previewPath} alt={s.name} className="asset-thumb" />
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
                        {s.name}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {s.category} • {s.frameWidth}×{s.frameHeight} ({s.frameCount}f)
                      </div>
                    </div>
                    <span className={`badge ${s.state}`}>{s.state === 'approved' ? 'OK' : 'DRF'}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Center: Zoomable Hitbox, Pixel Paint & Clip/Anchor Canvas */}
          <section className="panel">
            <div className="panel-header">
              <div className="row-gap">
                <h2 className="panel-title">
                  Pixel &amp; Hitbox Calibrator {selectedSprite ? `— ${selectedSprite.name}` : ''}
                </h2>
                {isDirty && (
                  <span id="sprite-unsaved-badge" className="dirty-pill">
                    ● Unsaved
                  </span>
                )}
              </div>
              <div className="row-gap">
                <div className="undo-group">
                  <button
                    type="button"
                    id="btn-sprite-undo"
                    className="btn btn-sm btn-icon"
                    disabled={!canUndo}
                    onClick={undo}
                    title="Undo sprite edit (Ctrl+Z)"
                  >
                    <Undo2 size={13} />
                  </button>
                  <button
                    type="button"
                    id="btn-sprite-redo"
                    className="btn btn-sm btn-icon"
                    disabled={!canRedo}
                    onClick={redo}
                    title="Redo sprite edit (Ctrl+Shift+Z)"
                  >
                    <Redo2 size={13} />
                  </button>
                </div>
                {selectedSprite && (
                  <span className="badge">{selectedSprite.entityBehavior}</span>
                )}
              </div>
            </div>
            <div className="panel-body">
              <PixelHitboxCanvas
                sprite={selectedSprite}
                palette={worldBible.palette}
                pendingSheetDataUrl={pendingSheetDataUrl}
                savingPixels={busy}
                onUpdateBoxes={boxes => {
                  setDraft(
                    prev =>
                      prev
                        ? { ...prev, sprite: { ...prev.sprite, ...boxes } }
                        : prev,
                    { coalesceKey: 'sprite-hitbox' },
                  );
                }}
                onUpdatePixels={url => {
                  setDraft(prev =>
                    prev ? { ...prev, pendingSheetDataUrl: url } : prev,
                  );
                }}
                onSavePixels={handleSavePixelsOnly}
                onUpdateClipsAndAnchors={patch => {
                  setDraft(prev =>
                    prev
                      ? { ...prev, sprite: { ...prev.sprite, ...patch } }
                      : prev,
                  );
                }}
              />
            </div>
          </section>

          {/* Right: AI Generator vs Quantizer & Approval */}
          <section className="panel">
            <div className="panel-header">
              <div className="pill-grid">
                <button
                  type="button"
                  id="btn-sprite-subtab-quantize"
                  className={`pill ${rightTab === 'quantize' && !pendingProposal ? 'active' : ''}`}
                  onClick={() => setRightTab('quantize')}
                >
                  Quantize &amp; Approve
                </button>
                <button
                  type="button"
                  id="btn-sprite-subtab-prompt"
                  className={`pill ${rightTab === 'prompt' || pendingProposal ? 'active' : ''}`}
                  onClick={() => setRightTab('prompt')}
                >
                  AI Generator
                </button>
              </div>
            </div>

            {rightTab === 'prompt' || pendingProposal ? (
              <PromptWorkbench
                worldBible={worldBible}
                sprites={sprites}
                selectedSprite={selectedSprite}
                pendingProposal={pendingProposal}
                onClearProposal={onClearProposal}
                onGenerate={handleGenerate}
                onAppendVariant={handleAppendVariant}
                generating={busy}
              />
            ) : (
              <QuantizeControls
                sprite={selectedSprite}
                onRequantize={handleRequantize}
                onSaveMetadata={handleSaveMetadata}
                onDelete={handleDelete}
                busy={busy}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
