import {
  ROOM_COLS,
  ROOM_ROWS,
  TILE_SIZE,
  type RoomData,
  type RoomPortal,
} from '@shared/types/maps';
import type { ActiveEntity, Direction, EcsWorld } from '../core/ecs';
import type { InputSnapshot } from '../core/input';
import type { WorldState } from '../quests/worldState';

const HERO_SPEED = 1.45;
const HERO_FOOT = { ox: 3, oy: 14, w: 10, h: 8 };

const SOLID_WALLS = new Set([
  'stone_wall',
  'tree_wall',
  'cliff_wall',
  'pit',
  'water_blocker',
  'ledge_south',
  'ledge_east',
  'ledge_west',
]);

export function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function isBoxBlocked(
  x: number,
  y: number,
  w: number,
  h: number,
  room: RoomData,
  ecs: EcsWorld,
  state: WorldState,
  ignoreEntityId?: string,
): boolean {
  const minTx = Math.floor(x / TILE_SIZE);
  const maxTx = Math.floor((x + w - 0.01) / TILE_SIZE);
  const minTy = Math.floor(y / TILE_SIZE);
  const maxTy = Math.floor((y + h - 0.01) / TILE_SIZE);

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (tx < 0 || ty < 0 || tx >= ROOM_COLS || ty >= ROOM_ROWS) return true;
      const wall = room.walls[ty]?.[tx] ?? 'none';
      if (SOLID_WALLS.has(wall)) return true;
    }
  }

  for (const ent of ecs.entities) {
    if (ent.id === ignoreEntityId || ent.carried) continue;
    if (ent.brokenTimer && ent.brokenTimer > 0) continue;
    if (ent.kind === 'pickup' || ent.kind === 'floor_switch') continue;
    if (ent.kind === 'door_lock') {
      const isShutter = ent.lockType === 'shutter_enemies' || ent.lockType === 'shutter_switch';
      const unlocked =
        (isShutter && state.shuttersOpen) ||
        state.unlockedDoors.has(`${room.id}:${ent.id}`);
      if (unlocked) continue;
      const spanW = ent.direction === 'north' || ent.direction === 'south' ? TILE_SIZE * 2 : TILE_SIZE;
      const spanH = ent.direction === 'east' || ent.direction === 'west' ? TILE_SIZE * 2 : TILE_SIZE;
      if (rectsOverlap(x, y, w, h, ent.x, ent.y, spanW, spanH)) return true;
      continue;
    }
    if (
      ent.kind === 'pot' ||
      ent.kind === 'bush' ||
      ent.kind === 'chest' ||
      ent.kind === 'push_block' ||
      ent.kind === 'sign' ||
      ent.kind === 'npc'
    ) {
      if (rectsOverlap(x, y, w, h, ent.x + 2, ent.y + 4, 12, 11)) return true;
    }
  }

  return false;
}

function tryStartLedgeHop(
  hero: ActiveEntity,
  dx: number,
  dy: number,
  room: RoomData,
): boolean {
  if (hero.hopLockFrames && hero.hopLockFrames > 0) return false;
  const cx = Math.floor((hero.x + HERO_FOOT.ox + HERO_FOOT.w / 2) / TILE_SIZE);
  const cy = Math.floor((hero.y + HERO_FOOT.oy + HERO_FOOT.h / 2) / TILE_SIZE);

  if (dy > 0) {
    const wallBelow = room.walls[cy + 1]?.[cx];
    if (wallBelow === 'ledge_south') {
      hero.hopLockFrames = 18;
      hero.vx = 0;
      hero.vy = 1.45;
      hero.hopZ = 0;
      hero.hopVz = 2.1;
      return true;
    }
  }
  if (dx > 0) {
    const wallRight = room.walls[cy]?.[cx + 1];
    if (wallRight === 'ledge_east') {
      hero.hopLockFrames = 18;
      hero.vx = 1.45;
      hero.vy = 0;
      hero.hopZ = 0;
      hero.hopVz = 2.1;
      return true;
    }
  }
  if (dx < 0) {
    const wallLeft = room.walls[cy]?.[cx - 1];
    if (wallLeft === 'ledge_west') {
      hero.hopLockFrames = 18;
      hero.vx = -1.45;
      hero.vy = 0;
      hero.hopZ = 0;
      hero.hopVz = 2.1;
      return true;
    }
  }
  return false;
}

export function updateMovementSystem(
  ecs: EcsWorld,
  room: RoomData,
  state: WorldState,
  input: InputSnapshot,
  onPortalTriggered: (portal: RoomPortal) => void,
  onDoorBump: (door: ActiveEntity) => void,
  onPushBlockTry: (block: ActiveEntity, dir: Direction) => void,
): void {
  const hero = ecs.hero;
  if (!hero) return;

  if (hero.invulnTimer > 0) hero.invulnTimer--;
  if (hero.hitFlashTimer > 0) hero.hitFlashTimer--;

  // Handle active parabolic ledge hop
  if (hero.hopLockFrames && hero.hopLockFrames > 0) {
    hero.hopLockFrames--;
    hero.x += hero.vx;
    hero.y += hero.vy;
    hero.hopZ = Math.max(0, (hero.hopZ ?? 0) + (hero.hopVz ?? 0));
    hero.hopVz = (hero.hopVz ?? 0) - 0.25;
    if (hero.hopLockFrames === 0) {
      hero.hopZ = 0;
      hero.hopVz = 0;
      hero.vx = 0;
      hero.vy = 0;
    }
    return;
  }

  // Apply knockback decay
  if (Math.abs(hero.vx) > 0.1 || Math.abs(hero.vy) > 0.1) {
    const nx = hero.x + hero.vx;
    const ny = hero.y + hero.vy;
    if (!isBoxBlocked(nx + HERO_FOOT.ox, hero.y + HERO_FOOT.oy, HERO_FOOT.w, HERO_FOOT.h, room, ecs, state, hero.id)) {
      hero.x = nx;
    }
    if (!isBoxBlocked(hero.x + HERO_FOOT.ox, ny + HERO_FOOT.oy, HERO_FOOT.w, HERO_FOOT.h, room, ecs, state, hero.id)) {
      hero.y = ny;
    }
    hero.vx *= 0.78;
    hero.vy *= 0.78;
  }

  if (ecs.swordTimer > 0) {
    hero.isMoving = false;
    return;
  }

  let dx = input.dx;
  let dy = input.dy;
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  hero.isMoving = input.dx !== 0 || input.dy !== 0;

  if (hero.isMoving) {
    if (Math.abs(input.dy) >= Math.abs(input.dx)) {
      hero.dir = input.dy < 0 ? 'north' : 'south';
    } else {
      hero.dir = input.dx < 0 ? 'west' : 'east';
    }
    hero.animTimer++;
  }

  const moveX = dx * HERO_SPEED;
  const moveY = dy * HERO_SPEED;

  if (tryStartLedgeHop(hero, moveX, moveY, room)) {
    return;
  }

  // Horizontal move + ALTTP doorway corner-sliding
  if (moveX !== 0) {
    const fx = hero.x + moveX + HERO_FOOT.ox;
    const fy = hero.y + HERO_FOOT.oy;
    if (!isBoxBlocked(fx, fy, HERO_FOOT.w, HERO_FOOT.h, room, ecs, state, hero.id)) {
      hero.x += moveX;
    } else {
      // Check locked door bump or push block
      checkBumpInteractions(fx, fy, HERO_FOOT.w, HERO_FOOT.h, hero.dir, room, ecs, onDoorBump, onPushBlockTry);
      // Corner-slide up/down up to 6px
      if (moveY === 0) {
        for (const nudge of [-1, 1, -2, 2, -4, 4, -6, 6]) {
          if (!isBoxBlocked(fx, fy + nudge, HERO_FOOT.w, HERO_FOOT.h, room, ecs, state, hero.id)) {
            hero.y += Math.sign(nudge) * 0.95;
            break;
          }
        }
      }
    }
  }

  // Vertical move + ALTTP doorway corner-sliding
  if (moveY !== 0) {
    const fx = hero.x + HERO_FOOT.ox;
    const fy = hero.y + moveY + HERO_FOOT.oy;
    if (!isBoxBlocked(fx, fy, HERO_FOOT.w, HERO_FOOT.h, room, ecs, state, hero.id)) {
      hero.y += moveY;
    } else {
      checkBumpInteractions(fx, fy, HERO_FOOT.w, HERO_FOOT.h, hero.dir, room, ecs, onDoorBump, onPushBlockTry);
      if (moveX === 0) {
        for (const nudge of [-1, 1, -2, 2, -4, 4, -6, 6]) {
          if (!isBoxBlocked(fx + nudge, fy, HERO_FOOT.w, HERO_FOOT.h, room, ecs, state, hero.id)) {
            hero.x += Math.sign(nudge) * 0.95;
            break;
          }
        }
      }
    }
  }

  // Check room portal transition
  const footCenterX = hero.x + HERO_FOOT.ox + HERO_FOOT.w / 2;
  const footCenterY = hero.y + HERO_FOOT.oy + HERO_FOOT.h / 2;
  const footTx = Math.floor(footCenterX / TILE_SIZE);
  const footTy = Math.floor(footCenterY / TILE_SIZE);

  for (const portal of room.portals) {
    if (portal.tx === footTx && portal.ty === footTy) {
      onPortalTriggered(portal);
      break;
    }
  }
}

function checkBumpInteractions(
  fx: number,
  fy: number,
  fw: number,
  fh: number,
  dir: Direction,
  room: RoomData,
  ecs: EcsWorld,
  onDoorBump: (door: ActiveEntity) => void,
  onPushBlockTry: (block: ActiveEntity, dir: Direction) => void,
): void {
  for (const ent of ecs.entities) {
    if (ent.kind === 'door_lock') {
      const spanW = ent.direction === 'north' || ent.direction === 'south' ? TILE_SIZE * 2 : TILE_SIZE;
      const spanH = ent.direction === 'east' || ent.direction === 'west' ? TILE_SIZE * 2 : TILE_SIZE;
      if (rectsOverlap(fx, fy, fw, fh, ent.x, ent.y, spanW, spanH)) {
        onDoorBump(ent);
      }
    } else if (ent.kind === 'push_block') {
      if (rectsOverlap(fx, fy, fw, fh, ent.x + 1, ent.y + 3, 14, 12)) {
        onPushBlockTry(ent, dir);
      }
    }
  }
  void room;
}
