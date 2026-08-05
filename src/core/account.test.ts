/**
 * 対応: FR-09（ペナルティ支払いの残高不足 / CLAUDE.md §1.4 確定仕様）
 */

import { describe, expect, it } from 'vitest';
import { createAccounts, moveForeignToHome, seizeToInspector, totalOf, transferPenalty } from './account';
import { INITIAL_FOREIGN, INITIAL_HOME, TOTAL_PER_PLAYER } from './types';

describe('FR-01 初期口座', () => {
  it('AC-01-1: 自国1億匹 / 相手国3億匹 / 合計4億匹', () => {
    const a = createAccounts();
    expect(a.home).toBe(INITIAL_HOME);
    expect(a.foreign).toBe(INITIAL_FOREIGN);
    expect(totalOf(a)).toBe(TOTAL_PER_PLAYER);
    expect(totalOf(a)).toBe(400_000_000);
  });
});

describe('口座操作の純粋性', () => {
  it('moveForeignToHome は引数を破壊しない', () => {
    const a = createAccounts();
    const snapshot = { ...a };
    moveForeignToHome(a, 10_000_000);
    expect(a).toEqual(snapshot);
  });

  it('transferPenalty は引数を破壊しない', () => {
    const from = createAccounts();
    const to = createAccounts();
    const snapFrom = { ...from };
    const snapTo = { ...to };
    transferPenalty(from, to, 25_000_000);
    expect(from).toEqual(snapFrom);
    expect(to).toEqual(snapTo);
  });

  it('moveForeignToHome は相手国から自国へ移すだけで総額を変えない', () => {
    const a = moveForeignToHome(createAccounts(), 12_345_678);
    expect(a.home).toBe(112_345_678);
    expect(a.foreign).toBe(287_654_322);
    expect(totalOf(a)).toBe(TOTAL_PER_PLAYER);
  });

  it('seizeToInspector は密輸人の相手国口座から査察官の自国口座へ移す', () => {
    const r = seizeToInspector(createAccounts(), createAccounts(), 20_000_000);
    expect(r.smuggler).toEqual({ home: 100_000_000, foreign: 280_000_000 });
    expect(r.inspector).toEqual({ home: 120_000_000, foreign: 300_000_000 });
  });
});

describe('FR-09 ペナルティ残高不足【確定仕様: 残高上限で移動・負にしない】', () => {
  it('残高が足りていれば要求額どおり移動する', () => {
    const r = transferPenalty(
      { home: 100_000_000, foreign: 300_000_000 },
      { home: 100_000_000, foreign: 300_000_000 },
      25_000_000,
    );
    expect(r.paid).toBe(25_000_000);
    expect(r.from.home).toBe(75_000_000);
    expect(r.to.home).toBe(125_000_000);
  });

  it('AC-09-1: 残高1000万 / 要求2500万 なら 1000万だけ移動する', () => {
    const r = transferPenalty(
      { home: 10_000_000, foreign: 300_000_000 },
      { home: 100_000_000, foreign: 300_000_000 },
      25_000_000,
    );
    expect(r.paid).toBe(10_000_000);
    expect(r.from.home).toBe(0);
    expect(r.to.home).toBe(110_000_000);
  });

  it('AC-09-2: 支払元の自国口座は負にならない', () => {
    const r = transferPenalty(
      { home: 10_000_000, foreign: 300_000_000 },
      { home: 100_000_000, foreign: 300_000_000 },
      50_000_000,
    );
    expect(r.from.home).toBeGreaterThanOrEqual(0);
    expect(r.from.home).toBe(0);
  });

  it('AC-09-3: 残高0なら1匹も移動しない', () => {
    const r = transferPenalty(
      { home: 0, foreign: 300_000_000 },
      { home: 100_000_000, foreign: 300_000_000 },
      12_500_000,
    );
    expect(r.paid).toBe(0);
    expect(r.from.home).toBe(0);
    expect(r.to.home).toBe(100_000_000);
  });

  it('ペナルティは相手国口座には一切手を付けない', () => {
    const r = transferPenalty(
      { home: 10_000_000, foreign: 300_000_000 },
      { home: 100_000_000, foreign: 250_000_000 },
      50_000_000,
    );
    expect(r.from.foreign).toBe(300_000_000);
    expect(r.to.foreign).toBe(250_000_000);
  });

  it('部分支払いでも両者の総額の和は保存される', () => {
    const from = { home: 10_000_000, foreign: 300_000_000 };
    const to = { home: 100_000_000, foreign: 300_000_000 };
    const before = totalOf(from) + totalOf(to);
    const r = transferPenalty(from, to, 50_000_000);
    expect(totalOf(r.from) + totalOf(r.to)).toBe(before);
  });
});
