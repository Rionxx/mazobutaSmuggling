/**
 * 【要件⑧】スコア履歴の localStorage 永続化。
 *
 * 保存に失敗しても、壊れた JSON が入っていても、例外を投げずに遊べること（AC-16-3）。
 * core には一切依存しない純粋なデータ層 + 薄い I/O。
 */

import type { GameMode } from '../appTypes';
import type { PlayerId } from '../core/types';

const KEY = 'mazobuta.history.v1';
/** 保持する最大件数（AC-16-4） */
export const MAX_RECORDS = 20;

export interface MatchRecord {
  /** ISO8601。呼び出し側から注入する（保存関数を純粋に保つため） */
  readonly playedAt: string;
  readonly mode: GameMode;
  readonly roundsPerPlayer: number;
  readonly homeP1: number;
  readonly homeP2: number;
  /** 引き分けは null */
  readonly winner: PlayerId | null;
}

export interface Standings {
  readonly total: number;
  readonly p1Wins: number;
  readonly p2Wins: number;
  readonly draws: number;
}

function isMatchRecord(v: unknown): v is MatchRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r['playedAt'] === 'string' &&
    (r['mode'] === 'pvp' || r['mode'] === 'cpu') &&
    typeof r['roundsPerPlayer'] === 'number' &&
    typeof r['homeP1'] === 'number' &&
    typeof r['homeP2'] === 'number' &&
    (r['winner'] === null || r['winner'] === 'P1' || r['winner'] === 'P2')
  );
}

/** 壊れたデータは黙って捨てる（AC-16-3） */
export function parseRecords(raw: string | null): readonly MatchRecord[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isMatchRecord);
  } catch {
    return [];
  }
}

/** 新しい記録を先頭に足し、上限で切り詰める（AC-16-4）。純粋関数。 */
export function appendRecord(
  existing: readonly MatchRecord[],
  record: MatchRecord,
): readonly MatchRecord[] {
  return [record, ...existing].slice(0, MAX_RECORDS);
}

export function standingsOf(records: readonly MatchRecord[]): Standings {
  let p1Wins = 0;
  let p2Wins = 0;
  let draws = 0;
  for (const r of records) {
    if (r.winner === 'P1') p1Wins += 1;
    else if (r.winner === 'P2') p2Wins += 1;
    else draws += 1;
  }
  return { total: records.length, p1Wins, p2Wins, draws };
}

// --- I/O（ここだけが localStorage に触れる） ---

export function loadRecords(): readonly MatchRecord[] {
  try {
    return parseRecords(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function saveRecord(record: MatchRecord): readonly MatchRecord[] {
  const next = appendRecord(loadRecords(), record);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 保存できなくても遊べる。
  }
  return next;
}

export function clearRecords(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 無視
  }
}
