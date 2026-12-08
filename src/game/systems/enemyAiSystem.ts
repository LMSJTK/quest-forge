import type { RoomData } from '@shared/types/maps';
import type { Direction, EcsWorld } from '../core/ecs';
import type { WorldState } from '../quests/worldState';
import { isBoxBlocked } from './movementSystem';

const DIRS: Direction[] = ['south', 'north', 'east', 'west'];

export function updateEnemyAiSystem(
  ecs: EcsWorld,
  room: RoomData,
  state: WorldState,
): void {
  const hero = ecs.hero;
  if (!hero) return;

  for (const ent of ecs.entities) {
    if (ent.kind !== 'enemy' && ent.kind !== 'boss') continue;

    if (ent.hitFlashTimer > 0) ent.hitFlashTimer--;
    if (ent.attackAnimTimer && ent.attackAnimTimer > 0) ent.attackAnimTimer--;
    if (ent.stunTimer > 0) {
      ent.stunTimer--;
      continue;
    }

    const sizeW = ent.kind === 'boss' ? 24 : 12;
    const sizeH = ent.kind === 'boss' ? 22 : 12;
    const ox = ent.kind === 'boss' ? 4 : 2;
    const oy = ent.kind === 'boss' ? 6 : 2;

    // Apply knockback first
    if (Math.abs(ent.vx) > 0.15 || Math.abs(ent.vy) > 0.15) {
      if (!isBoxBlocked(ent.x + ent.vx + ox, ent.y + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
        ent.x += ent.vx;
      }
      if (!isBoxBlocked(ent.x + ox, ent.y + ent.vy + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
        ent.y += ent.vy;
      }
      ent.vx *= 0.78;
      ent.vy *= 0.78;
      continue;
    }

    ent.aiTimer++;
    ent.animTimer++;

    if (ent.behavior === 'boss_golem') {
      // Multi-phase Boss: patrols horizontally/vertically toward hero and fires triple rock fan
      const dx = hero.x - ent.x;
      const dy = hero.y - ent.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const speed = 0.55;
      const mx = (dx / dist) * speed;
      const my = (dy / dist) * speed;
      if (!isBoxBlocked(ent.x + mx + ox, ent.y + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
        ent.x += mx;
      }
      if (!isBoxBlocked(ent.x + ox, ent.y + my + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
        ent.y += my;
      }

      if (ent.aiTimer % 95 === 0) {
        ent.attackAnimTimer = 18;
        const baseAng = Math.atan2(dy, dx);
        for (const offset of [-0.3, 0, 0.3]) {
          const ang = baseAng + offset;
          ecs.projectiles.push({
            id: `boss_rock_${Date.now()}_${offset}`,
            kind: 'rock',
            x: ent.x + 14,
            y: ent.y + 18,
            vx: Math.cos(ang) * 1.9,
            vy: Math.sin(ang) * 1.9,
            fromHero: false,
            life: 110,
            damage: 1,
          });
        }
      }
      continue;
    }

    if (ent.behavior === 'enemy_chase') {
      // Stalfos lunges toward hero when close
      const dx = hero.x - ent.x;
      const dy = hero.y - ent.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const spd = dist < 96 ? 0.85 : 0.45;
      const mx = (dx / dist) * spd;
      const my = (dy / dist) * spd;
      if (!isBoxBlocked(ent.x + mx + ox, ent.y + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
        ent.x += mx;
      }
      if (!isBoxBlocked(ent.x + ox, ent.y + my + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
        ent.y += my;
      }
      continue;
    }

    // Wander or Octorok
    if (ent.aiTimer % 60 === 1) {
      ent.dir = DIRS[Math.floor(Math.random() * DIRS.length)];
    }

    if (ent.behavior === 'enemy_octorok' && ent.aiTimer % 110 === 75) {
      ent.attackAnimTimer = 18;
      const vec: Record<Direction, [number, number]> = {
        south: [0, 2],
        north: [0, -2],
        east: [2, 0],
        west: [-2, 0],
      };
      const [rx, ry] = vec[ent.dir];
      ecs.projectiles.push({
        id: `oct_rock_${ent.id}_${ent.aiTimer}`,
        kind: 'rock',
        x: ent.x + 5,
        y: ent.y + 5,
        vx: rx,
        vy: ry,
        fromHero: false,
        life: 95,
        damage: 1,
      });
    }

    const spd = ent.behavior === 'enemy_wander' ? 0.45 : 0.55;
    const step: Record<Direction, [number, number]> = {
      south: [0, spd],
      north: [0, -spd],
      east: [spd, 0],
      west: [-spd, 0],
    };
    const [mx, my] = step[ent.dir];
    if (!isBoxBlocked(ent.x + mx + ox, ent.y + my + oy, sizeW, sizeH, room, ecs, state, ent.id)) {
      ent.x += mx;
      ent.y += my;
    } else {
      ent.dir = DIRS[Math.floor(Math.random() * DIRS.length)];
    }
  }
}
