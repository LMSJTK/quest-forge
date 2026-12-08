import type { SavedAdventureSnapshot } from '@shared/types/save';
import type { WorldBible } from '@shared/types/worldBible';

export function buildSaveStorageKey(worldBible: WorldBible): string {
  const raw = worldBible.projectId || worldBible.title || 'quest_forge';
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  return `quest_forge_save_v1_${slug || 'default'}`;
}

export function loadAdventureSave(key: string): SavedAdventureSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedAdventureSnapshot;
    if (!parsed || parsed.version !== 1 || !parsed.roomId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeAdventureSave(key: string, snapshot: SavedAdventureSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Ignore quota / private-mode storage failures cleanly
  }
}

export function clearAdventureSave(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
