import type { SpriteCategory, EntityBehaviorType, RectBox } from './sprites';
import type { DungeonGraph } from './dungeons';
import type { SfxSliders, JingleStep } from './audio';

export interface DraftSpriteProposal {
  kind: 'draft_asset_prompt';
  id: string;
  title: string;
  summary: string;
  category: SpriteCategory;
  name: string;
  prompt: string;
  targetWidth: number;
  targetHeight: number;
  frameCount: number;
  entityBehavior: EntityBehaviorType;
  footBox: RectBox;
  hurtBox: RectBox;
  hitBox: RectBox | null;
}

export interface DungeonGraphProposal {
  kind: 'generate_dungeon_layout';
  id: string;
  title: string;
  summary: string;
  graph: DungeonGraph;
}

export interface NpcDialogProposal {
  kind: 'write_npc_dialog';
  id: string;
  title: string;
  summary: string;
  npcId: string;
  npcName: string;
  roomId?: string;
  dialogLines: string[];
  requiredFlag?: string;
  grantFlag?: string;
  grantItemId?: string;
  consistencyWarning?: string | null;
}

export interface SfxPatchProposal {
  kind: 'design_sfx_patch';
  id: string;
  title: string;
  summary: string;
  name: string;
  prompt: string;
  category: 'combat' | 'ui' | 'puzzle' | 'pickup' | 'hazard';
  sliders: SfxSliders;
  jingleNotes?: JingleStep[];
}

export type ProposalCardPayload =
  | DraftSpriteProposal
  | DungeonGraphProposal
  | NpcDialogProposal
  | SfxPatchProposal;

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model: string;
  interactionId?: string | null;
  proposals: ProposalCardPayload[];
  createdAt: string;
}

export interface ActiveEditorContext {
  activeTab: 'maps' | 'sprites' | 'dungeons' | 'audio' | 'world-bible' | 'play';
  activeRoomId?: string;
  activeSpriteId?: string;
  activeDungeonId?: string;
}
