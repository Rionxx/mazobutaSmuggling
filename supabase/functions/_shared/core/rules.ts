// ⚠ このファイルは自動生成です。直接編集しないでください。
// 生成元は上記の src/ 配下のファイルです。変更は生成元に加えて `npm run sync:core` を実行してください。
// （CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」）
/**
 * 判定規則。state を書き換えない読み取り専用の純粋関数群。
 * 準拠: docs/03-design.md §3.3
 */

import {
  CALL_OPTIONS,
  MAX_SMUGGLE,
  SMUGGLE_OPTIONS,
  err,
  isSmuggleOption,
  ok,
  opponentOf,
  type CallAvailability,
  type CallOption,
  type GameState,
  type Outcome,
  type PlayerId,
  type Result,
  type SmuggleAvailability,
  type SmuggleOption,
} from './types.ts';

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

/** そのラウンドで密輸できる上限 = min(1億, 密輸人の自国口座) */
export function maxSmuggleFor(state: GameState): number {
  return Math.min(MAX_SMUGGLE, state.accounts[smugglerOf(state)].home);
}

/** 選択可能な最大の密輸額（4択のうち残高で選べる最大値）。常に 0 以上。 */
export function maxSmuggleOptionFor(state: GameState): SmuggleOption {
  const enabled = availableSmuggles(state).filter((s) => s.enabled);
  return enabled.reduce<SmuggleOption>((max, s) => (s.value > max ? s.value : max), 0);
}

/**
 * 密輸額の4択の可否（CLAUDE.md §1.3）。
 * `密輸額 > 密輸人の相手国口座` の選択肢は無効。0匹は常に有効。
 */
export function availableSmuggles(state: GameState): readonly SmuggleAvailability[] {
  const balance = state.accounts[smugglerOf(state)].home;
  return SMUGGLE_OPTIONS.map((value) =>
    value > balance
      ? { value, enabled: false, reason: '自国口座の残高が足りません。' }
      : { value, enabled: true, reason: null },
  );
}

export function isSmuggleEnabled(state: GameState, amount: number): boolean {
  return availableSmuggles(state).some((s) => s.value === amount && s.enabled);
}

/** 密輸額の検証（AC-03-1 〜 AC-03-8） */
export function validateSmuggle(state: GameState, amount: number): Result<SmuggleOption> {
  if (!Number.isInteger(amount)) {
    return err('AMOUNT_NOT_INTEGER', '密輸額は整数で指定してください。');
  }
  if (amount < 0) {
    return err('AMOUNT_NEGATIVE', '密輸額に負の数は指定できません。');
  }
  if (amount > MAX_SMUGGLE) {
    return err('AMOUNT_OVER_LIMIT', '1ラウンドに密輸できるのは1億匹までです。');
  }
  if (!isSmuggleOption(amount)) {
    return err(
      'AMOUNT_NOT_ALLOWED',
      '密輸額は 0匹 / 2,500万匹 / 5,000万匹 / 1億匹 から選んでください。',
    );
  }
  const balance = state.accounts[smugglerOf(state)].home;
  if (amount > balance) {
    return err('AMOUNT_OVER_BALANCE', '自国口座の残高が足りません。');
  }
  return ok(amount);
}

/**
 * ペナルティ額 = **密輸額**の 50%（CLAUDE.md §1.4）。
 *
 * 例: 査察官が 1億匹 でダウトし、実際の密輸額が 5000万匹 だった場合、
 *     ペナルティは 2500万匹（= 5000万匹の半分）。コール額ではなく密輸額が基準。
 *
 * 除算はこの関数の中だけに閉じ込め、Math.floor で必ず整数化する（CLAUDE.md §1.6）。
 */
export function penaltyFor(caseAmount: number): number {
  return Math.floor(caseAmount / 2);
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

/**
 * コールは「ケースにはちょうど X 匹入っている」という**言い当て**（CLAUDE.md §1.4）。
 *
 * コール額 == 密輸額 → 言い当てた → 査察官の勝ち（没収）
 * コール額 ≠ 密輸額 → 外した → 密輸人の勝ち（密輸成立＋ペナルティ）
 *
 * 読み過ぎ・読み足りないのどちらも「外し」として同じ扱いにする。
 * これにより査察官が勝てるのは 4×3 のうち対角線の3マスだけになり、
 * 「とりあえず最小額でコールしておく」が最適手にならない。
 */
export function judgeOutcome(caseAmount: number, call: CallOption): Outcome {
  return caseAmount === call ? 'inspector-win' : 'smuggler-win';
}
