import { CANVAS_HEIGHT, CANVAS_WIDTH, type RoomData } from '@shared/types/maps';
import { resolveEffectiveClips, type SpriteAssetRecord } from '@shared/types/sprites';
import type { ActiveEntity, EcsWorld } from '../core/ecs';
import type { WorldState } from '../quests/worldState';
import { DialogOverlay } from '../quests/dialogOverlay';
import {
  drawCanopyLayer,
  drawGroundLayer,
  drawWallLayer,
  type LoadedTilesetTexture,
} from './tileRenderer';

export interface LoadedSpriteTexture {
  record: SpriteAssetRecord;
  image: HTMLImageElement;
}

function selectFrameForEntity(
  ent: ActiveEntity,
  rec: SpriteAssetRecord,
  ecs: EcsWorld,
  state: WorldState,
  roomId: string,
): { frameIdx: number; flipX: boolean } {
  const isOpenedChest =
    ent.kind === 'chest' && (ent.opened || state.openedChests.has(`${roomId}:${ent.id}`));

  let desired: 'idle' | 'walk' | 'attack' | 'hurt' | 'open' | 'broken' = 'idle';
  if (isOpenedChest) {
    desired = 'open';
  } else if ((ent.kind === 'pot' || ent.kind === 'bush') && ent.brokenTimer && ent.brokenTimer > 0) {
    desired = 'broken';
  } else if (ent.hitFlashTimer > 0) {
    desired = 'hurt';
  } else if (ent.kind === 'hero' && ecs.swordTimer > 0) {
    desired = 'attack';
  } else if ((ent.kind === 'enemy' || ent.kind === 'boss') && ent.attackAnimTimer && ent.attackAnimTimer > 0) {
    desired = 'attack';
  } else if (ent.kind === 'hero') {
    desired = ent.isMoving ? 'walk' : 'idle';
  } else if (ent.kind === 'enemy' || ent.kind === 'boss') {
    desired = 'walk';
  }

  const clips = resolveEffectiveClips(rec);
  const clip = clips[desired] || clips.walk || clips.idle;

  let framesList = clip?.frameIndices || [0];
  let flipX = false;

  if (clip?.directional) {
    const dirFrames = clip.directional[ent.dir];
    if (dirFrames && dirFrames.length > 0) {
      framesList = dirFrames;
      if (ent.dir === 'west' && clip.directional.east && dirFrames[0] === clip.directional.east[0]) {
        flipX = true;
      }
    } else if (ent.dir === 'west' && clip.directional.east && clip.directional.east.length > 0) {
      framesList = clip.directional.east;
      flipX = true;
    }
  } else if (
    ent.dir === 'west' &&
    (rec.category === 'hero' || rec.category === 'enemy' || rec.category === 'boss')
  ) {
    flipX = true;
  }

  const fps = Math.max(1, clip?.fps || 6);
  const ticksPerFrame = Math.max(2, Math.round(60 / fps));
  const timer =
    ent.kind === 'hero' || ent.kind === 'enemy' || ent.kind === 'boss' ? ent.animTimer : 0;
  const step = Math.floor(timer / ticksPerFrame);
  const slot =
    clip?.loop === false
      ? Math.min(framesList.length - 1, step)
      : step % Math.max(1, framesList.length);
  const frameIdx = framesList[slot] ?? 0;

  return { frameIdx, flipX };
}

function drawEntitySprite(
  ctx: CanvasRenderingContext2D,
  ent: ActiveEntity,
  ecs: EcsWorld,
  textures: Map<string, LoadedSpriteTexture>,
  state: WorldState,
  roomId: string,
): void {
  if (ent.kind === 'door_lock') return;

  const tex = textures.get(ent.spriteId);
  const hopY = -(ent.hopZ ?? 0);
  const isAnimatingWalk = (ent.kind === 'hero' && ent.isMoving) || ent.kind === 'enemy';
  const walkBob = isAnimatingWalk && Math.floor(ent.animTimer / 8) % 2 === 1 ? -1 : 0;

  if (ent.kind === 'hero' && ent.invulnTimer > 0 && Math.floor(ent.invulnTimer / 3) % 2 === 0) {
    return;
  }

  // Ground shadow (skip when pot/bush is shattered)
  if (!(ent.brokenTimer && ent.brokenTimer > 0)) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    const shadowW = ent.kind === 'boss' ? 24 : 12;
    ctx.beginPath();
    ctx.ellipse(
      ent.x + (ent.kind === 'boss' ? 16 : 8),
      ent.y + (tex ? tex.record.frameHeight - 1 : 14),
      shadowW / 2,
      3,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  const drawY = Math.round(ent.y + hopY + walkBob);

  if (tex && tex.image.complete && tex.image.naturalWidth > 0) {
    const { frameIdx, flipX } = selectFrameForEntity(ent, tex.record, ecs, state, roomId);
    const slice = tex.record.frames[frameIdx] || {
      x: frameIdx * tex.record.frameWidth,
      y: 0,
      w: tex.record.frameWidth,
      h: tex.record.frameHeight,
    };

    ctx.save();
    if (ent.brokenTimer && ent.brokenTimer > 0) {
      ctx.globalAlpha = Math.max(0.25, ent.brokenTimer / 14);
    }

    if (flipX) {
      ctx.translate(Math.round(ent.x + slice.w), drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(tex.image, slice.x, slice.y, slice.w, slice.h, 0, 0, slice.w, slice.h);
    } else {
      ctx.drawImage(
        tex.image,
        slice.x,
        slice.y,
        slice.w,
        slice.h,
        Math.round(ent.x),
        drawY,
        slice.w,
        slice.h,
      );
    }

    if (ent.hitFlashTimer > 0) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(Math.round(ent.x), drawY, slice.w, slice.h);
    }

    // Fallback dark lid tint only when chest lacks an open frame
    if (
      ent.kind === 'chest' &&
      (ent.opened || state.openedChests.has(`${roomId}:${ent.id}`)) &&
      tex.record.frameCount < 2
    ) {
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.fillRect(Math.round(ent.x) + 2, drawY + 2, 12, 5);
    }
    if (ent.kind === 'floor_switch' && ent.pressed) {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(Math.round(ent.x) + 5, drawY + 5, 6, 6);
    }
    ctx.restore();
    return;
  }

  // Clean fallback shape if image still loading
  ctx.fillStyle = ent.kind === 'hero' ? '#22c55e' : ent.kind === 'enemy' ? '#ef4444' : '#eab308';
  ctx.fillRect(Math.round(ent.x + 2), drawY + 2, 12, 12);
}

function drawSwordSwing(
  ctx: CanvasRenderingContext2D,
  ecs: EcsWorld,
  textures: Map<string, LoadedSpriteTexture>,
): void {
  if (ecs.swordTimer <= 0 || !ecs.hero) return;
  const hero = ecs.hero;
  const heroTex = textures.get(hero.spriteId);
  const anchors = heroTex?.record.handAnchors;
  const dir = ecs.swordDir;
  let ax = 8;
  let ay = 14;
  if (anchors) {
    const direct = anchors[dir];
    if (direct) {
      ax = direct.x;
      ay = direct.y;
    } else if (dir === 'west' && anchors.east && heroTex) {
      ax = heroTex.record.frameWidth - anchors.east.x;
      ay = anchors.east.y;
    }
  }

  const cx = hero.x + ax;
  const cy = hero.y + ay;
  const progress = 1 - ecs.swordTimer / 14;

  const baseAngle: Record<string, number> = {
    south: Math.PI / 2,
    north: -Math.PI / 2,
    east: 0,
    west: Math.PI,
  };
  const mid = baseAngle[dir] ?? 0;
  const sweep = mid - 1.1 + progress * 2.2;

  ctx.save();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 14, mid - 1.0, sweep);
  ctx.stroke();

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweep) * 16, cy + Math.sin(sweep) * 16);
  ctx.stroke();
  ctx.restore();
}

function drawHud(
  ctx: CanvasRenderingContext2D,
  state: WorldState,
  ecs: EcsWorld,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(11, 15, 24, 0.78)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, 20);

  // Hearts
  const totalHearts = Math.ceil(state.maxHp / 2);
  for (let i = 0; i < totalHearts; i++) {
    const hx = 6 + i * 11;
    const hy = 5;
    const hpRem = state.hp - i * 2;
    ctx.fillStyle = hpRem >= 2 ? '#ef4444' : hpRem === 1 ? '#fb923c' : '#334155';
    ctx.fillRect(hx + 1, hy, 3, 3);
    ctx.fillRect(hx + 5, hy, 3, 3);
    ctx.fillRect(hx, hy + 2, 9, 4);
    ctx.fillRect(hx + 2, hy + 6, 5, 2);
    ctx.fillRect(hx + 4, hy + 8, 1, 1);
  }

  // Equipped weapon & sub-item badges
  ctx.font = 'bold 8px monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = state.inventory.has('tempered_sword') ? '#38bdf8' : '#e2e8f0';
  ctx.fillText(state.inventory.has('tempered_sword') ? 'SWD:TMP' : 'SWD:WOD', 92, 6);

  if (state.inventory.has('boomerang')) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('K:BOOM', 142, 6);
  }

  // Rupees & Keys
  ctx.fillStyle = '#4ade80';
  ctx.fillText(`GEM:${state.rupees}`, 194, 6);
  ctx.fillStyle = '#facc15';
  ctx.fillText(`KEY:${state.smallKeys}`, 240, 6);
  if (state.bigKeys > 0) {
    ctx.fillStyle = '#fde047';
    ctx.fillText('BIG!', 286, 6);
  }

  // Room banner toast
  if (ecs.roomBannerTimer > 0) {
    ecs.roomBannerTimer--;
    ctx.fillStyle = 'rgba(13, 18, 30, 0.85)';
    ctx.fillRect(70, 26, 180, 16);
    ctx.strokeStyle = '#e5c158';
    ctx.strokeRect(70, 26, 180, 16);
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText(ecs.roomBannerText, CANVAS_WIDTH / 2, 30);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  room: RoomData,
  ecs: EcsWorld,
  state: WorldState,
  textures: Map<string, LoadedSpriteTexture>,
  dialog: DialogOverlay,
  animTick: number,
  tilesets?: Map<string, LoadedTilesetTexture>,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const tilesetTex =
    room.tilesetId && tilesets ? tilesets.get(room.tilesetId) || null : null;

  // Layer 1: Ground
  drawGroundLayer(ctx, room, animTick, tilesetTex);

  // Layer 2: Walls, Ledges, Door Locks
  drawWallLayer(ctx, room, state.unlockedDoors, state.shuttersOpen, tilesetTex);

  // Layer 3: Y-Sorted Entities
  const allDrawables: ActiveEntity[] = [
    ...ecs.entities.filter(e => !e.carried),
    ...(ecs.hero ? [ecs.hero] : []),
    ...(ecs.carriedEntity ? [ecs.carriedEntity] : []),
  ];

  allDrawables.sort((a, b) => {
    // Floor switches always sit flat under entities
    if (a.kind === 'floor_switch' && b.kind !== 'floor_switch') return -1;
    if (b.kind === 'floor_switch' && a.kind !== 'floor_switch') return 1;
    // Carried pot renders above hero
    if (a === ecs.carriedEntity) return 1;
    if (b === ecs.carriedEntity) return -1;
    return a.y - b.y;
  });

  for (const ent of allDrawables) {
    drawEntitySprite(ctx, ent, ecs, textures, state, room.id);
  }

  // Projectiles
  for (const p of ecs.projectiles) {
    if (p.kind === 'boomerang') {
      ctx.save();
      ctx.translate(p.x + 6, p.y + 6);
      ctx.rotate(animTick * 0.45);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-5, -2, 10, 4);
      ctx.fillRect(-2, -5, 4, 10);
      ctx.restore();
    } else if (p.kind === 'thrown_pot') {
      ctx.fillStyle = '#c2693a';
      ctx.fillRect(Math.round(p.x + 2), Math.round(p.y + 2), 12, 12);
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 6, 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(Math.round(p.x + 1), Math.round(p.y + 1), 4, 4);
    }
  }

  // Sword arc
  drawSwordSwing(ctx, ecs, textures);

  // Particles
  for (let i = ecs.particles.length - 1; i >= 0; i--) {
    const pt = ecs.particles[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.life--;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    if (pt.life <= 0) ecs.particles.splice(i, 1);
  }

  // Layer 4: Overhead Canopy
  drawCanopyLayer(ctx, room, ecs.hero?.x, ecs.hero?.y, tilesetTex);

  // HUD & Dialog
  drawHud(ctx, state, ecs);
  dialog.render(ctx);
}
