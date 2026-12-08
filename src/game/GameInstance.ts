import type { GameRuntimeManifest } from '@shared/types/manifest';
import { CANVAS_HEIGHT, CANVAS_WIDTH, TILE_SIZE, type RoomData, type RoomPortal } from '@shared/types/maps';
import type { SavedAdventureSnapshot } from '@shared/types/save';
import type { SpriteAssetRecord } from '@shared/types/sprites';
import { MusicDirector } from './audio/musicDirector';
import { ZzfxPlayer } from './audio/zzfxPlayer';
import { EcsWorld, type ActiveEntity, type Direction } from './core/ecs';
import { GameInput } from './core/input';
import { FixedLoop } from './core/loop';
import { DialogOverlay } from './quests/dialogOverlay';
import {
  buildSaveStorageKey,
  clearAdventureSave,
  loadAdventureSave,
  writeAdventureSave,
} from './quests/saveManager';
import { evaluateTriggers } from './quests/triggerRunner';
import { createInitialWorldState, type WorldState } from './quests/worldState';
import { updateCombatSystem } from './systems/combatSystem';
import { updateEnemyAiSystem } from './systems/enemyAiSystem';
import { tryPushBlock, tryUnlockDoor, updateInteractionSystem } from './systems/interactionSystem';
import { updateMovementSystem } from './systems/movementSystem';
import { renderGameFrame, type LoadedSpriteTexture } from './systems/renderSystem';
import type { LoadedTilesetTexture } from './systems/tileRenderer';

export function normalizeRuntimeAssetUrl(url: string): string {
  return url.startsWith('/game-data/') ? `.${url}` : url;
}

export interface GameInstanceOptions {
  manifest: GameRuntimeManifest;
  initialRoomId?: string;
  spawnTile?: { x: number; y: number };
  useDraftPreviews?: boolean;
  enablePersistence?: boolean;
  onStateChange?: (summary: {
    roomId: string;
    roomName: string;
    hp: number;
    maxHp: number;
    rupees: number;
    smallKeys: number;
    bigKeys: number;
    flags: string[];
    items: string[];
    savedAt?: string | null;
  }) => void;
}

export class GameInstance {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private manifest: GameRuntimeManifest;
  private state: WorldState;
  private ecs = new EcsWorld();
  private input = new GameInput();
  private dialog = new DialogOverlay();
  private sfx = new ZzfxPlayer();
  private music = new MusicDirector();
  private textures = new Map<string, LoadedSpriteTexture>();
  private tilesets = new Map<string, LoadedTilesetTexture>();
  private loop: FixedLoop;
  private currentRoom!: RoomData;
  private animTick = 0;
  private transitionCooldown = 0;
  private enablePersistence: boolean;
  private saveStorageKey: string;
  private lastSavedAt: string | null = null;
  private onStateChange?: GameInstanceOptions['onStateChange'];

  constructor(canvas: HTMLCanvasElement, options: GameInstanceOptions) {
    this.canvas = canvas;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not obtain 2D context');
    this.ctx = ctx;

    this.manifest = options.manifest;
    this.onStateChange = options.onStateChange;
    this.enablePersistence = Boolean(options.enablePersistence);
    this.saveStorageKey = buildSaveStorageKey(this.manifest.worldBible);
    this.state = createInitialWorldState(this.manifest.worldBible);
    this.sfx.setBank(this.manifest.sfx || {});
    this.music.setTracks(this.manifest.music || []);

    this.preloadSprites(Boolean(options.useDraftPreviews));
    this.preloadTilesets(Boolean(options.useDraftPreviews));

    let startRoomId = options.initialRoomId || this.manifest.worldBible.startRoomId;
    let startTile = options.spawnTile || this.manifest.worldBible.startTile || { x: 9, y: 10 };

    if (this.enablePersistence && !options.initialRoomId) {
      const saved = loadAdventureSave(this.saveStorageKey);
      if (saved && this.manifest.rooms[saved.roomId]) {
        this.restoreSnapshot(saved);
        startRoomId = saved.roomId;
        startTile = saved.heroTile;
        this.lastSavedAt = saved.savedAt;
      }
    }

    this.loadRoom(startRoomId, startTile.x, startTile.y);

    this.loop = new FixedLoop(
      () => this.tick(),
      () => this.render(),
    );
  }

  static async fromManifestUrl(
    manifestUrl: string,
    canvas: HTMLCanvasElement,
    options?: Partial<GameInstanceOptions>,
  ): Promise<GameInstance> {
    const resolved = normalizeRuntimeAssetUrl(manifestUrl);
    const resp = await fetch(`${resolved}?t=${Date.now()}`);
    if (!resp.ok) throw new Error(`Failed to fetch manifest from ${manifestUrl}`);
    const manifest = (await resp.json()) as GameRuntimeManifest;
    return new GameInstance(canvas, { manifest, ...options });
  }

  public getWorldTitle(): string {
    return this.manifest.worldBible.title;
  }

  private preloadSprites(useDraftPreviews: boolean): void {
    for (const [id, sprite] of Object.entries(this.manifest.sprites)) {
      const img = new Image();
      const rawSrc = useDraftPreviews
        ? sprite.previewPath
        : sprite.exportedPath || sprite.previewPath;
      img.src = normalizeRuntimeAssetUrl(rawSrc);
      this.textures.set(id, { record: sprite, image: img });
    }
  }

  private preloadTilesets(useDraftPreviews: boolean): void {
    for (const [id, tileset] of Object.entries(this.manifest.tilesets || {})) {
      const img = new Image();
      const rawSrc = useDraftPreviews
        ? tileset.previewPath
        : tileset.exportedPath || tileset.previewPath;
      img.src = normalizeRuntimeAssetUrl(rawSrc);
      this.tilesets.set(id, { record: tileset, image: img });
    }
  }

  private restoreSnapshot(saved: SavedAdventureSnapshot): void {
    this.state.hp = Math.max(1, Math.min(saved.maxHp || 6, saved.hp || 6));
    this.state.maxHp = saved.maxHp || 6;
    this.state.rupees = saved.rupees || 0;
    this.state.smallKeys = saved.smallKeys || 0;
    this.state.bigKeys = saved.bigKeys || 0;
    this.state.inventory = new Set(saved.inventory || []);
    this.state.flags = { ...this.state.flags, ...(saved.flags || {}) };
    this.state.openedChests = new Set(saved.openedChests || []);
    this.state.unlockedDoors = new Set(saved.unlockedDoors || []);
    this.state.clearedRooms = new Set(saved.clearedRooms || []);
  }

  public saveCheckpoint(): SavedAdventureSnapshot {
    const heroTx = this.ecs.hero
      ? Math.max(1, Math.min(18, Math.round(this.ecs.hero.x / TILE_SIZE)))
      : this.manifest.worldBible.startTile?.x ?? 9;
    const heroTy = this.ecs.hero
      ? Math.max(1, Math.min(13, Math.round((this.ecs.hero.y + 8) / TILE_SIZE)))
      : this.manifest.worldBible.startTile?.y ?? 10;

    const now = new Date().toISOString();
    const snapshot: SavedAdventureSnapshot = {
      version: 1,
      worldId: this.manifest.worldBible.projectId || this.manifest.worldBible.id,
      worldTitle: this.manifest.worldBible.title,
      roomId: this.currentRoom.id,
      roomName: this.currentRoom.name,
      heroTile: { x: heroTx, y: heroTy },
      hp: this.state.hp,
      maxHp: this.state.maxHp,
      rupees: this.state.rupees,
      smallKeys: this.state.smallKeys,
      bigKeys: this.state.bigKeys,
      inventory: Array.from(this.state.inventory),
      flags: { ...this.state.flags },
      openedChests: Array.from(this.state.openedChests),
      unlockedDoors: Array.from(this.state.unlockedDoors),
      clearedRooms: Array.from(this.state.clearedRooms),
      savedAt: now,
    };
    if (this.enablePersistence) {
      writeAdventureSave(this.saveStorageKey, snapshot);
      this.lastSavedAt = now;
      this.notifyState(true);
    }
    return snapshot;
  }

  public start(): void {
    this.input.attach();
    this.loop.start();
  }

  public destroy(): void {
    this.loop.stop();
    this.input.detach();
    this.music.dispose();
  }

  public setMuted(muted: boolean): void {
    this.sfx.muted = muted;
    this.music.setMuted(muted);
  }

  public resetAdventure(): void {
    clearAdventureSave(this.saveStorageKey);
    this.lastSavedAt = null;
    this.state = createInitialWorldState(this.manifest.worldBible);
    const startTile = this.manifest.worldBible.startTile || { x: 9, y: 10 };
    this.loadRoom(this.manifest.worldBible.startRoomId, startTile.x, startTile.y, false);
    this.notifyState(true);
  }

  private loadRoom(
    roomId: string,
    spawnTx: number,
    spawnTy: number,
    persistCheckpoint = true,
  ): void {
    const room =
      this.manifest.rooms[roomId] || Object.values(this.manifest.rooms)[0];
    if (!room) return;

    this.currentRoom = room;
    this.state.shuttersOpen = false;
    this.ecs = new EcsWorld();
    this.ecs.roomBannerText = room.name;
    this.ecs.roomBannerTimer = 110;

    // Spawn Hero
    const heroSprite: SpriteAssetRecord | undefined =
      this.manifest.sprites['hero_tunic'] ||
      Object.values(this.manifest.sprites).find(s => s.category === 'hero');

    this.ecs.hero = {
      id: 'hero',
      kind: 'hero',
      spriteId: heroSprite?.id || 'hero_tunic',
      x: spawnTx * TILE_SIZE,
      y: spawnTy * TILE_SIZE - 8,
      vx: 0,
      vy: 0,
      dir: 'south',
      hp: this.state.hp,
      maxHp: this.state.maxHp,
      damage: 1,
      behavior: 'hero',
      aiTimer: 0,
      hitFlashTimer: 0,
      invulnTimer: 0,
      stunTimer: 0,
      animTimer: 0,
    };

    // Spawn Room Entities
    for (const placed of room.entities) {
      const sprite = this.manifest.sprites[placed.spriteId];
      const isEnemy = placed.kind === 'enemy' || placed.kind === 'boss';
      if (isEnemy && this.state.clearedRooms.has(room.id)) {
        if (placed.kind === 'boss') continue;
      }

      const ent: ActiveEntity = {
        id: placed.id,
        kind: placed.kind,
        spriteId: placed.spriteId,
        x: placed.tx * TILE_SIZE,
        y: placed.ty * TILE_SIZE - (sprite && sprite.frameHeight > 16 ? sprite.frameHeight - 16 : 0),
        vx: 0,
        vy: 0,
        dir: 'south',
        hp: sprite?.hp ?? (placed.kind === 'boss' ? 10 : 2),
        maxHp: sprite?.hp ?? (placed.kind === 'boss' ? 10 : 2),
        damage: sprite?.damage ?? 1,
        behavior: sprite?.entityBehavior ?? (placed.kind === 'boss' ? 'boss_golem' : 'enemy_wander'),
        aiTimer: Math.floor(Math.random() * 40),
        hitFlashTimer: 0,
        invulnTimer: 0,
        stunTimer: 0,
        animTimer: 0,
        opened: this.state.openedChests.has(`${room.id}:${placed.id}`),
        name: placed.name,
        npcId: placed.npcId,
        dialogLines: placed.dialogLines,
        contentsItemId: placed.contentsItemId,
        pickupKind: placed.pickupKind,
        dropTable: placed.dropTable,
        lockType: placed.lockType,
        direction: placed.direction as Direction | undefined,
      };
      this.ecs.entities.push(ent);
    }

    const hasEnemies = this.ecs.entities.some(e => e.kind === 'enemy' || e.kind === 'boss');
    this.ecs.roomClearDispatched = !hasEnemies;

    if (room.musicTrackId) {
      this.music.playTrack(room.musicTrackId);
    }

    this.runRoomTriggers('enter_room');
    if (persistCheckpoint && this.enablePersistence) {
      this.saveCheckpoint();
    } else {
      this.notifyState();
    }
  }

  private runRoomTriggers(
    event: Parameters<typeof evaluateTriggers>[1],
    targetId?: string,
  ): boolean {
    const matched = evaluateTriggers(
      this.currentRoom.triggers || [],
      event,
      targetId,
      this.state,
      {
        onOpenShutters: () => {
          this.state.shuttersOpen = true;
        },
        onPlaySfx: sfxId => this.sfx.playPatch(sfxId),
        onShowDialog: lines => this.dialog.open(lines),
        onGiveItem: () => {
          if (this.enablePersistence) this.saveCheckpoint();
          this.notifyState();
        },
        onSpawnPickup: (kind, tx, ty) => this.spawnPickup(kind, tx, ty),
      },
    );
    if (matched && this.enablePersistence) {
      this.saveCheckpoint();
    }
    this.notifyState();
    return matched;
  }

  private spawnPickup(
    kind: 'heart' | 'rupee' | 'small_key' | 'big_key',
    tx: number,
    ty: number,
  ): void {
    const spriteMap: Record<typeof kind, string> = {
      heart: 'item_heart',
      rupee: 'item_rupee',
      small_key: 'item_small_key',
      big_key: 'item_big_key',
    };
    this.ecs.entities.push({
      id: `drop_${kind}_${Date.now()}_${Math.random()}`,
      kind: 'pickup',
      spriteId: spriteMap[kind],
      pickupKind: kind,
      x: Math.max(16, Math.min(CANVAS_WIDTH - 32, tx * TILE_SIZE)),
      y: Math.max(24, Math.min(CANVAS_HEIGHT - 32, ty * TILE_SIZE)),
      vx: 0,
      vy: 0,
      dir: 'south',
      hp: 1,
      maxHp: 1,
      damage: 0,
      behavior: 'pickup',
      aiTimer: 0,
      hitFlashTimer: 0,
      invulnTimer: 0,
      stunTimer: 0,
      animTimer: 0,
    });
  }

  private tick(): void {
    this.animTick++;
    if (this.transitionCooldown > 0) this.transitionCooldown--;

    const input = this.input.poll();

    if (this.dialog.isOpen) {
      this.dialog.update();
      if (input.interactJustPressed || input.swordJustPressed) {
        this.dialog.advance();
      }
      return;
    }

    const interactionCb = {
      onShowDialog: (lines: string[]) => this.dialog.open(lines),
      onPlaySfx: (id: string) => this.sfx.playPatch(id),
      onNpcInteracted: (npcId: string, fallbackLines: string[]) => {
        const triggered = this.runRoomTriggers('interact_npc', npcId);
        if (!triggered) {
          this.dialog.open(fallbackLines);
        }
      },
      onFloorSwitchPressed: () => {
        this.runRoomTriggers('floor_switch_pressed');
      },
      onChestOpened: (chestId: string) => {
        this.runRoomTriggers('chest_opened', chestId);
        if (this.enablePersistence) this.saveCheckpoint();
        this.notifyState();
      },
    };

    updateMovementSystem(
      this.ecs,
      this.currentRoom,
      this.state,
      input,
      (portal: RoomPortal) => {
        if (this.transitionCooldown > 0) return;
        this.transitionCooldown = 16;
        this.loadRoom(portal.targetRoomId, portal.targetTx, portal.targetTy);
      },
      door => {
        if (this.transitionCooldown > 0) return;
        this.transitionCooldown = 18;
        if (tryUnlockDoor(door, this.currentRoom, this.state, interactionCb) && this.enablePersistence) {
          this.saveCheckpoint();
        }
        this.notifyState();
      },
      (block, dir) => {
        if (this.animTick % 12 === 0) {
          tryPushBlock(block, dir, this.currentRoom, this.ecs, this.state, interactionCb);
        }
      },
    );

    updateInteractionSystem(this.ecs, this.currentRoom, this.state, input, interactionCb);

    updateCombatSystem(this.ecs, this.currentRoom, this.state, input, {
      onPlaySfx: id => this.sfx.playPatch(id),
      onSpawnPickup: (kind, tx, ty) => this.spawnPickup(kind, tx, ty),
      onAllEnemiesDefeated: () => {
        this.state.clearedRooms.add(this.currentRoom.id);
        this.runRoomTriggers('all_enemies_defeated');
      },
      onFloorSwitchTriggered: () => {
        this.runRoomTriggers('floor_switch_pressed');
      },
      onHeroDefeated: () => {
        this.state.hp = this.state.maxHp;
        this.dialog.open(['You fell in battle! Recovering at starting sanctuary...']);
        const st = this.manifest.worldBible.startTile || { x: 9, y: 10 };
        this.loadRoom(this.manifest.worldBible.startRoomId, st.x, st.y);
      },
    });

    updateEnemyAiSystem(this.ecs, this.currentRoom, this.state);
    this.notifyState();
  }

  private render(): void {
    renderGameFrame(
      this.ctx,
      this.currentRoom,
      this.ecs,
      this.state,
      this.textures,
      this.dialog,
      this.animTick,
      this.tilesets,
    );
  }

  private lastStateSig = '';
  private notifyState(force = false): void {
    if (!this.onStateChange || !this.currentRoom) return;
    const flags = Object.entries(this.state.flags)
      .filter(([, v]) => v)
      .map(([k]) => k);
    const items = Array.from(this.state.inventory);
    const sig = `${this.currentRoom.id}|${this.state.hp}|${this.state.rupees}|${this.state.smallKeys}|${this.state.bigKeys}|${flags.join(',')}|${items.join(',')}|${this.lastSavedAt || ''}`;
    if (!force && sig === this.lastStateSig) return;
    this.lastStateSig = sig;
    this.onStateChange({
      roomId: this.currentRoom.id,
      roomName: this.currentRoom.name,
      hp: this.state.hp,
      maxHp: this.state.maxHp,
      rupees: this.state.rupees,
      smallKeys: this.state.smallKeys,
      bigKeys: this.state.bigKeys,
      flags,
      items,
      savedAt: this.lastSavedAt,
    });
  }
}
