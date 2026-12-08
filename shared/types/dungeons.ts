export type DoorLockType =
  | 'open'
  | 'small_key'
  | 'shutter_enemies'
  | 'shutter_switch'
  | 'big_key'
  | 'item_boomerang'
  | 'item_bombs'
  | 'item_bow'
  | 'item_lantern'
  | 'item_hookshot';

export type TriggerEventType =
  | 'all_enemies_defeated'
  | 'floor_switch_pressed'
  | 'interact_npc'
  | 'enter_room'
  | 'chest_opened'
  | 'block_pushed';

export type TriggerConditionType =
  | 'always'
  | 'has_flag'
  | 'missing_flag'
  | 'has_item';

export type TriggerActionType =
  | 'open_shutters'
  | 'play_sfx'
  | 'show_dialog'
  | 'give_item'
  | 'set_flag'
  | 'spawn_pickup';

export interface TriggerAction {
  type: TriggerActionType;
  value?: string;
  label?: string;
  tx?: number;
  ty?: number;
}

export interface TriggerRuleCard {
  id: string;
  label: string;
  when: {
    event: TriggerEventType;
    targetId?: string;
  };
  condition: {
    type: TriggerConditionType;
    value?: string;
  };
  actions: TriggerAction[];
}

export type DungeonRoomRewardType =
  | 'none'
  | 'small_key'
  | 'big_key'
  | 'signature_item'
  | 'boss_heart';

export interface DungeonRoomNode {
  id: string;
  roomId: string;
  name: string;
  gridX: number;
  gridY: number;
  role: 'entrance' | 'combat' | 'puzzle' | 'treasure' | 'miniboss' | 'boss';
  rewardType: DungeonRoomRewardType;
  rewardItemId?: string;
  notes?: string;
}

export interface DungeonDoorEdge {
  id: string;
  fromRoomId: string;
  toRoomId: string;
  direction: 'north' | 'south' | 'east' | 'west';
  lockType: DoorLockType;
  bidirectional?: boolean;
}

export interface DungeonGraph {
  id: string;
  name: string;
  theme: string;
  signatureItemId: string;
  entranceRoomId: string;
  bossRoomId: string;
  nodes: DungeonRoomNode[];
  edges: DungeonDoorEdge[];
  updatedAt: string;
}

export interface ReachabilityIssue {
  severity: 'error' | 'warning';
  edgeId?: string;
  roomId?: string;
  message: string;
  fixTip: string;
}

export interface DungeonValidationResult {
  valid: boolean;
  reachableRoomIds: string[];
  unreachableRoomIds: string[];
  offendingEdgeIds: string[];
  smallKeysAvailable: number;
  smallKeyDoorsCount: number;
  hasBigKeyBeforeBoss: boolean;
  issues: ReachabilityIssue[];
}
