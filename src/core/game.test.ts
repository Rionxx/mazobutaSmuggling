/**
 * 対応: FR-01 / FR-02 / FR-04 / FR-05 / FR-07 / FR-08 / FR-10
 *
 * v0.3.0 のルール変更:
 * - 口座の向きが反転（自国 = 原資 / 第三国 = 勝敗）
 * - コールは「X 匹以上ある」という主張。密輸額 ≧ コール額 → 査察官の勝ち
 * - ペナルティ = **密輸額** × 50%（コール額ではない）
 * - 没収額は密輸額の全額
 */

import { describe, expect, it } from 'vitest';
import {
  cancelDoubt,
  chooseDoubt,
  createGame,
  doubt,
  isFinished,
  judgeWinner,
  nextRound,
  pass,
  roundNumberFor,
  submitSmuggle,
} from './game';
import { smugglerOf } from './rules';
import { TOTAL_CHOICES } from './types';
import {
  newGame,
  playDoubt,
  playPass,
  toInspect,
  unwrap,
  unwrapErr,
  withAccounts,
} from './testHelpers';

const OKU10 = 1_000_000_000;

describe('FR-01 / FR-02 ゲーム生成とターン定義', () => {
  it('AC-01-1: 開始時は自国口座に総額の全部、第三国口座は 0', () => {
    const g = newGame();
    expect(g.accounts.P1).toEqual({ home: OKU10, third: 0 });
    expect(g.accounts.P2).toEqual({ home: OKU10, third: 0 });
    expect(g.phase).toBe('smuggle');
    expect(g.totalPerPlayer).toBe(OKU10);
  });

  it('AC-01-3: 総額 10億 / 30億 / 50億 を選べる', () => {
    for (const total of TOTAL_CHOICES) {
      const g = unwrap(createGame(10, total));
      expect(g.accounts.P1.home).toBe(total);
      expect(g.accounts.P1.third).toBe(0);
      expect(g.totalPerPlayer).toBe(total);
    }
  });

  it('AC-01-4: 総額が3択以外なら INVALID_TOTAL で拒否される', () => {
    for (const bad of [0, -1, 400_000_000, 2_000_000_000, 1_000_000_001]) {
      expect(unwrapErr(createGame(10, bad)).code).toBe('INVALID_TOTAL');
    }
  });

  it('AC-02-1: ターン数10なら総ラウンド数は20', () => {
    expect(newGame(10).totalRounds).toBe(20);
    expect(newGame(15).totalRounds).toBe(30);
    expect(newGame(20).totalRounds).toBe(40);
  });

  it('AC-02-4: 10/15/20 以外は INVALID_ROUNDS で拒否される', () => {
    for (const bad of [0, -1, 12, 5, 100, 10.5]) {
      expect(unwrapErr(createGame(bad)).code).toBe('INVALID_ROUNDS');
    }
  });

  it('AC-02-2: 全ラウンド消化後、両者の密輸回数は選択値と等しい（先後同数）', () => {
    for (const rounds of [10, 15, 20] as const) {
      let s = newGame(rounds);
      const counts: Record<string, number> = { P1: 0, P2: 0 };
      while (!isFinished(s)) {
        const smuggler = smugglerOf(s);
        counts[smuggler] = (counts[smuggler] ?? 0) + 1;
        s = unwrap(nextRound(playPass(s, 0)));
      }
      expect(counts['P1']).toBe(rounds);
      expect(counts['P2']).toBe(rounds);
    }
  });

  it('roundNumberFor は「各プレイヤーにとって何回目か」を1始まりで返す', () => {
    const g = newGame(10);
    expect(roundNumberFor({ ...g, roundIndex: 0 })).toBe(1);
    expect(roundNumberFor({ ...g, roundIndex: 1 })).toBe(1);
    expect(roundNumberFor({ ...g, roundIndex: 2 })).toBe(2);
    expect(roundNumberFor({ ...g, roundIndex: 19 })).toBe(10);
  });
});

describe('FR-04 フェーズ遷移と密輸額の秘匿', () => {
  it('AC-04-1: 密輸額を提出すると、そのまま inspect フェーズへ進む', () => {
    const s = unwrap(submitSmuggle(newGame(), 25_000_000));
    // 端末の受け渡し画面は廃止した（CLAUDE.md §1.3）
    expect(s.phase).toBe('inspect');
    expect(s.caseAmount).toBe(25_000_000);
  });

  it('AC-04-2: 密輸額は state には入るが、開封まで公開されない', () => {
    const s = toInspect(newGame(), 50_000_000);
    expect(s.phase).toBe('inspect');
    // 開封前は lastResult に額が出ない（UI / 通信はここしか見ない）
    expect(s.lastResult).toBeNull();
  });

  it('フェーズ外の操作は WRONG_PHASE で拒否され、state は壊れない', () => {
    const g = newGame();
    expect(unwrapErr(pass(g)).code).toBe('WRONG_PHASE');
    expect(unwrapErr(nextRound(g)).code).toBe('WRONG_PHASE');
    expect(unwrapErr(submitSmuggle({ ...g, phase: 'inspect' }, 0)).code).toBe('WRONG_PHASE');
  });

  it('chooseDoubt で call フェーズへ、cancelDoubt で inspect へ戻れる', () => {
    const s = toInspect(newGame(), 25_000_000);
    const c = unwrap(chooseDoubt(s));
    expect(c.phase).toBe('call');
    expect(unwrap(cancelDoubt(c)).phase).toBe('inspect');
  });

  it('AC-19-1: 有効なコールが無いと chooseDoubt は CALL_NOT_AVAILABLE', () => {
    const s = toInspect(withAccounts(newGame(), { P2: { home: 12_000_000 } }), 25_000_000);
    expect(unwrapErr(chooseDoubt(s)).code).toBe('CALL_NOT_AVAILABLE');
  });

  it('AC-06-6: 無効なコール額の提出は core が拒否する（UI を信用しない）', () => {
    // 査察官 P2 の自国口座 3000万 → 上限 6000万。1億は無効
    const s = toInspect(withAccounts(newGame(), { P2: { home: 30_000_000 } }), 25_000_000);
    expect(unwrapErr(doubt(s, 100_000_000)).code).toBe('CALL_NOT_AVAILABLE');
    expect(unwrap(doubt(s, 25_000_000)).phase).toBe('result');
  });
});

describe('FR-05 判定分岐① パス', () => {
  it('AC-05-1: 密輸額が密輸人の 自国 → 第三国 へ全額移る', () => {
    const s = playPass(newGame(), 100_000_000);
    expect(s.accounts.P1).toEqual({ home: 900_000_000, third: 100_000_000 });
    expect(s.lastResult?.outcome).toBe('pass');
    expect(s.lastResult?.smuggled).toBe(100_000_000);
  });

  it('AC-05-2: 査察官の口座は一切変化しない', () => {
    const s = playPass(newGame(), 100_000_000);
    expect(s.accounts.P2).toEqual({ home: OKU10, third: 0 });
  });

  it('AC-05-3: 0匹をパスすると全口座が変化しない', () => {
    const before = newGame();
    expect(playPass(before, 0).accounts).toEqual(before.accounts);
  });

  it('パス時の RoundResult は call が null でペナルティが 0', () => {
    const r = playPass(newGame(), 25_000_000).lastResult;
    expect(r?.call).toBeNull();
    expect(r?.seized).toBe(0);
    expect(r?.penaltyRequested).toBe(0);
    expect(r?.penaltyPaid).toBe(0);
  });
});

describe('FR-07 判定分岐② ダウト・査察官の勝ち（コール額 == 密輸額）', () => {
  it('AC-07-1: 言い当てた（1億 == 1億）→ 密輸額を全額没収', () => {
    const s = playDoubt(newGame(), 100_000_000, 100_000_000);
    expect(s.lastResult?.outcome).toBe('inspector-win');
    expect(s.lastResult?.seized).toBe(100_000_000);
    // 密輸人 P1 は自国口座から 1億を失い、第三国口座は増えない
    expect(s.accounts.P1).toEqual({ home: 900_000_000, third: 0 });
    // 査察官 P2 の第三国口座（勝敗口座）に 1億が入る
    expect(s.accounts.P2).toEqual({ home: OKU10, third: 100_000_000 });
    expect(s.lastResult?.penaltyPaid).toBe(0);
  });

  it('AC-07-2【境界】: 密輸額 == コール額（2500万）→ 査察官の勝ち', () => {
    const s = playDoubt(newGame(), 25_000_000, 25_000_000);
    expect(s.lastResult?.outcome).toBe('inspector-win');
    expect(s.accounts.P2.third).toBe(25_000_000);
    expect(s.accounts.P1).toEqual({ home: 975_000_000, third: 0 });
  });

  it('AC-07-2【境界】: 5000万 / 1億 でも 密輸額 == コール額 は査察官の勝ち', () => {
    expect(playDoubt(newGame(), 50_000_000, 50_000_000).lastResult?.outcome).toBe('inspector-win');
    expect(playDoubt(newGame(), 100_000_000, 100_000_000).lastResult?.outcome).toBe(
      'inspector-win',
    );
  });

  it('AC-07-4: 額がずれていれば没収できない（読み足りない場合）', () => {
    const s = playDoubt(newGame(), 100_000_000, 25_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.seized).toBe(0);
  });

  it('AC-07-5: 額がずれていれば没収できない（読み過ぎた場合）', () => {
    const s = playDoubt(newGame(), 25_000_000, 100_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.seized).toBe(0);
  });

  it('AC-07-6: 勝敗マトリクス — 査察官が勝てるのは対角線の3マスだけ', () => {
    const amounts = [0, 25_000_000, 50_000_000, 100_000_000] as const;
    const calls = [25_000_000, 50_000_000, 100_000_000] as const;
    let inspectorWins = 0;
    for (const amount of amounts) {
      for (const call of calls) {
        const s = playDoubt(newGame(), amount, call);
        const won = s.lastResult?.outcome === 'inspector-win';
        expect(won, `amount=${amount} call=${call}`).toBe(amount === call);
        if (won) inspectorWins += 1;
      }
    }
    expect(inspectorWins).toBe(3);
  });
});

describe('FR-08 判定分岐③ ダウト・査察官が外した（密輸額 < コール額）', () => {
  it('AC-08-1【仕様例】: コール1億 vs 密輸額5000万 → 査察官が 2500万 を払う', () => {
    const s = playDoubt(newGame(), 50_000_000, 100_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    // ペナルティは密輸額 5000万 の半分 = 2500万（コール額 1億 の半分ではない）
    expect(s.lastResult?.penaltyRequested).toBe(25_000_000);
    expect(s.lastResult?.penaltyPaid).toBe(25_000_000);
    // 密輸人 P1: 自国 -5000万、第三国 +5000万(密輸) +2500万(ペナルティ)
    expect(s.accounts.P1).toEqual({ home: 950_000_000, third: 75_000_000 });
    // 査察官 P2: 自国 -2500万、第三国は変化なし
    expect(s.accounts.P2).toEqual({ home: 975_000_000, third: 0 });
  });

  it('AC-08-2【境界】: コールの1段階下（2500万 vs 5000万コール）で密輸人の勝ち', () => {
    const s = playDoubt(newGame(), 25_000_000, 50_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.penaltyRequested).toBe(12_500_000);
    expect(s.accounts.P1.third).toBe(25_000_000 + 12_500_000);
    expect(s.accounts.P2.home).toBe(OKU10 - 12_500_000);
  });

  it('AC-08-3: ペナルティは密輸額の 50% で必ず整数', () => {
    expect(playDoubt(newGame(), 0, 25_000_000).lastResult?.penaltyRequested).toBe(0);
    expect(playDoubt(newGame(), 25_000_000, 50_000_000).lastResult?.penaltyRequested).toBe(
      12_500_000,
    );
    expect(playDoubt(newGame(), 50_000_000, 100_000_000).lastResult?.penaltyRequested).toBe(
      25_000_000,
    );
  });

  it('AC-08-4: 0匹密輸へのダウトは「外した」扱いだが、何も動かない', () => {
    const before = newGame();
    const s = playDoubt(before, 0, 25_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.penaltyRequested).toBe(0);
    expect(s.lastResult?.penaltyPaid).toBe(0);
    expect(s.accounts).toEqual(before.accounts);
  });

  it('AC-09-4: 要求額と実支払額が RoundResult で区別できる', () => {
    const g = withAccounts(newGame(), { P2: { home: 60_000_000 } });
    const s = playDoubt(g, 50_000_000, 100_000_000);
    expect(s.lastResult?.penaltyRequested).toBe(25_000_000);
    expect(s.lastResult?.penaltyPaid).toBe(25_000_000);
    expect(s.accounts.P2.home).toBe(35_000_000);
    expect(s.accounts.P2.home).toBeGreaterThanOrEqual(0);
  });
});

describe('FR-10 勝敗判定（第三国口座で決まる）', () => {
  it('AC-10-1: 第三国口座が多い方が勝ち', () => {
    const g = withAccounts(newGame(), { P1: { third: 150_000_000 }, P2: { third: 140_000_000 } });
    expect(judgeWinner(g)).toEqual({ kind: 'win', playerId: 'P1' });
  });

  it('AC-10-2: 自国口座（原資）は判定に含めない', () => {
    const g = withAccounts(newGame(), {
      P1: { home: 100_000_000, third: 150_000_000 },
      P2: { home: 900_000_000, third: 140_000_000 },
    });
    // P2 の方が自国口座は圧倒的に多いが、勝つのは第三国口座で上回る P1
    expect(judgeWinner(g)).toEqual({ kind: 'win', playerId: 'P1' });
  });

  it('AC-10-3【境界】: 第三国口座が同数なら引き分け', () => {
    expect(judgeWinner(newGame())).toEqual({ kind: 'draw' });
    const g = withAccounts(newGame(), {
      P1: { home: 1, third: 100_000_000 },
      P2: { home: 999, third: 100_000_000 },
    });
    expect(judgeWinner(g)).toEqual({ kind: 'draw' });
  });

  it('AC-10-4: 規定ラウンドを消化するまで finished にならない', () => {
    let s = newGame(10);
    for (let i = 0; i < 19; i += 1) {
      s = unwrap(nextRound(playPass(s, 0)));
      expect(isFinished(s)).toBe(false);
    }
    s = unwrap(nextRound(playPass(s, 0)));
    expect(isFinished(s)).toBe(true);
  });

  it('1匹差でも勝敗がつく', () => {
    const g = withAccounts(newGame(), { P1: { third: 1 } });
    expect(judgeWinner(g)).toEqual({ kind: 'win', playerId: 'P1' });
  });

  it('密輸を通し続けた側が勝つ（ゲームの目的と一致している）', () => {
    let s = newGame(10);
    while (!isFinished(s)) {
      // P1 は毎回 1億を通し、P2 は 0匹しか運ばない
      const amount = smugglerOf(s) === 'P1' ? 100_000_000 : 0;
      s = unwrap(nextRound(playPass(s, amount)));
    }
    expect(judgeWinner(s)).toEqual({ kind: 'win', playerId: 'P1' });
    expect(s.accounts.P1.third).toBe(1_000_000_000);
    expect(s.accounts.P2.third).toBe(0);
  });
});

describe('ラウンド進行', () => {
  it('nextRound で caseAmount がクリアされ、次の密輸フェーズへ進む', () => {
    const s = unwrap(nextRound(playPass(newGame(), 25_000_000)));
    expect(s.phase).toBe('smuggle');
    expect(s.roundIndex).toBe(1);
    expect(s.caseAmount).toBeNull();
  });

  it('history にラウンド結果が追記される', () => {
    let s = newGame(10);
    s = unwrap(nextRound(playPass(s, 25_000_000)));
    s = unwrap(nextRound(playDoubt(s, 100_000_000, 100_000_000)));
    expect(s.history).toHaveLength(2);
    expect(s.history[0]?.outcome).toBe('pass');
    expect(s.history[1]?.outcome).toBe('inspector-win');
    expect(s.history[1]?.smugglerId).toBe('P2');
  });
});
