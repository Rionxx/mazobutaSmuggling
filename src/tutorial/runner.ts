/**
 * チュートリアルの進行。**判定は実ゲームと同じ core をそのまま呼ぶ。**
 * ロジックの複製をしないことが要件（AC-14-3）。
 */

import { createGame, doubt, nextRound, pass, revealToInspector, submitSmuggle } from '../core/game';
import type { GameState, Result } from '../core/types';
import type { TutorialAction } from './script';
import { TUTORIAL_STEPS } from './script';

export interface TutorialState {
  readonly stepIndex: number;
  readonly game: GameState;
  readonly done: boolean;
}

/** チュートリアルは 10ターン設定のゲームを流用する（2ラウンドで打ち切る）。 */
export function createTutorial(): TutorialState {
  const g = createGame(10, 1_000_000_000, 'P1');
  if (!g.ok) throw new Error('tutorial: createGame failed');
  return { stepIndex: 0, game: g.value, done: false };
}

/** action を core の呼び出しへ写像する。ここに判定は書かない。 */
function applyAction(game: GameState, action: TutorialAction): Result<GameState> | null {
  switch (action.kind) {
    case 'explain':
    case 'finish':
      return null;
    case 'smuggle':
      return submitSmuggle(game, action.amount);
    case 'reveal':
      return revealToInspector(game);
    case 'pass':
      return pass(game);
    case 'doubt':
      return doubt(game, action.call);
    case 'next':
      return nextRound(game);
  }
}

/** 現在ステップの action を実行し、次のステップへ進める。 */
export function advance(t: TutorialState): TutorialState {
  const step = TUTORIAL_STEPS[t.stepIndex];
  if (step === undefined) return { ...t, done: true };

  const applied = applyAction(t.game, step.action);
  if (applied !== null && !applied.ok) {
    // 台本と core が食い違っている＝台本のバグ。握りつぶさず表面化させる。
    throw new Error(
      `tutorial script error at "${step.id}": ${applied.error.code} ${applied.error.message}`,
    );
  }

  const game = applied === null ? t.game : applied.value;
  const nextIndex = t.stepIndex + 1;

  return {
    stepIndex: nextIndex,
    game,
    done: step.action.kind === 'finish' || nextIndex >= TUTORIAL_STEPS.length,
  };
}

export function currentStep(t: TutorialState) {
  return TUTORIAL_STEPS[t.stepIndex];
}

export function totalSteps(): number {
  return TUTORIAL_STEPS.length;
}
