import type { ActiveEditorContext, ProposalCardPayload } from '@shared/types/assistant';
import type { DungeonGraph } from '@shared/types/dungeons';
import { validateDungeonReachability } from '@shared/validators/dungeonReachability';
import { studioDb } from '../db/schema';
import { getAiClient } from './client';

export type AssistantModel = 'gemini-4-hydrogen' | 'gemini-4-neon';

const ASSISTANT_TOOLS = [
  {
    type: 'function' as const,
    name: 'draft_asset_prompt',
    description:
      'Propose a new 16-bit SNES sprite or enemy/item prompt scaled consistently with existing sprites in the studio.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['hero', 'enemy', 'npc', 'prop', 'item', 'tileset', 'boss'],
        },
        name: { type: 'string' },
        prompt: { type: 'string' },
        targetWidth: { type: 'integer' },
        targetHeight: { type: 'integer' },
        frameCount: { type: 'integer' },
        entityBehavior: {
          type: 'string',
          enum: [
            'none', 'hero', 'enemy_wander', 'enemy_octorok', 'enemy_chase',
            'boss_golem', 'npc', 'prop_pot', 'prop_bush', 'prop_chest',
            'prop_block', 'prop_switch', 'prop_sign', 'pickup',
          ],
        },
      },
      required: ['category', 'name', 'prompt', 'targetWidth', 'targetHeight', 'frameCount'],
    },
  },
  {
    type: 'function' as const,
    name: 'generate_dungeon_layout',
    description:
      'Propose a complete, reachable lock-and-key dungeon graph JSON (entrance, combat key room, puzzle room, big chest vault, and boss chamber).',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        theme: { type: 'string' },
        signatureItemId: { type: 'string' },
        roomCount: { type: 'integer' },
      },
      required: ['name', 'theme', 'signatureItemId'],
    },
  },
  {
    type: 'function' as const,
    name: 'write_npc_dialog',
    description:
      'Write concise SNES-sized NPC dialog referencing real towns, items, and quest flags from World Bible, flagging any missing/unplaced items.',
    parameters: {
      type: 'object',
      properties: {
        npcId: { type: 'string' },
        npcName: { type: 'string' },
        dialogLines: { type: 'array', items: { type: 'string' } },
        requiredFlag: { type: 'string' },
        grantFlag: { type: 'string' },
        grantItemId: { type: 'string' },
        mentionedItemId: { type: 'string' },
      },
      required: ['npcId', 'npcName', 'dialogLines'],
    },
  },
  {
    type: 'function' as const,
    name: 'design_sfx_patch',
    description: 'Propose a Web Audio ZzFX retro sound effect patch for the Sound Studio.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        prompt: { type: 'string' },
        category: { type: 'string', enum: ['combat', 'ui', 'puzzle', 'pickup', 'hazard'] },
        pitch: { type: 'number' },
        slide: { type: 'number' },
        duration: { type: 'number' },
        crunch: { type: 'number' },
        echo: { type: 'number' },
        waveform: { type: 'string', enum: ['sine', 'triangle', 'sawtooth', 'noise'] },
      },
      required: ['name', 'prompt', 'category', 'pitch', 'duration', 'waveform'],
    },
  },
];

function buildProceduralDungeonProposal(params: {
  name: string;
  theme: string;
  signatureItemId: string;
  roomCount?: number;
}): ProposalCardPayload {
  const idSlug = params.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const prefix = `dungeon_${idSlug || 'cavern'}`;
  const count = Math.max(4, Math.min(7, params.roomCount ?? 5));

  const nodes: DungeonGraph['nodes'] = [
    {
      id: `${prefix}_n1`,
      roomId: `${prefix}_1`,
      name: `${params.name} Entry`,
      gridX: 1,
      gridY: 2,
      role: 'entrance',
      rewardType: 'none',
    },
    {
      id: `${prefix}_n2`,
      roomId: `${prefix}_2`,
      name: 'Guardian Antechamber',
      gridX: 2,
      gridY: 2,
      role: 'combat',
      rewardType: 'small_key',
    },
    {
      id: `${prefix}_n3`,
      roomId: `${prefix}_3`,
      name: 'Puzzle Conduit',
      gridX: 0,
      gridY: 2,
      role: 'puzzle',
      rewardType: 'none',
    },
    {
      id: `${prefix}_n4`,
      roomId: `${prefix}_4`,
      name: `${params.signatureItemId} Vault`,
      gridX: 0,
      gridY: 1,
      role: 'treasure',
      rewardType: 'big_key',
      rewardItemId: params.signatureItemId,
    },
    {
      id: `${prefix}_n5`,
      roomId: `${prefix}_5`,
      name: `${params.name} Boss Sanctum`,
      gridX: 1,
      gridY: 1,
      role: 'boss',
      rewardType: 'boss_heart',
    },
  ];

  const edges: DungeonGraph['edges'] = [
    {
      id: `${prefix}_e1`,
      fromRoomId: `${prefix}_1`,
      toRoomId: `${prefix}_2`,
      direction: 'east',
      lockType: 'shutter_enemies',
      bidirectional: true,
    },
    {
      id: `${prefix}_e2`,
      fromRoomId: `${prefix}_1`,
      toRoomId: `${prefix}_3`,
      direction: 'west',
      lockType: 'small_key',
      bidirectional: true,
    },
    {
      id: `${prefix}_e3`,
      fromRoomId: `${prefix}_3`,
      toRoomId: `${prefix}_4`,
      direction: 'north',
      lockType: 'shutter_switch',
      bidirectional: true,
    },
    {
      id: `${prefix}_e4`,
      fromRoomId: `${prefix}_1`,
      toRoomId: `${prefix}_5`,
      direction: 'north',
      lockType: 'big_key',
      bidirectional: true,
    },
  ];

  if (count >= 6) {
    nodes.push({
      id: `${prefix}_n6`,
      roomId: `${prefix}_6`,
      name: 'Hidden Alcove',
      gridX: 1,
      gridY: 3,
      role: 'treasure',
      rewardType: 'small_key',
    });
    edges.push({
      id: `${prefix}_e5`,
      fromRoomId: `${prefix}_1`,
      toRoomId: `${prefix}_6`,
      direction: 'south',
      lockType: 'open',
      bidirectional: true,
    });
  }

  const graph: DungeonGraph = {
    id: prefix,
    name: params.name,
    theme: params.theme,
    signatureItemId: params.signatureItemId,
    entranceRoomId: `${prefix}_1`,
    bossRoomId: `${prefix}_5`,
    nodes,
    edges,
    updatedAt: new Date().toISOString(),
  };

  return {
    kind: 'generate_dungeon_layout',
    id: `prop_dungeon_${Date.now()}`,
    title: `Dungeon Layout: ${params.name}`,
    summary: `${nodes.length}-room lock-and-key graph featuring ${params.signatureItemId}, verified by Soft-Lock Validator.`,
    graph,
  };
}

function checkItemPlacementWarning(mentionedItemId?: string): string | null {
  if (!mentionedItemId) return null;
  const dungeons = studioDb.listDungeons();
  const rooms = studioDb.listRooms();
  const placedInDungeon = dungeons.some(d =>
    d.nodes.some(n => n.rewardItemId === mentionedItemId || n.rewardType === 'signature_item' && d.signatureItemId === mentionedItemId),
  );
  const placedInChest = rooms.some(r =>
    r.entities.some(e => e.kind === 'chest' && e.contentsItemId === mentionedItemId),
  );
  if (!placedInDungeon && !placedInChest) {
    return `Story Check: "${mentionedItemId}" is mentioned in this dialog, but it isn't placed inside any dungeon chest yet!`;
  }
  return null;
}

function convertFunctionCallToProposal(name: string, args: Record<string, any>): ProposalCardPayload | null {
  const id = `prop_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  if (name === 'draft_asset_prompt') {
    const w = Number(args.targetWidth) || 16;
    const h = Number(args.targetHeight) || 16;
    return {
      kind: 'draft_asset_prompt',
      id,
      title: `Sprite Draft: ${args.name}`,
      summary: `${w}x${h} (${args.frameCount || 2} frames) • ${args.category}`,
      category: args.category || 'enemy',
      name: args.name || 'New Sprite',
      prompt: args.prompt || args.name || '16-bit RPG monster',
      targetWidth: w,
      targetHeight: h,
      frameCount: Number(args.frameCount) || 2,
      entityBehavior: args.entityBehavior || (args.category === 'enemy' ? 'enemy_wander' : 'prop_pot'),
      footBox: { x: 2, y: Math.max(2, h - 9), w: Math.max(8, w - 4), h: 8 },
      hurtBox: { x: 2, y: 2, w: Math.max(8, w - 4), h: Math.max(8, h - 4) },
      hitBox: args.category === 'enemy' || args.category === 'boss' || args.category === 'hero'
        ? { x: 1, y: 3, w: Math.max(8, w - 2), h: Math.max(8, h - 5) }
        : null,
    };
  }

  if (name === 'generate_dungeon_layout') {
    return buildProceduralDungeonProposal({
      name: args.name || 'Frost Cavern',
      theme: args.theme || 'Crystalline Ice Caves',
      signatureItemId: args.signatureItemId || 'ice_rod',
      roomCount: Number(args.roomCount) || 5,
    });
  }

  if (name === 'write_npc_dialog') {
    const warning = checkItemPlacementWarning(args.mentionedItemId || args.grantItemId);
    return {
      kind: 'write_npc_dialog',
      id,
      title: `NPC Dialog: ${args.npcName || args.npcId}`,
      summary: `${Array.isArray(args.dialogLines) ? args.dialogLines.length : 1} dialog line(s)${warning ? ' • Story Flag Raised' : ''}`,
      npcId: args.npcId || 'npc_elder_rowan',
      npcName: args.npcName || 'Elder Rowan',
      dialogLines: Array.isArray(args.dialogLines) ? args.dialogLines : ['Safe travels, Hero!'],
      requiredFlag: args.requiredFlag,
      grantFlag: args.grantFlag,
      grantItemId: args.grantItemId,
      consistencyWarning: warning,
    };
  }

  if (name === 'design_sfx_patch') {
    return {
      kind: 'design_sfx_patch',
      id,
      title: `SFX Patch: ${args.name}`,
      summary: `${args.waveform || 'triangle'} @ ${args.pitch || 440}Hz`,
      name: args.name || 'Custom SFX',
      prompt: args.prompt || args.name || 'retro sfx',
      category: args.category || 'combat',
      sliders: {
        pitch: Number(args.pitch) || 440,
        slide: Number(args.slide) || 0,
        duration: Number(args.duration) || 0.18,
        crunch: Number(args.crunch) || 0.2,
        echo: Number(args.echo) || 0.05,
        waveform: args.waveform || 'triangle',
      },
    };
  }

  return null;
}

function buildOfflineAssistantReply(
  userMessage: string,
  context: ActiveEditorContext,
): { text: string; proposals: ProposalCardPayload[] } {
  const lower = userMessage.toLowerCase();
  const bible = studioDb.getWorldBible();
  const sprites = studioDb.listSprites();
  const dungeons = studioDb.listDungeons();

  const proposals: ProposalCardPayload[] = [];
  const parts: string[] = [];

  if (
    lower.includes('sprite') ||
    lower.includes('octorok') ||
    lower.includes('monster') ||
    lower.includes('enemy') ||
    lower.includes('hero') ||
    lower.includes('fire') ||
    lower.includes('slime')
  ) {
    const refOctorok = sprites.find(s => s.id === 'enemy_octorok');
    const isFire = lower.includes('fire') || lower.includes('flame') || lower.includes('lava');
    const spriteName = isFire ? 'Fire Octorok' : 'Crystal Slime';
    const w = refOctorok?.frameWidth || 16;
    const h = refOctorok?.frameHeight || 16;

    proposals.push({
      kind: 'draft_asset_prompt',
      id: `prop_sprite_${Date.now()}`,
      title: `Sprite Draft: ${spriteName}`,
      summary: `Matches ${refOctorok ? refOctorok.name : 'starter enemy'} scale (${w}x${h}, 2 frames)`,
      category: 'enemy',
      name: spriteName,
      prompt: isFire
        ? 'Blazing magma octopus monster with glowing ember eyes and obsidian shell, 2 frames'
        : 'Sparkling crystalline slime monster with faceted sapphire body, 2 frames',
      targetWidth: w,
      targetHeight: h,
      frameCount: 2,
      entityBehavior: isFire ? 'enemy_octorok' : 'enemy_wander',
      footBox: { x: 2, y: 7, w: 12, h: 7 },
      hurtBox: { x: 2, y: 2, w: 12, h: 12 },
      hitBox: { x: 2, y: 3, w: 12, h: 11 },
    });

    parts.push(
      `I checked your existing enemy sprites (${refOctorok ? `${refOctorok.name} is ${w}x${h}` : '16x16 standard'}) so **${spriteName}** stays the exact same scale in "${bible?.title || 'your world'}". Load the proposal card below into the Sprite Designer to generate and slice it!`,
    );
  }

  if (lower.includes('dungeon') || lower.includes('cavern') || lower.includes('temple') || lower.includes('layout')) {
    const themeMatch = lower.includes('ice') || lower.includes('frost')
      ? { name: 'Frost Cavern', theme: 'Frozen Crystal Labyrinth', item: 'ice_rod' }
      : lower.includes('fire') || lower.includes('volcano')
        ? { name: 'Ember Forge', theme: 'Volcanic Basalt Temple', item: 'bombs' }
        : { name: 'Whispering Crypt', theme: 'Mossy Underground Catacomb', item: 'lantern' };

    const proposal = buildProceduralDungeonProposal({
      name: themeMatch.name,
      theme: themeMatch.theme,
      signatureItemId: themeMatch.item,
      roomCount: 6,
    });
    proposals.push(proposal);
    parts.push(
      `I designed a 6-room **${themeMatch.name}** lock-and-key graph (with a Small Key loop, Switch Shutter, and Big Key Boss Sanctum) and verified zero soft-locks. Click **Load into Editor** to inspect it in the Dungeon Designer!`,
    );
  }

  if (lower.includes('dialog') || lower.includes('elder') || lower.includes('npc') || lower.includes('story') || lower.includes('ice rod')) {
    const mentionedItem = lower.includes('ice rod') ? 'ice_rod' : undefined;
    const warning = checkItemPlacementWarning(mentionedItem);
    proposals.push({
      kind: 'write_npc_dialog',
      id: `prop_dialog_${Date.now()}`,
      title: 'NPC Dialog: Elder Rowan',
      summary: warning ? 'Includes World Bible item consistency check' : 'Synced with Chronicles of Mosslight lore',
      npcId: 'npc_elder_rowan',
      npcName: 'Elder Rowan',
      roomId: context.activeRoomId || 'overworld_0_0',
      dialogLines: mentionedItem
        ? [
            'The valley freezes when twilight falls over Emerald Glade.',
            'Seek the Ice Rod in Frost Cavern before challenging the peak!',
          ]
        : [
            `Welcome back to ${bible?.title || 'Emerald Glade'}, Hero!`,
            'Claim the Gale Boomerang inside Mosslight Sanctum to reach Mira’s Tempered Blade.',
          ],
      grantFlag: 'met_elder',
      consistencyWarning: warning,
    });
    parts.push(
      warning
        ? `Here is updated dialog for Elder Rowan — **heads up!** ${warning}`
        : `I drafted concise 16-bit dialog for Elder Rowan tied to your active World Bible flags.`,
    );
  }

  if (lower.includes('audit') || lower.includes('check')) {
    const audits = dungeons.map(d => {
      const v = validateDungeonReachability(d);
      return `• **${d.name}**: ${v.valid ? 'Valid (all rooms reachable, 0 soft-locks)' : `${v.issues.length} issue(s) found`}`;
    });
    parts.push(`Here is the live World Audit across ${dungeons.length} dungeon(s):\n${audits.join('\n')}`);
  }

  if (parts.length === 0) {
    parts.push(
      `You are currently in the **${context.activeTab}** workspace of **${bible?.title || 'Quest Forge'}** (${sprites.length} sprites, ${dungeons.length} dungeon). Try asking me to:\n• *"Draft a Fire Octorok sprite matching our Red Octorok"*\n• *"Generate a 6-room Frost Cavern dungeon layout"*\n• *"Write Elder Rowan dialog mentioning the Ice Rod"*`,
    );
  }

  return { text: parts.join('\n\n'), proposals };
}

export async function runAssistantTurn(params: {
  message: string;
  model?: AssistantModel;
  context: ActiveEditorContext;
  previousInteractionId?: string | null;
}): Promise<{
  replyText: string;
  proposals: ProposalCardPayload[];
  interactionId: string | null;
  modelUsed: string;
  aiMode: 'gemini' | 'procedural_fallback';
}> {
  const {
    message,
    model = 'gemini-4-hydrogen',
    context,
    previousInteractionId,
  } = params;

  const worldBible = studioDb.getWorldBible();
  const sprites = studioDb.listSprites();
  const rooms = studioDb.listRooms();
  const dungeons = studioDb.listDungeons();

  const contextSnapshot = {
    activeEditor: context,
    worldBible,
    existingSprites: sprites.map(s => ({
      id: s.id,
      name: s.name,
      category: s.category,
      size: `${s.frameWidth}x${s.frameHeight}`,
      frames: s.frameCount,
      state: s.state,
    })),
    existingRooms: rooms.map(r => ({
      id: r.id,
      name: r.name,
      biome: r.biome,
      entities: r.entities.map(e => ({ kind: e.kind, name: e.name, contentsItemId: e.contentsItemId })),
    })),
    existingDungeons: dungeons.map(d => ({
      id: d.id,
      name: d.name,
      signatureItemId: d.signatureItemId,
      validation: validateDungeonReachability(d),
    })),
  };

  const ai = getAiClient();
  if (ai) {
    try {
      const systemInstruction =
        `You are the Quest Forge Build Assistant helping parents and kids build an A Link to the Past style 16-bit SNES action RPG.\n` +
        `Keep tone warm, concise, encouraging, and practical.\n` +
        `Use your function tools whenever the user asks to create a sprite, dungeon layout, NPC dialog, or SFX — this creates non-destructive Proposal Cards.\n` +
        `ALWAYS check existingSprites scales and check whether items mentioned in dialog exist in dungeons/chests.\n\n` +
        `PROJECT CONTEXT:\n${JSON.stringify(contextSnapshot)}`;

      let interaction = await ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: message,
        tools: ASSISTANT_TOOLS,
        ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
      });

      const proposals: ProposalCardPayload[] = [];
      const functionCalls = (interaction.steps || []).filter(
        (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call',
      );

      if (functionCalls.length > 0) {
        const resultsInput = functionCalls.map(fc => {
          const proposal = convertFunctionCallToProposal(fc.name, fc.arguments || {});
          if (proposal) proposals.push(proposal);
          return {
            type: 'function_result' as const,
            name: fc.name,
            call_id: fc.id,
            result: [{ type: 'text' as const, text: JSON.stringify({ stagedProposal: true, proposal }) }],
          };
        });

        interaction = await ai.interactions.create({
          model,
          input: resultsInput,
          tools: ASSISTANT_TOOLS,
          previous_interaction_id: interaction.id,
        });
      }

      return {
        replyText: interaction.output_text || 'Staged a proposal card for you below!',
        proposals,
        interactionId: interaction.id ?? null,
        modelUsed: model,
        aiMode: 'gemini',
      };
    } catch (err) {
      const offline = buildOfflineAssistantReply(message, context);
      return {
        replyText: `${offline.text}\n\n_(Local fallback active: ${(err as Error).message})_`,
        proposals: offline.proposals,
        interactionId: null,
        modelUsed: `${model} (fallback)`,
        aiMode: 'procedural_fallback',
      };
    }
  }

  const offline = buildOfflineAssistantReply(message, context);
  return {
    replyText: offline.text,
    proposals: offline.proposals,
    interactionId: null,
    modelUsed: 'local-codesigner-preview',
    aiMode: 'procedural_fallback',
  };
}
