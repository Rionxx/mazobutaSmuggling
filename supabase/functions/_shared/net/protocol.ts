// ⚠ このファイルは自動生成です。直接編集しないでください。
// 生成元は上記の src/ 配下のファイルです。変更は生成元に加えて `npm run sync:core` を実行してください。
// （CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」）
/**
 * オンライン対戦のプロトコル（クライアント / サーバ共有）。
 *
 * 【CLAUDE.md §1.10】サーバ権威型。
 * サーバが GameState を保持し、core の純粋関数で判定する。
 * **サーバは査察官のクライアントへ密輸額を送信しない。**
 */

import type {
  Accounts,
  CallOption,
  GameState,
  PlayerId,
  Phase,
  RoundResult,
  RoundsPerPlayer,
  SmuggleOption,
  TotalPerPlayer,
} from '../core/types.ts';

export const PROTOCOL_VERSION = 1;

/** ルームコードは紛らわしい文字（0/O、1/I/L）を除いた英数字4文字。 */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 4;

/**
 * クライアントへ送る公開状態。
 * `caseAmount` は **開封前は必ず null**。
 * 自分が密輸人の場合のみ `myCaseAmount` に入れて返す。
 */
export interface PublicGameState {
  readonly phase: Phase;
  readonly roundsPerPlayer: RoundsPerPlayer;
  readonly totalPerPlayer: TotalPerPlayer;
  readonly totalRounds: number;
  readonly roundIndex: number;
  readonly firstPlayer: PlayerId;
  readonly accounts: Readonly<Record<PlayerId, Accounts>>;
  /** 開封済み（result / finished）のときだけ入る。それ以外は null */
  readonly caseAmount: number | null;
  /** 受信者が密輸人のときだけ入る。査察官には常に null */
  readonly myCaseAmount: number | null;
  readonly lastResult: RoundResult | null;
  readonly history: readonly RoundResult[];
}

export interface RoomPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly connected: boolean;
}

export interface RoomView {
  readonly code: string;
  readonly players: readonly RoomPlayer[];
  readonly hostId: PlayerId;
  /** 2人揃うまでは null */
  readonly roundsPerPlayer: RoundsPerPlayer | null;
  readonly totalPerPlayer: TotalPerPlayer | null;
  readonly started: boolean;
}

export interface ExchangeView {
  readonly questionId: string;
  readonly answerId: string;
}

/** 尋問は演出のみ。サーバは中身を検証せず、そのまま相手へ中継する。 */
export interface InterrogationView {
  readonly stage: 'idle' | 'asking' | 'answering' | 'answered';
  readonly questionId: string | null;
  readonly answerId: string | null;
  readonly used: boolean;
  /** 確定したやり取りの記録（古い順） */
  readonly log: readonly ExchangeView[];
}

// --- クライアント → サーバ ---

export type ClientMessage =
  | { readonly type: 'create-room'; readonly name: string }
  | { readonly type: 'join-room'; readonly code: string; readonly name: string }
  | { readonly type: 'rejoin'; readonly code: string; readonly token: string }
  | {
      readonly type: 'start-game';
      readonly roundsPerPlayer: RoundsPerPlayer;
      readonly totalPerPlayer: TotalPerPlayer;
    }
  | { readonly type: 'submit-smuggle'; readonly amount: SmuggleOption }
  | { readonly type: 'pass' }
  | { readonly type: 'doubt'; readonly call: CallOption }
  | { readonly type: 'next-round' }
  | { readonly type: 'begin-interrogation' }
  | { readonly type: 'ask-question'; readonly questionId: string }
  | { readonly type: 'answer-question'; readonly answerId: string }
  | { readonly type: 'press-further' }
  | { readonly type: 'cancel-interrogation' }
  | { readonly type: 'leave' };

// --- サーバ → クライアント ---

export type ServerMessage =
  | {
      readonly type: 'joined';
      readonly you: PlayerId;
      /** 再接続用トークン。localStorage に保存する */
      readonly token: string;
      readonly room: RoomView;
    }
  | { readonly type: 'room-update'; readonly room: RoomView }
  | {
      readonly type: 'state';
      readonly room: RoomView;
      readonly state: PublicGameState;
      readonly interrogation: InterrogationView;
    }
  | { readonly type: 'opponent-left' }
  | { readonly type: 'error'; readonly code: string; readonly message: string };

/**
 * 【秘匿の要】GameState をクライアント向けに削る。
 *
 * `viewer` が密輸人でない限り、密輸額は一切送らない。
 * 開封（result / finished）後は双方に見せる。
 */
export function redactFor(
  state: GameState,
  viewer: PlayerId,
  smugglerId: PlayerId,
): PublicGameState {
  const revealed = state.phase === 'result' || state.phase === 'finished';
  const isSmuggler = viewer === smugglerId;

  return {
    phase: state.phase,
    roundsPerPlayer: state.roundsPerPlayer,
    totalPerPlayer: state.totalPerPlayer,
    totalRounds: state.totalRounds,
    roundIndex: state.roundIndex,
    firstPlayer: state.firstPlayer,
    accounts: state.accounts,
    caseAmount: revealed ? state.caseAmount : null,
    myCaseAmount: isSmuggler ? state.caseAmount : null,
    lastResult: state.lastResult,
    history: state.history,
  };
}

/** PublicGameState を core の GameState 相当へ戻す（クライアント側の表示用）。 */
export function toClientState(p: PublicGameState): GameState {
  return {
    phase: p.phase,
    roundsPerPlayer: p.roundsPerPlayer,
    totalPerPlayer: p.totalPerPlayer,
    totalRounds: p.totalRounds,
    roundIndex: p.roundIndex,
    firstPlayer: p.firstPlayer,
    accounts: p.accounts,
    caseAmount: p.caseAmount ?? p.myCaseAmount,
    lastResult: p.lastResult,
    history: p.history,
  };
}

export function isValidRoomCode(code: string): boolean {
  if (code.length !== ROOM_CODE_LENGTH) return false;
  return [...code].every((c) => ROOM_CODE_ALPHABET.includes(c));
}

/**
 * 入力されたコードを正規化する。
 * 小文字を大文字にし、アルファベットに含まれない文字（空白・記号・
 * 紛らわしい 0 / O / 1 / I / L）はすべて取り除く。
 */
export function normalizeRoomCode(raw: string): string {
  return [...raw.toUpperCase()]
    .filter((c) => ROOM_CODE_ALPHABET.includes(c))
    .join('')
    .slice(0, ROOM_CODE_LENGTH);
}
