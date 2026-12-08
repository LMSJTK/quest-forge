import type { TriggerEventType, TriggerRuleCard } from '@shared/types/dungeons';
import type { WorldState } from './worldState';

export interface TriggerEffectHandlers {
  onOpenShutters: () => void;
  onPlaySfx: (sfxId: string) => void;
  onShowDialog: (lines: string[]) => void;
  onGiveItem: (itemId: string) => void;
  onSpawnPickup: (pickupKind: 'heart' | 'rupee' | 'small_key' | 'big_key', tx: number, ty: number) => void;
}

export function evaluateTriggers(
  rules: TriggerRuleCard[],
  event: TriggerEventType,
  targetId: string | undefined,
  state: WorldState,
  handlers: TriggerEffectHandlers,
): boolean {
  let matched = false;

  for (const rule of rules) {
    if (rule.when.event !== event) continue;
    if (rule.when.targetId && targetId && rule.when.targetId !== targetId) continue;

    // Check condition
    const cond = rule.condition;
    if (cond.type === 'has_flag' && cond.value && !state.flags[cond.value]) continue;
    if (cond.type === 'missing_flag' && cond.value && state.flags[cond.value]) continue;
    if (cond.type === 'has_item' && cond.value && !state.inventory.has(cond.value)) continue;

    matched = true;
    for (const action of rule.actions) {
      if (action.type === 'open_shutters') {
        state.shuttersOpen = true;
        handlers.onOpenShutters();
      } else if (action.type === 'play_sfx' && action.value) {
        handlers.onPlaySfx(action.value);
      } else if (action.type === 'show_dialog' && action.value) {
        handlers.onShowDialog([action.value]);
      } else if (action.type === 'give_item' && action.value) {
        if (action.value === 'small_key') state.smallKeys += 1;
        else if (action.value === 'big_key') state.bigKeys += 1;
        else state.inventory.add(action.value);
        handlers.onGiveItem(action.value);
      } else if (action.type === 'set_flag' && action.value) {
        state.flags[action.value] = true;
      } else if (action.type === 'spawn_pickup') {
        const kind = (action.value as 'heart' | 'rupee' | 'small_key' | 'big_key') || 'small_key';
        handlers.onSpawnPickup(kind, action.tx ?? 10, action.ty ?? 7);
      }
    }
  }

  return matched;
}
