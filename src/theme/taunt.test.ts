/**
 * 対応: FR-15（テーマ演出） / FR-17（罵倒演出強化・要件⑧）
 */

import { describe, expect, it } from 'vitest';
import { judgeWinner } from '../core/game';
import { newGame, playDoubt, playPass, withAccounts } from '../core/testHelpers';
import type { RoundResult } from '../core/types';
import { tauntForFinal, tauntForRound, tauntForShortPenalty, tauntForSmuggler } from './taunt';

const baseResult: RoundResult = {
  roundIndex: 0,
  smugglerId: 'P1',
  inspectorId: 'P2',
  caseAmount: 10_000_000,
  outcome: 'pass',
  call: null,
  seized: 0,
  smuggled: 10_000_000,
  penaltyRequested: 0,
  penaltyPaid: 0,
};

describe('FR-17 状況別の煽りテキスト', () => {
  it('AC-17-1: 0匹密輸には専用テキスト（tone = empty）が選ばれる', () => {
    const passed = tauntForRound({ ...baseResult, caseAmount: 0, smuggled: 0 });
    expect(passed.tone).toBe('empty');

    const doubted = tauntForRound({
      ...baseResult,
      caseAmount: 0,
      smuggled: 0,
      outcome: 'inspector-win',
      call: 25_000_000,
      seized: 0,
    });
    expect(doubted.tone).toBe('empty');
    expect(doubted.headline).not.toBe(passed.headline);
  });

  it('AC-17-2: 5000万匹以上の没収は大型没収テキストになる', () => {
    const big = tauntForRound({
      ...baseResult,
      caseAmount: 50_000_000,
      outcome: 'inspector-win',
      call: 50_000_000,
      seized: 50_000_000,
      smuggled: 0,
    });
    const small = tauntForRound({
      ...baseResult,
      caseAmount: 10_000_000,
      outcome: 'inspector-win',
      call: 25_000_000,
      seized: 10_000_000,
      smuggled: 0,
    });
    expect(big.tone).toBe('seize');
    expect(small.tone).toBe('seize');
    expect(big.headline).not.toBe(small.headline);
  });

  it('大型パスと小口パスで文言が変わる', () => {
    const big = tauntForRound({ ...baseResult, caseAmount: 100_000_000, smuggled: 100_000_000 });
    const small = tauntForRound({ ...baseResult, caseAmount: 25_000_000, smuggled: 25_000_000 });
    expect(big.tone).toBe('pass');
    expect(big.headline).not.toBe(small.headline);
  });

  it('コールを1段階だけ上回った密輸には「紙一重」系が選ばれる', () => {
    const narrow = tauntForRound({
      ...baseResult,
      caseAmount: 50_000_000,
      outcome: 'smuggler-win',
      call: 25_000_000,
      smuggled: 50_000_000,
      penaltyRequested: 12_500_000,
      penaltyPaid: 12_500_000,
    });
    const wide = tauntForRound({
      ...baseResult,
      caseAmount: 100_000_000,
      outcome: 'smuggler-win',
      call: 25_000_000,
      smuggled: 100_000_000,
      penaltyRequested: 12_500_000,
      penaltyPaid: 12_500_000,
    });
    expect(narrow.tone).toBe('smuggle');
    expect(narrow.headline).not.toBe(wide.headline);
  });

  it('AC-17-3: 大差 / 僅差 / 引き分け で決着テキストが変わる', () => {
    const g = newGame();

    const draw = tauntForFinal(g, judgeWinner(g));
    expect(draw.kind).toBe('draw');
    expect(draw.margin).toBe(0);

    const close = withAccounts(g, { P1: { home: 110_000_000 } });
    expect(tauntForFinal(close, judgeWinner(close)).kind).toBe('close');

    const clear = withAccounts(g, { P1: { home: 200_000_000 } });
    expect(tauntForFinal(clear, judgeWinner(clear)).kind).toBe('clear');

    const blowout = withAccounts(g, { P1: { home: 350_000_000 } });
    expect(tauntForFinal(blowout, judgeWinner(blowout)).kind).toBe('blowout');
  });

  it('AC-17-4: どの状況でも undefined にならず、必ず文言が返る', () => {
    const outcomes = ['pass', 'inspector-win', 'smuggler-win'] as const;
    for (const outcome of outcomes) {
      for (const caseAmount of [0, 25_000_000, 50_000_000, 100_000_000]) {
        for (let roundIndex = 0; roundIndex < 8; roundIndex += 1) {
          const t = tauntForRound({
            ...baseResult,
            roundIndex,
            caseAmount,
            outcome,
            call: outcome === 'pass' ? null : 25_000_000,
            seized: outcome === 'inspector-win' ? caseAmount : 0,
            smuggled: outcome === 'inspector-win' ? 0 : caseAmount,
          });
          expect(t.headline.length).toBeGreaterThan(0);
          expect(t.jab.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('同じ結果には常に同じ文言が返る（決定的・乱数を使わない）', () => {
    const r: RoundResult = { ...baseResult, roundIndex: 3 };
    expect(tauntForRound(r)).toEqual(tauntForRound(r));
    const g = withAccounts(newGame(), { P1: { home: 150_000_000 } });
    expect(tauntForFinal(g, judgeWinner(g))).toEqual(tauntForFinal(g, judgeWinner(g)));
  });
});

describe('FR-09 の演出（ペナルティ打ち切り）', () => {
  it('全額払えた場合は null（余計な文言を出さない）', () => {
    expect(tauntForShortPenalty(25_000_000, 25_000_000)).toBeNull();
  });

  it('一部しか払えなかった場合と 0 の場合で文言が変わる', () => {
    const partial = tauntForShortPenalty(10_000_000, 25_000_000);
    const none = tauntForShortPenalty(0, 25_000_000);
    expect(partial).not.toBeNull();
    expect(none).not.toBeNull();
    expect(partial).not.toBe(none);
  });
});

describe('密輸フェーズの煽り', () => {
  it('原資が尽きた場合と残っている場合で文言が変わる', () => {
    const empty = withAccounts(newGame(), { P1: { foreign: 0 } });
    const low = withAccounts(newGame(), { P1: { foreign: 5_000_000 } });
    const full = newGame();
    expect(tauntForSmuggler(empty, 'P1')).toContain('ゼロ');
    expect(tauntForSmuggler(low, 'P1')).not.toBe(tauntForSmuggler(empty, 'P1'));
    expect(tauntForSmuggler(full, 'P1').length).toBeGreaterThan(0);
  });
});

describe('実ゲームの結果に対して煽りが付く（FR-15）', () => {
  it('パス / 没収 / ペナルティ の各分岐で文言が得られる', () => {
    for (const s of [
      playPass(newGame(), 25_000_000),
      playDoubt(newGame(), 25_000_000, 50_000_000),
      playDoubt(newGame(), 100_000_000, 50_000_000),
    ]) {
      const r = s.lastResult;
      expect(r).not.toBeNull();
      const t = tauntForRound(r!);
      expect(t.headline.length).toBeGreaterThan(0);
    }
  });
});
