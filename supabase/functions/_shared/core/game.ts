// ⚠ このファイルは自動生成です。直接編集しないでください。
// 生成元は上記の src/ 配下のファイルです。変更は生成元に加えて `npm run sync:core` を実行してください。
// （CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」）
/**
 * ゲーム進行。すべて state → 新state の純粋関数。引数の state を破壊しない。
 * 準拠: docs/03-design.md §3.4 / §4
 */

import { createAccounts, moveHomeToThird, seizeToInspector, transferPenalty } from './account.ts';
import {
  canDoubt,
  inspectorOf,
  isCallEnabled,
  judgeOutcome,
  penaltyFor,
  smugglerOf,
  validateSmuggle,
} from './rules.ts';
import {
  DEFAULT_TOTAL,
  err,
  isRoundsPerPlayer,
  isTotalPerPlayer,
  ok,
  type Accounts,
  type CallOption,
  type GameState,
  type PlayerId,
  type Phase,
  type Result,
  type RoundResult,
  type TotalPerPlayer,
  type Winner,
} from './types.ts';

function requirePhase<T extends Phase>(
  state: GameState,
  phases: readonly T[],
  what: string,
): Result<null> {
  if (!phases.includes(state.phase as T)) {
    return err('WRONG_PHASE', `${what}は現在のフェーズでは実行できません。`);
  }
  return ok(null);
}

/** 新規ゲーム（AC-01-1 / AC-02-1 / AC-02-4） */
export function createGame(
  roundsPerPlayer: number,
  totalPerPlayer: number = DEFAULT_TOTAL,
  firstPlayer: PlayerId = 'P1',
): Result<GameState> {
  if (!isRoundsPerPlayer(roundsPerPlayer)) {
    return err('INVALID_ROUNDS', 'ターン数は 10 / 15 / 20 から選んでください。');
  }
  if (!isTotalPerPlayer(totalPerPlayer)) {
    return err('INVALID_TOTAL', '総額は 10億匹 / 30億匹 / 50億匹 から選んでください。');
  }
  const total: TotalPerPlayer = totalPerPlayer;
  return ok({
    phase: 'smuggle',
    roundsPerPlayer,
    totalPerPlayer: total,
    totalRounds: roundsPerPlayer * 2,
    roundIndex: 0,
    firstPlayer,
    accounts: { P1: createAccounts(total), P2: createAccounts(total) },
    caseAmount: null,
    lastResult: null,
    history: [],
  });
}

/** 密輸額の提出。smuggle → handoff（画面秘匿へ） */
export function submitSmuggle(state: GameState, amount: number): Result<GameState> {
  const phase = requirePhase(state, ['smuggle'], '密輸額の提出');
  if (!phase.ok) return phase;

  const validated = validateSmuggle(state, amount);
  if (!validated.ok) return validated;

  return ok({ ...state, phase: 'handoff', caseAmount: validated.value });
}

/** 端末を査察官へ渡した。handoff → inspect（密輸額はまだ見せない / AC-04-2） */
export function revealToInspector(state: GameState): Result<GameState> {
  const phase = requirePhase(state, ['handoff'], '査察官への受け渡し');
  if (!phase.ok) return phase;

  return ok({ ...state, phase: 'inspect' });
}

/** ダウトを選択した。inspect → call（FR-19: 有効なコールが無ければ拒否） */
export function chooseDoubt(state: GameState): Result<GameState> {
  const phase = requirePhase(state, ['inspect'], 'ダウトの宣言');
  if (!phase.ok) return phase;

  if (!canDoubt(state)) {
    return err('CALL_NOT_AVAILABLE', '自国口座が足りず、宣言できるコール額がありません。');
  }
  return ok({ ...state, phase: 'call' });
}

/** ダウトをやめて査察の選択に戻る。call → inspect */
export function cancelDoubt(state: GameState): Result<GameState> {
  const phase = requirePhase(state, ['call'], 'ダウトの取り消し');
  if (!phase.ok) return phase;

  return ok({ ...state, phase: 'inspect' });
}

function settle(
  state: GameState,
  accounts: Record<PlayerId, Accounts>,
  result: RoundResult,
): GameState {
  return {
    ...state,
    phase: 'result',
    accounts,
    lastResult: result,
    history: [...state.history, result],
  };
}

/** パス。密輸額が全額、密輸人の相手国口座 → 自国口座へ（FR-05） */
export function pass(state: GameState): Result<GameState> {
  const phase = requirePhase(state, ['inspect'], 'パス');
  if (!phase.ok) return phase;

  const caseAmount = state.caseAmount;
  if (caseAmount === null) {
    return err('WRONG_PHASE', '密輸額がまだ提出されていません。');
  }

  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);

  const accounts: Record<PlayerId, Accounts> = {
    ...state.accounts,
    [smugglerId]: moveHomeToThird(state.accounts[smugglerId], caseAmount),
  };

  return ok(
    settle(state, accounts, {
      roundIndex: state.roundIndex,
      smugglerId,
      inspectorId,
      caseAmount,
      outcome: 'pass',
      call: null,
      seized: 0,
      smuggled: caseAmount,
      penaltyRequested: 0,
      penaltyPaid: 0,
    }),
  );
}

/**
 * ダウト。FR-07 / FR-08 / FR-09 を適用する。
 * inspect から直接、または call フェーズから呼べる。
 */
export function doubt(state: GameState, call: CallOption): Result<GameState> {
  const phase = requirePhase(state, ['inspect', 'call'], 'ダウト');
  if (!phase.ok) return phase;

  const caseAmount = state.caseAmount;
  if (caseAmount === null) {
    return err('WRONG_PHASE', '密輸額がまだ提出されていません。');
  }

  if (!isCallEnabled(state, call)) {
    return err('CALL_NOT_AVAILABLE', '自国口座の2倍を超えるコール額は宣言できません。');
  }

  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);
  const smuggler = state.accounts[smugglerId];
  const inspector = state.accounts[inspectorId];
  const outcome = judgeOutcome(caseAmount, call);

  if (outcome === 'inspector-win') {
    // 没収: 密輸人の自国口座 → 査察官の第三国口座（密輸額の全額 / CLAUDE.md §1.4）
    const moved = seizeToInspector(smuggler, inspector, caseAmount);
    const accounts: Record<PlayerId, Accounts> = {
      ...state.accounts,
      [smugglerId]: moved.smuggler,
      [inspectorId]: moved.inspector,
    };
    return ok(
      settle(state, accounts, {
        roundIndex: state.roundIndex,
        smugglerId,
        inspectorId,
        caseAmount,
        outcome,
        call,
        seized: caseAmount,
        smuggled: 0,
        penaltyRequested: 0,
        penaltyPaid: 0,
      }),
    );
  }

  // 密輸人の勝ち（査察官が外した）: 密輸成立 + ペナルティ
  // ペナルティはコール額ではなく **密輸額** の 50%（CLAUDE.md §1.4）
  const smuggledAccounts = moveHomeToThird(smuggler, caseAmount);
  const penaltyRequested = penaltyFor(caseAmount);
  const moved = transferPenalty(inspector, smuggledAccounts, penaltyRequested);

  const accounts: Record<PlayerId, Accounts> = {
    ...state.accounts,
    [smugglerId]: moved.to,
    [inspectorId]: moved.from,
  };

  return ok(
    settle(state, accounts, {
      roundIndex: state.roundIndex,
      smugglerId,
      inspectorId,
      caseAmount,
      outcome,
      call,
      seized: 0,
      smuggled: caseAmount,
      penaltyRequested,
      penaltyPaid: moved.paid,
    }),
  );
}

/** result → 次ラウンドの smuggle、最終ラウンドなら finished */
export function nextRound(state: GameState): Result<GameState> {
  const phase = requirePhase(state, ['result'], '次のラウンドへの進行');
  if (!phase.ok) return phase;

  const nextIndex = state.roundIndex + 1;
  if (nextIndex >= state.totalRounds) {
    return ok({ ...state, phase: 'finished', caseAmount: null });
  }
  return ok({ ...state, phase: 'smuggle', roundIndex: nextIndex, caseAmount: null });
}

/** FR-10: **第三国口座**のみを比較する。自国口座（原資）は含めない。同数は引き分け。 */
export function judgeWinner(state: GameState): Winner {
  const p1 = state.accounts.P1.third;
  const p2 = state.accounts.P2.third;
  if (p1 === p2) return { kind: 'draw' };
  return { kind: 'win', playerId: p1 > p2 ? 'P1' : 'P2' };
}

export function isFinished(state: GameState): boolean {
  return state.phase === 'finished';
}

/** UI 補助: 現在のラウンドが「各プレイヤーにとって何回目か」を返す（1 始まり） */
export function roundNumberFor(state: GameState): number {
  return Math.floor(state.roundIndex / 2) + 1;
}
