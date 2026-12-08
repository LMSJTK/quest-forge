import { TILE_SIZE, type RoomData } from '@shared/types/maps';
import type { ActiveEntity, Direction, EcsWorld } from '../core/ecs';
import type { InputSnapshot } from '../core/input';
import type { WorldState } from '../quests/worldState';
import { isBoxBlocked, rectsOverlap } from './movementSystem';

export interface CombatCallbacks {
  onPlaySfx: (id: string) => void;
  onSpawnPickup: (kind: 'heart' | 'rupee' | 'small_key' | 'big_key', tx: number, ty: number) => void;
  onAllEnemiesDefeated: () => void;
  onFloorSwitchTriggered: () => void;
  onHeroDefeated: () => void;
}

function getSwordArcBox(hero: ActiveEntity, dir: Direction) {
  const cx = hero.x + 8;
  const cy = hero.y + 14;
  if (dir === 'north') return { x: cx - 12, y: cy - 22, w: 24, h: 18 };
  if (dir === 'south') return { x: cx - 12, y: cy + 4, w: 24, h: 18 };
  if (dir === 'west') return { x: cx - 22, y: cy - 12, w: 18, h: 24 };
  return { x: cx + 4, y: cy - 12, w: 18, h: 24 };
}

function spawnDrop(
  dropTable: string[] | undefined,
  x: number,
  y: number,
  cb: CombatCallbacks,
): void {
  if (!dropTable || dropTable.length === 0) return;
  const pick = dropTable[Math.floor(Math.random() * dropTable.length)];
  const tx = Math.round(x / TILE_SIZE);
  const ty = Math.round(y / TILE_SIZE);
  if (pick === 'heart' || pick === 'rupee' || pick === 'small_key' || pick === 'big_key') {
    cb.onSpawnPickup(pick, tx, ty);
  }
}

export function updateCombatSystem(
  ecs: EcsWorld,
  room: RoomData,
  state: WorldState,
  input: InputSnapshot,
  cb: CombatCallbacks,
): void {
  const hero = ecs.hero;
  if (!hero) return;

  const swordDamage = state.inventory.has('tempered_sword') ? 2 : 1;

  // Tick breaking props (broken animation frame display)
  for (let i = ecs.entities.length - 1; i >= 0; i--) {
    const ent = ecs.entities[i];
    if (ent.brokenTimer !== undefined && ent.brokenTimer > 0) {
      ent.brokenTimer--;
      if (ent.brokenTimer <= 0) {
        ecs.entities.splice(i, 1);
      }
    }
  }

  // Trigger Sword Swing
  if (input.swordJustPressed && ecs.swordTimer === 0 && !ecs.carriedEntity) {
    ecs.swordTimer = 14;
    ecs.swordDir = hero.dir;
    ecs.swordHitIds.clear();
    cb.onPlaySfx('sword_slash');
  }

  // Trigger Boomerang Sub-Item
  if (
    input.subJustPressed &&
    state.inventory.has('boomerang') &&
    !ecs.projectiles.some(p => p.kind === 'boomerang')
  ) {
    const dirVec: Record<Direction, [number, number]> = {
      north: [0, -3.2],
      south: [0, 3.2],
      west: [-3.2, 0],
      east: [3.2, 0],
    };
    const [vx, vy] = dirVec[hero.dir];
    ecs.projectiles.push({
      id: `boom_${Date.now()}`,
      kind: 'boomerang',
      x: hero.x + 4,
      y: hero.y + 8,
      vx,
      vy,
      fromHero: true,
      returning: false,
      life: 28,
      damage: 1,
      spriteId: 'item_boomerang',
    });
    cb.onPlaySfx('boomerang_whoosh');
  }

  // Active Sword Hitbox
  if (ecs.swordTimer > 0) {
    ecs.swordTimer--;
    const box = getSwordArcBox(hero, ecs.swordDir);

    for (let i = ecs.entities.length - 1; i >= 0; i--) {
      const target = ecs.entities[i];
      if (ecs.swordHitIds.has(target.id) || (target.brokenTimer && target.brokenTimer > 0)) continue;

      if (target.kind === 'bush') {
        if (rectsOverlap(box.x, box.y, box.w, box.h, target.x, target.y, 16, 16)) {
          ecs.swordHitIds.add(target.id);
          ecs.spawnParticles(target.x + 8, target.y + 8, '#4ade80', 9);
          cb.onPlaySfx('bush_cut');
          spawnDrop(target.dropTable, target.x, target.y, cb);
          target.brokenTimer = 14;
        }
      } else if (target.kind === 'enemy' || target.kind === 'boss') {
        const tw = target.kind === 'boss' ? 28 : 14;
        const th = target.kind === 'boss' ? 28 : 16;
        if (rectsOverlap(box.x, box.y, box.w, box.h, target.x + 1, target.y + 1, tw, th)) {
          ecs.swordHitIds.add(target.id);
          damageEnemy(ecs, target, i, swordDamage, hero.x, hero.y, cb);
        }
      }
    }
  }

  // Update Projectiles
  for (let i = ecs.projectiles.length - 1; i >= 0; i--) {
    const p = ecs.projectiles[i];
    p.life--;

    if (p.kind === 'boomerang') {
      if (p.life <= 0 && !p.returning) {
        p.returning = true;
      }
      if (p.returning) {
        const dx = hero.x + 4 - p.x;
        const dy = hero.y + 8 - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          ecs.projectiles.splice(i, 1);
          continue;
        }
        p.vx = (dx / dist) * 3.5;
        p.vy = (dy / dist) * 3.5;
      }
      p.x += p.vx;
      p.y += p.vy;

      // Boomerang can stun/damage enemies, grab pickups, and hit floor switches
      for (let j = ecs.entities.length - 1; j >= 0; j--) {
        const t = ecs.entities[j];
        if (t.brokenTimer && t.brokenTimer > 0) continue;
        if (t.kind === 'pickup' && rectsOverlap(p.x, p.y, 10, 10, t.x, t.y, 14, 14)) {
          t.x = hero.x + 2;
          t.y = hero.y + 10;
        } else if (t.kind === 'floor_switch' && !t.pressed && rectsOverlap(p.x, p.y, 10, 10, t.x, t.y, 16, 16)) {
          t.pressed = true;
          ecs.switchPressed = true;
          cb.onFloorSwitchTriggered();
        } else if (
          (t.kind === 'enemy' || t.kind === 'boss') &&
          t.hitFlashTimer === 0 &&
          rectsOverlap(p.x, p.y, 10, 10, t.x, t.y, t.kind === 'boss' ? 30 : 16, t.kind === 'boss' ? 30 : 16)
        ) {
          t.stunTimer = 45;
          damageEnemy(ecs, t, j, p.damage, hero.x, hero.y, cb);
          p.returning = true;
        }
      }
      continue;
    }

    p.x += p.vx;
    p.y += p.vy;

    if (p.kind === 'thrown_pot') {
      let hit = p.life <= 0 || isBoxBlocked(p.x + 2, p.y + 2, 12, 12, room, ecs, state);
      for (let j = ecs.entities.length - 1; j >= 0; j--) {
        const t = ecs.entities[j];
        if (t.brokenTimer && t.brokenTimer > 0) continue;
        if (
          (t.kind === 'enemy' || t.kind === 'boss') &&
          rectsOverlap(p.x, p.y, 14, 14, t.x, t.y, t.kind === 'boss' ? 30 : 16, t.kind === 'boss' ? 30 : 16)
        ) {
          damageEnemy(ecs, t, j, 2, p.x, p.y, cb);
          hit = true;
          break;
        }
      }
      if (hit) {
        ecs.spawnParticles(p.x + 8, p.y + 8, '#d97706', 10);
        ecs.entities.push({
          id: `shatter_${p.id}`,
          kind: 'pot',
          spriteId: p.spriteId || 'prop_pot',
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          dir: 'south',
          hp: 1,
          maxHp: 1,
          damage: 0,
          behavior: 'prop_pot',
          aiTimer: 0,
          hitFlashTimer: 0,
          invulnTimer: 0,
          stunTimer: 0,
          animTimer: 0,
          brokenTimer: 14,
        });
        cb.onPlaySfx('pot_shatter');
        ecs.projectiles.splice(i, 1);
      }
      continue;
    }

    // Enemy rock projectile
    if (!p.fromHero) {
      if (p.life <= 0 || isBoxBlocked(p.x, p.y, 6, 6, room, ecs, state)) {
        ecs.spawnParticles(p.x + 3, p.y + 3, '#cbd5e1', 4);
        ecs.projectiles.splice(i, 1);
        continue;
      }
      if (hero.invulnTimer === 0 && rectsOverlap(p.x, p.y, 7, 7, hero.x + 3, hero.y + 6, 10, 14)) {
        damageHero(ecs, state, p.damage, p.x, p.y, cb);
        ecs.projectiles.splice(i, 1);
      }
    }
  }

  // Contact damage & Pickup collection
  for (let i = ecs.entities.length - 1; i >= 0; i--) {
    const ent = ecs.entities[i];
    if (ent.kind === 'pickup') {
      if (rectsOverlap(hero.x + 2, hero.y + 8, 12, 14, ent.x + 2, ent.y + 2, 12, 12)) {
        if (ent.pickupKind === 'heart') {
          state.hp = Math.min(state.maxHp, state.hp + 2);
          cb.onPlaySfx('pickup_rupee');
        } else if (ent.pickupKind === 'rupee') {
          state.rupees += 5;
          cb.onPlaySfx('pickup_rupee');
        } else if (ent.pickupKind === 'small_key') {
          state.smallKeys += 1;
          cb.onPlaySfx('secret_chime');
        } else if (ent.pickupKind === 'big_key') {
          state.bigKeys += 1;
          cb.onPlaySfx('chest_fanfare');
        }
        ecs.spawnParticles(ent.x + 8, ent.y + 8, '#fde047', 6);
        ecs.entities.splice(i, 1);
      }
    } else if ((ent.kind === 'enemy' || ent.kind === 'boss') && ent.stunTimer === 0) {
      const ew = ent.kind === 'boss' ? 24 : 12;
      const eh = ent.kind === 'boss' ? 24 : 12;
      if (
        hero.invulnTimer === 0 &&
        rectsOverlap(hero.x + 3, hero.y + 8, 10, 12, ent.x + 2, ent.y + 4, ew, eh)
      ) {
        damageHero(ecs, state, ent.damage, ent.x, ent.y, cb);
      }
    }
  }

  // Check if all enemies in room are defeated
  const remainingEnemies = ecs.entities.some(e => e.kind === 'enemy' || e.kind === 'boss');
  if (!remainingEnemies && !ecs.roomClearDispatched) {
    ecs.roomClearDispatched = true;
    cb.onAllEnemiesDefeated();
  }
}

function damageEnemy(
  ecs: EcsWorld,
  target: ActiveEntity,
  index: number,
  amount: number,
  fromX: number,
  fromY: number,
  cb: CombatCallbacks,
): void {
  target.hp -= amount;
  target.hitFlashTimer = 10;
  const dx = target.x - fromX;
  const dy = target.y - fromY;
  const len = Math.max(1, Math.hypot(dx, dy));
  target.vx = (dx / len) * 3.2;
  target.vy = (dy / len) * 3.2;
  cb.onPlaySfx('enemy_hit');

  if (target.hp <= 0) {
    ecs.spawnParticles(
      target.x + (target.kind === 'boss' ? 16 : 8),
      target.y + (target.kind === 'boss' ? 16 : 8),
      '#f87171',
      target.kind === 'boss' ? 20 : 10,
    );
    spawnDrop(target.dropTable, target.x, target.y, cb);
    ecs.entities.splice(index, 1);
  }
}

function damageHero(
  ecs: EcsWorld,
  state: WorldState,
  amount: number,
  fromX: number,
  fromY: number,
  cb: CombatCallbacks,
): void {
  const hero = ecs.hero;
  state.hp = Math.max(0, state.hp - amount);
  hero.invulnTimer = 48;
  hero.hitFlashTimer = 12;
  const dx = hero.x - fromX;
  const dy = hero.y - fromY;
  const len = Math.max(1, Math.hypot(dx, dy));
  hero.vx = (dx / len) * 3.2;
  hero.vy = (dy / len) * 3.2;
  cb.onPlaySfx('hero_hurt');
  if (state.hp <= 0) {
    cb.onHeroDefeated();
  }
}
