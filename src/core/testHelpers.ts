/**
 * テスト専用ヘルパ。プロダクションコードからは import しない。
 */

import { createGame, doubt, pass, revealToInspector, submitSmuggle } from './game';
import type { Accounts, CallOption, GameState, PlayerId, Result, TotalPerPlayer } from './types';

/** Result を剥がす。失敗したらテストを落とす。 */
export function unwrap<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(`unexpected error: ${r.error.code} ${r.error.message}`);
  return r.value;
}

/** 失敗を期待する。成功したらテストを落とす。 */
export function unwrapErr<T>(r: Result<T>): { code: string; message: string } {
  if (r.ok) throw new Error('expected an error but got ok');
  return r.error;
}

export function newGame(
  rounds: 10 | 15 | 20 = 10,
  total: TotalPerPlayer = 1_000_000_000,
  firstPlayer: PlayerId = 'P1',
): GameState {
  return unwrap(createGame(rounds, total, firstPlayer));
}

/**
 * 口座を任意の値に差し替えたテスト用 state を作る。
 *
 * 【注意】この関数は**総額の不変条件を破る**。
 * 不変条件を検証する場合は定数ではなく「操作前の総額」と比較すること。
 */
export function withAccounts(
  state: GameState,
  accounts: Partial<Record<PlayerId, Partial<Accounts>>>,
): GameState {
  const merge = (id: PlayerId): Accounts => ({
    home: accounts[id]?.home ?? state.accounts[id].home,
    third: accounts[id]?.third ?? state.accounts[id].third,
  });
  return { ...state, accounts: { P1: merge('P1'), P2: merge('P2') } };
}

/** smuggle → handoff → inspect まで進める。 */
export function toInspect(state: GameState, amount: number): GameState {
  return unwrap(revealToInspector(unwrap(submitSmuggle(state, amount))));
}

/** 1ラウンドをパスで決着させる。 */
export function playPass(state: GameState, amount: number): GameState {
  return unwrap(pass(toInspect(state, amount)));
}

/** 1ラウンドをダウトで決着させる。 */
export function playDoubt(state: GameState, amount: number, call: CallOption): GameState {
  return unwrap(doubt(toInspect(state, amount), call));
}

/** 両プレイヤーの (自国 + 第三国) の総和。不変条件の検証に使う。 */
export function grandTotal(state: GameState): number {
  return (
    state.accounts.P1.home +
    state.accounts.P1.third +
    state.accounts.P2.home +
    state.accounts.P2.third
  );
}

/** 全口座が非負か。 */
export function allNonNegative(state: GameState): boolean {
  return (
    state.accounts.P1.home >= 0 &&
    state.accounts.P1.third >= 0 &&
    state.accounts.P2.home >= 0 &&
    state.accounts.P2.third >= 0
  );
}
