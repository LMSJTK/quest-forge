import fs from 'node:fs';
import path from 'node:path';
import type { WorldBible } from '@shared/types/worldBible';
import {
  inferDefaultClips,
  type EntityBehaviorType,
  type RectBox,
  type SpriteAssetRecord,
  type SpriteCategory,
} from '@shared/types/sprites';
import {
  TILESET_ATLAS_HEIGHT,
  TILESET_ATLAS_WIDTH,
  type TilesetAssetRecord,
} from '@shared/types/tilesets';
import type {
  CanopyTileId,
  GroundTerrainId,
  RoomData,
  WallTileId,
} from '@shared/types/maps';
import { ROOM_COLS, ROOM_ROWS } from '@shared/types/maps';
import type { DungeonGraph } from '@shared/types/dungeons';
import {
  compileSlidersToZzfx,
  type MusicTrackRecord,
  type SfxPatchRecord,
} from '@shared/types/audio';
import { studioDb } from './schema';
import { PUBLIC_GAME_DATA_DIR, getActivePaths, getActiveProjectId } from '../paths';
import { generateStarterRawSprite } from './pixelArtGenerator';
import {
  appendVariantFrameToSprite,
  quantizeSpriteSheet,
} from '../pipeline/pixelQuantizer';
import { generateTilesetAtlas } from '../pipeline/autotilePacker';
import { exportGameData } from '../pipeline/exporter';
import { synthesizeChiptuneWav } from './wavSynth';

const SNES_32_PALETTE = [
  '#141418', '#272736', '#475569', '#94a3b8', '#e2e8f0', '#ffffff',
  '#7f1d1d', '#dc2626', '#f87171', '#9a3412', '#ea580c', '#fb923c',
  '#78350f', '#b45309', '#d97706', '#eab308', '#facc15', '#fef08a',
  '#14532d', '#166534', '#22c55e', '#4ade80', '#86efac', '#065f46',
  '#0f766e', '#0284c7', '#38bdf8', '#1d4ed8', '#312e81', '#f6c89f',
  '#d89b72', '#c2693a',
];

function createGrid<T>(value: T): T[][] {
  return Array.from({ length: ROOM_ROWS }, () => Array.from({ length: ROOM_COLS }, () => value));
}

function paintRect<T>(grid: T[][], x1: number, y1: number, x2: number, y2: number, val: T): void {
  for (let y = Math.max(0, y1); y <= Math.min(ROOM_ROWS - 1, y2); y++) {
    for (let x = Math.max(0, x1); x <= Math.min(ROOM_COLS - 1, x2); x++) {
      grid[y][x] = val;
    }
  }
}

function paintBorderWalls(walls: WallTileId[][], tile: WallTileId): void {
  for (let x = 0; x < ROOM_COLS; x++) {
    walls[0][x] = tile;
    walls[ROOM_ROWS - 1][x] = tile;
  }
  for (let y = 0; y < ROOM_ROWS; y++) {
    walls[y][0] = tile;
    walls[y][ROOM_COLS - 1] = tile;
  }
}

export async function seedIfEmpty(customTitle?: string, customSubtitle?: string): Promise<void> {
  const paths = getActivePaths();
  const projectId = getActiveProjectId();
  const existingBible = studioDb.getWorldBible();
  if (existingBible) {
    return;
  }

  const now = new Date().toISOString();

  // 1. World Bible
  const bible: WorldBible = {
    id: 'default',
    projectId,
    title: customTitle || 'Chronicles of Mosslight',
    subtitle: customSubtitle || 'A 16-Bit Action RPG Starter World',
    storySummary:
      'Long ago, the Mosslight Sanctum sealed away an ancient stone titan beneath Emerald Glade. Now tremors shake the valley, and a young hero must brave the Sanctum, claim the Boomerang, and restore peace so Blacksmith Mira can forge the Tempered Sword.',
    artStylePrefix:
      '16-bit SNES action RPG sprite, strict 3/4 top-down orthographic perspective matching Zelda A Link to the Past, crisp dark 1px outline, vibrant high-contrast shading, isolated on a solid flat #FF00FF magenta background, no drop shadow.',
    cameraAngleLock: '3/4 Top-Down Orthographic (16x16 SNES Grid)',
    palette: SNES_32_PALETTE,
    startRoomId: 'overworld_0_0',
    startTile: { x: 9, y: 10 },
    items: [
      {
        id: 'wooden_sword',
        name: 'Hero Wooden Sword',
        description: 'A sturdy practice blade for clearing bushes and slimes.',
        category: 'weapon',
        unlockedByDefault: true,
      },
      {
        id: 'boomerang',
        name: 'Gale Boomerang',
        description: 'Arcs across gaps to stun enemies, grab loot, and trip distant crystal switches.',
        category: 'tool',
        iconSpriteId: 'item_boomerang',
        dungeonRewardIn: 'dungeon_mosslight',
      },
      {
        id: 'tempered_sword',
        name: 'Tempered Blade',
        description: 'Forged by Blacksmith Mira once Mosslight Sanctum is cleared. Doubles sword damage.',
        category: 'upgrade',
      },
      {
        id: 'lantern',
        name: 'Ember Lantern',
        description: 'Lights dark dungeon chambers and ignites wall braziers.',
        category: 'tool',
      },
      {
        id: 'bombs',
        name: 'Blast Bombs',
        description: 'Cracks weak stone walls and damages armored foes.',
        category: 'tool',
      },
      {
        id: 'bow',
        name: 'Ranger Bow',
        description: 'Fires arrows across wide chasms.',
        category: 'tool',
      },
    ],
    questFlags: [
      {
        id: 'met_elder',
        label: 'Met Elder Rowan',
        description: 'Spoke with Elder Rowan in Emerald Glade.',
        defaultValue: false,
      },
      {
        id: 'cleared_crossing',
        label: "Cleared Blacksmith's Crossing",
        description: 'Defeated the Octoroks east of Emerald Glade.',
        defaultValue: false,
      },
      {
        id: 'mosslight_boss_defeated',
        label: 'Mosslight Boss Defeated',
        description: 'Vanquished the Moss Golem inside Mosslight Sanctum.',
        defaultValue: false,
      },
    ],
    locations: [
      {
        id: 'loc_glade',
        name: 'Emerald Glade',
        biome: 'village',
        description: 'Peaceful sunlit clearing beside the hero cottage and the northern sanctum gate.',
        roomIds: ['overworld_0_0', 'overworld_1_0'],
        musicTrackId: 'track_overworld_emerald',
      },
      {
        id: 'loc_sanctum',
        name: 'Mosslight Sanctum',
        biome: 'dungeon',
        description: 'Overgrown stone temple hiding the Gale Boomerang and the awakened Moss Golem.',
        roomIds: [
          'dungeon_moss_1',
          'dungeon_moss_2',
          'dungeon_moss_3',
          'dungeon_moss_4',
          'dungeon_moss_5',
        ],
        musicTrackId: 'track_dungeon_mosslight',
      },
    ],
    npcs: [
      {
        id: 'npc_elder_rowan',
        name: 'Elder Rowan',
        role: 'Village Sage',
        spriteId: 'npc_elder',
        locationId: 'loc_glade',
        personality: 'Warm, encouraging mentor who speaks in crisp adventure hints.',
        notes: 'Guards the path north toward Mosslight Sanctum.',
        defaultDialog: [
          'The ancient seal in Mosslight Sanctum has cracked!',
          'Head north through the stone arch, and watch for floor switches!',
        ],
      },
      {
        id: 'npc_blacksmith_mira',
        name: 'Blacksmith Mira',
        role: 'Master Weaponsmith',
        spriteId: 'npc_blacksmith',
        locationId: 'loc_glade',
        personality: 'Cheerful, fiery craftsperson proud of her anvil.',
        notes: 'Upgrades the hero sword after mosslight_boss_defeated.',
        defaultDialog: [
          'If you defeat the Moss Golem inside the Sanctum, I will forge you a Tempered Blade!',
        ],
      },
    ],
    updatedAt: now,
  };
  studioDb.saveWorldBible(bible);

  // 2. Starter Sprites
  const spriteSpecs: Array<{
    id: string;
    name: string;
    category: SpriteCategory;
    prompt: string;
    w: number;
    h: number;
    frames: number;
    footBox: RectBox;
    hurtBox: RectBox;
    hitBox: RectBox | null;
    behavior: EntityBehaviorType;
    hp: number;
    damage: number;
    dropTable: string[];
  }> = [
    {
      id: 'hero_tunic',
      name: 'Emerald Tunic Hero',
      category: 'hero',
      prompt: 'Young adventurer in emerald green tunic and cap with wooden shield, 3-pose turnaround South North East',
      w: 16,
      h: 24,
      frames: 3,
      footBox: { x: 3, y: 14, w: 10, h: 8 },
      hurtBox: { x: 3, y: 4, w: 10, h: 18 },
      hitBox: { x: 1, y: 12, w: 14, h: 10 },
      behavior: 'hero',
      hp: 6,
      damage: 1,
      dropTable: [],
    },
    {
      id: 'enemy_octorok',
      name: 'Red Octorok',
      category: 'enemy',
      prompt: 'Classic red octopus monster with snout that shoots pebbles, 2 animation frames',
      w: 16,
      h: 16,
      frames: 2,
      footBox: { x: 2, y: 7, w: 12, h: 7 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: { x: 2, y: 3, w: 12, h: 11 },
      behavior: 'enemy_octorok',
      hp: 2,
      damage: 1,
      dropTable: ['rupee', 'heart'],
    },
    {
      id: 'enemy_stalfos',
      name: 'Sanctum Stalfos',
      category: 'enemy',
      prompt: 'Armored skeleton warrior with glowing red eyes, 2 animation frames',
      w: 16,
      h: 24,
      frames: 2,
      footBox: { x: 3, y: 14, w: 10, h: 8 },
      hurtBox: { x: 3, y: 3, w: 10, h: 18 },
      hitBox: { x: 2, y: 6, w: 12, h: 15 },
      behavior: 'enemy_chase',
      hp: 3,
      damage: 1,
      dropTable: ['heart', 'rupee'],
    },
    {
      id: 'enemy_slime',
      name: 'Meadow Slime',
      category: 'enemy',
      prompt: 'Bouncy blue jelly slime monster with bright eyes, 2 frames',
      w: 16,
      h: 16,
      frames: 2,
      footBox: { x: 2, y: 7, w: 12, h: 7 },
      hurtBox: { x: 2, y: 4, w: 12, h: 10 },
      hitBox: { x: 2, y: 5, w: 12, h: 9 },
      behavior: 'enemy_wander',
      hp: 1,
      damage: 1,
      dropTable: ['rupee', 'heart'],
    },
    {
      id: 'boss_moss_golem',
      name: 'Moss Golem Titan',
      category: 'boss',
      prompt: 'Towering stone dungeon boss overgrown with emerald moss and a glowing ruby crystal chest core',
      w: 32,
      h: 32,
      frames: 1,
      footBox: { x: 5, y: 18, w: 22, h: 11 },
      hurtBox: { x: 4, y: 4, w: 24, h: 25 },
      hitBox: { x: 3, y: 6, w: 26, h: 22 },
      behavior: 'boss_golem',
      hp: 10,
      damage: 2,
      dropTable: ['heart', 'heart'],
    },
    {
      id: 'prop_pot',
      name: 'Clay Pot',
      category: 'prop',
      prompt: 'Liftable terracotta dungeon pot with dark rim',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 2, y: 6, w: 12, h: 9 },
      hurtBox: { x: 2, y: 2, w: 12, h: 13 },
      hitBox: null,
      behavior: 'prop_pot',
      hp: 1,
      damage: 0,
      dropTable: ['heart', 'rupee'],
    },
    {
      id: 'prop_bush',
      name: 'Wild Berry Bush',
      category: 'prop',
      prompt: 'Lush green slashable garden bush with golden berries',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 2, y: 6, w: 12, h: 8 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: null,
      behavior: 'prop_bush',
      hp: 1,
      damage: 0,
      dropTable: ['rupee', 'heart'],
    },
    {
      id: 'prop_chest',
      name: 'Treasure Chest',
      category: 'prop',
      prompt: 'Ornate oak and gold treasure chest',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 1, y: 5, w: 14, h: 9 },
      hurtBox: { x: 1, y: 2, w: 14, h: 12 },
      hitBox: null,
      behavior: 'prop_chest',
      hp: 99,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'prop_push_block',
      name: 'Carved Stone Block',
      category: 'prop',
      prompt: 'Pushable carved temple stone block',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 0, y: 2, w: 16, h: 14 },
      hurtBox: { x: 0, y: 0, w: 16, h: 16 },
      hitBox: null,
      behavior: 'prop_block',
      hp: 99,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'prop_floor_switch',
      name: 'Sun Floor Switch',
      category: 'prop',
      prompt: 'Recessed golden temple pressure plate switch',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 3, w: 10, h: 10 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: null,
      behavior: 'prop_switch',
      hp: 99,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'prop_sign',
      name: 'Trail Signpost',
      category: 'prop',
      prompt: 'Wooden adventure trail signpost',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 7, w: 10, h: 7 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: null,
      behavior: 'prop_sign',
      hp: 99,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'npc_elder',
      name: 'Elder Rowan',
      category: 'npc',
      prompt: 'Wise village elder in indigo robes with long white beard',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 8, w: 10, h: 7 },
      hurtBox: { x: 3, y: 2, w: 10, h: 13 },
      hitBox: null,
      behavior: 'npc',
      hp: 99,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'npc_blacksmith',
      name: 'Blacksmith Mira',
      category: 'npc',
      prompt: 'Friendly smith in red apron carrying hammer',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 8, w: 10, h: 7 },
      hurtBox: { x: 3, y: 2, w: 10, h: 13 },
      hitBox: null,
      behavior: 'npc',
      hp: 99,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'item_heart',
      name: 'Heart Recovery',
      category: 'item',
      prompt: 'Sparkling crimson recovery heart pickup',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 3, w: 10, h: 10 },
      hurtBox: { x: 3, y: 3, w: 10, h: 10 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'item_rupee',
      name: 'Emerald Gem',
      category: 'item',
      prompt: 'Faceted green emerald gem currency pickup',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 4, y: 3, w: 8, h: 10 },
      hurtBox: { x: 4, y: 3, w: 8, h: 10 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'item_small_key',
      name: 'Sanctum Small Key',
      category: 'item',
      prompt: 'Golden small dungeon key pickup',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 4, y: 2, w: 8, h: 12 },
      hurtBox: { x: 4, y: 2, w: 8, h: 12 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'item_big_key',
      name: 'Sanctum Big Key',
      category: 'item',
      prompt: 'Ornate gold boss Big Key with crest',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 2, w: 10, h: 12 },
      hurtBox: { x: 3, y: 2, w: 10, h: 12 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
      dropTable: [],
    },
    {
      id: 'item_boomerang',
      name: 'Gale Boomerang',
      category: 'item',
      prompt: 'Curved sapphire throwing boomerang',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 3, w: 10, h: 10 },
      hurtBox: { x: 3, y: 3, w: 10, h: 10 },
      hitBox: { x: 2, y: 2, w: 12, h: 12 },
      behavior: 'pickup',
      hp: 1,
      damage: 1,
      dropTable: [],
    },
  ];

  for (const spec of spriteSpecs) {
    const rawBuffer = await generateStarterRawSprite(spec.id);
    const rawFile = path.join(paths.rawCacheDir, `${spec.id}.png`);
    fs.writeFileSync(rawFile, rawBuffer);

    const quantizeOpts = {
      targetWidth: spec.w,
      targetHeight: spec.h,
      frameCount: spec.frames,
      alphaThreshold: 128,
      snapToPalette: false,
      stripMagenta: true,
      trimBounds: false,
    };

    const qRes = await quantizeSpriteSheet({
      id: spec.id,
      category: spec.category,
      rawBuffer,
      options: quantizeOpts,
      palette: bible.palette,
    });

    const record: SpriteAssetRecord = {
      id: spec.id,
      name: spec.name,
      category: spec.category,
      prompt: spec.prompt,
      model: 'starter-pixel-seed',
      rawCachePath: `/raw-cache/${spec.id}.png`,
      previewPath: qRes.previewPath,
      exportedPath: null,
      frameWidth: spec.w,
      frameHeight: spec.h,
      frameCount: spec.frames,
      frames: qRes.frames,
      footBox: spec.footBox,
      hurtBox: spec.hurtBox,
      hitBox: spec.hitBox,
      quantize: quantizeOpts,
      entityBehavior: spec.behavior,
      hp: spec.hp,
      damage: spec.damage,
      dropTable: spec.dropTable,
      previousInteractionId: null,
      state: 'approved',
      updatedAt: now,
    };
    studioDb.saveSprite(record);
  }

  // 3. Starter Music & SFX
  const overworldWav = synthesizeChiptuneWav({
    mood: 'Heroic Emerald Overworld Brass & Flute',
    tempo: 118,
    durationSec: 16,
  });
  const dungeonWav = synthesizeChiptuneWav({
    mood: 'Mysterious Crystal Dungeon Echo',
    tempo: 102,
    durationSec: 16,
  });
  fs.writeFileSync(path.join(paths.draftAudioDir, 'track_overworld_emerald.wav'), overworldWav);
  fs.writeFileSync(path.join(paths.draftAudioDir, 'track_dungeon_mosslight.wav'), dungeonWav);

  const starterMusic: MusicTrackRecord[] = [
    {
      id: 'track_overworld_emerald',
      name: 'Emerald Breeze Overworld',
      prompt: 'Heroic 16-bit SNES overworld theme with bright brass fanfare and gentle flute arpeggios',
      mood: 'Heroic Overworld',
      instruments: ['Brass', 'Flute', 'Strings'],
      tempo: 118,
      model: 'lyria-3.5',
      audioUrl: '/draft-audio/track_overworld_emerald.wav',
      durationSec: 16,
      assignedBiome: 'overworld',
      lyricsOrStructure: '[Intro 4 bars] -> [Heroic A Theme] -> [Bridge] -> [Loop]',
      updatedAt: now,
    },
    {
      id: 'track_dungeon_mosslight',
      name: 'Mosslight Sanctum Pulse',
      prompt: 'Mysterious ancient stone temple theme with deep pulse bass and shimmering crystal bells',
      mood: 'Mysterious Crystal Cave',
      instruments: ['Crystal Bells', 'Pulse Bass', 'Strings'],
      tempo: 102,
      model: 'lyria-3-clip-preview',
      audioUrl: '/draft-audio/track_dungeon_mosslight.wav',
      durationSec: 16,
      assignedBiome: 'dungeon',
      lyricsOrStructure: '[Dungeon Ostinato Loop]',
      updatedAt: now,
    },
  ];
  starterMusic.forEach(m => studioDb.saveMusic(m));

  const sfxSeeds: Array<Omit<SfxPatchRecord, 'zzfx' | 'updatedAt'>> = [
    {
      id: 'sword_slash',
      name: 'Sword Slash',
      prompt: 'Crisp SNES wooden sword swipe whoosh',
      category: 'combat',
      sliders: { pitch: 520, slide: -14, duration: 0.12, crunch: 0.2, echo: 0.04, waveform: 'noise' },
      jingleNotes: [],
    },
    {
      id: 'boomerang_whoosh',
      name: 'Boomerang Spin',
      prompt: 'Spinning Gale Boomerang flutter',
      category: 'combat',
      sliders: { pitch: 680, slide: 4, duration: 0.14, crunch: 0.08, echo: 0.12, waveform: 'triangle' },
      jingleNotes: [],
    },
    {
      id: 'pot_shatter',
      name: 'Pot Shatter',
      prompt: 'Clay pot smashing on stone floor',
      category: 'puzzle',
      sliders: { pitch: 290, slide: -12, duration: 0.18, crunch: 0.55, echo: 0.08, waveform: 'noise' },
      jingleNotes: [],
    },
    {
      id: 'bush_cut',
      name: 'Bush Slice',
      prompt: 'Crisp leafy bush slash',
      category: 'combat',
      sliders: { pitch: 440, slide: -8, duration: 0.1, crunch: 0.3, echo: 0.02, waveform: 'noise' },
      jingleNotes: [],
    },
    {
      id: 'enemy_hit',
      name: 'Enemy Impact',
      prompt: 'Punchy 16-bit monster hit thud',
      category: 'combat',
      sliders: { pitch: 220, slide: -10, duration: 0.14, crunch: 0.4, echo: 0.03, waveform: 'sawtooth' },
      jingleNotes: [],
    },
    {
      id: 'hero_hurt',
      name: 'Hero Hurt',
      prompt: 'Classic SNES hero damage zap',
      category: 'hazard',
      sliders: { pitch: 185, slide: -9, duration: 0.22, crunch: 0.35, echo: 0.05, waveform: 'sawtooth' },
      jingleNotes: [],
    },
    {
      id: 'pickup_rupee',
      name: 'Gem Pickup',
      prompt: 'Bright emerald gem chime',
      category: 'pickup',
      sliders: { pitch: 980, slide: 6, duration: 0.12, crunch: 0, echo: 0.1, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 76, durationMs: 65 },
        { step: 1, midiNote: 83, durationMs: 110 },
      ],
    },
    {
      id: 'shutter_slam',
      name: 'Shutter Slam',
      prompt: 'Heavy iron dungeon gate slamming shut',
      category: 'puzzle',
      sliders: { pitch: 95, slide: -6, duration: 0.32, crunch: 0.65, echo: 0.18, waveform: 'noise' },
      jingleNotes: [],
    },
    {
      id: 'secret_chime',
      name: 'Secret Solved Chime',
      prompt: 'Classic 8-note puzzle solved treasure chime',
      category: 'puzzle',
      sliders: { pitch: 740, slide: 0, duration: 0.18, crunch: 0, echo: 0.15, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 67, durationMs: 90 },
        { step: 1, midiNote: 66, durationMs: 90 },
        { step: 2, midiNote: 63, durationMs: 90 },
        { step: 3, midiNote: 57, durationMs: 90 },
        { step: 4, midiNote: 56, durationMs: 90 },
        { step: 5, midiNote: 64, durationMs: 90 },
        { step: 6, midiNote: 68, durationMs: 90 },
        { step: 7, midiNote: 72, durationMs: 220 },
      ],
    },
    {
      id: 'chest_fanfare',
      name: 'Chest Fanfare',
      prompt: 'Triumphant 4-step item get fanfare',
      category: 'pickup',
      sliders: { pitch: 660, slide: 2, duration: 0.25, crunch: 0, echo: 0.2, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 69, durationMs: 120 },
        { step: 1, midiNote: 70, durationMs: 120 },
        { step: 2, midiNote: 71, durationMs: 120 },
        { step: 3, midiNote: 72, durationMs: 420 },
      ],
    },
  ];

  for (const s of sfxSeeds) {
    studioDb.saveSfx({
      ...s,
      zzfx: compileSlidersToZzfx(s.sliders),
      updatedAt: now,
    });
  }

  // 4. Rooms (Overworld + 5-Room Mosslight Sanctum)
  const rooms: RoomData[] = [];

  // Overworld 0,0: Emerald Glade
  {
    const ground = createGrid<GroundTerrainId>('grass');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');

    paintRect(ground, 8, 2, 11, 12, 'dirt_path');
    paintRect(ground, 10, 7, 19, 8, 'dirt_path');
    paintRect(ground, 2, 4, 6, 7, 'wood_floor');
    paintRect(ground, 14, 10, 17, 13, 'tall_grass');

    paintBorderWalls(walls, 'tree_wall');
    // North doorway to Mosslight Sanctum
    walls[0][9] = 'door_north';
    walls[0][10] = 'door_north';
    walls[1][8] = 'stone_wall';
    walls[1][11] = 'stone_wall';
    canopy[0][9] = 'archway';
    canopy[0][10] = 'archway';

    // East exit to Blacksmith's Crossing
    walls[7][19] = 'none';
    walls[8][19] = 'none';

    // Cottage walls & overhead roof canopy
    paintRect(walls, 2, 3, 6, 4, 'stone_wall');
    paintRect(canopy, 2, 2, 6, 3, 'roof_overhang');
    // Big tree canopies in corners
    paintRect(canopy, 1, 11, 3, 13, 'treetop');
    paintRect(canopy, 16, 1, 18, 2, 'treetop');

    rooms.push({
      id: 'overworld_0_0',
      name: 'Emerald Glade',
      biome: 'overworld',
      gridX: 0,
      gridY: 0,
      dungeonId: null,
      musicTrackId: 'track_overworld_emerald',
      ground,
      walls,
      canopy,
      connections: {
        north: 'dungeon_moss_1',
        east: 'overworld_1_0',
      },
      portals: [
        {
          id: 'p_glade_to_sanctum_a',
          tx: 9,
          ty: 0,
          direction: 'north',
          targetRoomId: 'dungeon_moss_1',
          targetTx: 9,
          targetTy: 12,
        },
        {
          id: 'p_glade_to_sanctum_b',
          tx: 10,
          ty: 0,
          direction: 'north',
          targetRoomId: 'dungeon_moss_1',
          targetTx: 10,
          targetTy: 12,
        },
        {
          id: 'p_glade_east_a',
          tx: 19,
          ty: 7,
          direction: 'east',
          targetRoomId: 'overworld_1_0',
          targetTx: 1,
          targetTy: 7,
        },
        {
          id: 'p_glade_east_b',
          tx: 19,
          ty: 8,
          direction: 'east',
          targetRoomId: 'overworld_1_0',
          targetTx: 1,
          targetTy: 8,
        },
      ],
      entities: [
        {
          id: 'ent_elder_rowan',
          kind: 'npc',
          spriteId: 'npc_elder',
          tx: 7,
          ty: 4,
          name: 'Elder Rowan',
          npcId: 'npc_elder_rowan',
          dialogLines: [
            'Welcome, Hero! Press SPACE to swing your sword or E to lift pots and talk.',
            'Mosslight Sanctum lies just north! Watch for a floor switch inside.',
          ],
        },
        {
          id: 'ent_glade_sign',
          kind: 'sign',
          spriteId: 'prop_sign',
          tx: 11,
          ty: 9,
          name: 'Crossroads Sign',
          dialogLines: ['NORTH: Mosslight Sanctum | EAST: Blacksmith Crossing'],
        },
        { id: 'ent_pot_1', kind: 'pot', spriteId: 'prop_pot', tx: 3, ty: 6, dropTable: ['heart'] },
        { id: 'ent_pot_2', kind: 'pot', spriteId: 'prop_pot', tx: 4, ty: 6, dropTable: ['rupee'] },
        { id: 'ent_bush_1', kind: 'bush', spriteId: 'prop_bush', tx: 14, ty: 4, dropTable: ['rupee'] },
        { id: 'ent_bush_2', kind: 'bush', spriteId: 'prop_bush', tx: 15, ty: 4, dropTable: ['heart'] },
        { id: 'ent_bush_3', kind: 'bush', spriteId: 'prop_bush', tx: 14, ty: 5, dropTable: ['rupee'] },
        { id: 'ent_slime_1', kind: 'enemy', spriteId: 'enemy_slime', tx: 15, ty: 11, dropTable: ['rupee'] },
      ],
      triggers: [
        {
          id: 'trg_elder_greeting',
          label: 'Elder Rowan Intro Flag',
          when: { event: 'interact_npc', targetId: 'npc_elder_rowan' },
          condition: { type: 'always' },
          actions: [
            { type: 'set_flag', value: 'met_elder', label: 'Met Elder Rowan' },
            {
              type: 'show_dialog',
              value: 'North lies Mosslight Sanctum! Beat the Moss Golem and Mira will temper your blade!',
            },
          ],
        },
      ],
      updatedAt: now,
    });
  }

  // Overworld 1,0: Blacksmith's Crossing (features river, bridge canopy, one-way hop ledges!)
  {
    const ground = createGrid<GroundTerrainId>('grass');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');

    paintRect(ground, 11, 1, 13, 13, 'water');
    paintRect(ground, 0, 7, 18, 8, 'dirt_path');
    paintRect(ground, 11, 7, 13, 8, 'wood_floor');
    paintRect(ground, 15, 2, 18, 5, 'sand');

    paintBorderWalls(walls, 'tree_wall');
    walls[7][0] = 'none';
    walls[8][0] = 'none';

    // River blockers except bridge
    for (let y = 1; y < ROOM_ROWS - 1; y++) {
      if (y !== 7 && y !== 8) {
        walls[y][11] = 'water_blocker';
        walls[y][13] = 'water_blocker';
      }
    }
    canopy[7][12] = 'bridge_overhead';
    canopy[8][12] = 'bridge_overhead';

    // One-way south hop ledges!
    walls[4][4] = 'ledge_south';
    walls[4][5] = 'ledge_south';
    walls[4][6] = 'ledge_south';
    walls[3][3] = 'cliff_wall';
    walls[3][7] = 'cliff_wall';
    walls[4][3] = 'cliff_wall';
    walls[4][7] = 'cliff_wall';

    rooms.push({
      id: 'overworld_1_0',
      name: "Blacksmith's Crossing",
      biome: 'overworld',
      gridX: 1,
      gridY: 0,
      dungeonId: null,
      musicTrackId: 'track_overworld_emerald',
      ground,
      walls,
      canopy,
      connections: { west: 'overworld_0_0' },
      portals: [
        {
          id: 'p_crossing_west_a',
          tx: 0,
          ty: 7,
          direction: 'west',
          targetRoomId: 'overworld_0_0',
          targetTx: 18,
          targetTy: 7,
        },
        {
          id: 'p_crossing_west_b',
          tx: 0,
          ty: 8,
          direction: 'west',
          targetRoomId: 'overworld_0_0',
          targetTx: 18,
          targetTy: 8,
        },
      ],
      entities: [
        {
          id: 'ent_blacksmith_mira',
          kind: 'npc',
          spriteId: 'npc_blacksmith',
          tx: 16,
          ty: 3,
          name: 'Blacksmith Mira',
          npcId: 'npc_blacksmith_mira',
          dialogLines: [
            'Hop down the ridge ledges or cross my bridge! Clear out the Sanctum Moss Golem for a sword upgrade!',
          ],
        },
        { id: 'ent_octorok_1', kind: 'enemy', spriteId: 'enemy_octorok', tx: 6, ty: 10, dropTable: ['rupee'] },
        { id: 'ent_octorok_2', kind: 'enemy', spriteId: 'enemy_octorok', tx: 16, ty: 11, dropTable: ['heart'] },
        { id: 'ent_crossing_pot', kind: 'pot', spriteId: 'prop_pot', tx: 15, ty: 4, dropTable: ['heart'] },
        { id: 'ent_crossing_bush', kind: 'bush', spriteId: 'prop_bush', tx: 4, ty: 2, dropTable: ['rupee'] },
      ],
      triggers: [
        {
          id: 'trg_mira_reward',
          label: 'Mira Tempered Sword Quest',
          when: { event: 'interact_npc', targetId: 'npc_blacksmith_mira' },
          condition: { type: 'has_flag', value: 'mosslight_boss_defeated' },
          actions: [
            {
              type: 'show_dialog',
              value: 'You vanquished the Moss Golem! Take this Tempered Blade!',
            },
            { type: 'give_item', value: 'tempered_sword', label: 'Tempered Blade' },
            { type: 'play_sfx', value: 'chest_fanfare' },
          ],
        },
      ],
      updatedAt: now,
    });
  }

  // Dungeon Room 1: Sanctum Foyer (Entrance)
  {
    const ground = createGrid<GroundTerrainId>('stone_floor');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');
    paintRect(ground, 7, 3, 12, 11, 'deep_stone');
    paintBorderWalls(walls, 'stone_wall');

    // Doors: South (back to Glade), East (to Room 2 Open), West (to Room 3 Small Key), North (to Room 5 Big Key)
    walls[14][9] = 'door_south';
    walls[14][10] = 'door_south';
    walls[7][19] = 'door_east';
    walls[8][19] = 'door_east';
    walls[7][0] = 'door_west';
    walls[8][0] = 'door_west';
    walls[0][9] = 'door_north';
    walls[0][10] = 'door_north';
    canopy[0][9] = 'archway';
    canopy[0][10] = 'archway';

    rooms.push({
      id: 'dungeon_moss_1',
      name: 'Sanctum Foyer',
      biome: 'dungeon',
      gridX: 0,
      gridY: -1,
      dungeonId: 'dungeon_mosslight',
      musicTrackId: 'track_dungeon_mosslight',
      ground,
      walls,
      canopy,
      connections: {
        south: 'overworld_0_0',
        east: 'dungeon_moss_2',
        west: 'dungeon_moss_3',
        north: 'dungeon_moss_5',
      },
      portals: [
        { id: 'p_m1_s1', tx: 9, ty: 14, direction: 'south', targetRoomId: 'overworld_0_0', targetTx: 9, targetTy: 2 },
        { id: 'p_m1_s2', tx: 10, ty: 14, direction: 'south', targetRoomId: 'overworld_0_0', targetTx: 10, targetTy: 2 },
        { id: 'p_m1_e1', tx: 19, ty: 7, direction: 'east', targetRoomId: 'dungeon_moss_2', targetTx: 1, targetTy: 7 },
        { id: 'p_m1_e2', tx: 19, ty: 8, direction: 'east', targetRoomId: 'dungeon_moss_2', targetTx: 1, targetTy: 8 },
        { id: 'p_m1_w1', tx: 0, ty: 7, direction: 'west', targetRoomId: 'dungeon_moss_3', targetTx: 18, targetTy: 7 },
        { id: 'p_m1_w2', tx: 0, ty: 8, direction: 'west', targetRoomId: 'dungeon_moss_3', targetTx: 18, targetTy: 8 },
        { id: 'p_m1_n1', tx: 9, ty: 0, direction: 'north', targetRoomId: 'dungeon_moss_5', targetTx: 9, targetTy: 12 },
        { id: 'p_m1_n2', tx: 10, ty: 0, direction: 'north', targetRoomId: 'dungeon_moss_5', targetTx: 10, targetTy: 12 },
      ],
      entities: [
        { id: 'ent_m1_pot1', kind: 'pot', spriteId: 'prop_pot', tx: 4, ty: 4, dropTable: ['heart'] },
        { id: 'ent_m1_pot2', kind: 'pot', spriteId: 'prop_pot', tx: 15, ty: 4, dropTable: ['rupee'] },
        {
          id: 'ent_m1_sign',
          kind: 'sign',
          spriteId: 'prop_sign',
          tx: 11,
          ty: 10,
          dialogLines: ['East: Guardroom (Open) | West: Switch Hall (Small Key) | North: Boss (Big Key)'],
        },
        {
          id: 'ent_m1_west_lock',
          kind: 'door_lock',
          spriteId: 'prop_chest',
          tx: 0,
          ty: 7,
          direction: 'west',
          lockType: 'small_key',
        },
        {
          id: 'ent_m1_north_lock',
          kind: 'door_lock',
          spriteId: 'prop_chest',
          tx: 9,
          ty: 0,
          direction: 'north',
          lockType: 'big_key',
        },
      ],
      triggers: [],
      updatedAt: now,
    });
  }

  // Dungeon Room 2: Bramble Guardroom (East Combat -> Small Key)
  {
    const ground = createGrid<GroundTerrainId>('stone_floor');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');
    paintBorderWalls(walls, 'stone_wall');
    walls[7][0] = 'door_west';
    walls[8][0] = 'door_west';
    walls[4][6] = 'stone_wall';
    walls[4][13] = 'stone_wall';
    walls[10][6] = 'stone_wall';
    walls[10][13] = 'stone_wall';

    rooms.push({
      id: 'dungeon_moss_2',
      name: 'Bramble Guardroom',
      biome: 'dungeon',
      gridX: 1,
      gridY: -1,
      dungeonId: 'dungeon_mosslight',
      musicTrackId: 'track_dungeon_mosslight',
      ground,
      walls,
      canopy,
      connections: { west: 'dungeon_moss_1' },
      portals: [
        { id: 'p_m2_w1', tx: 0, ty: 7, direction: 'west', targetRoomId: 'dungeon_moss_1', targetTx: 18, targetTy: 7 },
        { id: 'p_m2_w2', tx: 0, ty: 8, direction: 'west', targetRoomId: 'dungeon_moss_1', targetTx: 18, targetTy: 8 },
      ],
      entities: [
        { id: 'ent_m2_sk1', kind: 'enemy', spriteId: 'enemy_stalfos', tx: 10, ty: 5, dropTable: ['heart'] },
        { id: 'ent_m2_sk2', kind: 'enemy', spriteId: 'enemy_stalfos', tx: 14, ty: 9, dropTable: ['rupee'] },
        { id: 'ent_m2_pot1', kind: 'pot', spriteId: 'prop_pot', tx: 3, ty: 3, dropTable: ['heart'] },
      ],
      triggers: [
        {
          id: 'trg_m2_combat_key',
          label: 'Clear Guardroom for Small Key',
          when: { event: 'all_enemies_defeated' },
          condition: { type: 'always' },
          actions: [
            { type: 'open_shutters' },
            { type: 'spawn_pickup', value: 'small_key', tx: 10, ty: 7 },
            { type: 'play_sfx', value: 'secret_chime' },
          ],
        },
      ],
      updatedAt: now,
    });
  }

  // Dungeon Room 3: Sunken Switch Hall (West Puzzle -> North Shutter to Vault)
  {
    const ground = createGrid<GroundTerrainId>('stone_floor');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');
    paintRect(ground, 4, 4, 15, 10, 'deep_stone');
    paintBorderWalls(walls, 'stone_wall');
    walls[7][19] = 'door_east';
    walls[8][19] = 'door_east';
    walls[0][9] = 'door_north';
    walls[0][10] = 'door_north';

    rooms.push({
      id: 'dungeon_moss_3',
      name: 'Sunken Switch Hall',
      biome: 'dungeon',
      gridX: -1,
      gridY: -1,
      dungeonId: 'dungeon_mosslight',
      musicTrackId: 'track_dungeon_mosslight',
      ground,
      walls,
      canopy,
      connections: { east: 'dungeon_moss_1', north: 'dungeon_moss_4' },
      portals: [
        { id: 'p_m3_e1', tx: 19, ty: 7, direction: 'east', targetRoomId: 'dungeon_moss_1', targetTx: 1, targetTy: 7 },
        { id: 'p_m3_e2', tx: 19, ty: 8, direction: 'east', targetRoomId: 'dungeon_moss_1', targetTx: 1, targetTy: 8 },
        { id: 'p_m3_n1', tx: 9, ty: 0, direction: 'north', targetRoomId: 'dungeon_moss_4', targetTx: 9, targetTy: 12 },
        { id: 'p_m3_n2', tx: 10, ty: 0, direction: 'north', targetRoomId: 'dungeon_moss_4', targetTx: 10, targetTy: 12 },
      ],
      entities: [
        { id: 'ent_m3_block', kind: 'push_block', spriteId: 'prop_push_block', tx: 8, ty: 7 },
        { id: 'ent_m3_switch', kind: 'floor_switch', spriteId: 'prop_floor_switch', tx: 10, ty: 7 },
        {
          id: 'ent_m3_shutter',
          kind: 'door_lock',
          spriteId: 'prop_chest',
          tx: 9,
          ty: 0,
          direction: 'north',
          lockType: 'shutter_switch',
        },
        { id: 'ent_m3_slime', kind: 'enemy', spriteId: 'enemy_slime', tx: 5, ty: 10, dropTable: ['rupee'] },
      ],
      triggers: [
        {
          id: 'trg_m3_switch',
          label: 'Floor Switch Opens Vault Shutter',
          when: { event: 'floor_switch_pressed' },
          condition: { type: 'always' },
          actions: [
            { type: 'open_shutters' },
            { type: 'play_sfx', value: 'secret_chime' },
            { type: 'show_dialog', value: 'A stone shutter rumbles open to the north!' },
          ],
        },
      ],
      updatedAt: now,
    });
  }

  // Dungeon Room 4: Sanctum Vault (Big Chest -> Boomerang + Big Key)
  {
    const ground = createGrid<GroundTerrainId>('deep_stone');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');
    paintBorderWalls(walls, 'stone_wall');
    walls[14][9] = 'door_south';
    walls[14][10] = 'door_south';

    rooms.push({
      id: 'dungeon_moss_4',
      name: 'Sanctum Vault',
      biome: 'dungeon',
      gridX: -1,
      gridY: -2,
      dungeonId: 'dungeon_mosslight',
      musicTrackId: 'track_dungeon_mosslight',
      ground,
      walls,
      canopy,
      connections: { south: 'dungeon_moss_3' },
      portals: [
        { id: 'p_m4_s1', tx: 9, ty: 14, direction: 'south', targetRoomId: 'dungeon_moss_3', targetTx: 9, targetTy: 2 },
        { id: 'p_m4_s2', tx: 10, ty: 14, direction: 'south', targetRoomId: 'dungeon_moss_3', targetTx: 10, targetTy: 2 },
      ],
      entities: [
        {
          id: 'ent_m4_chest_boom',
          kind: 'chest',
          spriteId: 'prop_chest',
          tx: 8,
          ty: 5,
          name: 'Gale Boomerang Chest',
          contentsItemId: 'boomerang',
        },
        {
          id: 'ent_m4_chest_bigkey',
          kind: 'chest',
          spriteId: 'prop_chest',
          tx: 11,
          ty: 5,
          name: 'Sanctum Big Key Chest',
          contentsItemId: 'big_key',
        },
      ],
      triggers: [],
      updatedAt: now,
    });
  }

  // Dungeon Room 5: Boss Chamber (Moss Golem)
  {
    const ground = createGrid<GroundTerrainId>('stone_floor');
    const walls = createGrid<WallTileId>('none');
    const canopy = createGrid<CanopyTileId>('none');
    paintRect(ground, 4, 3, 15, 11, 'deep_stone');
    paintBorderWalls(walls, 'stone_wall');
    walls[14][9] = 'door_south';
    walls[14][10] = 'door_south';

    rooms.push({
      id: 'dungeon_moss_5',
      name: 'Moss Golem Sanctum',
      biome: 'dungeon',
      gridX: 0,
      gridY: -2,
      dungeonId: 'dungeon_mosslight',
      musicTrackId: 'track_dungeon_mosslight',
      ground,
      walls,
      canopy,
      connections: { south: 'dungeon_moss_1' },
      portals: [
        { id: 'p_m5_s1', tx: 9, ty: 14, direction: 'south', targetRoomId: 'dungeon_moss_1', targetTx: 9, targetTy: 2 },
        { id: 'p_m5_s2', tx: 10, ty: 14, direction: 'south', targetRoomId: 'dungeon_moss_1', targetTx: 10, targetTy: 2 },
      ],
      entities: [
        {
          id: 'ent_m5_boss',
          kind: 'boss',
          spriteId: 'boss_moss_golem',
          tx: 9,
          ty: 4,
          name: 'Moss Golem Titan',
          dropTable: ['heart'],
        },
        { id: 'ent_m5_pot1', kind: 'pot', spriteId: 'prop_pot', tx: 2, ty: 12, dropTable: ['heart'] },
        { id: 'ent_m5_pot2', kind: 'pot', spriteId: 'prop_pot', tx: 17, ty: 12, dropTable: ['heart'] },
      ],
      triggers: [
        {
          id: 'trg_m5_boss_win',
          label: 'Moss Golem Victory',
          when: { event: 'all_enemies_defeated' },
          condition: { type: 'always' },
          actions: [
            { type: 'set_flag', value: 'mosslight_boss_defeated', label: 'Mosslight Boss Defeated' },
            { type: 'play_sfx', value: 'chest_fanfare' },
            {
              type: 'show_dialog',
              value: 'You defeated the Moss Golem! Return to Blacksmith Mira for your Tempered Blade!',
            },
          ],
        },
      ],
      updatedAt: now,
    });
  }

  rooms.forEach(r => studioDb.saveRoom(r));

  // 5. Dungeon Graph: Mosslight Sanctum
  const dungeon: DungeonGraph = {
    id: 'dungeon_mosslight',
    name: 'Mosslight Sanctum',
    theme: 'Overgrown Stone Ruin & Crystal Locks',
    signatureItemId: 'boomerang',
    entranceRoomId: 'dungeon_moss_1',
    bossRoomId: 'dungeon_moss_5',
    nodes: [
      {
        id: 'node_m1',
        roomId: 'dungeon_moss_1',
        name: 'Sanctum Foyer',
        gridX: 1,
        gridY: 1,
        role: 'entrance',
        rewardType: 'none',
        notes: 'Central hub connecting East Guardroom, West Switch Hall, and North Boss Gate.',
      },
      {
        id: 'node_m2',
        roomId: 'dungeon_moss_2',
        name: 'Bramble Guardroom',
        gridX: 2,
        gridY: 1,
        role: 'combat',
        rewardType: 'small_key',
        notes: 'Defeat both Stalfos skeletons to drop the Small Key.',
      },
      {
        id: 'node_m3',
        roomId: 'dungeon_moss_3',
        name: 'Sunken Switch Hall',
        gridX: 0,
        gridY: 1,
        role: 'puzzle',
        rewardType: 'none',
        notes: 'Push the carved stone block onto the Sun Floor Switch to open the northern vault shutter.',
      },
      {
        id: 'node_m4',
        roomId: 'dungeon_moss_4',
        name: 'Sanctum Vault',
        gridX: 0,
        gridY: 0,
        role: 'treasure',
        rewardType: 'big_key',
        rewardItemId: 'boomerang',
        notes: 'Awards both the Gale Boomerang and the Sanctum Big Key.',
      },
      {
        id: 'node_m5',
        roomId: 'dungeon_moss_5',
        name: 'Moss Golem Sanctum',
        gridX: 1,
        gridY: 0,
        role: 'boss',
        rewardType: 'boss_heart',
        notes: 'Locked behind the Big Key Door. Sets mosslight_boss_defeated upon victory.',
      },
    ],
    edges: [
      {
        id: 'edge_m1_m2',
        fromRoomId: 'dungeon_moss_1',
        toRoomId: 'dungeon_moss_2',
        direction: 'east',
        lockType: 'open',
        bidirectional: true,
      },
      {
        id: 'edge_m1_m3',
        fromRoomId: 'dungeon_moss_1',
        toRoomId: 'dungeon_moss_3',
        direction: 'west',
        lockType: 'small_key',
        bidirectional: true,
      },
      {
        id: 'edge_m3_m4',
        fromRoomId: 'dungeon_moss_3',
        toRoomId: 'dungeon_moss_4',
        direction: 'north',
        lockType: 'shutter_switch',
        bidirectional: true,
      },
      {
        id: 'edge_m1_m5',
        fromRoomId: 'dungeon_moss_1',
        toRoomId: 'dungeon_moss_5',
        direction: 'north',
        lockType: 'big_key',
        bidirectional: true,
      },
    ],
    updatedAt: now,
  };
  studioDb.saveDungeon(dungeon);

  // 6. Welcome message from Co-Designer Assistant
  studioDb.addChat({
    id: 'msg_welcome_1',
    role: 'assistant',
    model: 'gemini-4-hydrogen',
    content:
      "Welcome to Quest Forge! I've loaded Chronicles of Mosslight with Emerald Glade, Blacksmith's Crossing, and the 5-room Mosslight Sanctum. Ask me to design a new monster sprite, draft NPC dialog synced with your World Bible, or generate a brand-new dungeon layout!",
    proposals: [],
    createdAt: now,
  });

  // 7. Upgrade starter sprites with Milestone 2 clips/anchors, tilesets & compile game-data bundle
  await ensureMilestone2Assets();
}

export async function seedBlankProject(
  projectId: string,
  title: string,
  subtitle = 'Custom 16-Bit Adventure Cartridge',
): Promise<void> {
  const paths = getActivePaths();
  const now = new Date().toISOString();

  const bible: WorldBible = {
    id: 'default',
    projectId,
    title,
    subtitle,
    storySummary: `${title} — a fresh 16-bit world ready for new rooms, monsters, dungeons, and music!`,
    artStylePrefix:
      '16-bit SNES action RPG sprite, strict 3/4 top-down orthographic perspective matching Zelda A Link to the Past, crisp dark 1px outline, vibrant high-contrast shading, isolated on a solid flat #FF00FF magenta background, no drop shadow.',
    cameraAngleLock: '3/4 Top-Down Orthographic (16x16 SNES Grid)',
    palette: SNES_32_PALETTE,
    startRoomId: 'room_meadow_0_0',
    startTile: { x: 9, y: 7 },
    items: [
      {
        id: 'wooden_sword',
        name: 'Hero Wooden Sword',
        description: 'A starter blade for clearing bushes and foes.',
        category: 'weapon',
        unlockedByDefault: true,
      },
      {
        id: 'boomerang',
        name: 'Gale Boomerang',
        description: 'Stuns enemies and grabs items from afar.',
        category: 'tool',
        iconSpriteId: 'item_boomerang',
      },
    ],
    questFlags: [
      {
        id: 'quest_started',
        label: 'Adventure Begun',
        description: 'Entered the starting meadow.',
        defaultValue: true,
      },
    ],
    locations: [
      {
        id: 'loc_start',
        name: 'Starting Meadow',
        biome: 'overworld',
        description: 'Open clearing ready to expand.',
        roomIds: ['room_meadow_0_0'],
        musicTrackId: 'track_blank_overworld',
      },
    ],
    npcs: [],
    updatedAt: now,
  };
  studioDb.saveWorldBible(bible);

  const coreSprites: Array<{
    id: string;
    name: string;
    category: SpriteCategory;
    w: number;
    h: number;
    frames: number;
    footBox: RectBox;
    hurtBox: RectBox;
    hitBox: RectBox | null;
    behavior: EntityBehaviorType;
    hp: number;
    damage: number;
  }> = [
    {
      id: 'hero_tunic',
      name: 'Hero Adventurer',
      category: 'hero',
      w: 16,
      h: 24,
      frames: 3,
      footBox: { x: 3, y: 14, w: 10, h: 8 },
      hurtBox: { x: 3, y: 4, w: 10, h: 18 },
      hitBox: { x: 1, y: 12, w: 14, h: 10 },
      behavior: 'hero',
      hp: 6,
      damage: 1,
    },
    {
      id: 'prop_pot',
      name: 'Clay Pot',
      category: 'prop',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 2, y: 6, w: 12, h: 9 },
      hurtBox: { x: 2, y: 2, w: 12, h: 13 },
      hitBox: null,
      behavior: 'prop_pot',
      hp: 1,
      damage: 0,
    },
    {
      id: 'prop_bush',
      name: 'Wild Berry Bush',
      category: 'prop',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 2, y: 6, w: 12, h: 8 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: null,
      behavior: 'prop_bush',
      hp: 1,
      damage: 0,
    },
    {
      id: 'prop_chest',
      name: 'Treasure Chest',
      category: 'prop',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 1, y: 5, w: 14, h: 9 },
      hurtBox: { x: 1, y: 2, w: 14, h: 12 },
      hitBox: null,
      behavior: 'prop_chest',
      hp: 99,
      damage: 0,
    },
    {
      id: 'prop_sign',
      name: 'Trail Signpost',
      category: 'prop',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 7, w: 10, h: 7 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: null,
      behavior: 'prop_sign',
      hp: 99,
      damage: 0,
    },
    {
      id: 'enemy_slime',
      name: 'Meadow Slime',
      category: 'enemy',
      w: 16,
      h: 16,
      frames: 2,
      footBox: { x: 2, y: 7, w: 12, h: 7 },
      hurtBox: { x: 2, y: 4, w: 12, h: 10 },
      hitBox: { x: 2, y: 5, w: 12, h: 9 },
      behavior: 'enemy_wander',
      hp: 1,
      damage: 1,
    },
    {
      id: 'item_heart',
      name: 'Heart Recovery',
      category: 'item',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 3, w: 10, h: 10 },
      hurtBox: { x: 3, y: 3, w: 10, h: 10 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
    },
    {
      id: 'item_rupee',
      name: 'Emerald Gem',
      category: 'item',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 4, y: 3, w: 8, h: 10 },
      hurtBox: { x: 4, y: 3, w: 8, h: 10 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
    },
    {
      id: 'item_small_key',
      name: 'Small Key',
      category: 'item',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 4, y: 2, w: 8, h: 12 },
      hurtBox: { x: 4, y: 2, w: 8, h: 12 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
    },
    {
      id: 'item_big_key',
      name: 'Big Key',
      category: 'item',
      w: 16,
      h: 16,
      frames: 1,
      footBox: { x: 3, y: 2, w: 10, h: 12 },
      hurtBox: { x: 3, y: 2, w: 10, h: 12 },
      hitBox: null,
      behavior: 'pickup',
      hp: 1,
      damage: 0,
    },
  ];

  for (const spec of coreSprites) {
    const rawBuffer = await generateStarterRawSprite(spec.id);
    fs.writeFileSync(path.join(paths.rawCacheDir, `${spec.id}.png`), rawBuffer);
    const quantizeOpts = {
      targetWidth: spec.w,
      targetHeight: spec.h,
      frameCount: spec.frames,
      alphaThreshold: 128,
      snapToPalette: false,
      stripMagenta: true,
      trimBounds: false,
    };
    const qRes = await quantizeSpriteSheet({
      id: spec.id,
      category: spec.category,
      rawBuffer,
      options: quantizeOpts,
      palette: bible.palette,
    });
    studioDb.saveSprite({
      id: spec.id,
      name: spec.name,
      category: spec.category,
      prompt: spec.name,
      model: 'starter-pixel-seed',
      rawCachePath: `/raw-cache/${spec.id}.png`,
      previewPath: qRes.previewPath,
      exportedPath: null,
      frameWidth: spec.w,
      frameHeight: spec.h,
      frameCount: spec.frames,
      frames: qRes.frames,
      footBox: spec.footBox,
      hurtBox: spec.hurtBox,
      hitBox: spec.hitBox,
      quantize: quantizeOpts,
      entityBehavior: spec.behavior,
      hp: spec.hp,
      damage: spec.damage,
      dropTable: ['rupee', 'heart'],
      previousInteractionId: null,
      state: 'approved',
      updatedAt: now,
    });
  }

  const overworldWav = synthesizeChiptuneWav({
    mood: 'Bright Adventure Overworld',
    tempo: 112,
    durationSec: 12,
  });
  fs.writeFileSync(path.join(paths.draftAudioDir, 'track_blank_overworld.wav'), overworldWav);
  studioDb.saveMusic({
    id: 'track_blank_overworld',
    name: `${title} Overworld`,
    prompt: 'Cheerful 16-bit starter field melody',
    mood: 'Heroic Overworld',
    instruments: ['Brass', 'Flute'],
    tempo: 112,
    model: 'lyria-3-clip-preview',
    audioUrl: '/draft-audio/track_blank_overworld.wav',
    durationSec: 12,
    assignedBiome: 'overworld',
    lyricsOrStructure: '[Starter Meadow Loop]',
    updatedAt: now,
  });

  const sfxSeeds: Array<Omit<SfxPatchRecord, 'zzfx' | 'updatedAt'>> = [
    {
      id: 'sword_slash',
      name: 'Sword Slash',
      prompt: 'Crisp SNES wooden sword swipe',
      category: 'combat',
      sliders: { pitch: 520, slide: -14, duration: 0.12, crunch: 0.2, echo: 0.04, waveform: 'noise' },
      jingleNotes: [],
    },
    {
      id: 'pickup_rupee',
      name: 'Gem Pickup',
      prompt: 'Bright emerald gem chime',
      category: 'pickup',
      sliders: { pitch: 980, slide: 6, duration: 0.12, crunch: 0, echo: 0.1, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 76, durationMs: 65 },
        { step: 1, midiNote: 83, durationMs: 110 },
      ],
    },
    {
      id: 'chest_fanfare',
      name: 'Chest Fanfare',
      prompt: 'Item get fanfare',
      category: 'pickup',
      sliders: { pitch: 660, slide: 2, duration: 0.25, crunch: 0, echo: 0.2, waveform: 'triangle' },
      jingleNotes: [
        { step: 0, midiNote: 69, durationMs: 120 },
        { step: 1, midiNote: 70, durationMs: 120 },
        { step: 2, midiNote: 71, durationMs: 120 },
        { step: 3, midiNote: 72, durationMs: 420 },
      ],
    },
    {
      id: 'secret_chime',
      name: 'Secret Chime',
      prompt: 'Puzzle solved chime',
      category: 'puzzle',
      sliders: { pitch: 740, slide: 0, duration: 0.18, crunch: 0, echo: 0.15, waveform: 'triangle' },
      jingleNotes: [],
    },
    {
      id: 'enemy_hit',
      name: 'Enemy Impact',
      prompt: 'Monster hit thud',
      category: 'combat',
      sliders: { pitch: 220, slide: -10, duration: 0.14, crunch: 0.4, echo: 0.03, waveform: 'sawtooth' },
      jingleNotes: [],
    },
    {
      id: 'hero_hurt',
      name: 'Hero Hurt',
      prompt: 'Hero damage zap',
      category: 'hazard',
      sliders: { pitch: 185, slide: -9, duration: 0.22, crunch: 0.35, echo: 0.05, waveform: 'sawtooth' },
      jingleNotes: [],
    },
    {
      id: 'pot_shatter',
      name: 'Pot Shatter',
      prompt: 'Clay pot shatter',
      category: 'puzzle',
      sliders: { pitch: 290, slide: -12, duration: 0.18, crunch: 0.55, echo: 0.08, waveform: 'noise' },
      jingleNotes: [],
    },
    {
      id: 'bush_cut',
      name: 'Bush Slice',
      prompt: 'Bush slash',
      category: 'combat',
      sliders: { pitch: 440, slide: -8, duration: 0.1, crunch: 0.3, echo: 0.02, waveform: 'noise' },
      jingleNotes: [],
    },
  ];
  for (const s of sfxSeeds) {
    studioDb.saveSfx({ ...s, zzfx: compileSlidersToZzfx(s.sliders), updatedAt: now });
  }

  // Starting meadow room + basic 2-room dungeon skeleton
  const meadowGround = createGrid<GroundTerrainId>('grass');
  paintRect(meadowGround, 7, 3, 12, 11, 'dirt_path');
  const meadowWalls = createGrid<WallTileId>('none');
  paintBorderWalls(meadowWalls, 'tree_wall');
  meadowWalls[0][9] = 'door_north';
  meadowWalls[0][10] = 'door_north';
  const meadowCanopy = createGrid<CanopyTileId>('none');

  studioDb.saveRoom({
    id: 'room_meadow_0_0',
    name: 'Starting Meadow',
    biome: 'overworld',
    gridX: 0,
    gridY: 0,
    dungeonId: null,
    musicTrackId: 'track_blank_overworld',
    ground: meadowGround,
    walls: meadowWalls,
    canopy: meadowCanopy,
    connections: { north: 'dungeon_first_1' },
    portals: [
      {
        id: 'p_start_n1',
        tx: 9,
        ty: 0,
        direction: 'north',
        targetRoomId: 'dungeon_first_1',
        targetTx: 9,
        targetTy: 12,
      },
      {
        id: 'p_start_n2',
        tx: 10,
        ty: 0,
        direction: 'north',
        targetRoomId: 'dungeon_first_1',
        targetTy: 12,
        targetTx: 10,
      },
    ],
    entities: [
      {
        id: 'ent_blank_sign',
        kind: 'sign',
        spriteId: 'prop_sign',
        tx: 11,
        ty: 7,
        dialogLines: [`Welcome to ${title}! Paint tiles, create monsters, and build your dungeon!`],
      },
      { id: 'ent_blank_pot', kind: 'pot', spriteId: 'prop_pot', tx: 6, ty: 6, dropTable: ['heart'] },
      { id: 'ent_blank_bush', kind: 'bush', spriteId: 'prop_bush', tx: 13, ty: 8, dropTable: ['rupee'] },
    ],
    triggers: [],
    updatedAt: now,
  });

  const d1Ground = createGrid<GroundTerrainId>('stone_floor');
  const d1Walls = createGrid<WallTileId>('none');
  paintBorderWalls(d1Walls, 'stone_wall');
  d1Walls[14][9] = 'door_south';
  d1Walls[14][10] = 'door_south';
  d1Walls[0][9] = 'door_north';
  d1Walls[0][10] = 'door_north';
  studioDb.saveRoom({
    id: 'dungeon_first_1',
    name: 'First Temple Entry',
    biome: 'dungeon',
    gridX: 0,
    gridY: -1,
    dungeonId: 'dungeon_first',
    musicTrackId: 'track_blank_overworld',
    ground: d1Ground,
    walls: d1Walls,
    canopy: createGrid<CanopyTileId>('none'),
    connections: { south: 'room_meadow_0_0', north: 'dungeon_first_2' },
    portals: [
      { id: 'p_df1_s1', tx: 9, ty: 14, direction: 'south', targetRoomId: 'room_meadow_0_0', targetTx: 9, targetTy: 2 },
      { id: 'p_df1_s2', tx: 10, ty: 14, direction: 'south', targetRoomId: 'room_meadow_0_0', targetTx: 10, targetTy: 2 },
      { id: 'p_df1_n1', tx: 9, ty: 0, direction: 'north', targetRoomId: 'dungeon_first_2', targetTx: 9, targetTy: 12 },
      { id: 'p_df1_n2', tx: 10, ty: 0, direction: 'north', targetRoomId: 'dungeon_first_2', targetTx: 10, targetTy: 12 },
    ],
    entities: [],
    triggers: [],
    updatedAt: now,
  });

  const d2Ground = createGrid<GroundTerrainId>('deep_stone');
  const d2Walls = createGrid<WallTileId>('none');
  paintBorderWalls(d2Walls, 'stone_wall');
  d2Walls[14][9] = 'door_south';
  d2Walls[14][10] = 'door_south';
  studioDb.saveRoom({
    id: 'dungeon_first_2',
    name: 'Treasure Alcove',
    biome: 'dungeon',
    gridX: 0,
    gridY: -2,
    dungeonId: 'dungeon_first',
    musicTrackId: 'track_blank_overworld',
    ground: d2Ground,
    walls: d2Walls,
    canopy: createGrid<CanopyTileId>('none'),
    connections: { south: 'dungeon_first_1' },
    portals: [
      { id: 'p_df2_s1', tx: 9, ty: 14, direction: 'south', targetRoomId: 'dungeon_first_1', targetTx: 9, targetTy: 2 },
      { id: 'p_df2_s2', tx: 10, ty: 14, direction: 'south', targetRoomId: 'dungeon_first_1', targetTx: 10, targetTy: 2 },
    ],
    entities: [
      {
        id: 'ent_df2_chest',
        kind: 'chest',
        spriteId: 'prop_chest',
        tx: 9,
        ty: 6,
        name: 'Boomerang Chest',
        contentsItemId: 'boomerang',
      },
    ],
    triggers: [],
    updatedAt: now,
  });

  studioDb.saveDungeon({
    id: 'dungeon_first',
    name: 'First Temple',
    theme: 'Starter Dungeon',
    signatureItemId: 'boomerang',
    entranceRoomId: 'dungeon_first_1',
    bossRoomId: 'dungeon_first_2',
    nodes: [
      {
        id: 'n_df1',
        roomId: 'dungeon_first_1',
        name: 'First Temple Entry',
        gridX: 0,
        gridY: 1,
        role: 'entrance',
        rewardType: 'none',
      },
      {
        id: 'n_df2',
        roomId: 'dungeon_first_2',
        name: 'Treasure Alcove',
        gridX: 0,
        gridY: 0,
        role: 'boss',
        rewardType: 'signature_item',
        rewardItemId: 'boomerang',
      },
    ],
    edges: [
      {
        id: 'e_df1_df2',
        fromRoomId: 'dungeon_first_1',
        toRoomId: 'dungeon_first_2',
        direction: 'north',
        lockType: 'open',
        bidirectional: true,
      },
    ],
    updatedAt: now,
  });

  studioDb.addChat({
    id: 'msg_blank_welcome',
    role: 'assistant',
    model: 'gemini-4-hydrogen',
    content: `Created fresh cartridge "${title}"! Start painting in Starting Meadow, generate custom monsters in Sprite Designer, or ask me to design your first dungeon.`,
    proposals: [],
    createdAt: now,
  });

  await ensureMilestone2Assets();
}

export async function ensureMilestone2Assets(): Promise<void> {
  const bible = studioDb.getWorldBible();
  if (!bible) return;

  let changed = false;
  const sprites = studioDb.listSprites();

  const propVariants: Record<string, 'open' | 'broken'> = {
    prop_chest: 'open',
    prop_pot: 'broken',
    prop_bush: 'broken',
  };

  for (const sprite of sprites) {
    const vKind = propVariants[sprite.id];
    if (vKind && sprite.frameCount === 1 && sprite.model === 'starter-pixel-seed') {
      try {
        const stitched = await appendVariantFrameToSprite({
          sprite,
          variantKind: vKind,
          label: vKind,
          palette: bible.palette,
        });
        const nextBase: SpriteAssetRecord = {
          ...sprite,
          frameCount: stitched.frameCount,
          frames: stitched.frames,
          quantize: { ...sprite.quantize, frameCount: stitched.frameCount },
          rawCachePath: stitched.rawCachePath,
          previewPath: stitched.previewPath,
        };
        const inferred = inferDefaultClips(nextBase);
        studioDb.saveSprite({
          ...nextBase,
          clips: inferred.clips,
          handAnchors: sprite.handAnchors || inferred.handAnchors,
        });
        changed = true;
        continue;
      } catch {
        // Ignore if preview PNG missing
      }
    }

    if (
      sprite.id === 'hero_tunic' &&
      sprite.frameCount === 3 &&
      sprite.model === 'starter-pixel-seed'
    ) {
      try {
        const stitched = await appendVariantFrameToSprite({
          sprite,
          variantKind: 'walk',
          label: 'walk',
          palette: bible.palette,
        });
        const nextBase: SpriteAssetRecord = {
          ...sprite,
          frameCount: stitched.frameCount,
          frames: stitched.frames,
          quantize: { ...sprite.quantize, frameCount: stitched.frameCount },
          rawCachePath: stitched.rawCachePath,
          previewPath: stitched.previewPath,
        };
        const inferred = inferDefaultClips(nextBase);
        studioDb.saveSprite({
          ...nextBase,
          clips: inferred.clips,
          handAnchors: sprite.handAnchors || inferred.handAnchors,
        });
        changed = true;
        continue;
      } catch {
        // Ignore if preview PNG missing
      }
    }

    if (!sprite.clips || (sprite.category === 'hero' && !sprite.handAnchors)) {
      const inferred = inferDefaultClips(sprite);
      studioDb.saveSprite({
        ...sprite,
        clips: sprite.clips || inferred.clips,
        handAnchors: sprite.handAnchors || inferred.handAnchors,
      });
      changed = true;
    }
  }

  if (studioDb.listTilesets().length === 0) {
    const starterTilesets = [
      {
        id: 'tileset_emerald_overworld',
        name: 'Emerald Forest Overworld',
        biomePreset: 'overworld' as const,
        prompt:
          'Sunlit green meadow grass, warm dirt cobblestone paths, shimmering river water, carved stone blocks, and leafy canopies',
      },
      {
        id: 'tileset_mosslight_sanctum',
        name: 'Mosslight Sanctum Ruins',
        biomePreset: 'dungeon' as const,
        prompt:
          'Ancient mossy dungeon stone floors, chiseled brick walls, glowing sanctuary water pools, and timber bridges',
      },
    ];
    for (const spec of starterTilesets) {
      const packed = await generateTilesetAtlas({
        id: spec.id,
        name: spec.name,
        prompt: spec.prompt,
        biomePreset: spec.biomePreset,
        snapToPalette: false,
        worldBible: bible,
      });
      const rec: TilesetAssetRecord = {
        id: spec.id,
        name: spec.name,
        prompt: spec.prompt,
        biomePreset: spec.biomePreset,
        model: packed.modelUsed,
        rawCachePath: packed.rawCachePath,
        previewPath: packed.previewPath,
        exportedPath: null,
        tileSize: 16,
        atlasWidth: TILESET_ATLAS_WIDTH,
        atlasHeight: TILESET_ATLAS_HEIGHT,
        animatedWaterFrames: 3,
        snapToPalette: false,
        state: 'approved',
        updatedAt: new Date().toISOString(),
      };
      studioDb.saveTileset(rec);
      changed = true;
    }
  }

  const publicManifestMissing = !fs.existsSync(path.join(PUBLIC_GAME_DATA_DIR, 'manifest.json'));
  const projectManifestMissing = !fs.existsSync(
    path.join(getActivePaths().projectGameDataDir, 'manifest.json'),
  );
  if (changed || publicManifestMissing || projectManifestMissing) {
    exportGameData();
  }
}
