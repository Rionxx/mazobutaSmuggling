// ⚠ このファイルは自動生成です。直接編集しないでください。
// 生成元は上記の src/ 配下のファイルです。変更は生成元に加えて `npm run sync:core` を実行してください。
// （CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」）
/**
 * core の型と定数。ロジックは置かない。
 * 準拠: CLAUDE.md §1 / docs/03-design.md §2
 */

export type PlayerId = 'P1' | 'P2';

/** 1ラウンドで選べるコール額（離散3択） */
export type CallOption = 25_000_000 | 50_000_000 | 100_000_000;

/** 1ラウンドで選べる密輸額（離散4択・CLAUDE.md §1.3） */
export type SmuggleOption = 0 | 25_000_000 | 50_000_000 | 100_000_000;

/** 各プレイヤーが密輸人を務める回数 */
export type RoundsPerPlayer = 10 | 15 | 20;

/** 1人あたりの総額（CLAUDE.md §1.1） */
export type TotalPerPlayer = 1_000_000_000 | 3_000_000_000 | 5_000_000_000;

/** 口座。単位は「匹」。常に非負の整数。 */
export interface Accounts {
  /** 自国口座（密輸の原資。**勝敗に含まない** / CLAUDE.md §1.1） */
  readonly home: number;
  /** 第三国口座（密輸の到達先。**ここで勝敗が決まる** / CLAUDE.md §1.5） */
  readonly third: number;
}

/**
 * ゲームの段階。
 * 端末の受け渡し（handoff）は廃止した（CLAUDE.md §1.3）。
 * 密輸額を提出したら、そのまま査察フェーズへ進む。
 */
export type Phase = 'setup' | 'smuggle' | 'inspect' | 'call' | 'result' | 'finished';

export type Outcome = 'pass' | 'inspector-win' | 'smuggler-win';

export interface RoundResult {
  readonly roundIndex: number;
  readonly smugglerId: PlayerId;
  readonly inspectorId: PlayerId;
  readonly caseAmount: number;
  readonly outcome: Outcome;
  /** パス時は null */
  readonly call: CallOption | null;
  /** 没収額（inspector-win 以外は 0） */
  readonly seized: number;
  /** 密輸成功額（inspector-win 時は 0） */
  readonly smuggled: number;
  /** ペナルティ要求額 = floor(call / 2) */
  readonly penaltyRequested: number;
  /** 実際に移動した額（CLAUDE.md §1.4 確定仕様 / FR-09） */
  readonly penaltyPaid: number;
}

export type Winner =
  | { readonly kind: 'win'; readonly playerId: PlayerId }
  | { readonly kind: 'draw' };

export interface GameState {
  readonly phase: Phase;
  readonly roundsPerPlayer: RoundsPerPlayer;
  /** 1人あたりの初期総額 */
  readonly totalPerPlayer: TotalPerPlayer;
  /** 総ラウンド数 = roundsPerPlayer * 2 */
  readonly totalRounds: number;
  /** 0 始まり。偶数ラウンドは firstPlayer が密輸人 */
  readonly roundIndex: number;
  readonly firstPlayer: PlayerId;
  readonly accounts: Readonly<Record<PlayerId, Accounts>>;
  /** 提出済みの密輸額。未提出は null */
  readonly caseAmount: number | null;
  /** 直近ラウンドの結果。未確定は null */
  readonly lastResult: RoundResult | null;
  /** 全ラウンドの履歴（新しいものが末尾） */
  readonly history: readonly RoundResult[];
}

export type GameErrorCode =
  | 'WRONG_PHASE'
  | 'AMOUNT_NOT_INTEGER'
  | 'AMOUNT_NEGATIVE'
  | 'AMOUNT_OVER_LIMIT'
  | 'AMOUNT_OVER_BALANCE'
  | 'AMOUNT_NOT_ALLOWED'
  | 'CALL_NOT_AVAILABLE'
  | 'INVALID_ROUNDS'
  | 'INVALID_TOTAL';

export interface GameError {
  readonly code: GameErrorCode;
  readonly message: string;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: GameError };

export interface CallAvailability {
  readonly value: CallOption;
  readonly enabled: boolean;
  /** 無効な理由（有効なら null） */
  readonly reason: string | null;
}

export interface SmuggleAvailability {
  readonly value: SmuggleOption;
  readonly enabled: boolean;
  /** 無効な理由（有効なら null） */
  readonly reason: string | null;
}

// --- 定数（CLAUDE.md §1.1 / §1.3 / §1.4） ---

/** 総額の選択肢: 10億 / 30億 / 50億 */
export const TOTAL_CHOICES: readonly TotalPerPlayer[] = [
  1_000_000_000, 3_000_000_000, 5_000_000_000,
];
export const DEFAULT_TOTAL: TotalPerPlayer = 1_000_000_000;

/** 1ラウンドの密輸上限: 1億匹（総額によらず固定 / CLAUDE.md §1.3） */
export const MAX_SMUGGLE = 100_000_000;

export const CALL_OPTIONS: readonly CallOption[] = [25_000_000, 50_000_000, 100_000_000];
/** 密輸額の4択（CLAUDE.md §1.3）。0匹は常に選べる。 */
export const SMUGGLE_OPTIONS: readonly SmuggleOption[] = [0, 25_000_000, 50_000_000, 100_000_000];
export const ROUNDS_CHOICES: readonly RoundsPerPlayer[] = [10, 15, 20];

export const PLAYER_IDS: readonly PlayerId[] = ['P1', 'P2'];

export function isTotalPerPlayer(n: number): n is TotalPerPlayer {
  return TOTAL_CHOICES.includes(n as TotalPerPlayer);
}

// --- Result ヘルパ ---

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T>(code: GameErrorCode, message: string): Result<T> {
  return { ok: false, error: { code, message } };
}

export function isRoundsPerPlayer(n: number): n is RoundsPerPlayer {
  return ROUNDS_CHOICES.includes(n as RoundsPerPlayer);
}

export function isCallOption(n: number): n is CallOption {
  return CALL_OPTIONS.includes(n as CallOption);
}

export function isSmuggleOption(n: number): n is SmuggleOption {
  return SMUGGLE_OPTIONS.includes(n as SmuggleOption);
}

export function opponentOf(id: PlayerId): PlayerId {
  return id === 'P1' ? 'P2' : 'P1';
}
