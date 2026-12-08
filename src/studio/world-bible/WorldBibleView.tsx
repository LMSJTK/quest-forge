import { useEffect, useState } from 'react';
import { BookOpen, Plus, Save } from 'lucide-react';
import type { WorldBible } from '@shared/types/worldBible';

interface Props {
  worldBible: WorldBible;
  onSaveWorldBible: (next: WorldBible) => Promise<void>;
  onToast: (msg: string) => void;
}

export function WorldBibleView({ worldBible, onSaveWorldBible, onToast }: Props) {
  const [draft, setDraft] = useState<WorldBible>(structuredClone(worldBible));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(structuredClone(worldBible));
  }, [worldBible]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveWorldBible(draft);
      onToast('Saved World Bible! All AI prompts & assistant tools synced.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workspace-two-col">
      {/* Left: Story, Style Lock & 32-Color SNES Palette */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <BookOpen size={12} /> World Bible &amp; Visual Style Lock
          </h2>
          <button
            type="button"
            id="btn-save-bible"
            className="btn btn-sm btn-gold"
            disabled={saving}
            onClick={handleSave}
          >
            <Save size={12} /> {saving ? 'Saving...' : 'Save World Bible'}
          </button>
        </div>

        <div className="panel-body">
          <div className="row-gap">
            <label className="field-group" style={{ flex: 1 }}>
              <span className="field-label">Game Title</span>
              <input
                id="bible-title-input"
                className="input"
                value={draft.title}
                onChange={e => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label className="field-group" style={{ flex: 1 }}>
              <span className="field-label">Subtitle</span>
              <input
                className="input"
                value={draft.subtitle}
                onChange={e => setDraft({ ...draft, subtitle: e.target.value })}
              />
            </label>
          </div>

          <label className="field-group">
            <span className="field-label">Story Summary (Shared with Gemini Assistant)</span>
            <textarea
              className="textarea"
              value={draft.storySummary}
              onChange={e => setDraft({ ...draft, storySummary: e.target.value })}
            />
          </label>

          <label className="field-group">
            <span className="field-label">Locked Sprite Visual Style Prefix</span>
            <textarea
              className="textarea"
              value={draft.artStylePrefix}
              onChange={e => setDraft({ ...draft, artStylePrefix: e.target.value })}
            />
          </label>

          <div className="field-group">
            <span className="field-label">Shared 32-Color SNES Master Palette</span>
            <div className="palette-grid">
              {draft.palette.map((hex, i) => (
                <input
                  key={i}
                  type="color"
                  className="palette-swatch-btn"
                  value={hex}
                  title={hex}
                  onChange={e => {
                    const next = [...draft.palette];
                    next[i] = e.target.value;
                    setDraft({ ...draft, palette: next });
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Right: Hero Items & Quest Flags */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Items &amp; Quest Flags</h2>
        </div>

        <div className="panel-body">
          <div className="row-between">
            <span className="field-label">Hero Unlockable Items ({draft.items.length})</span>
            <button
              type="button"
              id="btn-add-bible-item"
              className="btn btn-sm"
              onClick={() =>
                setDraft({
                  ...draft,
                  items: [
                    ...draft.items,
                    {
                      id: `item_${Date.now().toString().slice(-4)}`,
                      name: 'New Relic',
                      description: 'A mystical tool.',
                      category: 'tool',
                    },
                  ],
                })
              }
            >
              <Plus size={11} /> Add Item
            </button>
          </div>

          <div className="asset-list">
            {draft.items.map((item, idx) => (
              <div key={item.id} className="trigger-card" style={{ padding: 8 }}>
                <div className="row-between">
                  <input
                    className="input"
                    style={{ fontWeight: 600 }}
                    value={item.name}
                    onChange={e => {
                      const next = [...draft.items];
                      next[idx] = { ...item, name: e.target.value };
                      setDraft({ ...draft, items: next });
                    }}
                  />
                  <span className="badge">{item.id}</span>
                </div>
                <input
                  className="input"
                  style={{ fontSize: 12 }}
                  value={item.description}
                  onChange={e => {
                    const next = [...draft.items];
                    next[idx] = { ...item, description: e.target.value };
                    setDraft({ ...draft, items: next });
                  }}
                />
              </div>
            ))}
          </div>

          <div className="row-between" style={{ marginTop: 6 }}>
            <span className="field-label">Quest Flags ({draft.questFlags.length})</span>
            <button
              type="button"
              id="btn-add-bible-flag"
              className="btn btn-sm"
              onClick={() =>
                setDraft({
                  ...draft,
                  questFlags: [
                    ...draft.questFlags,
                    {
                      id: `flag_${Date.now().toString().slice(-4)}`,
                      label: 'New Milestone',
                      description: 'Triggered during adventure.',
                      defaultValue: false,
                    },
                  ],
                })
              }
            >
              <Plus size={11} /> Add Flag
            </button>
          </div>

          <div className="asset-list">
            {draft.questFlags.map(f => (
              <div key={f.id} className="asset-row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{f.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{f.description}</div>
                </div>
                <span className="badge">{f.id}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
