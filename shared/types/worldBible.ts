export interface HeroItemDef {
  id: string;
  name: string;
  description: string;
  category: 'weapon' | 'tool' | 'key' | 'upgrade';
  iconSpriteId?: string;
  unlockedByDefault?: boolean;
  dungeonRewardIn?: string | null;
}

export interface QuestFlagDef {
  id: string;
  label: string;
  description: string;
  defaultValue: boolean;
}

export interface LoreLocation {
  id: string;
  name: string;
  biome: 'overworld' | 'forest' | 'village' | 'dungeon' | 'mountain' | 'water';
  description: string;
  roomIds: string[];
  musicTrackId?: string;
}

export interface FactionOrNpcDef {
  id: string;
  name: string;
  role: string;
  spriteId: string;
  locationId: string;
  personality: string;
  notes: string;
  defaultDialog: string[];
}

export interface WorldBible {
  id: string;
  projectId?: string;
  title: string;
  subtitle: string;
  storySummary: string;
  artStylePrefix: string;
  cameraAngleLock: string;
  palette: string[];
  startRoomId: string;
  startTile: { x: number; y: number };
  items: HeroItemDef[];
  questFlags: QuestFlagDef[];
  locations: LoreLocation[];
  npcs: FactionOrNpcDef[];
  updatedAt: string;
}
