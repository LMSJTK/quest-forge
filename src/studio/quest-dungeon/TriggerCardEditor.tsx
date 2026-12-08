import { Plus, Trash2 } from 'lucide-react';
import type {
  TriggerActionType,
  TriggerConditionType,
  TriggerEventType,
  TriggerRuleCard,
} from '@shared/types/dungeons';
import type { RoomData } from '@shared/types/maps';
import type { WorldBible } from '@shared/types/worldBible';

interface Props {
  room: RoomData;
  worldBible: WorldBible;
  onUpdateRoom: (next: RoomData) => void;
}

const EVENTS: Array<{ value: TriggerEventType; label: string }> = [
  { value: 'all_enemies_defeated', label: 'All Enemies Defeated' },
  { value: 'floor_switch_pressed', label: 'Floor Switch Pressed' },
  { value: 'interact_npc', label: 'Talk to NPC' },
  { value: 'chest_opened', label: 'Chest Opened' },
  { value: 'enter_room', label: 'Enter Room' },
];

const CONDITIONS: Array<{ value: TriggerConditionType; label: string }> = [
  { value: 'always', label: 'Always' },
  { value: 'has_flag', label: 'Has Quest Flag' },
  { value: 'missing_flag', label: 'Missing Quest Flag' },
  { value: 'has_item', label: 'Has Hero Item' },
];

const ACTIONS: Array<{ value: TriggerActionType; label: string }> = [
  { value: 'open_shutters', label: 'Open Shutter Doors' },
  { value: 'play_sfx', label: 'Play SFX' },
  { value: 'show_dialog', label: 'Show Dialog' },
  { value: 'give_item', label: 'Give Hero Item' },
  { value: 'set_flag', label: 'Set Quest Flag' },
  { value: 'spawn_pickup', label: 'Spawn Pickup (Key/Gem)' },
];

export function TriggerCardEditor({ room, worldBible, onUpdateRoom }: Props) {
  const handleAddRule = () => {
    const newRule: TriggerRuleCard = {
      id: `trg_${Date.now()}`,
      label: 'New Room Rule',
      when: { event: 'all_enemies_defeated' },
      condition: { type: 'always' },
      actions: [
        { type: 'open_shutters' },
        { type: 'play_sfx', value: 'secret_chime' },
      ],
    };
    onUpdateRoom({ ...room, triggers: [...room.triggers, newRule] });
  };

  const updateRule = (idx: number, patch: Partial<TriggerRuleCard>) => {
    const next = room.triggers.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    onUpdateRoom({ ...room, triggers: next });
  };

  const removeRule = (idx: number) => {
    onUpdateRoom({ ...room, triggers: room.triggers.filter((_, i) => i !== idx) });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row-between">
        <span className="field-label">Room Logic Cards (WHEN → IF → DO)</span>
        <button
          type="button"
          id="btn-add-trigger-rule"
          className="btn btn-sm btn-emerald"
          onClick={handleAddRule}
        >
          <Plus size={12} /> Add Rule Card
        </button>
      </div>

      {room.triggers.length === 0 && (
        <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
          No trigger cards in {room.name} yet. Click “Add Rule Card” to snap logic together!
        </p>
      )}

      {room.triggers.map((rule, idx) => (
        <div key={rule.id} className="trigger-card">
          <div className="row-between">
            <input
              className="input"
              style={{ fontWeight: 600 }}
              value={rule.label}
              onChange={e => updateRule(idx, { label: e.target.value })}
            />
            <button
              type="button"
              className="btn btn-sm btn-ruby"
              onClick={() => removeRule(idx)}
            >
              <Trash2 size={12} />
            </button>
          </div>

          <div className="row-gap">
            <span className="logic-token when">WHEN</span>
            <select
              className="select"
              style={{ flex: 1 }}
              value={rule.when.event}
              onChange={e =>
                updateRule(idx, { when: { ...rule.when, event: e.target.value as TriggerEventType } })
              }
            >
              {EVENTS.map(ev => (
                <option key={ev.value} value={ev.value}>
                  {ev.label}
                </option>
              ))}
            </select>
            {rule.when.event === 'interact_npc' && (
              <select
                className="select"
                style={{ width: 150 }}
                value={rule.when.targetId || ''}
                onChange={e =>
                  updateRule(idx, { when: { ...rule.when, targetId: e.target.value } })
                }
              >
                <option value="">Any NPC</option>
                {worldBible.npcs.map(n => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="row-gap">
            <span className="logic-token if">IF</span>
            <select
              className="select"
              style={{ flex: 1 }}
              value={rule.condition.type}
              onChange={e =>
                updateRule(idx, {
                  condition: { ...rule.condition, type: e.target.value as TriggerConditionType },
                })
              }
            >
              {CONDITIONS.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            {rule.condition.type !== 'always' && (
              <input
                className="input"
                style={{ width: 160 }}
                placeholder="flag or item id"
                value={rule.condition.value || ''}
                onChange={e =>
                  updateRule(idx, { condition: { ...rule.condition, value: e.target.value } })
                }
              />
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rule.actions.map((act, aIdx) => (
              <div key={aIdx} className="row-gap">
                <span className="logic-token do">DO</span>
                <select
                  className="select"
                  style={{ flex: 1 }}
                  value={act.type}
                  onChange={e => {
                    const nextActions = rule.actions.map((a, j) =>
                      j === aIdx ? { ...a, type: e.target.value as TriggerActionType } : a,
                    );
                    updateRule(idx, { actions: nextActions });
                  }}
                >
                  {ACTIONS.map(a => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
                {act.type !== 'open_shutters' && (
                  <input
                    className="input"
                    style={{ width: 170 }}
                    placeholder="id or dialog text"
                    value={act.value || ''}
                    onChange={e => {
                      const nextActions = rule.actions.map((a, j) =>
                        j === aIdx ? { ...a, value: e.target.value } : a,
                      );
                      updateRule(idx, { actions: nextActions });
                    }}
                  />
                )}
              </div>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                updateRule(idx, {
                  actions: [...rule.actions, { type: 'play_sfx', value: 'secret_chime' }],
                })
              }
            >
              + Add Action
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
