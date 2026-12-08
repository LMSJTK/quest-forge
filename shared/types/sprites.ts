export type SpriteCategory =
  | 'hero'
  | 'enemy'
  | 'npc'
  | 'prop'
  | 'item'
  | 'tileset'
  | 'boss';

export type TargetSizePreset = '16x16' | '16x24' | '32x32' | '48x48' | '64x64';

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpriteFrameSlice {
  index: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  flipX?: boolean;
}

export interface QuantizeOptions {
  targetWidth: number;
  targetHeight: number;
  frameCount: number;
  alphaThreshold: number;
  snapToPalette: boolean;
  stripMagenta: boolean;
  trimBounds: boolean;
}

export type EntityBehaviorType =
  | 'none'
  | 'hero'
  | 'enemy_wander'
  | 'enemy_octorok'
  | 'enemy_chase'
  | 'boss_golem'
  | 'npc'
  | 'prop_pot'
  | 'prop_bush'
  | 'prop_chest'
  | 'prop_block'
  | 'prop_switch'
  | 'prop_sign'
  | 'pickup';

export type SpriteDirection = 'south' | 'north' | 'east' | 'west';

export type AnimationClipName = 'idle' | 'walk' | 'attack' | 'hurt' | 'open' | 'broken';

export interface AnimationClip {
  name: AnimationClipName;
  frameIndices: number[];
  fps: number;
  loop?: boolean;
  directional?: Partial<Record<SpriteDirection, number[]>>;
}

export interface HandAnchorPoint {
  x: number;
  y: number;
}

export type SpriteHandAnchors = Partial<Record<SpriteDirection, HandAnchorPoint>>;

export interface SpriteAssetRecord {
  id: string;
  name: string;
  category: SpriteCategory;
  prompt: string;
  model: string;
  rawCachePath: string | null;
  previewPath: string;
  exportedPath: string | null;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  frames: SpriteFrameSlice[];
  footBox: RectBox;
  hurtBox: RectBox;
  hitBox: RectBox | null;
  quantize: QuantizeOptions;
  entityBehavior: EntityBehaviorType;
  hp: number;
  damage: number;
  dropTable: string[];
  clips?: Record<string, AnimationClip>;
  handAnchors?: SpriteHandAnchors;
  previousInteractionId: string | null;
  state: 'draft' | 'approved';
  updatedAt: string;
}

export function inferDefaultClips(
  sprite: Pick<SpriteAssetRecord, 'category' | 'entityBehavior' | 'frameCount' | 'frameWidth' | 'frameHeight'>,
): { clips: Record<string, AnimationClip>; handAnchors?: SpriteHandAnchors } {
  const count = Math.max(1, sprite.frameCount || 1);

  if (sprite.entityBehavior === 'prop_chest') {
    const clips: Record<string, AnimationClip> = {
      idle: { name: 'idle', frameIndices: [0], fps: 2, loop: false },
    };
    if (count >= 2) {
      clips.open = { name: 'open', frameIndices: [Math.min(1, count - 1)], fps: 2, loop: false };
    }
    return { clips };
  }

  if (sprite.entityBehavior === 'prop_pot' || sprite.entityBehavior === 'prop_bush') {
    const clips: Record<string, AnimationClip> = {
      idle: { name: 'idle', frameIndices: [0], fps: 2, loop: false },
    };
    if (count >= 2) {
      clips.broken = { name: 'broken', frameIndices: [Math.min(1, count - 1)], fps: 8, loop: false };
    }
    return { clips };
  }

  if (sprite.category === 'hero') {
    const handAnchors: SpriteHandAnchors = {
      south: { x: 4, y: 15 },
      north: { x: 12, y: 11 },
      east: { x: 13, y: 14 },
      west: { x: 3, y: 14 },
    };
    if (count >= 6) {
      return {
        handAnchors,
        clips: {
          idle: {
            name: 'idle',
            frameIndices: [0],
            fps: 4,
            loop: true,
            directional: { south: [0], north: [2], east: [4], west: [4] },
          },
          walk: {
            name: 'walk',
            frameIndices: [0, 1],
            fps: 7,
            loop: true,
            directional: { south: [0, 1], north: [2, 3], east: [4, 5], west: [4, 5] },
          },
          attack: {
            name: 'attack',
            frameIndices: [1],
            fps: 10,
            loop: false,
            directional: { south: [1], north: [3], east: [5], west: [5] },
          },
          hurt: {
            name: 'hurt',
            frameIndices: [0],
            fps: 8,
            loop: false,
            directional: { south: [0], north: [2], east: [4], west: [4] },
          },
        },
      };
    }
    if (count === 4) {
      return {
        handAnchors,
        clips: {
          idle: {
            name: 'idle',
            frameIndices: [0],
            fps: 4,
            loop: true,
            directional: { south: [0], north: [1], east: [2], west: [2] },
          },
          walk: {
            name: 'walk',
            frameIndices: [0, 3],
            fps: 7,
            loop: true,
            directional: { south: [0, 3], north: [1], east: [2], west: [2] },
          },
          attack: {
            name: 'attack',
            frameIndices: [3],
            fps: 10,
            loop: false,
            directional: { south: [3], north: [1], east: [2], west: [2] },
          },
          hurt: {
            name: 'hurt',
            frameIndices: [0],
            fps: 8,
            loop: false,
            directional: { south: [0], north: [1], east: [2], west: [2] },
          },
        },
      };
    }
    if (count === 3) {
      return {
        handAnchors,
        clips: {
          idle: {
            name: 'idle',
            frameIndices: [0],
            fps: 4,
            loop: true,
            directional: { south: [0], north: [1], east: [2], west: [2] },
          },
          walk: {
            name: 'walk',
            frameIndices: [0],
            fps: 7,
            loop: true,
            directional: { south: [0], north: [1], east: [2], west: [2] },
          },
        },
      };
    }
    return {
      handAnchors,
      clips: {
        idle: { name: 'idle', frameIndices: [0], fps: 4, loop: true },
        walk: { name: 'walk', frameIndices: Array.from({ length: count }, (_, i) => i), fps: 7, loop: true },
      },
    };
  }

  if (sprite.category === 'enemy' || sprite.category === 'boss') {
    return {
      handAnchors: {
        south: {
          x: Math.round((sprite.frameWidth || 16) * 0.5),
          y: Math.round((sprite.frameHeight || 16) * 0.7),
        },
      },
      clips: {
        idle: { name: 'idle', frameIndices: [0], fps: 4, loop: true },
        walk: { name: 'walk', frameIndices: count >= 2 ? [0, 1] : [0], fps: 6, loop: true },
        attack: { name: 'attack', frameIndices: [count - 1], fps: 8, loop: false },
        hurt: { name: 'hurt', frameIndices: [count - 1], fps: 8, loop: false },
      },
    };
  }

  const clips: Record<string, AnimationClip> = {
    idle: { name: 'idle', frameIndices: [0], fps: 4, loop: true },
  };
  if (count >= 2) {
    clips.walk = {
      name: 'walk',
      frameIndices: Array.from({ length: count }, (_, i) => i),
      fps: 6,
      loop: true,
    };
  }
  return { clips };
}

export function resolveEffectiveClips(sprite: SpriteAssetRecord): Record<string, AnimationClip> {
  const maxIdx = Math.max(0, (sprite.frameCount || 1) - 1);
  const clampList = (arr: number[] | undefined): number[] => {
    if (!arr || arr.length === 0) return [0];
    const clean = arr.filter(n => Number.isInteger(n) && n >= 0 && n <= maxIdx);
    return clean.length > 0 ? clean : [0];
  };

  const defaults = inferDefaultClips(sprite).clips;
  const merged: Record<string, AnimationClip> = {
    ...defaults,
    ...(sprite.clips || {}),
  };

  const result: Record<string, AnimationClip> = {};
  for (const [key, clip] of Object.entries(merged)) {
    if (!clip) continue;
    const directional: Partial<Record<SpriteDirection, number[]>> | undefined = clip.directional
      ? Object.fromEntries(
          Object.entries(clip.directional).map(([dir, list]) => [dir, clampList(list)]),
        )
      : undefined;
    result[key] = {
      ...clip,
      frameIndices: clampList(clip.frameIndices),
      fps: Math.max(1, clip.fps || 6),
      ...(directional ? { directional } : {}),
    };
  }
  return result;
}
