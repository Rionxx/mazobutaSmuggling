/**
 * 対応: FR-11（不変条件） / FR-13（純粋性）
 *
 * 不変条件:
 *   両者の (自国口座 + 相手国口座) の総和 = 初期総額 8億匹
 * これは全判定分岐と、全ラウンド通しの進行で維持されねばならない。
 */

import { describe, expect, it } from 'vitest';
import {
  chooseDoubt,
  createGame,
  doubt,
  isFinished,
  judgeWinner,
  nextRound,
  pass,
  submitSmuggle,
} from './game';
import { availableCalls, availableSmuggles, canDoubt, maxSmuggleFor, smugglerOf } from './rules';
import { CALL_OPTIONS, type CallOption, type GameState } from './types';
import {
  allNonNegative,
  grandTotal,
  newGame,
  playDoubt,
  playPass,
  toInspect,
  unwrap,
  withAccounts,
} from './testHelpers';

const GRAND_TOTAL = 1_000_000_000 * 2; // 総額10億 × 2人 = 20億匹

/** 決定的な擬似乱数（テストを再現可能にする） */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

describe('FR-11 不変条件: 総額の保存', () => {
  it('AC-11-1: 初期状態で 20億匹', () => {
    expect(grandTotal(newGame())).toBe(GRAND_TOTAL);
    expect(GRAND_TOTAL).toBe(2_000_000_000);
  });

  it('AC-11-1: パス後も総額が保存される', () => {
    for (const amount of [0, 25_000_000, 50_000_000, 100_000_000]) {
      expect(grandTotal(playPass(newGame(), amount))).toBe(GRAND_TOTAL);
    }
  });

  it('AC-11-1: ダウト（査察官の勝ち）後も総額が保存される', () => {
    for (const amount of [25_000_000, 50_000_000, 100_000_000] as const) {
      const s = playDoubt(newGame(), amount, amount);
      expect(s.lastResult?.outcome).toBe('inspector-win');
      expect(grandTotal(s)).toBe(GRAND_TOTAL);
    }
  });

  it('AC-11-1: ダウト（査察官が外した + ペナルティ）後も総額が保存される', () => {
    for (const [amount, call] of [
      [0, 25_000_000],
      [25_000_000, 50_000_000],
      [50_000_000, 100_000_000],
      [25_000_000, 100_000_000],
      [100_000_000, 25_000_000],
      [100_000_000, 50_000_000],
    ] as const) {
      const s = playDoubt(newGame(), amount, call);
      expect(s.lastResult?.outcome).toBe('smuggler-win');
      expect(grandTotal(s)).toBe(GRAND_TOTAL);
    }
  });

  it('AC-11-1: ペナルティ支払い後も総額は保存される', () => {
    // withAccounts は口座を差し替えるため総額が変わる。
    // ここではラウンド前後で総額が変化しないことを検証する。
    const g = withAccounts(newGame(), { P2: { home: 60_000_000 } });
    const before = grandTotal(g);
    // 密輸 5000万 < コール 1億 → 査察官が外す。ペナルティ = 5000万 の半分 = 2500万
    const s = playDoubt(g, 50_000_000, 100_000_000);
    expect(s.lastResult?.penaltyPaid).toBe(25_000_000);
    expect(s.accounts.P2.home).toBe(35_000_000);
    expect(grandTotal(s)).toBe(before);
  });

  it('D-1: 言い当て方式では、ペナルティの残高不足が実際に起こりうる', () => {
    // コール上限（call ≦ 査察官.home × 2）は**コール額**に対する制約。
    // 一方ペナルティは**密輸額**の 50% なので、低いコールで大きな密輸を外すと
    // 支払い能力を超える。かつては到達しない防御的仕様だったが、今は現実に起きる。
    //
    // 査察官の自国口座 1250万 → 2500万コールのみ可能。
    // そこへ 1億の密輸を外すと、ペナルティ要求は 5000万。
    const g = withAccounts(newGame(), { P2: { home: 12_500_000 } });
    const before = grandTotal(g);
    const s = playDoubt(g, 100_000_000, 25_000_000);

    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.penaltyRequested).toBe(50_000_000);
    // 残高を上限として打ち切られる（CLAUDE.md §1.4 確定仕様）
    expect(s.lastResult?.penaltyPaid).toBe(12_500_000);
    expect(s.accounts.P2.home).toBe(0);
    expect(s.accounts.P2.home).toBeGreaterThanOrEqual(0);
    // 打ち切られても総額は保存される
    expect(grandTotal(s)).toBe(before);
  });

  it('D-1: 残高が足りていれば要求額どおり支払われる', () => {
    const g = withAccounts(newGame(), { P2: { home: 60_000_000 } });
    const s = playDoubt(g, 100_000_000, 25_000_000);
    expect(s.lastResult?.penaltyRequested).toBe(50_000_000);
    expect(s.lastResult?.penaltyPaid).toBe(50_000_000);
    expect(s.accounts.P2.home).toBe(10_000_000);
  });

  it('AC-11-2 / AC-11-3: 10/15/20 × 総額3択 をランダムに通しても総額と非負性が保たれる', () => {
    for (const rounds of [10, 15, 20] as const) {
      for (const total of [1_000_000_000, 3_000_000_000, 5_000_000_000] as const) {
       for (let seed = 1; seed <= 8; seed += 1) {
        const rng = makeRng(seed * 7919 + rounds);
        const expectedTotal = total * 2;
        let s: GameState = newGame(rounds, total);

        while (!isFinished(s)) {
          // 密輸額: 選べる4択からランダムに選ぶ
          const options = availableSmuggles(s).filter((o) => o.enabled);
          const picked = options[Math.floor(rng() * options.length)];
          expect(picked).toBeDefined();

          s = toInspect(s, picked!.value);
          expect(grandTotal(s)).toBe(expectedTotal);

          if (canDoubt(s) && rng() < 0.5) {
            const enabled = availableCalls(s).filter((c) => c.enabled);
            const picked = enabled[Math.floor(rng() * enabled.length)];
            expect(picked).toBeDefined();
            s = unwrap(doubt(s, picked!.value));
          } else {
            s = unwrap(pass(s));
          }

          expect(grandTotal(s)).toBe(expectedTotal);
          expect(allNonNegative(s)).toBe(true);
          s = unwrap(nextRound(s));
        }

        expect(s.history).toHaveLength(rounds * 2);
        expect(grandTotal(s)).toBe(expectedTotal);
        expect(allNonNegative(s)).toBe(true);

        // 勝敗は第三国口座のみで決まる
        const w = judgeWinner(s);
        if (w.kind === 'draw') {
          expect(s.accounts.P1.third).toBe(s.accounts.P2.third);
        } else {
          const other = w.playerId === 'P1' ? 'P2' : 'P1';
          expect(s.accounts[w.playerId].third).toBeGreaterThan(s.accounts[other].third);
        }
       }
      }
    }
  });

  it('AC-11-3: 全口座は常に非負（金額は整数）', () => {
    const s = playDoubt(newGame(), 50_000_000, 100_000_000);
    expect(allNonNegative(s)).toBe(true);
    for (const id of ['P1', 'P2'] as const) {
      expect(Number.isInteger(s.accounts[id].home)).toBe(true);
      expect(Number.isInteger(s.accounts[id].third)).toBe(true);
    }
  });
});

describe('FR-13 純粋性', () => {
  const snapshot = (s: GameState) => JSON.parse(JSON.stringify(s)) as unknown;

  it('AC-13-1: core の公開関数は引数 state を破壊しない', () => {
    const g = newGame(10);
    const before = snapshot(g);

    submitSmuggle(g, 25_000_000);
    createGame(15, 3_000_000_000);
    availableCalls(g);
    canDoubt(g);
    maxSmuggleFor(g);
    smugglerOf(g);
    judgeWinner(g);
    expect(snapshot(g)).toEqual(before);

    const inspecting = toInspect(newGame(10), 50_000_000);
    const beforeInspect = snapshot(inspecting);
    pass(inspecting);
    doubt(inspecting, 50_000_000);
    doubt(inspecting, 100_000_000);
    chooseDoubt(inspecting);
    expect(snapshot(inspecting)).toEqual(beforeInspect);

    const settled = playDoubt(newGame(10), 50_000_000, 100_000_000);
    const beforeSettled = snapshot(settled);
    nextRound(settled);
    expect(snapshot(settled)).toEqual(beforeSettled);
  });

  it('AC-13-1: history 配列も破壊されない（新しい配列が作られる）', () => {
    const s = playPass(newGame(10), 25_000_000);
    const t = unwrap(nextRound(s));
    const u = playPass(t, 50_000_000);
    expect(s.history).toHaveLength(1);
    expect(u.history).toHaveLength(2);
    expect(u.history).not.toBe(s.history);
  });

  it('AC-13-2: 同じ入力に対して常に同じ結果を返す（乱数・日付に依存しない）', () => {
    const g = toInspect(newGame(10), 50_000_000);
    const a = unwrap(doubt(g, 100_000_000));
    const b = unwrap(doubt(g, 100_000_000));
    expect(a).toEqual(b);

    for (const call of CALL_OPTIONS as readonly CallOption[]) {
      expect(availableCalls(g).find((c) => c.value === call)).toEqual(
        availableCalls(g).find((c) => c.value === call),
      );
    }
  });
});
