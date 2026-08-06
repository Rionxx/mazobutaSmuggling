/**
 * イラストの配役・表情の決定ロジック。
 *
 * 重要なのは「表情が情報を漏らさないこと」。
 * 表情が付くのは開封後（result / finished）だけなので読み合いには影響しないが、
 * 配役と表情の対応が結果と矛盾しないことは固定しておく。
 */

import { describe, expect, it } from 'vitest';
import type { RoundResult, Winner } from '../../core/types';
import { expressionForFinal, expressionForResult, pigKindFor } from './casting';

const base: RoundResult = {
  roundIndex: 0,
  smugglerId: 'P1',
  inspectorId: 'P2',
  caseAmount: 50_000_000,
  outcome: 'pass',
  call: null,
  seized: 0,
  smuggled: 50_000_000,
  penaltyRequested: 0,
  penaltyPaid: 0,
};

describe('配役', () => {
  it('2人対戦では P1 と P2 が別のキャラクターになる', () => {
    expect(pigKindFor('P1', 'pvp')).toBe('buhita');
    expect(pigKindFor('P2', 'pvp')).toBe('tonbi');
  });

  it('CPU対戦では P2 だけが豚長官になる', () => {
    expect(pigKindFor('P1', 'cpu')).toBe('buhita');
    expect(pigKindFor('P2', 'cpu')).toBe('cpu');
  });

  it('オンライン対戦では人間同士なので CPU の絵は使わない', () => {
    expect(pigKindFor('P1', 'online')).toBe('buhita');
    expect(pigKindFor('P2', 'online')).toBe('tonbi');
  });
});

describe('ラウンド結果の表情', () => {
  it('密輸が通れば密輸人は得意げ、査察官は渋い顔', () => {
    expect(expressionForResult(base, 'P1')).toBe('sly');
    expect(expressionForResult(base, 'P2')).toBe('worried');
  });

  it('没収されれば密輸人は絶句、査察官は勝ち誇る', () => {
    const seized: RoundResult = {
      ...base,
      outcome: 'inspector-win',
      call: 25_000_000,
      seized: 50_000_000,
      smuggled: 0,
    };
    expect(expressionForResult(seized, 'P1')).toBe('shock');
    expect(expressionForResult(seized, 'P2')).toBe('smug');
  });

  it('査察官が外せば密輸人は勝ち誇り、査察官は憤る', () => {
    const missed: RoundResult = {
      ...base,
      outcome: 'smuggler-win',
      call: 100_000_000,
      penaltyRequested: 25_000_000,
      penaltyPaid: 25_000_000,
    };
    expect(expressionForResult(missed, 'P1')).toBe('smug');
    expect(expressionForResult(missed, 'P2')).toBe('angry');
  });

  it('空のケースにダウトされたら、密輸人はしてやったり・査察官は絶句', () => {
    const emptyDoubted: RoundResult = {
      ...base,
      caseAmount: 0,
      smuggled: 0,
      outcome: 'smuggler-win',
      call: 25_000_000,
    };
    expect(expressionForResult(emptyDoubted, 'P1')).toBe('sly');
    expect(expressionForResult(emptyDoubted, 'P2')).toBe('shock');
  });

  it('0匹をパスされたときは誰も得していないので平静', () => {
    const emptyPassed: RoundResult = { ...base, caseAmount: 0, smuggled: 0 };
    expect(expressionForResult(emptyPassed, 'P1')).toBe('neutral');
    expect(expressionForResult(emptyPassed, 'P2')).toBe('neutral');
  });

  it('どの結果でも両者に表情が付く（undefined にならない）', () => {
    const outcomes = ['pass', 'inspector-win', 'smuggler-win'] as const;
    for (const outcome of outcomes) {
      for (const caseAmount of [0, 25_000_000, 50_000_000, 100_000_000]) {
        const r: RoundResult = {
          ...base,
          outcome,
          caseAmount,
          smuggled: outcome === 'inspector-win' ? 0 : caseAmount,
          seized: outcome === 'inspector-win' ? caseAmount : 0,
          call: outcome === 'pass' ? null : 50_000_000,
        };
        for (const viewer of ['P1', 'P2'] as const) {
          expect(expressionForResult(r, viewer), `${outcome}/${caseAmount}/${viewer}`).toBeTruthy();
        }
      }
    }
  });

  it('密輸人と査察官で常に異なる反応になる（0匹パスを除く）', () => {
    const outcomes = ['pass', 'inspector-win', 'smuggler-win'] as const;
    for (const outcome of outcomes) {
      const r: RoundResult = {
        ...base,
        outcome,
        call: outcome === 'pass' ? null : 50_000_000,
      };
      expect(expressionForResult(r, 'P1')).not.toBe(expressionForResult(r, 'P2'));
    }
  });
});

describe('決着の表情', () => {
  it('勝者は得意げ、敗者は沈む', () => {
    const win: Winner = { kind: 'win', playerId: 'P1' };
    expect(expressionForFinal(win, 'P1')).toBe('smug');
    expect(expressionForFinal(win, 'P2')).toBe('worried');
  });

  it('引き分けは両者とも平静', () => {
    const draw: Winner = { kind: 'draw' };
    expect(expressionForFinal(draw, 'P1')).toBe('neutral');
    expect(expressionForFinal(draw, 'P2')).toBe('neutral');
  });
});
