import { useEffect, useState } from 'react';
import { Sliders, CheckCircle2, RefreshCw, Save, Trash2 } from 'lucide-react';
import type { EntityBehaviorType, QuantizeOptions, SpriteAssetRecord } from '@shared/types/sprites';

interface Props {
  sprite: SpriteAssetRecord | null;
  onRequantize: (options: Partial<QuantizeOptions>) => Promise<void>;
  onSaveMetadata: (patch: Partial<SpriteAssetRecord>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  busy: boolean;
}

const BEHAVIORS: Array<{ value: EntityBehaviorType; label: string }> = [
  { value: 'hero', label: 'Playable Hero' },
  { value: 'enemy_wander', label: 'Enemy: Wander Hop' },
  { value: 'enemy_octorok', label: 'Enemy: Octorok Rock Shooter' },
  { value: 'enemy_chase', label: 'Enemy: Stalfos Chaser' },
  { value: 'boss_golem', label: 'Boss: Multi-Phase Titan' },
  { value: 'npc', label: 'Town NPC' },
  { value: 'prop_pot', label: 'Prop: Liftable Pot' },
  { value: 'prop_bush', label: 'Prop: Slashable Bush' },
  { value: 'prop_chest', label: 'Prop: Treasure Chest' },
  { value: 'prop_block', label: 'Prop: Pushable Block' },
  { value: 'prop_switch', label: 'Prop: Floor Switch' },
  { value: 'prop_sign', label: 'Prop: Wooden Sign' },
  { value: 'pickup', label: 'Pickup Item' },
  { value: 'none', label: 'Static Decoration' },
];

export function QuantizeControls({
  sprite,
  onRequantize,
  onSaveMetadata,
  onDelete,
  busy,
}: Props) {
  const [opts, setOpts] = useState<QuantizeOptions>({
    targetWidth: 16,
    targetHeight: 16,
    frameCount: 1,
    alphaThreshold: 128,
    snapToPalette: false,
    stripMagenta: true,
    trimBounds: true,
  });
  const [behavior, setBehavior] = useState<EntityBehaviorType>('enemy_wander');
  const [hp, setHp] = useState(2);
  const [damage, setDamage] = useState(1);

  useEffect(() => {
    if (!sprite) return;
    setOpts(sprite.quantize);
    setBehavior(sprite.entityBehavior);
    setHp(sprite.hp);
    setDamage(sprite.damage);
  }, [sprite]);

  if (!sprite) {
    return (
      <div className="panel-body">
        <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>
          No sprite selected.
        </p>
      </div>
    );
  }

  return (
    <div className="panel-body">
      <div className="row-between">
        <span className="field-label">
          <Sliders size={12} /> Non-Destructive Quantizer
        </span>
        <span className={`badge ${sprite.state}`}>{sprite.state}</span>
      </div>

      {sprite.rawCachePath && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: 'var(--bg-well)',
            padding: 8,
            borderRadius: 6,
            border: '1px solid var(--border-subtle)',
          }}
        >
          <img
            src={sprite.rawCachePath.replace(/^\/raw-cache\//, '/api/raw-cache/')}
            alt="Raw cache source"
            className="asset-thumb"
            style={{ width: 42, height: 42 }}
          />
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            <strong>Raw Cache Ready</strong>
            <div>Re-slice anytime with zero API tokens.</div>
          </div>
        </div>
      )}

      <div className="row-gap">
        <label className="field-group" style={{ flex: 1 }}>
          <span className="field-label">Target W</span>
          <select
            id="quant-width-select"
            className="select"
            value={opts.targetWidth}
            onChange={e => setOpts({ ...opts, targetWidth: Number(e.target.value) })}
          >
            {[16, 24, 32, 48, 64].map(v => (
              <option key={v} value={v}>
                {v}px
              </option>
            ))}
          </select>
        </label>

        <label className="field-group" style={{ flex: 1 }}>
          <span className="field-label">Target H</span>
          <select
            id="quant-height-select"
            className="select"
            value={opts.targetHeight}
            onChange={e => setOpts({ ...opts, targetHeight: Number(e.target.value) })}
          >
            {[16, 24, 32, 48, 64].map(v => (
              <option key={v} value={v}>
                {v}px
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="field-group">
        <div className="row-between">
          <span className="field-label">Alpha Hard Cutoff</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{opts.alphaThreshold}</span>
        </div>
        <input
          id="quant-alpha-slider"
          type="range"
          min={16}
          max={240}
          value={opts.alphaThreshold}
          onChange={e => setOpts({ ...opts, alphaThreshold: Number(e.target.value) })}
        />
      </div>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
        <input
          id="quant-palette-snap"
          type="checkbox"
          checked={opts.snapToPalette}
          onChange={e => setOpts({ ...opts, snapToPalette: e.target.checked })}
        />
        Snap RGB to 32-Color SNES Palette
      </label>

      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
        <input
          id="quant-trim-bounds"
          type="checkbox"
          checked={opts.trimBounds}
          onChange={e => setOpts({ ...opts, trimBounds: e.target.checked })}
        />
        Trim Transparent Margin &amp; Ground-Align
      </label>

      <button
        type="button"
        id="btn-requantize"
        className="btn btn-sapphire"
        disabled={busy || !sprite.rawCachePath}
        onClick={() => onRequantize(opts)}
      >
        <RefreshCw size={13} /> Re-Quantize from Raw Cache
      </button>

      <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', width: '100%' }} />

      <div className="field-group">
        <label className="field-label" htmlFor="sprite-behavior-select">
          In-Game Entity Behavior
        </label>
        <select
          id="sprite-behavior-select"
          className="select"
          value={behavior}
          onChange={e => setBehavior(e.target.value as EntityBehaviorType)}
        >
          {BEHAVIORS.map(b => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
      </div>

      <div className="row-gap">
        <label className="field-group" style={{ flex: 1 }}>
          <span className="field-label">HP</span>
          <input
            type="number"
            className="input"
            min={1}
            max={99}
            value={hp}
            onChange={e => setHp(Number(e.target.value))}
          />
        </label>
        <label className="field-group" style={{ flex: 1 }}>
          <span className="field-label">Damage</span>
          <input
            type="number"
            className="input"
            min={0}
            max={10}
            value={damage}
            onChange={e => setDamage(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="row-gap">
        <button
          type="button"
          id="btn-save-hitboxes"
          className="btn"
          style={{ flex: 1 }}
          disabled={busy}
          onClick={() =>
            onSaveMetadata({
              footBox: sprite.footBox,
              hurtBox: sprite.hurtBox,
              hitBox: sprite.hitBox,
              entityBehavior: behavior,
              hp,
              damage,
            })
          }
        >
          <Save size={13} /> Save Boxes
        </button>

        <button
          type="button"
          id="btn-approve-sprite"
          className="btn btn-emerald"
          style={{ flex: 1 }}
          disabled={busy}
          onClick={() =>
            onSaveMetadata({
              footBox: sprite.footBox,
              hurtBox: sprite.hurtBox,
              hitBox: sprite.hitBox,
              entityBehavior: behavior,
              hp,
              damage,
              state: sprite.state === 'approved' ? 'draft' : 'approved',
            })
          }
        >
          <CheckCircle2 size={13} />
          {sprite.state === 'approved' ? 'Approved' : 'Approve'}
        </button>
      </div>

      {!sprite.id.startsWith('hero_tunic') && (
        <button
          type="button"
          className="btn btn-sm btn-ruby"
          disabled={busy}
          onClick={() => onDelete(sprite.id)}
        >
          <Trash2 size={12} /> Delete Draft
        </button>
      )}
    </div>
  );
}
