/**
 * docs/02-requirements.md の AC を 1対1 で変換したテスト。
 * 対応: FR-03（密輸額バリデーション） / FR-06（コール3択） / FR-19（canDoubt）
 */

import { describe, expect, it } from 'vitest';
import {
  availableCalls,
  canDoubt,
  inspectorOf,
  judgeOutcome,
  maxSmuggleFor,
  penaltyFor,
  smugglerOf,
  validateSmuggle,
} from './rules';
import { newGame, unwrap, unwrapErr, withAccounts } from './testHelpers';

describe('FR-03 密輸額の入力', () => {
  it('AC-03-1: 密輸額 0 は受理される（0匹は合法手）', () => {
    expect(unwrap(validateSmuggle(newGame(), 0))).toBe(0);
  });

  it('AC-03-2: 上限ちょうど 1億匹は受理される', () => {
    expect(unwrap(validateSmuggle(newGame(), 100_000_000))).toBe(100_000_000);
  });

  it('AC-03-3: 1億匹 + 1匹 は AMOUNT_OVER_LIMIT で拒否される', () => {
    expect(unwrapErr(validateSmuggle(newGame(), 100_000_001)).code).toBe('AMOUNT_OVER_LIMIT');
  });

  it('AC-03-4: 相手国口座ちょうど（3000万匹）は受理される', () => {
    const s = withAccounts(newGame(), { P1: { foreign: 30_000_000 } });
    expect(unwrap(validateSmuggle(s, 30_000_000))).toBe(30_000_000);
  });

  it('AC-03-5: 相手国口座を1匹超えると AMOUNT_OVER_BALANCE で拒否される', () => {
    const s = withAccounts(newGame(), { P1: { foreign: 30_000_000 } });
    expect(unwrapErr(validateSmuggle(s, 30_000_001)).code).toBe('AMOUNT_OVER_BALANCE');
  });

  it('AC-03-6: 負値は AMOUNT_NEGATIVE で拒否される', () => {
    expect(unwrapErr(validateSmuggle(newGame(), -1)).code).toBe('AMOUNT_NEGATIVE');
  });

  it('AC-03-7: 非整数（小数 / NaN / Infinity）は AMOUNT_NOT_INTEGER で拒否される', () => {
    for (const bad of [1000.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(unwrapErr(validateSmuggle(newGame(), bad)).code).toBe('AMOUNT_NOT_INTEGER');
    }
  });

  it('maxSmuggleFor は min(1億, 相手国口座) を返す', () => {
    expect(maxSmuggleFor(newGame())).toBe(100_000_000);
    expect(maxSmuggleFor(withAccounts(newGame(), { P1: { foreign: 7_000_000 } }))).toBe(7_000_000);
  });
});

describe('FR-06 コール3択と無効化', () => {
  it('AC-06-1: 2500万 / 5000万 / 1億 の3件がこの順で返る', () => {
    expect(availableCalls(newGame()).map((c) => c.value)).toEqual([
      25_000_000, 50_000_000, 100_000_000,
    ]);
  });

  it('AC-06-2: 初期状態（査察官の自国口座1億 → 上限2億）では3択すべて有効', () => {
    expect(availableCalls(newGame()).every((c) => c.enabled)).toBe(true);
  });

  it('AC-06-3: 境界 — 査察官の自国口座 5000万（×2 = 1億ちょうど）なら3択すべて有効', () => {
    // roundIndex 0 の査察官は P2
    const s = withAccounts(newGame(), { P2: { home: 50_000_000 } });
    expect(availableCalls(s).map((c) => c.enabled)).toEqual([true, true, true]);
  });

  it('AC-06-4: 査察官の自国口座 49,999,999（×2 = 99,999,998）なら1億のみ無効', () => {
    const s = withAccounts(newGame(), { P2: { home: 49_999_999 } });
    expect(availableCalls(s).map((c) => c.enabled)).toEqual([true, true, false]);
  });

  it('AC-06-5: 査察官の自国口座 1200万（×2 = 2400万）なら3択すべて無効', () => {
    const s = withAccounts(newGame(), { P2: { home: 12_000_000 } });
    expect(availableCalls(s).map((c) => c.enabled)).toEqual([false, false, false]);
  });

  it('無効な選択肢には理由が入り、有効な選択肢の reason は null', () => {
    const calls = availableCalls(withAccounts(newGame(), { P2: { home: 49_999_999 } }));
    expect(calls[0]?.reason).toBeNull();
    expect(typeof calls[2]?.reason).toBe('string');
  });
});

describe('FR-19 有効なコールが無い場合はダウト不可', () => {
  it('AC-19-1: 3択すべて無効なら canDoubt は false', () => {
    expect(canDoubt(withAccounts(newGame(), { P2: { home: 12_000_000 } }))).toBe(false);
  });

  it('1つでも有効なら canDoubt は true', () => {
    expect(canDoubt(withAccounts(newGame(), { P2: { home: 12_500_000 } }))).toBe(true);
  });
});

describe('ペナルティ額と勝敗規則', () => {
  it('AC-08-3: ペナルティは必ず整数で、3択それぞれの 50% になる', () => {
    expect(penaltyFor(25_000_000)).toBe(12_500_000);
    expect(penaltyFor(50_000_000)).toBe(25_000_000);
    expect(penaltyFor(100_000_000)).toBe(50_000_000);
    for (const call of [25_000_000, 50_000_000, 100_000_000] as const) {
      expect(Number.isInteger(penaltyFor(call))).toBe(true);
    }
  });

  it('AC-07-2: コール額 == 密輸額 は査察官の勝ち（≧ である）', () => {
    expect(judgeOutcome(25_000_000, 25_000_000)).toBe('inspector-win');
  });

  it('コール額 > 密輸額 は査察官の勝ち / コール額 < 密輸額 は密輸人の勝ち', () => {
    expect(judgeOutcome(20_000_000, 25_000_000)).toBe('inspector-win');
    expect(judgeOutcome(25_000_001, 25_000_000)).toBe('smuggler-win');
  });
});

describe('AC-02-3 密輸人の交代', () => {
  it('偶数ラウンドは先攻、奇数ラウンドは後攻が密輸人', () => {
    const g = newGame(10, 'P1');
    expect(smugglerOf({ ...g, roundIndex: 0 })).toBe('P1');
    expect(inspectorOf({ ...g, roundIndex: 0 })).toBe('P2');
    expect(smugglerOf({ ...g, roundIndex: 1 })).toBe('P2');
    expect(inspectorOf({ ...g, roundIndex: 1 })).toBe('P1');
    expect(smugglerOf({ ...g, roundIndex: 2 })).toBe('P1');
  });

  it('先攻を P2 にすると入れ替わる', () => {
    const g = newGame(10, 'P2');
    expect(smugglerOf({ ...g, roundIndex: 0 })).toBe('P2');
    expect(smugglerOf({ ...g, roundIndex: 1 })).toBe('P1');
  });
});
