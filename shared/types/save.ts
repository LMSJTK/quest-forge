export interface SavedAdventureSnapshot {
  version: 1;
  worldId: string;
  worldTitle: string;
  roomId: string;
  roomName: string;
  heroTile: { x: number; y: number };
  hp: number;
  maxHp: number;
  rupees: number;
  smallKeys: number;
  bigKeys: number;
  inventory: string[];
  flags: Record<string, boolean>;
  openedChests: string[];
  unlockedDoors: string[];
  clearedRooms: string[];
  savedAt: string;
}
