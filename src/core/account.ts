/**
 * 口座操作。GameState を知らない純粋関数群。
 * すべて新しい Accounts を返し、引数を破壊しない。
 * 準拠: docs/03-design.md §3.2
 */

import { INITIAL_FOREIGN, INITIAL_HOME, type Accounts } from './types';

export function createAccounts(): Accounts {
  return { home: INITIAL_HOME, foreign: INITIAL_FOREIGN };
}

/** 相手国口座 → 自国口座（パス / 密輸成立）。呼び出し側で amount ≦ foreign を保証すること。 */
export function moveForeignToHome(a: Accounts, amount: number): Accounts {
  return { home: a.home + amount, foreign: a.foreign - amount };
}

/** 相手国口座から没収して、査察官の自国口座へ入れる（ダウト成功）。 */
export function seizeToInspector(
  smuggler: Accounts,
  inspector: Accounts,
  amount: number,
): { readonly smuggler: Accounts; readonly inspector: Accounts } {
  return {
    smuggler: { home: smuggler.home, foreign: smuggler.foreign - amount },
    inspector: { home: inspector.home + amount, foreign: inspector.foreign },
  };
}

/**
 * ペナルティの移動。
 *
 * CLAUDE.md §1.4 確定仕様 / FR-09:
 * 支払元の自国口座が不足する場合は **残高を上限として移動し、口座を負の値にしない**。
 * 実際に移動した額のみが受取側に入る（不足分は切り捨て、借金にしない）。
 */
export function transferPenalty(
  from: Accounts,
  to: Accounts,
  requested: number,
): { readonly from: Accounts; readonly to: Accounts; readonly paid: number } {
  const paid = Math.min(requested, from.home);
  return {
    from: { home: from.home - paid, foreign: from.foreign },
    to: { home: to.home + paid, foreign: to.foreign },
    paid,
  };
}

/** 不変条件の検証に使う。 */
export function totalOf(a: Accounts): number {
  return a.home + a.foreign;
}
