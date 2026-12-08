import type { WorldBible } from '@shared/types/worldBible';

export interface WorldState {
  hp: number;
  maxHp: number;
  rupees: number;
  smallKeys: number;
  bigKeys: number;
  inventory: Set<string>;
  flags: Record<string, boolean>;
  openedChests: Set<string>;
  unlockedDoors: Set<string>;
  clearedRooms: Set<string>;
  shuttersOpen: boolean;
}

export function createInitialWorldState(bible: WorldBible): WorldState {
  const inventory = new Set<string>();
  for (const item of bible.items) {
    if (item.unlockedByDefault) {
      inventory.add(item.id);
    }
  }
  const flags: Record<string, boolean> = {};
  for (const flag of bible.questFlags) {
    flags[flag.id] = flag.defaultValue;
  }

  return {
    hp: 6,
    maxHp: 6,
    rupees: 0,
    smallKeys: 0,
    bigKeys: 0,
    inventory,
    flags,
    openedChests: new Set<string>(),
    unlockedDoors: new Set<string>(),
    clearedRooms: new Set<string>(),
    shuttersOpen: false,
  };
}
