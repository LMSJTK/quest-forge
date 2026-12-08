export type Direction = 'south' | 'north' | 'east' | 'west';

export interface ActiveEntity {
  id: string;
  kind:
    | 'hero'
    | 'enemy'
    | 'boss'
    | 'npc'
    | 'pot'
    | 'bush'
    | 'chest'
    | 'push_block'
    | 'floor_switch'
    | 'sign'
    | 'pickup'
    | 'door_lock';
  spriteId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: Direction;
  hp: number;
  maxHp: number;
  damage: number;
  behavior: string;
  aiTimer: number;
  hitFlashTimer: number;
  invulnTimer: number;
  stunTimer: number;
  animTimer: number;
  carried?: boolean;
  opened?: boolean;
  pressed?: boolean;
  name?: string;
  npcId?: string;
  dialogLines?: string[];
  contentsItemId?: string;
  pickupKind?: 'heart' | 'rupee' | 'small_key' | 'big_key' | 'signature_item';
  dropTable?: string[];
  lockType?: string;
  direction?: Direction;
  isMoving?: boolean;
  brokenTimer?: number;
  attackAnimTimer?: number;
  hopZ?: number;
  hopVz?: number;
  hopLockFrames?: number;
}

export interface ProjectileEntity {
  id: string;
  kind: 'boomerang' | 'rock' | 'thrown_pot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromHero: boolean;
  returning?: boolean;
  life: number;
  damage: number;
  spriteId?: string;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export class EcsWorld {
  hero!: ActiveEntity;
  entities: ActiveEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  particles: ParticleEntity[] = [];
  swordTimer = 0;
  swordDir: Direction = 'south';
  swordHitIds = new Set<string>();
  carriedEntity: ActiveEntity | null = null;
  roomBannerTimer = 0;
  roomBannerText = '';
  switchPressed = false;
  roomClearDispatched = false;

  spawnParticles(x: number, y: number, color: string, count = 8): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 0.6 + Math.random() * 1.4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.5,
        life: 18,
        maxLife: 18,
        color,
        size: i % 2 === 0 ? 3 : 2,
      });
    }
  }
}
