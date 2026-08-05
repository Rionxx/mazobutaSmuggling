/**
 * 対応: FR-14（チュートリアル） AC-14-2 / AC-14-3
 *
 * チュートリアルが実ゲームと同じ core を使っていること（ロジックの複製がないこと）を、
 * 「台本を最後まで流した結果」と「core を直接同じ順に呼んだ結果」の一致で検証する。
 */

import { describe, expect, it } from 'vitest';
import { doubt, nextRound, pass, revealToInspector, submitSmuggle } from '../core/game';
import { unwrap } from '../core/testHelpers';
import { advance, createTutorial, currentStep, totalSteps } from './runner';
import { TUTORIAL_STEPS } from './script';

function runAll() {
  let t = createTutorial();
  let guard = 0;
  while (!t.done) {
    t = advance(t);
    guard += 1;
    if (guard > 100) throw new Error('tutorial did not terminate');
  }
  return t;
}

describe('FR-14 チュートリアル', () => {
  it('AC-14-2: 口座 → 密輸 → 秘匿 → パス → 判定 → ダウト → ペナルティ → 勝利条件 の順で進む', () => {
    const ids = TUTORIAL_STEPS.map((s) => s.id);
    expect(ids).toEqual([
      'intro',
      'smuggle',
      'handoff',
      'pass',
      'pass-result',
      'round2-smuggle',
      'round2-handoff',
      'doubt',
      'doubt-result',
      'win',
    ]);
  });

  it('台本を最後まで流しても例外を投げない（core と台本が食い違っていない）', () => {
    const t = runAll();
    expect(t.done).toBe(true);
    expect(t.stepIndex).toBeGreaterThanOrEqual(totalSteps());
  });

  it('AC-14-3: パス → ダウトの2ラウンドが core の逐次呼び出しと完全一致する', () => {
    const tutorial = runAll();

    const start = createTutorial().game;
    let g = unwrap(submitSmuggle(start, 25_000_000));
    g = unwrap(revealToInspector(g));
    g = unwrap(pass(g));
    g = unwrap(nextRound(g));
    g = unwrap(submitSmuggle(g, 100_000_000));
    g = unwrap(revealToInspector(g));
    g = unwrap(doubt(g, 50_000_000));

    expect(tutorial.game).toEqual(g);
  });

  it('パスのラウンドで 2,500万匹 が自国口座へ移っている', () => {
    let t = createTutorial();
    // intro → smuggle → handoff → pass までの4ステップを実行
    for (let i = 0; i < 4; i += 1) t = advance(t);
    expect(t.game.lastResult?.outcome).toBe('pass');
    expect(t.game.accounts.P1).toEqual({ home: 125_000_000, foreign: 275_000_000 });
    expect(t.game.accounts.P2).toEqual({ home: 100_000_000, foreign: 300_000_000 });
  });

  it('ダウトのラウンドで密輸人が勝ち、ペナルティ 2,500万匹 が動く', () => {
    const t = runAll();
    const r = t.game.lastResult;
    expect(r?.outcome).toBe('smuggler-win');
    expect(r?.caseAmount).toBe(100_000_000);
    expect(r?.call).toBe(50_000_000);
    expect(r?.penaltyRequested).toBe(25_000_000);
    expect(r?.penaltyPaid).toBe(25_000_000);
    // 2ラウンド目の密輸人は P2
    expect(r?.smugglerId).toBe('P2');
    expect(t.game.accounts.P2.home).toBe(100_000_000 + 100_000_000 + 25_000_000);
    expect(t.game.accounts.P1.home).toBe(125_000_000 - 25_000_000);
  });

  it('currentStep は範囲外で undefined を返す', () => {
    const t = runAll();
    expect(currentStep(t)).toBeUndefined();
  });
});
