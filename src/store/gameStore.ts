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
import type { CallOption, GameError, GameState, PlayerId, Result, RoundsPerPlayer } from '../core/types';

import type { GameMode, Screen } from '../appTypes';
import { loadNames, resolveName, saveNames, type PlayerNames } from '../players/names';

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

  setNames(names: PlayerNames): void;
  /** 表示名を解決する（CPU モードの P2 は CPU 名） */
  nameOf(id: PlayerId): string;

  start(rounds: RoundsPerPlayer, firstPlayer?: PlayerId): void;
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

  return {
    screen: 'title',
    mode: 'pvp',
    state: null,
    error: null,
    names: loadNames(),

    goTitle: () => set({ screen: 'title', state: null, error: null }),
    goNames: (mode) => set({ screen: 'names', mode, state: null, error: null }),
    goSetup: (mode) => set({ screen: 'setup', mode, state: null, error: null }),
    goTutorial: () => set({ screen: 'tutorial', state: null, error: null }),

    setNames: (names) => {
      saveNames(names);
      set({ names });
    },
    nameOf: (id) => resolveName(get().names, id, get().mode),

    start: (rounds, firstPlayer = 'P1') => {
      const r = createGame(rounds, firstPlayer);
      if (r.ok) {
        set({ state: r.value, error: null, screen: 'game' });
      } else {
        set({ error: r.error });
      }
    },

    submitSmuggle: (amount) => apply((s) => submitSmuggle(s, amount)),
    reveal: () => apply(revealToInspector),
    chooseDoubt: () => apply(chooseDoubt),
    cancelDoubt: () => apply(cancelDoubt),
    pass: () => apply(pass),
    doubt: (call) => apply((s) => doubt(s, call)),
    next: () => apply(nextRound),
    clearError: () => set({ error: null }),
  };
});
