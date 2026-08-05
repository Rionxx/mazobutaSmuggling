/**
 * プレイヤー表示名。キャラクター・固有名詞は完全オリジナル（CLAUDE.md §1.7）。
 */

import type { PlayerId } from '../core/types';
import type { GameMode } from '../appTypes';

export const PLAYER_NAMES: Record<PlayerId, string> = {
  P1: 'ブヒ田',
  P2: 'トン尾',
};

export const CPU_NAME = '密輸AI「豚長官」';

export function nameOf(id: PlayerId, mode: GameMode = 'pvp'): string {
  if (mode === 'cpu' && id === 'P2') return CPU_NAME;
  return PLAYER_NAMES[id];
}

/** CPU モードで、その player を CPU が操作するか。 */
export function isCpu(id: PlayerId, mode: GameMode): boolean {
  return mode === 'cpu' && id === 'P2';
}
