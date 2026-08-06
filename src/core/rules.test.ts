/**
 * docs/02-requirements.md の AC を 1対1 で変換したテスト。
 * 対応: FR-03（密輸額バリデーション） / FR-06（コール3択） / FR-19（canDoubt）
 */

import { describe, expect, it } from 'vitest';
import {
  availableCalls,
  availableSmuggles,
  canDoubt,
  maxSmuggleOptionFor,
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

  it('AC-03-4: 自国口座ちょうど（5000万匹）は受理される', () => {
    const s = withAccounts(newGame(), { P1: { home: 50_000_000 } });
    expect(unwrap(validateSmuggle(s, 50_000_000))).toBe(50_000_000);
  });

  it('AC-03-5: 自国口座を超える選択肢は AMOUNT_OVER_BALANCE で拒否される', () => {
    const s = withAccounts(newGame(), { P1: { home: 50_000_000 } });
    expect(unwrapErr(validateSmuggle(s, 100_000_000)).code).toBe('AMOUNT_OVER_BALANCE');
  });

  it('AC-03-8: 4択にない額は AMOUNT_NOT_ALLOWED で拒否される', () => {
    for (const bad of [1, 10_000_000, 25_000_001, 30_000_000, 60_000_000, 99_999_999]) {
      expect(unwrapErr(validateSmuggle(newGame(), bad)).code).toBe('AMOUNT_NOT_ALLOWED');
    }
  });

  it('AC-03-9: 4択（0 / 2500万 / 5000万 / 1億）はすべて受理される', () => {
    for (const good of [0, 25_000_000, 50_000_000, 100_000_000]) {
      expect(unwrap(validateSmuggle(newGame(), good))).toBe(good);
    }
  });

  it('AC-03-6: 負値は AMOUNT_NEGATIVE で拒否される', () => {
    expect(unwrapErr(validateSmuggle(newGame(), -1)).code).toBe('AMOUNT_NEGATIVE');
  });

  it('AC-03-7: 非整数（小数 / NaN / Infinity）は AMOUNT_NOT_INTEGER で拒否される', () => {
    for (const bad of [1000.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(unwrapErr(validateSmuggle(newGame(), bad)).code).toBe('AMOUNT_NOT_INTEGER');
    }
  });

  it('maxSmuggleFor は min(1億, 自国口座) を返す', () => {
    expect(maxSmuggleFor(newGame())).toBe(100_000_000);
    expect(maxSmuggleFor(withAccounts(newGame(), { P1: { home: 7_000_000 } }))).toBe(7_000_000);
  });
});

describe('密輸4択の可否（CLAUDE.md §1.3）', () => {
  it('4択が 0 / 2500万 / 5000万 / 1億 の順で返る', () => {
    expect(availableSmuggles(newGame()).map((s) => s.value)).toEqual([
      0, 25_000_000, 50_000_000, 100_000_000,
    ]);
  });

  it('自国口座が潤沢なら4択すべて有効', () => {
    expect(availableSmuggles(newGame()).every((s) => s.enabled)).toBe(true);
  });

  it('残高が足りない選択肢だけが無効になる', () => {
    const cases: ReadonlyArray<readonly [number, readonly boolean[]]> = [
      [1_000_000_000, [true, true, true, true]],
      [100_000_000, [true, true, true, true]],
      [99_999_999, [true, true, true, false]],
      [50_000_000, [true, true, true, false]],
      [49_999_999, [true, true, false, false]],
      [25_000_000, [true, true, false, false]],
      [24_999_999, [true, false, false, false]],
      [0, [true, false, false, false]],
    ];
    for (const [home, expected] of cases) {
      const s = withAccounts(newGame(), { P1: { home } });
      expect(availableSmuggles(s).map((o) => o.enabled), `home=${home}`).toEqual([...expected]);
    }
  });

  it('0匹は原資が尽きても常に選べる', () => {
    const s = withAccounts(newGame(), { P1: { home: 0 } });
    expect(availableSmuggles(s)[0]).toEqual({ value: 0, enabled: true, reason: null });
    expect(maxSmuggleOptionFor(s)).toBe(0);
  });

  it('maxSmuggleOptionFor は選べる最大の選択肢を返す', () => {
    expect(maxSmuggleOptionFor(newGame())).toBe(100_000_000);
    expect(maxSmuggleOptionFor(withAccounts(newGame(), { P1: { home: 60_000_000 } }))).toBe(
      50_000_000,
    );
    expect(maxSmuggleOptionFor(withAccounts(newGame(), { P1: { home: 10_000_000 } }))).toBe(0);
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
  it('AC-08-3: ペナルティは【密輸額】の 50% で必ず整数', () => {
    expect(penaltyFor(0)).toBe(0);
    expect(penaltyFor(25_000_000)).toBe(12_500_000);
    expect(penaltyFor(50_000_000)).toBe(25_000_000);
    expect(penaltyFor(100_000_000)).toBe(50_000_000);
    for (const amount of [0, 25_000_000, 50_000_000, 100_000_000]) {
      expect(Number.isInteger(penaltyFor(amount))).toBe(true);
    }
  });

  it('AC-07-2: 密輸額 == コール額 は査察官の勝ち（≧ である）', () => {
    expect(judgeOutcome(25_000_000, 25_000_000)).toBe('inspector-win');
  });

  it('額がずれていれば、読み過ぎでも読み足りなくても外し', () => {
    // 読み足りない
    expect(judgeOutcome(100_000_000, 25_000_000)).toBe('smuggler-win');
    expect(judgeOutcome(50_000_000, 25_000_000)).toBe('smuggler-win');
    // 読み過ぎ
    expect(judgeOutcome(25_000_000, 50_000_000)).toBe('smuggler-win');
    expect(judgeOutcome(25_000_000, 100_000_000)).toBe('smuggler-win');
    // 0匹はどのコールにも一致しない
    expect(judgeOutcome(0, 25_000_000)).toBe('smuggler-win');
    // 言い当てたときだけ勝ち
    expect(judgeOutcome(50_000_000, 50_000_000)).toBe('inspector-win');
    expect(judgeOutcome(100_000_000, 100_000_000)).toBe('inspector-win');
  });
});

describe('AC-02-3 密輸人の交代', () => {
  it('偶数ラウンドは先攻、奇数ラウンドは後攻が密輸人', () => {
    const g = newGame(10, 1_000_000_000, 'P1');
    expect(smugglerOf({ ...g, roundIndex: 0 })).toBe('P1');
    expect(inspectorOf({ ...g, roundIndex: 0 })).toBe('P2');
    expect(smugglerOf({ ...g, roundIndex: 1 })).toBe('P2');
    expect(inspectorOf({ ...g, roundIndex: 1 })).toBe('P1');
    expect(smugglerOf({ ...g, roundIndex: 2 })).toBe('P1');
  });

  it('先攻を P2 にすると入れ替わる', () => {
    const g = newGame(10, 1_000_000_000, 'P2');
    expect(smugglerOf({ ...g, roundIndex: 0 })).toBe('P2');
    expect(smugglerOf({ ...g, roundIndex: 1 })).toBe('P1');
  });
});
