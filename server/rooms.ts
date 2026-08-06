/**
 * ルーム管理とゲーム進行（サーバ権威）。
 *
 * 【CLAUDE.md §1.10】判定は **src/core をそのまま再利用**する。
 * このファイルにゲームルールを複製しない。
 *
 * 副作用（乱数・時刻）は引数で注入し、ロジック部分をテスト可能に保つ。
 */

import {
  createGame,
  doubt,
  nextRound,
  pass,
  revealToInspector,
  submitSmuggle,
} from '../src/core/game';
import { inspectorOf, smugglerOf } from '../src/core/rules';
import type { CallOption, GameState, PlayerId, RoundsPerPlayer, TotalPerPlayer } from '../src/core/types';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  redactFor,
  type ClientMessage,
  type InterrogationView,
  type RoomView,
  type ServerMessage,
} from '../src/net/protocol';

export interface Seat {
  readonly playerId: PlayerId;
  name: string;
  token: string;
  connected: boolean;
  /** 送信関数。切断中は null */
  send: ((msg: ServerMessage) => void) | null;
}

export interface Room {
  readonly code: string;
  readonly createdAt: number;
  seats: Map<PlayerId, Seat>;
  hostId: PlayerId;
  game: GameState | null;
  interrogation: InterrogationView;
}

const IDLE_INTERROGATION: InterrogationView = {
  stage: 'idle',
  questionId: null,
  answerId: null,
  used: false,
  log: [],
};

/** 1ラウンドで許される追及の最大往復数（CLAUDE.md §1.9） */
const MAX_EXCHANGES = 3;

export type Rng = () => number;

export function generateRoomCode(rng: Rng): string {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
    out += ROOM_CODE_ALPHABET[Math.min(idx, ROOM_CODE_ALPHABET.length - 1)] ?? 'X';
  }
  return out;
}

export function generateToken(rng: Rng): string {
  return Array.from({ length: 16 }, () => Math.floor(rng() * 36).toString(36)).join('');
}

export class RoomStore {
  private rooms = new Map<string, Room>();

  constructor(
    private readonly rng: Rng = Math.random,
    private readonly now: () => number = Date.now,
  ) {}

  get size(): number {
    return this.rooms.size;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  /** 未使用のコードでルームを作る。衝突したら引き直す。 */
  create(): Room {
    let code = generateRoomCode(this.rng);
    let guard = 0;
    while (this.rooms.has(code)) {
      code = generateRoomCode(this.rng);
      guard += 1;
      if (guard > 200) throw new Error('ルームコードを発行できませんでした');
    }
    const room: Room = {
      code,
      createdAt: this.now(),
      seats: new Map(),
      hostId: 'P1',
      game: null,
      interrogation: IDLE_INTERROGATION,
    };
    this.rooms.set(code, room);
    return room;
  }

  delete(code: string): void {
    this.rooms.delete(code);
  }

  /** 一定時間を過ぎた空きルームを掃除する。 */
  sweep(maxAgeMs: number): number {
    const cutoff = this.now() - maxAgeMs;
    let removed = 0;
    for (const [code, room] of this.rooms) {
      const anyConnected = [...room.seats.values()].some((s) => s.connected);
      if (!anyConnected && room.createdAt < cutoff) {
        this.rooms.delete(code);
        removed += 1;
      }
    }
    return removed;
  }

  addSeat(room: Room, playerId: PlayerId, name: string): Seat {
    const seat: Seat = {
      playerId,
      name,
      token: generateToken(this.rng),
      connected: true,
      send: null,
    };
    room.seats.set(playerId, seat);
    return seat;
  }

  /** 空いている席を返す。満室なら undefined。 */
  freeSeat(room: Room): PlayerId | undefined {
    if (!room.seats.has('P1')) return 'P1';
    if (!room.seats.has('P2')) return 'P2';
    return undefined;
  }
}

export function roomView(room: Room): RoomView {
  return {
    code: room.code,
    players: [...room.seats.values()].map((s) => ({
      id: s.playerId,
      name: s.name,
      connected: s.connected,
    })),
    hostId: room.hostId,
    roundsPerPlayer: room.game?.roundsPerPlayer ?? null,
    totalPerPlayer: room.game?.totalPerPlayer ?? null,
    started: room.game !== null,
  };
}

/** 各クライアントへ、その人向けに秘匿した状態を送る。 */
export function broadcastState(room: Room): void {
  if (room.game === null) {
    const view = roomView(room);
    for (const seat of room.seats.values()) {
      seat.send?.({ type: 'room-update', room: view });
    }
    return;
  }

  const game = room.game;
  const smuggler = smugglerOf(game);
  const view = roomView(room);

  for (const seat of room.seats.values()) {
    seat.send?.({
      type: 'state',
      room: view,
      state: redactFor(game, seat.playerId, smuggler),
      interrogation: room.interrogation,
    });
  }
}

function fail(seat: Seat, code: string, message: string): void {
  seat.send?.({ type: 'error', code, message });
}

/**
 * ゲーム操作のメッセージを処理する。
 * **手番でないプレイヤーの操作は必ず弾く**（クライアントを信用しない）。
 */
export function handleGameMessage(room: Room, seat: Seat, msg: ClientMessage): void {
  if (msg.type === 'start-game') {
    if (seat.playerId !== room.hostId) {
      return fail(seat, 'NOT_HOST', 'ターン数を決められるのはルーム作成者だけです。');
    }
    if (room.seats.size < 2) {
      return fail(seat, 'NOT_ENOUGH_PLAYERS', 'もう1人の参加を待っています。');
    }
    if (room.game !== null) {
      return fail(seat, 'ALREADY_STARTED', 'ゲームはすでに始まっています。');
    }
    const created = createGame(
      msg.roundsPerPlayer as RoundsPerPlayer,
      msg.totalPerPlayer as TotalPerPlayer,
      'P1',
    );
    if (!created.ok) return fail(seat, created.error.code, created.error.message);
    room.game = created.value;
    room.interrogation = IDLE_INTERROGATION;
    return broadcastState(room);
  }

  const game = room.game;
  if (game === null) {
    return fail(seat, 'NOT_STARTED', 'ゲームがまだ始まっていません。');
  }

  const smuggler = smugglerOf(game);
  const inspector = inspectorOf(game);

  switch (msg.type) {
    case 'submit-smuggle': {
      if (seat.playerId !== smuggler) {
        return fail(seat, 'NOT_YOUR_TURN', 'いまはあなたの密輸ターンではありません。');
      }
      const submitted = submitSmuggle(game, msg.amount);
      if (!submitted.ok) return fail(seat, submitted.error.code, submitted.error.message);
      // オンラインでは端末の受け渡しが無いので、そのまま査察フェーズへ進める
      const revealed = revealToInspector(submitted.value);
      if (!revealed.ok) return fail(seat, revealed.error.code, revealed.error.message);
      room.game = revealed.value;
      return broadcastState(room);
    }

    case 'pass': {
      if (seat.playerId !== inspector) {
        return fail(seat, 'NOT_YOUR_TURN', 'いまはあなたの査察ターンではありません。');
      }
      const r = pass(game);
      if (!r.ok) return fail(seat, r.error.code, r.error.message);
      room.game = r.value;
      return broadcastState(room);
    }

    case 'doubt': {
      if (seat.playerId !== inspector) {
        return fail(seat, 'NOT_YOUR_TURN', 'いまはあなたの査察ターンではありません。');
      }
      const r = doubt(game, msg.call as CallOption);
      if (!r.ok) return fail(seat, r.error.code, r.error.message);
      room.game = r.value;
      return broadcastState(room);
    }

    case 'next-round': {
      const r = nextRound(game);
      if (!r.ok) return fail(seat, r.error.code, r.error.message);
      room.game = r.value;
      room.interrogation = IDLE_INTERROGATION;
      return broadcastState(room);
    }

    // --- 尋問（演出のみ。core を通さない） ---

    case 'begin-interrogation': {
      if (seat.playerId !== inspector) return fail(seat, 'NOT_YOUR_TURN', '査察官のみ操作できます。');
      if (room.interrogation.log.length >= MAX_EXCHANGES) {
        return fail(seat, 'MAX_EXCHANGES', `追及は1ラウンドに${MAX_EXCHANGES}回までです。`);
      }
      room.interrogation = { ...room.interrogation, stage: 'asking' };
      return broadcastState(room);
    }

    case 'ask-question': {
      if (seat.playerId !== inspector) return fail(seat, 'NOT_YOUR_TURN', '査察官のみ操作できます。');
      room.interrogation = {
        ...room.interrogation,
        stage: 'answering',
        questionId: msg.questionId,
      };
      return broadcastState(room);
    }

    case 'answer-question': {
      if (seat.playerId !== smuggler) return fail(seat, 'NOT_YOUR_TURN', '密輸人のみ回答できます。');
      if (room.interrogation.stage !== 'answering') {
        return fail(seat, 'WRONG_STAGE', 'いまは回答するタイミングではありません。');
      }
      const questionId = room.interrogation.questionId;
      room.interrogation = {
        ...room.interrogation,
        stage: 'answered',
        answerId: msg.answerId,
        used: true,
        log:
          questionId === null
            ? room.interrogation.log
            : [...room.interrogation.log, { questionId, answerId: msg.answerId }],
      };
      return broadcastState(room);
    }

    case 'press-further': {
      if (seat.playerId !== inspector) return fail(seat, 'NOT_YOUR_TURN', '査察官のみ操作できます。');
      if (room.interrogation.log.length >= MAX_EXCHANGES) {
        return fail(seat, 'MAX_EXCHANGES', `追及は1ラウンドに${MAX_EXCHANGES}回までです。`);
      }
      room.interrogation = {
        ...room.interrogation,
        stage: 'asking',
        questionId: null,
        answerId: null,
      };
      return broadcastState(room);
    }

    case 'cancel-interrogation': {
      if (seat.playerId !== inspector) return fail(seat, 'NOT_YOUR_TURN', '査察官のみ操作できます。');
      // 打ち切りは必ず idle へ戻す（会話の内容は log に残る）
      room.interrogation = {
        ...room.interrogation,
        stage: 'idle',
        questionId: null,
        answerId: null,
      };
      return broadcastState(room);
    }

    default:
      return fail(seat, 'UNKNOWN_MESSAGE', '不明な操作です。');
  }
}
