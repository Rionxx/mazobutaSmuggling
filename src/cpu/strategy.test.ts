/**
 * 対応: FR-18（CPU対戦・要件⑧） AC-18-2 〜 AC-18-5
 *
 * 最重要: CPU は **合法手しか返さない**。
 * 「core が拒否しないこと」を全数に近い試行で確認する。
 */

import { describe, expect, it } from 'vitest';
import { doubt, isFinished, nextRound, pass, revealToInspector, submitSmuggle } from '../core/game';
import { availableCalls, availableSmuggles, canDoubt, maxSmuggleOptionFor } from '../core/rules';
import { allNonNegative, grandTotal, newGame, withAccounts } from '../core/testHelpers';
import { TOTAL_PER_PLAYER, type GameState } from '../core/types';
import { decideInspection, decideSmuggle, makeRng } from './strategy';

const GRAND_TOTAL = TOTAL_PER_PLAYER * 2;

/** CPU 同士で1ゲームを最後まで進める。違法手があれば unwrap で落ちる。 */
function playFullGame(rounds: 10 | 15 | 20, seed: number): GameState {
  const rng = makeRng(seed);
  let s: GameState = newGame(rounds);
  let guard = 0;

  while (!isFinished(s)) {
    guard += 1;
    if (guard > 200) throw new Error('game did not terminate');

    const amount = decideSmuggle(s, rng);
    const submitted = submitSmuggle(s, amount);
    expect(submitted.ok, `illegal smuggle: ${amount}`).toBe(true);
    if (!submitted.ok) throw new Error('unreachable');
    s = unwrapState(revealToInspector(submitted.value));

    const action = decideInspection(s, rng);
    if (action.kind === 'pass') {
      s = unwrapState(pass(s));
    } else {
      const r = doubt(s, action.call);
      expect(r.ok, `illegal call: ${action.call}`).toBe(true);
      if (!r.ok) throw new Error('unreachable');
      s = r.value;
    }

    expect(grandTotal(s)).toBe(GRAND_TOTAL);
    expect(allNonNegative(s)).toBe(true);
    s = unwrapState(nextRound(s));
  }
  return s;
}

function unwrapState(r: ReturnType<typeof pass>): GameState {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
}

describe('FR-18 CPU は合法手しか返さない', () => {
  it('AC-18-2: 密輸額は常に4択のうち有効なものから選ばれる', () => {
    const rng = makeRng(42);
    const states: GameState[] = [
      newGame(),
      withAccounts(newGame(), { P1: { foreign: 0 } }),
      withAccounts(newGame(), { P1: { foreign: 1 } }),
      withAccounts(newGame(), { P1: { foreign: 7_000_000 } }),
      withAccounts(newGame(), { P1: { foreign: 100_000_000 } }),
      withAccounts(newGame(), { P2: { home: 0 } }),
      withAccounts(newGame(), { P2: { home: 12_000_000 } }),
      withAccounts(newGame(), { P1: { home: 5_000_000 }, P2: { home: 300_000_000 } }),
    ];

    for (const base of states) {
      const allowed = availableSmuggles(base).filter((o) => o.enabled).map((o) => o.value);
      for (let i = 0; i < 300; i += 1) {
        const amount = decideSmuggle(base, rng);
        expect(Number.isInteger(amount)).toBe(true);
        expect(allowed, `amount=${amount}`).toContain(amount);
        expect(submitSmuggle(base, amount).ok).toBe(true);
      }
    }
  });

  it('AC-18-3: ダウトのコールは必ず有効な選択肢から選ばれる', () => {
    const rng = makeRng(7);
    for (const home of [12_500_000, 20_000_000, 25_000_000, 49_999_999, 50_000_000, 300_000_000]) {
      const base = withAccounts(newGame(), { P2: { home } });
      const inspecting = unwrapState(revealToInspector(unwrapState(submitSmuggle(base, 25_000_000))));
      for (let i = 0; i < 300; i += 1) {
        const action = decideInspection(inspecting, rng);
        if (action.kind === 'doubt') {
          const opt = availableCalls(inspecting).find((c) => c.value === action.call);
          expect(opt?.enabled, `call ${action.call} at home ${home}`).toBe(true);
          expect(doubt(inspecting, action.call).ok).toBe(true);
        }
      }
    }
  });

  it('AC-18-4: 有効なコールが1つも無ければ必ずパスする', () => {
    const rng = makeRng(99);
    for (const home of [0, 1, 12_000_000, 12_499_999]) {
      const base = withAccounts(newGame(), { P2: { home } });
      const inspecting = unwrapState(revealToInspector(unwrapState(submitSmuggle(base, 50_000_000))));
      expect(canDoubt(inspecting)).toBe(false);
      for (let i = 0; i < 200; i += 1) {
        expect(decideInspection(inspecting, rng).kind).toBe('pass');
      }
    }
  });

  it('AC-18-5: 同じシードなら同じ行動を返す（決定性）', () => {
    const g = newGame();
    const a = makeRng(2024);
    const b = makeRng(2024);
    for (let i = 0; i < 50; i += 1) {
      expect(decideSmuggle(g, a)).toBe(decideSmuggle(g, b));
    }

    const inspecting = unwrapState(revealToInspector(unwrapState(submitSmuggle(g, 50_000_000))));
    const c = makeRng(555);
    const d = makeRng(555);
    for (let i = 0; i < 50; i += 1) {
      expect(decideInspection(inspecting, c)).toEqual(decideInspection(inspecting, d));
    }
  });

  it('異なるシードでは行動が分かれる（固定行動ではない）', () => {
    const g = newGame();
    const results = new Set<number>();
    for (let seed = 1; seed <= 80; seed += 1) {
      results.add(decideSmuggle(g, makeRng(seed * 131)));
    }
    // 4択なので最低でも3種類は出てほしい
    expect(results.size).toBeGreaterThanOrEqual(3);
  });
});

describe('CPU 同士で完走できる', () => {
  it('10 / 15 / 20 ターンを複数シードで最後まで進行し、不変条件を保つ', () => {
    for (const rounds of [10, 15, 20] as const) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const s = playFullGame(rounds, seed * 977);
        expect(s.phase).toBe('finished');
        expect(s.history).toHaveLength(rounds * 2);
        expect(grandTotal(s)).toBe(GRAND_TOTAL);
        expect(allNonNegative(s)).toBe(true);
      }
    }
  });

  it('CPU は 0匹密輸も大口密輸も混ぜてくる（戦略が単調でない）', () => {
    const amounts: number[] = [];
    const rng = makeRng(31337);
    let s: GameState = newGame(20);
    while (!isFinished(s)) {
      const amount = decideSmuggle(s, rng);
      amounts.push(amount);
      s = unwrapState(revealToInspector(unwrapState(submitSmuggle(s, amount))));
      const action = decideInspection(s, rng);
      s = action.kind === 'pass' ? unwrapState(pass(s)) : unwrapState(doubt(s, action.call));
      s = unwrapState(nextRound(s));
    }
    expect(amounts.some((a) => a === 0)).toBe(true);
    expect(amounts.some((a) => a > 25_000_000)).toBe(true);
    expect(new Set(amounts).size).toBeGreaterThanOrEqual(3);
  });

  it('査察官がダウトできない状況では密輸人が選べる最大額を運ぶ', () => {
    const base = withAccounts(newGame(), { P2: { home: 0 } });
    expect(canDoubt(base)).toBe(false);
    const rng = makeRng(1);
    for (let i = 0; i < 50; i += 1) {
      expect(decideSmuggle(base, rng)).toBe(maxSmuggleOptionFor(base));
    }
  });

  it('原資が尽きていれば 0匹しか出せない', () => {
    const base = withAccounts(newGame(), { P1: { foreign: 0 } });
    const rng = makeRng(5);
    for (let i = 0; i < 50; i += 1) {
      expect(decideSmuggle(base, rng)).toBe(0);
    }
  });
});
