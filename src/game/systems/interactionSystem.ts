import { TILE_SIZE, type RoomData } from '@shared/types/maps';
import type { ActiveEntity, Direction, EcsWorld } from '../core/ecs';
import type { InputSnapshot } from '../core/input';
import type { WorldState } from '../quests/worldState';
import { isBoxBlocked, rectsOverlap } from './movementSystem';

export interface InteractionCallbacks {
  onShowDialog: (lines: string[]) => void;
  onPlaySfx: (id: string) => void;
  onNpcInteracted: (npcId: string, fallbackLines: string[]) => void;
  onFloorSwitchPressed: () => void;
  onChestOpened: (chestId: string, itemId: string) => void;
}

function getFrontPoint(hero: ActiveEntity): { x: number; y: number } {
  const cx = hero.x + 8;
  const cy = hero.y + 16;
  if (hero.dir === 'north') return { x: cx, y: cy - 14 };
  if (hero.dir === 'south') return { x: cx, y: cy + 12 };
  if (hero.dir === 'west') return { x: cx - 14, y: cy };
  return { x: cx + 14, y: cy };
}

export function tryUnlockDoor(
  door: ActiveEntity,
  room: RoomData,
  state: WorldState,
  cb: InteractionCallbacks,
): boolean {
  const key = `${room.id}:${door.id}`;
  if (state.unlockedDoors.has(key)) return true;

  const lock = door.lockType || 'open';
  if (lock === 'open') {
    state.unlockedDoors.add(key);
    return true;
  }
  if (lock === 'shutter_enemies' || lock === 'shutter_switch') {
    if (state.shuttersOpen) return true;
    cb.onShowDialog([
      lock === 'shutter_enemies'
        ? 'An iron shutter seals the door! Defeat every foe in this room.'
        : 'A stone shutter blocks the path. Find and press a floor switch!',
    ]);
    return false;
  }
  if (lock === 'small_key') {
    if (state.smallKeys > 0) {
      state.smallKeys -= 1;
      state.unlockedDoors.add(key);
      cb.onPlaySfx('secret_chime');
      cb.onShowDialog(['Unlocked the door with a Small Key!']);
      return true;
    }
    cb.onShowDialog(['Locked! You need a Small Key.']);
    return false;
  }
  if (lock === 'big_key') {
    if (state.bigKeys > 0) {
      state.unlockedDoors.add(key);
      cb.onPlaySfx('chest_fanfare');
      cb.onShowDialog(['The Big Key opens the Boss Chamber!']);
      return true;
    }
    cb.onShowDialog(['The Boss Door requires the Sanctum Big Key!']);
    return false;
  }
  if (lock.startsWith('item_')) {
    const reqItem = lock.replace('item_', '');
    if (state.inventory.has(reqItem)) {
      state.unlockedDoors.add(key);
      cb.onPlaySfx('secret_chime');
      cb.onShowDialog([`Used ${reqItem} to open the path!`]);
      return true;
    }
    cb.onShowDialog([`Blocked by an ancient seal! You need the ${reqItem}.`]);
    return false;
  }
  return false;
}

export function tryPushBlock(
  block: ActiveEntity,
  dir: Direction,
  room: RoomData,
  ecs: EcsWorld,
  state: WorldState,
  cb: InteractionCallbacks,
): void {
  const vec: Record<Direction, [number, number]> = {
    north: [0, -TILE_SIZE],
    south: [0, TILE_SIZE],
    west: [-TILE_SIZE, 0],
    east: [TILE_SIZE, 0],
  };
  const [dx, dy] = vec[dir];
  const nx = block.x + dx;
  const ny = block.y + dy;

  if (!isBoxBlocked(nx + 1, ny + 1, 14, 14, room, ecs, state, block.id)) {
    block.x = nx;
    block.y = ny;
    cb.onPlaySfx('shutter_slam');

    // Check overlap with any floor switch
    for (const ent of ecs.entities) {
      if (
        ent.kind === 'floor_switch' &&
        !ent.pressed &&
        rectsOverlap(block.x, block.y, 16, 16, ent.x + 2, ent.y + 2, 12, 12)
      ) {
        ent.pressed = true;
        ecs.switchPressed = true;
        cb.onFloorSwitchPressed();
      }
    }
  }
}

export function updateInteractionSystem(
  ecs: EcsWorld,
  room: RoomData,
  state: WorldState,
  input: InputSnapshot,
  cb: InteractionCallbacks,
): void {
  const hero = ecs.hero;
  if (!hero) return;

  // Step-on floor switch by Hero too
  for (const ent of ecs.entities) {
    if (
      ent.kind === 'floor_switch' &&
      !ent.pressed &&
      rectsOverlap(hero.x + 3, hero.y + 14, 10, 8, ent.x + 3, ent.y + 3, 10, 10)
    ) {
      ent.pressed = true;
      ecs.switchPressed = true;
      cb.onFloorSwitchPressed();
    }
  }

  // Keep carried pot floating above hero's head
  if (ecs.carriedEntity) {
    ecs.carriedEntity.x = hero.x;
    ecs.carriedEntity.y = hero.y - 10;

    if (input.interactJustPressed || input.swordJustPressed) {
      const pot = ecs.carriedEntity;
      ecs.carriedEntity = null;
      const idx = ecs.entities.indexOf(pot);
      if (idx >= 0) ecs.entities.splice(idx, 1);

      const dirVec: Record<Direction, [number, number]> = {
        north: [0, -3.4],
        south: [0, 3.4],
        west: [-3.4, 0],
        east: [3.4, 0],
      };
      const [vx, vy] = dirVec[hero.dir];
      ecs.projectiles.push({
        id: `thrown_${pot.id}`,
        kind: 'thrown_pot',
        x: hero.x,
        y: hero.y + 2,
        vx,
        vy,
        fromHero: true,
        life: 24,
        damage: 2,
        spriteId: pot.spriteId,
      });
      cb.onPlaySfx('sword_slash');
    }
    return;
  }

  if (!input.interactJustPressed) return;

  const front = getFrontPoint(hero);

  for (const ent of ecs.entities) {
    if (ent.kind === 'npc') {
      if (rectsOverlap(front.x - 10, front.y - 10, 20, 20, ent.x, ent.y, 16, 16)) {
        cb.onNpcInteracted(
          ent.npcId || ent.id,
          ent.dialogLines && ent.dialogLines.length > 0 ? ent.dialogLines : [`Hello! I am ${ent.name || 'a villager'}.`],
        );
        return;
      }
    } else if (ent.kind === 'sign') {
      if (rectsOverlap(front.x - 10, front.y - 10, 20, 20, ent.x, ent.y, 16, 16)) {
        cb.onShowDialog(ent.dialogLines || ['The wooden sign is weathered.']);
        return;
      }
    } else if (ent.kind === 'chest') {
      if (rectsOverlap(front.x - 10, front.y - 10, 20, 20, ent.x, ent.y, 16, 16)) {
        const chestKey = `${room.id}:${ent.id}`;
        if (state.openedChests.has(chestKey) || ent.opened) {
          cb.onShowDialog(['This chest is empty.']);
          return;
        }
        ent.opened = true;
        state.openedChests.add(chestKey);
        const item = ent.contentsItemId || 'rupee';
        if (item === 'small_key') state.smallKeys += 1;
        else if (item === 'big_key') state.bigKeys += 1;
        else if (item === 'rupee') state.rupees += 20;
        else state.inventory.add(item);

        cb.onPlaySfx('chest_fanfare');
        cb.onShowDialog([`You opened the chest and found: ${item.replace(/_/g, ' ').toUpperCase()}!`]);
        cb.onChestOpened(ent.id, item);
        return;
      }
    } else if (ent.kind === 'pot' && !ent.carried) {
      if (rectsOverlap(front.x - 10, front.y - 10, 20, 20, ent.x, ent.y, 16, 16)) {
        ent.carried = true;
        ecs.carriedEntity = ent;
        cb.onPlaySfx('bush_cut');
        return;
      }
    } else if (ent.kind === 'door_lock') {
      const spanW = ent.direction === 'north' || ent.direction === 'south' ? TILE_SIZE * 2 : TILE_SIZE;
      const spanH = ent.direction === 'east' || ent.direction === 'west' ? TILE_SIZE * 2 : TILE_SIZE;
      if (rectsOverlap(front.x - 12, front.y - 12, 24, 24, ent.x, ent.y, spanW, spanH)) {
        tryUnlockDoor(ent, room, state, cb);
        return;
      }
    }
  }
}
