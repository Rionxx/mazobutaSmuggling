/**
 * プレイヤー名の登録と永続化。
 * 純粋関数（検証・正規化）と I/O（localStorage）を分けている。
 */

import type { GameMode } from '../appTypes';
import type { PlayerId } from '../core/types';

const KEY = 'mazobuta.playerNames.v1';

/** 名前の最大文字数。日本語の全角も1文字として数える。 */
export const MAX_NAME_LENGTH = 12;

/** 未登録時の既定名（キャラクターは完全オリジナル / CLAUDE.md §1.7） */
export const DEFAULT_NAMES: Record<PlayerId, string> = {
  P1: 'ブヒ田',
  P2: 'トン尾',
};

export const CPU_NAME = '密輸AI「豚長官」';

export interface PlayerNames {
  readonly P1: string;
  readonly P2: string;
}

export const DEFAULT_PLAYER_NAMES: PlayerNames = { P1: DEFAULT_NAMES.P1, P2: DEFAULT_NAMES.P2 };

export type NameError = 'EMPTY' | 'TOO_LONG';

/**
 * 入力を正規化する。前後の空白を落とし、連続する空白を1つにまとめ、
 * 改行・制御文字を除去する。
 */
export function normalizeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 正規化後の名前を検証する。空・長すぎはエラー。 */
export function validateName(raw: string): { ok: true; value: string } | { ok: false; error: NameError } {
  const name = normalizeName(raw);
  if (name === '') return { ok: false, error: 'EMPTY' };
  if ([...name].length > MAX_NAME_LENGTH) return { ok: false, error: 'TOO_LONG' };
  return { ok: true, value: name };
}

export function messageFor(error: NameError): string {
  switch (error) {
    case 'EMPTY':
      return '名前を入力してください。';
    case 'TOO_LONG':
      return `名前は${MAX_NAME_LENGTH}文字までです。`;
  }
}

/** 保存された値が壊れていても既定名にフォールバックする。 */
export function parseNames(raw: string | null): PlayerNames {
  if (raw === null) return DEFAULT_PLAYER_NAMES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_PLAYER_NAMES;
    const r = parsed as Record<string, unknown>;
    const pick = (id: PlayerId): string => {
      const v = r[id];
      if (typeof v !== 'string') return DEFAULT_NAMES[id];
      const validated = validateName(v);
      return validated.ok ? validated.value : DEFAULT_NAMES[id];
    };
    return { P1: pick('P1'), P2: pick('P2') };
  } catch {
    return DEFAULT_PLAYER_NAMES;
  }
}

/** 表示名を解決する。CPU モードの P2 は常に CPU 名。 */
export function resolveName(names: PlayerNames, id: PlayerId, mode: GameMode): string {
  if (mode === 'cpu' && id === 'P2') return CPU_NAME;
  return names[id];
}

/** CPU モードで、その player を CPU が操作するか。 */
export function isCpu(id: PlayerId, mode: GameMode): boolean {
  return mode === 'cpu' && id === 'P2';
}

// --- I/O ---

export function loadNames(): PlayerNames {
  try {
    return parseNames(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_PLAYER_NAMES;
  }
}

export function saveNames(names: PlayerNames): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(names));
  } catch {
    // 保存できなくても遊べる。
  }
}
