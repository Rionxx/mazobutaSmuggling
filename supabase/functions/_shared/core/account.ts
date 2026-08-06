// ⚠ このファイルは自動生成です。直接編集しないでください。
// 生成元は上記の src/ 配下のファイルです。変更は生成元に加えて `npm run sync:core` を実行してください。
// （CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」）
/**
 * 口座操作。GameState を知らない純粋関数群。
 * すべて新しい Accounts を返し、引数を破壊しない。
 *
 * 【CLAUDE.md §1.1】自国口座 = 原資（勝敗に含まない） / 第三国口座 = 到達先（勝敗を決める）
 */

import type { Accounts, TotalPerPlayer } from './types.ts';

/** 開始時は総額のすべてが自国口座にあり、第三国口座は 0。 */
export function createAccounts(total: TotalPerPlayer): Accounts {
  return { home: total, third: 0 };
}

/**
 * 自国口座 → 第三国口座（密輸成立）。
 * 呼び出し側で amount ≦ home を保証すること。
 */
export function moveHomeToThird(a: Accounts, amount: number): Accounts {
  return { home: a.home - amount, third: a.third + amount };
}

/**
 * 没収（ダウト成功）。
 * 密輸人の自国口座から引き、査察官の第三国口座へ入れる。
 * 没収額は密輸額の**全額**（CLAUDE.md §1.4）。
 */
export function seizeToInspector(
  smuggler: Accounts,
  inspector: Accounts,
  amount: number,
): { readonly smuggler: Accounts; readonly inspector: Accounts } {
  return {
    smuggler: { home: smuggler.home - amount, third: smuggler.third },
    inspector: { home: inspector.home, third: inspector.third + amount },
  };
}

/**
 * ペナルティの移動。査察官の**自国口座**から密輸人の**第三国口座**へ。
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
    from: { home: from.home - paid, third: from.third },
    to: { home: to.home, third: to.third + paid },
    paid,
  };
}

/** 不変条件の検証に使う。 */
export function totalOf(a: Accounts): number {
  return a.home + a.third;
}
