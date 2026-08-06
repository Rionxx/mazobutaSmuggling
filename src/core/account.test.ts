/**
 * 対応: FR-01（初期状態）/ FR-09（ペナルティの残高不足 / CLAUDE.md §1.4 確定仕様）
 *
 * v0.3.0 で口座の向きが反転した:
 *   自国口座 = 原資（開始時に総額の全部・勝敗に含まない）
 *   第三国口座 = 到達先（開始時 0・ここで勝敗が決まる）
 */

import { describe, expect, it } from 'vitest';
import { createAccounts, moveHomeToThird, seizeToInspector, totalOf, transferPenalty } from './account';
import { TOTAL_CHOICES } from './types';

describe('FR-01 初期口座', () => {
  it('AC-01-1: 開始時は総額のすべてが自国口座にあり、第三国口座は 0', () => {
    for (const total of TOTAL_CHOICES) {
      const a = createAccounts(total);
      expect(a.home).toBe(total);
      expect(a.third).toBe(0);
      expect(totalOf(a)).toBe(total);
    }
  });

  it('AC-01-2: 総額は 10億 / 30億 / 50億 の3択', () => {
    expect(TOTAL_CHOICES).toEqual([1_000_000_000, 3_000_000_000, 5_000_000_000]);
  });
});

describe('口座操作の純粋性', () => {
  it('moveHomeToThird は引数を破壊しない', () => {
    const a = createAccounts(1_000_000_000);
    const snapshot = { ...a };
    moveHomeToThird(a, 100_000_000);
    expect(a).toEqual(snapshot);
  });

  it('transferPenalty は引数を破壊しない', () => {
    const from = createAccounts(1_000_000_000);
    const to = createAccounts(1_000_000_000);
    const snapFrom = { ...from };
    const snapTo = { ...to };
    transferPenalty(from, to, 25_000_000);
    expect(from).toEqual(snapFrom);
    expect(to).toEqual(snapTo);
  });

  it('moveHomeToThird は自国 → 第三国へ移すだけで総額を変えない', () => {
    const a = moveHomeToThird(createAccounts(1_000_000_000), 100_000_000);
    expect(a.home).toBe(900_000_000);
    expect(a.third).toBe(100_000_000);
    expect(totalOf(a)).toBe(1_000_000_000);
  });

  it('seizeToInspector は密輸人の自国口座から査察官の第三国口座へ移す', () => {
    const r = seizeToInspector(
      createAccounts(1_000_000_000),
      createAccounts(1_000_000_000),
      50_000_000,
    );
    expect(r.smuggler).toEqual({ home: 950_000_000, third: 0 });
    expect(r.inspector).toEqual({ home: 1_000_000_000, third: 50_000_000 });
    // 没収分は査察官の勝敗口座に入る
    expect(totalOf(r.smuggler) + totalOf(r.inspector)).toBe(2_000_000_000);
  });
});

describe('FR-09 ペナルティ【確定仕様: 残高上限で移動・負にしない】', () => {
  const rich = (): ReturnType<typeof createAccounts> => ({ home: 1_000_000_000, third: 0 });

  it('残高が足りていれば要求額どおり、査察官の自国口座から密輸人の第三国口座へ移る', () => {
    const r = transferPenalty(rich(), rich(), 25_000_000);
    expect(r.paid).toBe(25_000_000);
    expect(r.from.home).toBe(975_000_000);
    expect(r.from.third).toBe(0);
    expect(r.to.third).toBe(25_000_000);
    expect(r.to.home).toBe(1_000_000_000);
  });

  it('AC-09-1: 残高1000万 / 要求2500万 なら 1000万だけ移動する', () => {
    const r = transferPenalty({ home: 10_000_000, third: 0 }, rich(), 25_000_000);
    expect(r.paid).toBe(10_000_000);
    expect(r.from.home).toBe(0);
    expect(r.to.third).toBe(10_000_000);
  });

  it('AC-09-2: 支払元の自国口座は負にならない', () => {
    const r = transferPenalty({ home: 10_000_000, third: 0 }, rich(), 50_000_000);
    expect(r.from.home).toBeGreaterThanOrEqual(0);
    expect(r.from.home).toBe(0);
  });

  it('AC-09-3: 残高0なら1匹も移動しない', () => {
    const r = transferPenalty({ home: 0, third: 500_000_000 }, rich(), 12_500_000);
    expect(r.paid).toBe(0);
    expect(r.from.home).toBe(0);
    expect(r.to.third).toBe(0);
  });

  it('ペナルティは査察官の第三国口座（勝敗口座）には手を付けない', () => {
    const r = transferPenalty(
      { home: 10_000_000, third: 400_000_000 },
      { home: 500_000_000, third: 200_000_000 },
      50_000_000,
    );
    expect(r.from.third).toBe(400_000_000);
    expect(r.to.home).toBe(500_000_000);
  });

  it('部分支払いでも両者の総額の和は保存される', () => {
    const from = { home: 10_000_000, third: 300_000_000 };
    const to = { home: 900_000_000, third: 100_000_000 };
    const before = totalOf(from) + totalOf(to);
    const r = transferPenalty(from, to, 50_000_000);
    expect(totalOf(r.from) + totalOf(r.to)).toBe(before);
  });
});
