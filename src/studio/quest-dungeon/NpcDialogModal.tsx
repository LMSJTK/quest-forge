import { useState } from 'react';
import { MessageSquare, Save } from 'lucide-react';
import type { WorldBible } from '@shared/types/worldBible';

interface Props {
  worldBible: WorldBible;
  onSaveWorldBible: (next: WorldBible) => Promise<void>;
}

export function NpcDialogModal({ worldBible, onSaveWorldBible }: Props) {
  const [selectedNpcId, setSelectedNpcId] = useState(worldBible.npcs[0]?.id || '');
  const npc = worldBible.npcs.find(n => n.id === selectedNpcId) || worldBible.npcs[0];
  const [saving, setSaving] = useState(false);

  if (!npc) {
    return (
      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
        No NPCs defined in World Bible yet.
      </div>
    );
  }

  const updateNpcField = (patch: Partial<typeof npc>) => {
    const nextNpcs = worldBible.npcs.map(n => (n.id === npc.id ? { ...n, ...patch } : n));
    onSaveWorldBible({ ...worldBible, npcs: nextNpcs });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row-between">
        <span className="field-label">
          <MessageSquare size={12} /> NPC Story &amp; Dialog Editor
        </span>
        <select
          id="npc-dialog-select"
          className="select"
          style={{ width: 175 }}
          value={npc.id}
          onChange={e => setSelectedNpcId(e.target.value)}
        >
          {worldBible.npcs.map(n => (
            <option key={n.id} value={n.id}>
              {n.name} ({n.role})
            </option>
          ))}
        </select>
      </div>

      <label className="field-group">
        <span className="field-label">Personality &amp; Story Role</span>
        <input
          className="input"
          value={npc.personality}
          onChange={e => updateNpcField({ personality: e.target.value })}
        />
      </label>

      <label className="field-group">
        <span className="field-label">Default SNES Dialog Lines (1 per line)</span>
        <textarea
          id="npc-dialog-textarea"
          className="textarea"
          value={npc.defaultDialog.join('\n')}
          onChange={e => updateNpcField({ defaultDialog: e.target.value.split('\n') })}
        />
      </label>

      <button
        type="button"
        id="btn-save-npc-dialog"
        className="btn btn-sm btn-emerald"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          try {
            await onSaveWorldBible(worldBible);
          } finally {
            setSaving(false);
          }
        }}
      >
        <Save size={12} /> {saving ? 'Saving...' : 'Sync NPC Dialog to World Bible'}
      </button>
    </div>
  );
}
