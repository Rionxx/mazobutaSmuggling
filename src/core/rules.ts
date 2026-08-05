/**
 * 判定規則。state を書き換えない読み取り専用の純粋関数群。
 * 準拠: docs/03-design.md §3.3
 */

import {
  CALL_OPTIONS,
  MAX_SMUGGLE,
  err,
  ok,
  opponentOf,
  type CallAvailability,
  type CallOption,
  type GameState,
  type Outcome,
  type PlayerId,
  type Result,
} from './types';

/** ラウンド番号から密輸人を決める。偶数ラウンド = firstPlayer（AC-02-3） */
export function smugglerOf(state: GameState): PlayerId {
  return state.roundIndex % 2 === 0 ? state.firstPlayer : opponentOf(state.firstPlayer);
}

export function inspectorOf(state: GameState): PlayerId {
  return opponentOf(smugglerOf(state));
}

export function accountsOf(state: GameState, id: PlayerId): GameState['accounts'][PlayerId] {
  return state.accounts[id];
}

/** そのラウンドで密輸できる上限 = min(1億, 密輸人の相手国口座) */
export function maxSmuggleFor(state: GameState): number {
  return Math.min(MAX_SMUGGLE, state.accounts[smugglerOf(state)].foreign);
}

/** 密輸額の検証（AC-03-1 〜 AC-03-7） */
export function validateSmuggle(state: GameState, amount: number): Result<number> {
  if (!Number.isInteger(amount)) {
    return err('AMOUNT_NOT_INTEGER', '密輸額は1匹単位の整数で指定してください。');
  }
  if (amount < 0) {
    return err('AMOUNT_NEGATIVE', '密輸額に負の数は指定できません。');
  }
  if (amount > MAX_SMUGGLE) {
    return err('AMOUNT_OVER_LIMIT', '1ラウンドに密輸できるのは1億匹までです。');
  }
  const balance = state.accounts[smugglerOf(state)].foreign;
  if (amount > balance) {
    return err('AMOUNT_OVER_BALANCE', '相手国口座の残高が足りません。');
  }
  return ok(amount);
}

/**
 * ペナルティ額 = コール額の 50%。
 * 除算はこの関数の中だけに閉じ込め、Math.floor で必ず整数化する（CLAUDE.md §1.6）。
 */
export function penaltyFor(call: CallOption): number {
  return Math.floor(call / 2);
}

/**
 * コール3択の可否（AC-06-1 〜 AC-06-5）。
 * `コール額 > 査察官の自国口座 × 2` を満たす選択肢は無効。
 */
export function availableCalls(state: GameState): readonly CallAvailability[] {
  const limit = state.accounts[inspectorOf(state)].home * 2;
  return CALL_OPTIONS.map((value) =>
    value > limit
      ? { value, enabled: false, reason: '自国口座の2倍を超えるコールは宣言できません。' }
      : { value, enabled: true, reason: null },
  );
}

/** FR-19: 有効なコールが1つもなければダウト自体が成立しない。 */
export function canDoubt(state: GameState): boolean {
  return availableCalls(state).some((c) => c.enabled);
}

export function isCallEnabled(state: GameState, call: CallOption): boolean {
  return availableCalls(state).some((c) => c.value === call && c.enabled);
}

/** コール額 ≧ 密輸額 なら査察官の勝ち（AC-07-2 の境界を含む） */
export function judgeOutcome(caseAmount: number, call: CallOption): Outcome {
  return call >= caseAmount ? 'inspector-win' : 'smuggler-win';
}
