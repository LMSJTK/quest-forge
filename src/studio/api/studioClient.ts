import type { WorldBible } from '@shared/types/worldBible';
import type { QuantizeOptions, SpriteAssetRecord, SpriteCategory } from '@shared/types/sprites';
import type { RoomData } from '@shared/types/maps';
import type { DungeonGraph, DungeonValidationResult } from '@shared/types/dungeons';
import type { MusicTrackRecord, SfxPatchRecord } from '@shared/types/audio';
import type { ActiveEditorContext, AssistantChatMessage } from '@shared/types/assistant';
import type { ProjectsRegistryResponse } from '@shared/types/projects';
import type { TilesetAssetRecord, TilesetBiomePreset } from '@shared/types/tilesets';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: resp.statusText }));
    throw new Error(err.error || `Request failed: ${resp.status}`);
  }
  return resp.json() as Promise<T>;
}

export const studioApi = {
  getHealth(): Promise<{ ok: boolean; geminiConfigured: boolean; rembgUrl: string; rembgOnline: boolean }> {
    return jsonFetch('/api/health');
  },

  // World Bible
  getWorldBible(): Promise<WorldBible> {
    return jsonFetch('/api/world-bible');
  },
  saveWorldBible(bible: WorldBible): Promise<WorldBible> {
    return jsonFetch('/api/world-bible', {
      method: 'PUT',
      body: JSON.stringify(bible),
    });
  },

  // Sprites
  listSprites(): Promise<SpriteAssetRecord[]> {
    return jsonFetch('/api/sprites');
  },
  generateSprite(payload: {
    id?: string;
    name?: string;
    category: SpriteCategory;
    prompt: string;
    model?: 'gemini-nano-banana-2.1' | 'gemini-3-pro-image';
    targetWidth?: number;
    targetHeight?: number;
    frameCount?: number;
    referenceSpriteId?: string | null;
  }): Promise<{ sprite: SpriteAssetRecord; aiMode: string; usedRembgService: boolean; note?: string }> {
    return jsonFetch('/api/sprites/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  quantizeSprite(
    id: string,
    options: Partial<QuantizeOptions>,
  ): Promise<{ sprite: SpriteAssetRecord; usedRembgService: boolean }> {
    return jsonFetch(`/api/sprites/${id}/quantize`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
  },
  saveSprite(id: string, patch: Partial<SpriteAssetRecord>): Promise<SpriteAssetRecord> {
    return jsonFetch(`/api/sprites/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },
  saveSpritePixels(id: string, pngBase64: string): Promise<{ sprite: SpriteAssetRecord }> {
    return jsonFetch(`/api/sprites/${id}/pixels`, {
      method: 'PUT',
      body: JSON.stringify({ pngBase64 }),
    });
  },
  appendSpriteVariant(
    id: string,
    payload: {
      variantKind?: 'open' | 'broken' | 'walk' | 'attack' | 'custom';
      prompt?: string;
    },
  ): Promise<{ sprite: SpriteAssetRecord; aiMode: string; note?: string }> {
    return jsonFetch(`/api/sprites/${id}/append-variant`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteSprite(id: string): Promise<{ ok: boolean }> {
    return jsonFetch(`/api/sprites/${id}`, { method: 'DELETE' });
  },

  // Tilesets (4-Bit Autotile Sheets)
  listTilesets(): Promise<TilesetAssetRecord[]> {
    return jsonFetch('/api/tilesets');
  },
  generateTileset(payload: {
    id?: string;
    name: string;
    prompt: string;
    biomePreset: TilesetBiomePreset;
    model?: 'gemini-3-pro-image' | 'gemini-nano-banana-2.1';
    snapToPalette?: boolean;
  }): Promise<{ tileset: TilesetAssetRecord; aiMode: string; note?: string }> {
    return jsonFetch('/api/tilesets/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  importTilesetPng(payload: {
    name: string;
    biomePreset: TilesetBiomePreset;
    pngBase64: string;
  }): Promise<{ tileset: TilesetAssetRecord }> {
    return jsonFetch('/api/tilesets/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateTileset(id: string, patch: Partial<TilesetAssetRecord>): Promise<TilesetAssetRecord> {
    return jsonFetch(`/api/tilesets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },
  deleteTileset(id: string): Promise<{ ok: boolean }> {
    return jsonFetch(`/api/tilesets/${id}`, { method: 'DELETE' });
  },

  // Rooms / Maps
  listRooms(): Promise<RoomData[]> {
    return jsonFetch('/api/maps');
  },
  createRoom(payload: {
    id?: string;
    name: string;
    biome: RoomData['biome'];
    connectFromRoomId?: string;
    direction?: 'north' | 'south' | 'east' | 'west';
  }): Promise<RoomData> {
    return jsonFetch('/api/maps', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  saveRoom(room: RoomData): Promise<RoomData> {
    return jsonFetch(`/api/maps/${room.id}`, {
      method: 'PUT',
      body: JSON.stringify(room),
    });
  },

  // Dungeons
  listDungeons(): Promise<Array<{ dungeon: DungeonGraph; validation: DungeonValidationResult }>> {
    return jsonFetch('/api/dungeons');
  },
  validateDungeon(graph: DungeonGraph): Promise<DungeonValidationResult> {
    return jsonFetch('/api/dungeons/validate', {
      method: 'POST',
      body: JSON.stringify(graph),
    });
  },
  saveDungeon(graph: DungeonGraph): Promise<{ dungeon: DungeonGraph; validation: DungeonValidationResult }> {
    return jsonFetch(`/api/dungeons/${graph.id}`, {
      method: 'PUT',
      body: JSON.stringify(graph),
    });
  },
  applyDungeonProposal(graph: DungeonGraph): Promise<{ dungeon: DungeonGraph; validation: DungeonValidationResult }> {
    return jsonFetch('/api/dungeons/apply-proposal', {
      method: 'POST',
      body: JSON.stringify(graph),
    });
  },

  // Audio
  listAudio(): Promise<{ music: MusicTrackRecord[]; sfx: SfxPatchRecord[] }> {
    return jsonFetch('/api/audio');
  },
  generateMusic(payload: {
    name?: string;
    prompt: string;
    mood: string;
    instruments: string[];
    tempo: number;
    model: 'lyria-3-clip-preview' | 'lyria-3.5';
    assignedBiome?: string;
    mapSnapshotBase64?: string | null;
    createdFromMapId?: string | null;
  }): Promise<{ track: MusicTrackRecord; aiMode: string; modelUsed: string; note?: string }> {
    return jsonFetch('/api/audio/music/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  generateSfx(prompt: string): Promise<{ sfx: SfxPatchRecord; aiMode: string; note?: string }> {
    return jsonFetch('/api/audio/sfx/generate', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    });
  },
  saveSfx(id: string, patch: Partial<SfxPatchRecord>): Promise<SfxPatchRecord> {
    return jsonFetch(`/api/audio/sfx/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  // Build Assistant
  listChatHistory(): Promise<AssistantChatMessage[]> {
    return jsonFetch('/api/assistant/history');
  },
  sendAssistantMessage(payload: {
    message: string;
    model: 'gemini-4-hydrogen' | 'gemini-4-neon';
    context: ActiveEditorContext;
  }): Promise<{ userMessage: AssistantChatMessage; assistantMessage: AssistantChatMessage; aiMode: string }> {
    return jsonFetch('/api/assistant/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  clearChatHistory(): Promise<{ ok: boolean }> {
    return jsonFetch('/api/assistant/history', { method: 'DELETE' });
  },

  // Exporter
  exportBundle(): Promise<{
    ok: boolean;
    exportedSprites: number;
    exportedRooms: number;
    exportedDungeons: number;
    exportedMusic: number;
    exportedSfx: number;
    warnings: string[];
    errors: string[];
    manifestPath: string;
  }> {
    return jsonFetch('/api/export', { method: 'POST' });
  },
  getShareableZipUrl(): string {
    return '/api/export/shareable.zip';
  },

  // Projects / Cartridges
  listProjects(): Promise<ProjectsRegistryResponse> {
    return jsonFetch('/api/projects');
  },
  createProject(payload: {
    name: string;
    subtitle?: string;
    template: 'starter' | 'blank';
  }): Promise<ProjectsRegistryResponse> {
    return jsonFetch('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  activateProject(id: string): Promise<ProjectsRegistryResponse> {
    return jsonFetch(`/api/projects/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
    });
  },
  duplicateProject(id: string, name?: string): Promise<ProjectsRegistryResponse> {
    return jsonFetch(`/api/projects/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },
  deleteProject(id: string): Promise<ProjectsRegistryResponse> {
    return jsonFetch(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  getProjectBackupUrl(id: string): string {
    return `/api/projects/${encodeURIComponent(id)}/backup.zip`;
  },
  importProjectZip(payload: {
    zipBase64: string;
    name?: string;
    fileName?: string;
  }): Promise<ProjectsRegistryResponse> {
    return jsonFetch('/api/projects/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
