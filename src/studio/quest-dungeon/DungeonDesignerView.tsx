import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert, Save, ExternalLink, Undo2, Redo2 } from 'lucide-react';
import type {
  DoorLockType,
  DungeonDoorEdge,
  DungeonGraph,
  DungeonRoomNode,
  DungeonRoomRewardType,
} from '@shared/types/dungeons';
import type { RoomData } from '@shared/types/maps';
import type { WorldBible } from '@shared/types/worldBible';
import { validateDungeonReachability } from '@shared/validators/dungeonReachability';
import { studioApi } from '../api/studioClient';
import { useUndoHistory } from '../hooks/useUndoHistory';
import { RoomNodeGraph } from './RoomNodeGraph';
import { TriggerCardEditor } from './TriggerCardEditor';
import { NpcDialogModal } from './NpcDialogModal';

interface Props {
  dungeons: DungeonGraph[];
  activeDungeonId: string;
  onSelectDungeon: (id: string) => void;
  onDungeonsChanged: () => Promise<void>;
  rooms: RoomData[];
  onSaveRoom: (room: RoomData) => Promise<void>;
  onJumpToRoom: (roomId: string) => void;
  worldBible: WorldBible;
  onSaveWorldBible: (next: WorldBible) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onToast: (msg: string) => void;
}

const DOOR_LOCKS: Array<{ value: DoorLockType; label: string }> = [
  { value: 'open', label: 'Open Passage' },
  { value: 'small_key', label: 'Small Key Door' },
  { value: 'shutter_enemies', label: 'Shutter (Clear Enemies)' },
  { value: 'shutter_switch', label: 'Shutter (Floor Switch)' },
  { value: 'big_key', label: 'Big Key (Boss Door)' },
  { value: 'item_boomerang', label: 'Item Gate: Boomerang' },
  { value: 'item_bombs', label: 'Item Gate: Bombs' },
  { value: 'item_bow', label: 'Item Gate: Bow' },
  { value: 'item_lantern', label: 'Item Gate: Lantern' },
  { value: 'item_hookshot', label: 'Item Gate: Hookshot' },
];

export function DungeonDesignerView({
  dungeons,
  activeDungeonId,
  onSelectDungeon,
  onDungeonsChanged,
  rooms,
  onSaveRoom,
  onJumpToRoom,
  worldBible,
  onSaveWorldBible,
  onDirtyChange,
  onToast,
}: Props) {
  const serverDungeon = dungeons.find(d => d.id === activeDungeonId) || dungeons[0];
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
  } = useUndoHistory<DungeonGraph | null>(
    serverDungeon ? structuredClone(serverDungeon) : null,
    50,
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [rightPanelMode, setRightPanelMode] = useState<'graph-inspector' | 'triggers' | 'npc'>('graph-inspector');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (serverDungeon) {
      resetDraft(structuredClone(serverDungeon));
      setSelectedNodeId(serverDungeon.nodes[0]?.id || null);
      setSelectedEdgeId(serverDungeon.edges[0]?.id || null);
    }
  }, [serverDungeon?.id, serverDungeon?.updatedAt, resetDraft]);

  const handleSaveDungeon = useCallback(async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await studioApi.saveDungeon(draft);
      markSaved(res.dungeon);
      await onDungeonsChanged();
      onToast(`Saved dungeon "${draft.name}"!`);
    } catch (err) {
      onToast(`Failed to save dungeon: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  }, [draft, markSaved, onDungeonsChanged, onToast]);

  useEffect(() => {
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
        void handleSaveDungeon();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, handleSaveDungeon]);

  if (!draft) {
    return <div className="panel-body">Loading dungeon graphs...</div>;
  }

  const validation = validateDungeonReachability(draft);
  const selectedNode = draft.nodes.find(n => n.id === selectedNodeId) || null;
  const selectedEdge = draft.edges.find(e => e.id === selectedEdgeId) || null;
  const activeRoom =
    (selectedNode && rooms.find(r => r.id === selectedNode.roomId)) ||
    rooms.find(r => r.id === draft.entranceRoomId) ||
    rooms[0];

  const handleUpdateEdgeLock = (edgeId: string, lockType: DoorLockType) => {
    setDraft(prev =>
      prev
        ? {
            ...prev,
            edges: prev.edges.map(e => (e.id === edgeId ? { ...e, lockType } : e)),
          }
        : prev,
    );
  };

  const handleUpdateNodeReward = (nodeId: string, rewardType: DungeonRoomRewardType, rewardItemId?: string) => {
    setDraft(prev =>
      prev
        ? {
            ...prev,
            nodes: prev.nodes.map(n =>
              n.id === nodeId ? { ...n, rewardType, rewardItemId } : n,
            ),
          }
        : prev,
    );
  };

  return (
    <div className="workspace-two-col">
      {/* Left: Interactive Dungeon Node Graph + Soft-Lock Validator */}
      <section className="panel">
        <div className="panel-header">
          <div className="row-gap">
            <h2 className="panel-title">Dungeon Lock-and-Key Graph</h2>
            {isDirty && (
              <span id="dungeon-unsaved-badge" className="dirty-pill">
                ● Unsaved
              </span>
            )}
            <select
              id="dungeon-select"
              className="select"
              style={{ width: 190 }}
              value={draft.id}
              onChange={e => onSelectDungeon(e.target.value)}
            >
              {dungeons.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="row-gap">
            <div className="undo-group">
              <button
                type="button"
                id="btn-dungeon-undo"
                className="btn btn-sm btn-icon"
                disabled={!canUndo}
                onClick={undo}
                title="Undo (Ctrl+Z)"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                id="btn-dungeon-redo"
                className="btn btn-sm btn-icon"
                disabled={!canRedo}
                onClick={redo}
                title="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 size={13} />
              </button>
            </div>
            <button
              type="button"
              id="btn-save-dungeon"
              className="btn btn-sm btn-gold"
              disabled={saving}
              onClick={handleSaveDungeon}
            >
              <Save size={12} /> {saving ? 'Saving...' : 'Save Dungeon'}
            </button>
          </div>
        </div>

        <div className="panel-body">
          {/* Live Reachability Validator Banner */}
          <div
            id="softlock-validator-banner"
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              border: `1px solid ${validation.valid ? 'var(--emerald)' : 'var(--ruby)'}`,
              background: validation.valid ? 'var(--emerald-dim)' : 'var(--ruby-dim)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div className="row-between">
              <div className="row-gap">
                {validation.valid ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
                <strong>
                  {validation.valid
                    ? `All ${draft.nodes.length} rooms reachable • Zero Soft-Locks`
                    : `Soft-Lock Detected! (${validation.issues.length} issue${validation.issues.length === 1 ? '' : 's'})`}
                </strong>
              </div>
              <span className="badge">
                Keys: {validation.smallKeysAvailable} / Doors: {validation.smallKeyDoorsCount}
              </span>
            </div>

            {!validation.valid &&
              validation.issues.map((iss, i) => (
                <div key={i} style={{ fontSize: 12 }}>
                  <div>• {iss.message}</div>
                  <div style={{ color: '#fde047', marginLeft: 10 }}>Fix Tip: {iss.fixTip}</div>
                </div>
              ))}
          </div>

          <RoomNodeGraph
            graph={draft}
            validation={validation}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            onSelectNode={(node: DungeonRoomNode) => {
              setSelectedNodeId(node.id);
              setRightPanelMode('graph-inspector');
            }}
            onSelectEdge={(edge: DungeonDoorEdge) => {
              setSelectedEdgeId(edge.id);
              setRightPanelMode('graph-inspector');
            }}
          />

          <div className="row-between" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            <span>Click any Room Node to edit its reward/rules, or click any Door Badge to test locks &amp; soft-locks.</span>
            <span>Signature Item: <strong>{draft.signatureItemId}</strong></span>
          </div>
        </div>
      </section>

      {/* Right: Node/Door Inspector, WHEN->IF->DO Cards, & NPC Dialog */}
      <section className="panel">
        <div className="panel-header">
          <div className="pill-grid">
            <button
              type="button"
              id="btn-dungeon-tab-inspector"
              className={`pill ${rightPanelMode === 'graph-inspector' ? 'active' : ''}`}
              onClick={() => setRightPanelMode('graph-inspector')}
            >
              Doors &amp; Rewards
            </button>
            <button
              type="button"
              id="btn-dungeon-tab-triggers"
              className={`pill ${rightPanelMode === 'triggers' ? 'active' : ''}`}
              onClick={() => setRightPanelMode('triggers')}
            >
              WHEN → IF → DO
            </button>
            <button
              type="button"
              id="btn-dungeon-tab-npc"
              className={`pill ${rightPanelMode === 'npc' ? 'active' : ''}`}
              onClick={() => setRightPanelMode('npc')}
            >
              NPC Dialog
            </button>
          </div>
        </div>

        <div className="panel-body">
          {rightPanelMode === 'graph-inspector' && (
            <>
              {selectedEdge && (
                <div className="trigger-card">
                  <span className="field-label">Selected Door Lock ({selectedEdge.direction.toUpperCase()})</span>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {selectedEdge.fromRoomId} → {selectedEdge.toRoomId}
                  </div>
                  <select
                    id="edge-lock-select"
                    className="select"
                    value={selectedEdge.lockType}
                    onChange={e =>
                      handleUpdateEdgeLock(selectedEdge.id, e.target.value as DoorLockType)
                    }
                  >
                    {DOOR_LOCKS.map(l => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedNode && (
                <div className="trigger-card">
                  <div className="row-between">
                    <span className="field-label">Room Node: {selectedNode.name}</span>
                    <button
                      type="button"
                      id="btn-jump-to-room"
                      className="btn btn-sm btn-sapphire"
                      onClick={() => onJumpToRoom(selectedNode.roomId)}
                    >
                      <ExternalLink size={11} /> Edit Tiles
                    </button>
                  </div>

                  <label className="field-group">
                    <span className="field-label">Room Reward</span>
                    <select
                      id="node-reward-select"
                      className="select"
                      value={selectedNode.rewardType}
                      onChange={e =>
                        handleUpdateNodeReward(
                          selectedNode.id,
                          e.target.value as DungeonRoomRewardType,
                          selectedNode.rewardItemId,
                        )
                      }
                    >
                      <option value="none">None</option>
                      <option value="small_key">Small Key</option>
                      <option value="big_key">Big Key</option>
                      <option value="signature_item">Signature Dungeon Item</option>
                      <option value="boss_heart">Boss Heart Container</option>
                    </select>
                  </label>

                  <label className="field-group">
                    <span className="field-label">Chest / Signature Item ID (Optional)</span>
                    <input
                      className="input"
                      value={selectedNode.rewardItemId || ''}
                      placeholder="e.g., boomerang, ice_rod"
                      onChange={e =>
                        handleUpdateNodeReward(
                          selectedNode.id,
                          selectedNode.rewardType,
                          e.target.value || undefined,
                        )
                      }
                    />
                  </label>

                  {selectedNode.notes && (
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0 }}>
                      {selectedNode.notes}
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {rightPanelMode === 'triggers' && activeRoom && (
            <TriggerCardEditor
              room={activeRoom}
              worldBible={worldBible}
              onUpdateRoom={next => {
                onSaveRoom(next).catch(() => {});
              }}
            />
          )}

          {rightPanelMode === 'npc' && (
            <NpcDialogModal
              worldBible={worldBible}
              onSaveWorldBible={onSaveWorldBible}
            />
          )}
        </div>
      </section>
    </div>
  );
}
