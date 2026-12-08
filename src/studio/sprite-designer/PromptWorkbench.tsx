import { useState, useEffect } from 'react';
import { Sparkles, Wand2, Layers } from 'lucide-react';
import type { SpriteAssetRecord, SpriteCategory } from '@shared/types/sprites';
import type { WorldBible } from '@shared/types/worldBible';
import type { DraftSpriteProposal } from '@shared/types/assistant';

interface Props {
  worldBible: WorldBible;
  sprites: SpriteAssetRecord[];
  selectedSprite: SpriteAssetRecord | null;
  pendingProposal: DraftSpriteProposal | null;
  onClearProposal: () => void;
  onGenerate: (payload: {
    id?: string;
    name: string;
    category: SpriteCategory;
    prompt: string;
    model: 'gemini-nano-banana-2.1' | 'gemini-3-pro-image';
    targetWidth: number;
    targetHeight: number;
    frameCount: number;
    referenceSpriteId?: string | null;
  }) => Promise<void>;
  onAppendVariant: (payload: {
    variantKind: 'open' | 'broken' | 'walk' | 'attack' | 'custom';
    prompt?: string;
  }) => Promise<void>;
  generating: boolean;
}

const CATEGORIES: SpriteCategory[] = ['hero', 'enemy', 'npc', 'prop', 'item', 'tileset', 'boss'];

const SIZE_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: '16×16 Item/Tile/Monster', w: 16, h: 16 },
  { label: '16×24 Hero/Tall Mob', w: 16, h: 24 },
  { label: '32×32 Mini-Boss', w: 32, h: 32 },
  { label: '48×48 Large Boss', w: 48, h: 48 },
  { label: '64×64 Titan Boss', w: 64, h: 64 },
];

export function PromptWorkbench({
  worldBible,
  sprites,
  selectedSprite,
  pendingProposal,
  onClearProposal,
  onGenerate,
  onAppendVariant,
  generating,
}: Props) {
  const [name, setName] = useState('Fire Octorok');
  const [category, setCategory] = useState<SpriteCategory>('enemy');
  const [prompt, setPrompt] = useState(
    'Fiery red-orange octopus monster with glowing ember eyes, 16-bit SNES style',
  );
  const [model, setModel] = useState<'gemini-nano-banana-2.1' | 'gemini-3-pro-image'>(
    'gemini-nano-banana-2.1',
  );
  const [sizeIdx, setSizeIdx] = useState(0);
  const [frameCount, setFrameCount] = useState(2);
  const [referenceId, setReferenceId] = useState<string>('');
  const [showStyleLock, setShowStyleLock] = useState(false);

  const [variantKind, setVariantKind] = useState<'open' | 'broken' | 'walk' | 'attack' | 'custom'>('walk');
  const [variantPrompt, setVariantPrompt] = useState('');

  useEffect(() => {
    if (!selectedSprite) return;
    if (selectedSprite.entityBehavior === 'prop_chest') {
      setVariantKind('open');
    } else if (
      selectedSprite.entityBehavior === 'prop_pot' ||
      selectedSprite.entityBehavior === 'prop_bush'
    ) {
      setVariantKind('broken');
    } else if (selectedSprite.category === 'hero' || selectedSprite.category === 'enemy' || selectedSprite.category === 'boss') {
      setVariantKind('attack');
    } else {
      setVariantKind('walk');
    }
  }, [selectedSprite?.id, selectedSprite?.entityBehavior, selectedSprite?.category]);

  useEffect(() => {
    if (!pendingProposal) return;
    setName(pendingProposal.name);
    setCategory(pendingProposal.category);
    setPrompt(pendingProposal.prompt);
    const matchIdx = SIZE_PRESETS.findIndex(
      p => p.w === pendingProposal.targetWidth && p.h === pendingProposal.targetHeight,
    );
    setSizeIdx(matchIdx >= 0 ? matchIdx : 0);
    setFrameCount(pendingProposal.frameCount || 2);
    setReferenceId('');
    onClearProposal();
  }, [pendingProposal, onClearProposal]);

  const handleLoadCurrentForEdit = () => {
    if (!selectedSprite) return;
    setName(`${selectedSprite.name} Variant`);
    setCategory(selectedSprite.category);
    setPrompt(`Keep exact character proportions and style; edit: ${selectedSprite.prompt}`);
    const matchIdx = SIZE_PRESETS.findIndex(
      p => p.w === selectedSprite.frameWidth && p.h === selectedSprite.frameHeight,
    );
    setSizeIdx(matchIdx >= 0 ? matchIdx : 0);
    setFrameCount(selectedSprite.frameCount);
    setReferenceId(selectedSprite.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const size = SIZE_PRESETS[sizeIdx] || SIZE_PRESETS[0];
    await onGenerate({
      name: name.trim() || 'New Sprite',
      category,
      prompt: prompt.trim(),
      model,
      targetWidth: size.w,
      targetHeight: size.h,
      frameCount,
      referenceSpriteId: referenceId || null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="panel-body">
      <div className="row-between">
        <span className="field-label">Gemini Sprite Studio</span>
        {selectedSprite && (
          <button
            type="button"
            id="btn-edit-active-sprite"
            className="btn btn-sm btn-sapphire"
            onClick={handleLoadCurrentForEdit}
            title="Use selected sprite as multi-turn reference image"
          >
            <Wand2 size={12} /> Multi-Turn Edit Selected
          </button>
        )}
      </div>

      {selectedSprite && (
        <div
          style={{
            padding: 10,
            borderRadius: 6,
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-well)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div className="row-between">
            <span className="field-label">1-Click Companion Pose (Nano Banana 2.1)</span>
            <span className="badge">{selectedSprite.frameCount}f</span>
          </div>
          <select
            id="select-append-variant-kind"
            className="select"
            value={variantKind}
            onChange={e =>
              setVariantKind(
                e.target.value as 'open' | 'broken' | 'walk' | 'attack' | 'custom',
              )
            }
          >
            <option value="open">Open Pose (Chest / Door)</option>
            <option value="broken">Broken Pose (Pot / Bush)</option>
            <option value="walk">Stepping Walk Frame (+1 Frame)</option>
            <option value="attack">Attack / Action Pose (+1 Frame)</option>
            <option value="custom">Custom Pose Variant</option>
          </select>
          <input
            id="input-append-variant-prompt"
            className="input"
            value={variantPrompt}
            onChange={e => setVariantPrompt(e.target.value)}
            placeholder="Optional tweak, e.g., lid thrown open with golden ruby..."
          />
          <button
            type="button"
            id="btn-append-variant"
            className="btn btn-sm btn-emerald"
            disabled={generating}
            onClick={() =>
              onAppendVariant({
                variantKind,
                prompt: variantPrompt.trim() || undefined,
              })
            }
          >
            <Sparkles size={12} />
            {generating ? 'Stitching Companion Pose...' : 'Generate Action / Open Frame'}
          </button>
        </div>
      )}

      <div className="field-group">
        <label className="field-label" htmlFor="sprite-name-input">
          Sprite Name
        </label>
        <input
          id="sprite-name-input"
          className="input"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g., Fire Octorok, Crystal Chest"
        />
      </div>

      <div className="row-gap">
        <div className="field-group" style={{ flex: 1 }}>
          <label className="field-label" htmlFor="sprite-category-select">
            Category
          </label>
          <select
            id="sprite-category-select"
            className="select"
            value={category}
            onChange={e => setCategory(e.target.value as SpriteCategory)}
          >
            {CATEGORIES.map(c => (
              <option key={c} value={c}>
                {c.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group" style={{ flex: 1 }}>
          <label className="field-label" htmlFor="sprite-frames-select">
            Strip Layout
          </label>
          <select
            id="sprite-frames-select"
            className="select"
            value={frameCount}
            onChange={e => setFrameCount(Number(e.target.value))}
          >
            <option value={1}>1 Frame (Static Prop/Item)</option>
            <option value={2}>2 Frames (Idle + Action)</option>
            <option value={3}>3 Poses (South / North / East)</option>
            <option value={4}>4 Frames (Walk Strip)</option>
          </select>
        </div>
      </div>

      <div className="row-gap">
        <div className="field-group" style={{ flex: 1 }}>
          <label className="field-label" htmlFor="sprite-size-select">
            Pixel Grid Size
          </label>
          <select
            id="sprite-size-select"
            className="select"
            value={sizeIdx}
            onChange={e => setSizeIdx(Number(e.target.value))}
          >
            {SIZE_PRESETS.map((p, i) => (
              <option key={p.label} value={i}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group" style={{ flex: 1 }}>
          <label className="field-label" htmlFor="sprite-model-select">
            Gemini Model
          </label>
          <select
            id="sprite-model-select"
            className="select"
            value={model}
            onChange={e => setModel(e.target.value as 'gemini-nano-banana-2.1' | 'gemini-3-pro-image')}
          >
            <option value="gemini-nano-banana-2.1">Nano Banana 2.1 (Fast &amp; Edits)</option>
            <option value="gemini-3-pro-image">Gemini 3 Pro Image (Layouts)</option>
          </select>
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sprite-ref-select">
          Reference Sprite (Optional Multi-Turn Consistency)
        </label>
        <select
          id="sprite-ref-select"
          className="select"
          value={referenceId}
          onChange={e => setReferenceId(e.target.value)}
        >
          <option value="">None (Fresh Generation)</option>
          {sprites.map(s => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.frameWidth}×{s.frameHeight})
            </option>
          ))}
        </select>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="sprite-prompt-textarea">
          Visual Prompt
        </label>
        <textarea
          id="sprite-prompt-textarea"
          className="textarea"
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="Describe your monster, hero, or prop..."
        />
      </div>

      <div>
        <button
          type="button"
          id="btn-toggle-style-lock"
          className="btn btn-sm"
          onClick={() => setShowStyleLock(v => !v)}
        >
          <Layers size={12} /> {showStyleLock ? 'Hide' : 'Show'} World Bible Style Prefix
        </button>
        {showStyleLock && (
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
            {worldBible.artStylePrefix}
          </p>
        )}
      </div>

      <button
        type="submit"
        id="btn-generate-sprite"
        disabled={generating}
        className="btn btn-gold"
      >
        <Sparkles size={14} />
        {generating ? 'Generating & Quantizing...' : 'Generate Sprite via Pipeline'}
      </button>
    </form>
  );
}
