/**
 * 対応: FR-16（スコア履歴・要件⑧） AC-16-1 〜 AC-16-4
 * I/O を伴わない純粋関数部分を検証する。
 */

import { describe, expect, it } from 'vitest';
import {
  MAX_RECORDS,
  appendRecord,
  parseRecords,
  standingsOf,
  type MatchRecord,
} from './storage';

const rec = (winner: MatchRecord['winner'], i = 0): MatchRecord => ({
  playedAt: `2026-08-05T00:00:0${i % 10}.000Z`,
  mode: 'pvp',
  roundsPerPlayer: 10,
  homeP1: 150_000_000,
  homeP2: 130_000_000,
  winner,
});

describe('FR-16 スコア履歴', () => {
  it('AC-16-3: null / 壊れた JSON / 配列でない JSON は空配列になる（例外を投げない）', () => {
    expect(parseRecords(null)).toEqual([]);
    expect(parseRecords('')).toEqual([]);
    expect(parseRecords('{ broken')).toEqual([]);
    expect(parseRecords('{"a":1}')).toEqual([]);
    expect(parseRecords('"text"')).toEqual([]);
    expect(parseRecords('null')).toEqual([]);
  });

  it('AC-16-3: 配列内の不正な要素だけを捨て、正しい要素は残す', () => {
    const raw = JSON.stringify([rec('P1'), { junk: true }, null, 42, rec('P2', 1)]);
    const parsed = parseRecords(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.winner).toBe('P1');
    expect(parsed[1]?.winner).toBe('P2');
  });

  it('AC-16-1: 保存した内容がそのまま読み戻せる', () => {
    const r = rec(null);
    const parsed = parseRecords(JSON.stringify([r]));
    expect(parsed[0]).toEqual(r);
  });

  it('AC-16-4: 上限を超えると古いものから捨てられ、新しい記録が先頭に来る', () => {
    let list: readonly MatchRecord[] = [];
    for (let i = 0; i < MAX_RECORDS + 7; i += 1) {
      list = appendRecord(list, { ...rec('P1'), roundsPerPlayer: i });
    }
    expect(list).toHaveLength(MAX_RECORDS);
    expect(list[0]?.roundsPerPlayer).toBe(MAX_RECORDS + 6); // 最新
    expect(list[MAX_RECORDS - 1]?.roundsPerPlayer).toBe(7); // 0〜6 は捨てられた
  });

  it('appendRecord は引数の配列を破壊しない', () => {
    const original: readonly MatchRecord[] = [rec('P1')];
    const next = appendRecord(original, rec('P2'));
    expect(original).toHaveLength(1);
    expect(next).toHaveLength(2);
  });

  it('AC-16-2: 戦績が正しく集計される', () => {
    const list = [rec('P1'), rec('P1'), rec('P2'), rec(null), rec(null), rec(null)];
    expect(standingsOf(list)).toEqual({ total: 6, p1Wins: 2, p2Wins: 1, draws: 3 });
    expect(standingsOf([])).toEqual({ total: 0, p1Wins: 0, p2Wins: 0, draws: 0 });
  });
});
