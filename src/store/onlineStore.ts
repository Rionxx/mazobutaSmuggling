/**
 * オンライン対戦の状態。サーバから届いた状態を保持するだけで、
 * **判定も秘匿判断も行わない**（どちらもサーバ上の core が担う）。
 */

import { create } from 'zustand';
import { NetClient, type ConnectionStatus } from '../net/client';
import {
  toClientState,
  type InterrogationView,
  type PublicGameState,
  type RoomView,
  type ServerMessage,
} from '../net/protocol';
import type {
  CallOption,
  GameState,
  PlayerId,
  RoundsPerPlayer,
  SmuggleOption,
  TotalPerPlayer,
} from '../core/types';

const TOKEN_KEY = 'mazobuta.roomSession.v1';

interface SavedSession {
  readonly code: string;
  readonly token: string;
}

function loadSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const r = parsed as Record<string, unknown>;
    if (typeof r['code'] !== 'string' || typeof r['token'] !== 'string') return null;
    return { code: r['code'], token: r['token'] };
  } catch {
    return null;
  }
}

function saveSession(session: SavedSession | null): void {
  try {
    if (session === null) localStorage.removeItem(TOKEN_KEY);
    else localStorage.setItem(TOKEN_KEY, JSON.stringify(session));
  } catch {
    // 保存できなくても遊べる
  }
}

export interface OnlineStore {
  status: ConnectionStatus;
  /** 自分がどちらの席か。未入室は null */
  you: PlayerId | null;
  room: RoomView | null;
  publicState: PublicGameState | null;
  interrogation: InterrogationView | null;
  error: string | null;
  opponentLeft: boolean;

  /** 表示用に GameState 形式へ戻したもの（密輸額は伏せられたまま） */
  gameState(): GameState | null;

  createRoom(name: string): void;
  joinRoom(code: string, name: string): void;
  tryRejoin(): boolean;
  leave(): void;
  clearError(): void;

  startGame(rounds: RoundsPerPlayer, total: TotalPerPlayer): void;
  submitSmuggle(amount: SmuggleOption): void;
  pass(): void;
  doubt(call: CallOption): void;
  next(): void;
  beginInterrogation(): void;
  askQuestion(questionId: string): void;
  answerQuestion(answerId: string): void;
  pressFurther(): void;
  cancelInterrogation(): void;
}

export const useOnlineStore = create<OnlineStore>((set, get) => {
  let client: NetClient | null = null;

  const handle = (msg: ServerMessage): void => {
    switch (msg.type) {
      case 'joined':
        saveSession({ code: msg.room.code, token: msg.token });
        set({ you: msg.you, room: msg.room, error: null, opponentLeft: false });
        break;
      case 'room-update':
        set({ room: msg.room });
        break;
      case 'state':
        set({
          room: msg.room,
          publicState: msg.state,
          interrogation: msg.interrogation,
          error: null,
        });
        break;
      case 'opponent-left':
        set({ opponentLeft: true });
        break;
      case 'error':
        set({ error: msg.message });
        break;
    }
  };

  const ensure = (): NetClient => {
    if (client === null) {
      client = new NetClient({
        onMessage: handle,
        onStatus: (status) => set({ status }),
      });
    }
    return client;
  };

  return {
    status: 'idle',
    you: null,
    room: null,
    publicState: null,
    interrogation: null,
    error: null,
    opponentLeft: false,

    gameState: () => {
      const p = get().publicState;
      return p === null ? null : toClientState(p);
    },

    createRoom: (name) => {
      set({ error: null, opponentLeft: false });
      ensure().send({ type: 'create-room', name });
    },
    joinRoom: (code, name) => {
      set({ error: null, opponentLeft: false });
      ensure().send({ type: 'join-room', code, name });
    },
    tryRejoin: () => {
      const saved = loadSession();
      if (saved === null) return false;
      ensure().send({ type: 'rejoin', code: saved.code, token: saved.token });
      return true;
    },
    leave: () => {
      client?.send({ type: 'leave' });
      client?.close();
      client = null;
      saveSession(null);
      set({
        status: 'idle',
        you: null,
        room: null,
        publicState: null,
        interrogation: null,
        error: null,
        opponentLeft: false,
      });
    },
    clearError: () => set({ error: null }),

    startGame: (roundsPerPlayer, totalPerPlayer) =>
      ensure().send({ type: 'start-game', roundsPerPlayer, totalPerPlayer }),
    submitSmuggle: (amount) => ensure().send({ type: 'submit-smuggle', amount }),
    pass: () => ensure().send({ type: 'pass' }),
    doubt: (call) => ensure().send({ type: 'doubt', call }),
    next: () => ensure().send({ type: 'next-round' }),
    beginInterrogation: () => ensure().send({ type: 'begin-interrogation' }),
    askQuestion: (questionId) => ensure().send({ type: 'ask-question', questionId }),
    answerQuestion: (answerId) => ensure().send({ type: 'answer-question', answerId }),
    pressFurther: () => ensure().send({ type: 'press-further' }),
    cancelInterrogation: () => ensure().send({ type: 'cancel-interrogation' }),
  };
});
