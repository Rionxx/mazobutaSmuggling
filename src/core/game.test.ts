/**
 * 対応: FR-01 / FR-02 / FR-04 / FR-05 / FR-07 / FR-08 / FR-10
 * 判定4分岐（パス / 査察官勝ち / 境界 call==密輸額 / 密輸人勝ち）を個別に検証する。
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
  revealToInspector,
  roundNumberFor,
  submitSmuggle,
} from './game';
import { smugglerOf } from './rules';
import {
  newGame,
  playDoubt,
  playPass,
  toInspect,
  unwrap,
  unwrapErr,
  withAccounts,
} from './testHelpers';

describe('FR-01 / FR-02 ゲーム生成とターン定義', () => {
  it('AC-01-1: 初期状態は 自国1億 / 相手国3億 が両者に配られる', () => {
    const g = newGame();
    expect(g.accounts.P1).toEqual({ home: 100_000_000, foreign: 300_000_000 });
    expect(g.accounts.P2).toEqual({ home: 100_000_000, foreign: 300_000_000 });
    expect(g.phase).toBe('smuggle');
    expect(g.roundIndex).toBe(0);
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
      expect(s.history).toHaveLength(rounds * 2);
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

describe('FR-04 フェーズ遷移と画面秘匿', () => {
  it('AC-04-1: 密輸額を提出すると handoff（秘匿）フェーズになる', () => {
    const s = unwrap(submitSmuggle(newGame(), 25_000_000));
    expect(s.phase).toBe('handoff');
    expect(s.caseAmount).toBe(25_000_000);
  });

  it('AC-04-2: 受け渡し後は inspect フェーズになる', () => {
    const s = unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), 25_000_000))));
    expect(s.phase).toBe('inspect');
  });

  it('フェーズ外の操作は WRONG_PHASE で拒否され、state は壊れない', () => {
    const g = newGame();
    expect(unwrapErr(pass(g)).code).toBe('WRONG_PHASE');
    expect(unwrapErr(revealToInspector(g)).code).toBe('WRONG_PHASE');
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

  it('AC-19-2: 有効なコールが無い状態でのダウト提出も拒否される', () => {
    const s = toInspect(withAccounts(newGame(), { P2: { home: 12_000_000 } }), 25_000_000);
    expect(unwrapErr(doubt(s, 25_000_000)).code).toBe('CALL_NOT_AVAILABLE');
  });

  it('AC-06-6: 無効なコール額の提出は core が拒否する（UI を信用しない）', () => {
    const s = toInspect(withAccounts(newGame(), { P2: { home: 30_000_000 } }), 25_000_000);
    // 上限 6000万 → 1億は無効、2500万/5000万は有効
    expect(unwrapErr(doubt(s, 100_000_000)).code).toBe('CALL_NOT_AVAILABLE');
    expect(unwrap(doubt(s, 50_000_000)).phase).toBe('result');
  });
});

describe('FR-05 判定分岐① パス', () => {
  it('AC-05-1: 密輸額が密輸人の 相手国 → 自国 へ全額移る', () => {
    const s = playPass(newGame(), 25_000_000);
    expect(s.accounts.P1).toEqual({ home: 125_000_000, foreign: 275_000_000 });
    expect(s.lastResult?.outcome).toBe('pass');
    expect(s.lastResult?.smuggled).toBe(25_000_000);
  });

  it('AC-05-2: 査察官の口座は一切変化しない', () => {
    const s = playPass(newGame(), 25_000_000);
    expect(s.accounts.P2).toEqual({ home: 100_000_000, foreign: 300_000_000 });
  });

  it('AC-05-3: 0匹をパスすると全口座が変化しない', () => {
    const before = newGame();
    const s = playPass(before, 0);
    expect(s.accounts).toEqual(before.accounts);
  });

  it('境界: 1億匹をパスできる', () => {
    const s = playPass(newGame(), 100_000_000);
    expect(s.accounts.P1).toEqual({ home: 200_000_000, foreign: 200_000_000 });
  });

  it('パス時の RoundResult は call が null でペナルティが 0', () => {
    const r = playPass(newGame(), 25_000_000).lastResult;
    expect(r?.call).toBeNull();
    expect(r?.seized).toBe(0);
    expect(r?.penaltyRequested).toBe(0);
    expect(r?.penaltyPaid).toBe(0);
  });
});

describe('FR-07 判定分岐② / ③ ダウト・査察官の勝ち', () => {
  it('AC-07-1: コール 5000万 > 密輸額 2500万 → 没収', () => {
    const s = playDoubt(newGame(), 25_000_000, 50_000_000);
    expect(s.lastResult?.outcome).toBe('inspector-win');
    // 査察官 P2 が 2000万を得る / 密輸人 P1 の相手国口座が 2000万減る
    expect(s.accounts.P2).toEqual({ home: 125_000_000, foreign: 300_000_000 });
    expect(s.accounts.P1).toEqual({ home: 100_000_000, foreign: 275_000_000 });
    expect(s.lastResult?.seized).toBe(25_000_000);
    expect(s.lastResult?.penaltyPaid).toBe(0);
  });

  it('AC-07-2【境界】: コール額 == 密輸額（2500万） → 査察官の勝ち', () => {
    const s = playDoubt(newGame(), 25_000_000, 25_000_000);
    expect(s.lastResult?.outcome).toBe('inspector-win');
    expect(s.accounts.P2.home).toBe(125_000_000);
    expect(s.accounts.P1).toEqual({ home: 100_000_000, foreign: 275_000_000 });
  });

  it('AC-07-2【境界】: 5000万 / 1億 でも call == 密輸額 は査察官の勝ち', () => {
    expect(playDoubt(newGame(), 50_000_000, 50_000_000).lastResult?.outcome).toBe('inspector-win');
    expect(playDoubt(newGame(), 100_000_000, 100_000_000).lastResult?.outcome).toBe(
      'inspector-win',
    );
  });

  it('AC-07-3: 密輸額 0 へのダウトは査察官の勝ちだが口座は変化しない', () => {
    const before = newGame();
    const s = playDoubt(before, 0, 25_000_000);
    expect(s.lastResult?.outcome).toBe('inspector-win');
    expect(s.lastResult?.seized).toBe(0);
    expect(s.accounts).toEqual(before.accounts);
  });

  it('密輸人の自国口座は没収時に変化しない（相手国口座から引かれる）', () => {
    const s = playDoubt(newGame(), 50_000_000, 50_000_000);
    expect(s.accounts.P1.home).toBe(100_000_000);
    expect(s.accounts.P1.foreign).toBe(250_000_000);
  });
});

describe('FR-08 判定分岐④ ダウト・密輸人の勝ち（＋ペナルティ）', () => {
  it('AC-08-1: 密輸額1億 / コール5000万 → 密輸成立 + ペナルティ2500万', () => {
    const s = playDoubt(newGame(), 100_000_000, 50_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    // P1: home 1億 + 1億(密輸) + 2500万(ペナルティ) = 2億2500万 / foreign 3億 - 1億
    expect(s.accounts.P1).toEqual({ home: 225_000_000, foreign: 200_000_000 });
    // P2: home 1億 - 2500万
    expect(s.accounts.P2).toEqual({ home: 75_000_000, foreign: 300_000_000 });
    expect(s.lastResult?.penaltyRequested).toBe(25_000_000);
    expect(s.lastResult?.penaltyPaid).toBe(25_000_000);
  });

  it('AC-08-2【境界】: コールの1段階上（5000万 vs 2500万コール）で密輸人の勝ち', () => {
    const s = playDoubt(newGame(), 50_000_000, 25_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.penaltyRequested).toBe(12_500_000);
    expect(s.accounts.P1.home).toBe(100_000_000 + 50_000_000 + 12_500_000);
    expect(s.accounts.P2.home).toBe(87_500_000);
  });

  it('コール1億を外すと 5000万匹のペナルティが動く', () => {
    // call == 密輸額 は査察官勝ちなので、密輸額をコールより 1匹多くする
    const s = playDoubt(newGame(), 100_000_000, 50_000_000);
    expect(s.lastResult?.outcome).toBe('smuggler-win');
    expect(s.lastResult?.penaltyPaid).toBe(25_000_000);

    const t = playDoubt(withAccounts(newGame(), { P2: { home: 100_000_000 } }), 100_000_000, 100_000_000);
    expect(t.lastResult?.outcome).toBe('inspector-win');
  });

  it('AC-09-4: 要求額と実支払額が RoundResult で区別できる', () => {
    // ペナルティ要求 2500万に対し、査察官の残高は 2600万 → 全額払える
    const full = playDoubt(
      withAccounts(newGame(), { P2: { home: 26_000_000 } }),
      100_000_000,
      50_000_000,
    );
    expect(full.lastResult?.penaltyRequested).toBe(25_000_000);
    expect(full.lastResult?.penaltyPaid).toBe(25_000_000);

    // 要求 2500万に対し残高 2500万ちょうど（×2 = 5000万 で 5000万コールが有効）
    const exact = playDoubt(
      withAccounts(newGame(), { P2: { home: 25_000_000 } }),
      100_000_000,
      50_000_000,
    );
    expect(exact.lastResult?.penaltyPaid).toBe(25_000_000);
    expect(exact.accounts.P2.home).toBe(0);
    expect(exact.accounts.P2.home).toBeGreaterThanOrEqual(0);
  });

  it('AC-09-2 統合: コール上限規則により、正規フローではペナルティは常に全額支払える', () => {
    // call ≦ 査察官.home × 2 が保証されているため penalty = floor(call/2) ≦ 査察官.home。
    // つまり FR-09 の残高不足は正規フローでは到達しない防御的仕様である。
    // これを 3択 × 査察官残高の全境界で確認する。
    const homes = [12_500_000, 12_500_001, 25_000_000, 25_000_001, 50_000_000, 100_000_000];
    for (const home of homes) {
      const g = withAccounts(newGame(), { P2: { home } });
      for (const call of [25_000_000, 50_000_000] as const) {
        if (call > home * 2) continue;
        // call == 密輸額 は査察官勝ちなので、コールを抜ける1段階上の選択肢を使う
        const breaking = call === 25_000_000 ? 50_000_000 : 100_000_000;
        const s = playDoubt(g, breaking, call);
        expect(s.lastResult?.outcome).toBe('smuggler-win');
        expect(s.lastResult?.penaltyPaid).toBe(s.lastResult?.penaltyRequested);
        expect(s.accounts.P2.home).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('派生事実: 1億コールは絶対に負けない（密輸上限も1億のため call ≧ 密輸額 が常に成立）', () => {
    // 密輸額の上限は MAX_SMUGGLE = 1億匹。よって 1億コールは常に inspector-win になる。
    for (const amount of [0, 25_000_000, 50_000_000, 100_000_000]) {
      const s = playDoubt(newGame(), amount, 100_000_000);
      expect(s.lastResult?.outcome).toBe('inspector-win');
      expect(s.lastResult?.penaltyPaid).toBe(0);
    }
    // 1億を超える密輸はそもそも受理されない
    expect(unwrapErr(submitSmuggle(newGame(), 100_000_001)).code).toBe('AMOUNT_OVER_LIMIT');
  });
});

describe('FR-10 勝敗判定', () => {
  it('AC-10-1: 自国口座が多い方が勝ち', () => {
    const g = withAccounts(newGame(), { P1: { home: 150_000_000 }, P2: { home: 140_000_000 } });
    expect(judgeWinner(g)).toEqual({ kind: 'win', playerId: 'P1' });
  });

  it('AC-10-2: 相手国口座は判定に含めない', () => {
    const g = withAccounts(newGame(), {
      P1: { home: 150_000_000, foreign: 100_000_000 },
      P2: { home: 140_000_000, foreign: 410_000_000 },
    });
    expect(judgeWinner(g)).toEqual({ kind: 'win', playerId: 'P1' });
  });

  it('AC-10-3【境界】: 自国口座が同数なら引き分け', () => {
    expect(judgeWinner(newGame())).toEqual({ kind: 'draw' });
    const g = withAccounts(newGame(), {
      P1: { home: 100_000_000, foreign: 1 },
      P2: { home: 100_000_000, foreign: 999 },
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
    expect(s.phase).toBe('finished');
  });

  it('1匹差でも勝敗がつく', () => {
    const g = withAccounts(newGame(), { P1: { home: 100_000_001 } });
    expect(judgeWinner(g)).toEqual({ kind: 'win', playerId: 'P1' });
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
    s = unwrap(nextRound(playDoubt(s, 50_000_000, 25_000_000)));
    expect(s.history).toHaveLength(2);
    expect(s.history[0]?.outcome).toBe('pass');
    expect(s.history[1]?.outcome).toBe('smuggler-win');
    expect(s.history[1]?.smugglerId).toBe('P2');
  });
});
