/**
 * Zustand ストア。core を薄くラップするだけで、判定ロジックは一切持たない。
 * 依存方向: ui → store → core（逆流禁止）
 */

import { create } from 'zustand';
import {
  cancelDoubt,
  chooseDoubt,
  createGame,
  doubt,
  nextRound,
  pass,
  revealToInspector,
  submitSmuggle,
} from '../core/game';
import type {
  CallOption,
  GameError,
  GameState,
  PlayerId,
  Result,
  RoundsPerPlayer,
  TotalPerPlayer,
} from '../core/types';
import { DEFAULT_TOTAL } from '../core/types';

import type { GameMode, Screen } from '../appTypes';
import { useOnlineStore } from './onlineStore';
import { loadNames, resolveName, saveNames, type PlayerNames } from '../players/names';

/**
 * 【CLAUDE.md §1.9】尋問は演出のみで、口座・判定・勝敗に影響しない。
 * したがって core の GameState ではなく、ここに演出状態として持つ。
 */
export type InterrogationStage =
  | 'idle'
  | 'asking'
  | 'to-smuggler'
  | 'answering'
  | 'to-inspector'
  | 'answered';

/** 1往復ぶんのやり取り */
export interface Exchange {
  readonly questionId: string;
  readonly answerId: string;
}

export interface InterrogationState {
  readonly stage: InterrogationStage;
  readonly questionId: string | null;
  readonly answerId: string | null;
  /** このラウンドで既に尋問を使ったか */
  readonly used: boolean;
  /** 確定したやり取りの記録（古い順） */
  readonly log: readonly Exchange[];
}

const IDLE_INTERROGATION: InterrogationState = {
  stage: 'idle',
  questionId: null,
  answerId: null,
  used: false,
  log: [],
};

export type { GameMode, Screen };

export interface GameStore {
  screen: Screen;
  mode: GameMode;
  state: GameState | null;
  error: GameError | null;
  names: PlayerNames;

  goTitle(): void;
  goNames(mode: GameMode): void;
  goSetup(mode: GameMode): void;
  goTutorial(): void;
  goRoom(): void;

  setNames(names: PlayerNames): void;
  /** 表示名を解決する（CPU モードの P2 は CPU 名） */
  nameOf(id: PlayerId): string;

  /** 尋問（演出のみ。core を経由しない） */
  interrogation: InterrogationState;
  beginInterrogation(): void;
  askQuestion(questionId: string): void;
  handToSmuggler(): void;
  answerQuestion(answerId: string): void;
  handBackToInspector(): void;
  /** さらに追及する（次の質問を選ぶ画面へ） */
  pressFurther(): void;
  /** 会話を打ち切ってパス / ダウトの選択へ戻る */
  cancelInterrogation(): void;

  start(rounds: RoundsPerPlayer, total?: TotalPerPlayer, firstPlayer?: PlayerId): void;
  submitSmuggle(amount: number): void;
  reveal(): void;
  chooseDoubt(): void;
  cancelDoubt(): void;
  pass(): void;
  doubt(call: CallOption): void;
  next(): void;
  clearError(): void;
}

export const useGameStore = create<GameStore>((set, get) => {
  /** core の Result を受け取り、成功なら state を差し替え、失敗なら error に載せるだけ。 */
  const apply = (fn: (s: GameState) => Result<GameState>): void => {
    const current = get().state;
    if (current === null) return;
    const r = fn(current);
    if (r.ok) {
      set({ state: r.value, error: null });
    } else {
      set({ error: r.error });
    }
  };

  /**
   * オンライン対戦では判定をサーバ上の core が行う。
   * ここでは操作をネットワークへ流すだけで、判定は一切書かない。
   */
  const online = (): boolean => get().mode === 'online';
  const net = () => useOnlineStore.getState();

  return {
    screen: 'title',
    mode: 'pvp',
    state: null,
    error: null,
    names: loadNames(),
    interrogation: IDLE_INTERROGATION,

    goTitle: () =>
      set({ screen: 'title', state: null, error: null, interrogation: IDLE_INTERROGATION }),
    goNames: (mode) => set({ screen: 'names', mode, state: null, error: null }),
    goSetup: (mode) => set({ screen: 'setup', mode, state: null, error: null }),
    goTutorial: () => set({ screen: 'tutorial', state: null, error: null }),
    goRoom: () =>
      set({ screen: 'room', mode: 'online', state: null, error: null, interrogation: IDLE_INTERROGATION }),

    setNames: (names) => {
      saveNames(names);
      set({ names });
    },
    nameOf: (id) => resolveName(get().names, id, get().mode),

    beginInterrogation: () =>
      online()
        ? net().beginInterrogation()
        : set({ interrogation: { ...get().interrogation, stage: 'asking' } }),
    askQuestion: (questionId) =>
      online()
        ? net().askQuestion(questionId)
        : set({ interrogation: { ...get().interrogation, stage: 'to-smuggler', questionId } }),
    handToSmuggler: () => set({ interrogation: { ...get().interrogation, stage: 'answering' } }),
    answerQuestion: (answerId) => {
      if (online()) return net().answerQuestion(answerId);
      const it = get().interrogation;
      const questionId = it.questionId;
      set({
        interrogation: {
          ...it,
          stage: 'to-inspector',
          answerId,
          used: true,
          log: questionId === null ? it.log : [...it.log, { questionId, answerId }],
        },
      });
    },

    pressFurther: () => {
      if (online()) return net().pressFurther();
      set({
        interrogation: {
          ...get().interrogation,
          stage: 'asking',
          questionId: null,
          answerId: null,
        },
      });
    },
    handBackToInspector: () =>
      set({ interrogation: { ...get().interrogation, stage: 'answered' } }),
    /**
     * 会話を打ち切る。**必ず idle へ戻す。**
     * かつては used のとき 'answered' に戻していたため、
     * 一度回答したあと打ち切れなくなっていた（同じ画面に戻り続けた）。
     * 会話の内容は log に残るので、idle にしても表示は失われない。
     */
    cancelInterrogation: () =>
      online()
        ? net().cancelInterrogation()
        : set({
            interrogation: {
              ...get().interrogation,
              stage: 'idle',
              questionId: null,
              answerId: null,
            },
          }),

    start: (rounds, total = DEFAULT_TOTAL, firstPlayer = 'P1') => {
      const r = createGame(rounds, total, firstPlayer);
      if (r.ok) {
        set({ state: r.value, error: null, screen: 'game', interrogation: IDLE_INTERROGATION });
      } else {
        set({ error: r.error });
      }
    },

    submitSmuggle: (amount) =>
      online() ? net().submitSmuggle(amount as never) : apply((s) => submitSmuggle(s, amount)),
    reveal: () => (online() ? undefined : apply(revealToInspector)),
    chooseDoubt: () => apply(chooseDoubt),
    cancelDoubt: () => apply(cancelDoubt),
    pass: () => (online() ? net().pass() : apply(pass)),
    doubt: (call) => (online() ? net().doubt(call) : apply((s) => doubt(s, call))),
    next: () => {
      if (online()) {
        net().next();
        return;
      }
      apply(nextRound);
      set({ interrogation: IDLE_INTERROGATION });
    },
    clearError: () => set({ error: null }),
  };
});
