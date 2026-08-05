/**
 * 【要件⑧】CPU 戦略。密輸人・査察官の両方を担当する。
 *
 * 制約（CLAUDE.md §2）:
 * - core の純粋関数のみに依存する（cpu → core の一方向）。
 * - Math.random を直接使わない。乱数は Rng として注入する（AC-18-5: 決定性）。
 * - 合法手しか返さない（AC-18-2 〜 AC-18-4）。core 側でも再検証されるが、
 *   ここで違法手を作らないこと自体を責務とする。
 */

import { availableCalls, inspectorOf, maxSmuggleFor, penaltyFor, smugglerOf } from '../core/rules';
import { MAX_SMUGGLE, type CallOption, type GameState } from '../core/types';

/** 0 以上 1 未満を返す乱数。外部から注入する。 */
export type Rng = () => number;

export type Inspection =
  | { readonly kind: 'pass' }
  | { readonly kind: 'doubt'; readonly call: CallOption };

/** 線形合同法。テストで再現可能な乱数を作る。 */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

function randInt(rng: Rng, minInclusive: number, maxInclusive: number): number {
  if (maxInclusive <= minInclusive) return minInclusive;
  const span = maxInclusive - minInclusive + 1;
  return minInclusive + Math.floor(rng() * span);
}

/** 相手（＝これから査察するプレイヤー）が過去にどれだけ疑ってきたか。 */
function doubtRateAgainst(state: GameState, inspectorId: string): number {
  const rounds = state.history.filter((h) => h.inspectorId === inspectorId);
  if (rounds.length === 0) return 0.5;
  const doubted = rounds.filter((h) => h.outcome !== 'pass').length;
  return doubted / rounds.length;
}

/**
 * 密輸人としての判断（AC-18-2）。
 *
 * 狙い:
 * - 相手の自国口座が低く 1億コールが撃てないなら、上限いっぱいを通しにいく。
 * - よく疑ってくる相手には、コール額を1匹だけ上回る「刺し」を混ぜる。
 * - 疑わない相手には、静かに小口を積む。
 * - たまに 0匹を混ぜてダウトを空振りさせる。
 */
export function decideSmuggle(state: GameState, rng: Rng): number {
  const max = maxSmuggleFor(state);
  if (max <= 0) return 0;

  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);
  const enabled = availableCalls(state).filter((c) => c.enabled);
  const highestCall = enabled.length === 0 ? 0 : Math.max(...enabled.map((c) => c.value));
  const doubtRate = doubtRateAgainst(state, inspectorId);

  // 査察官がダウトできない → 通し放題。上限まで運ぶ。
  if (enabled.length === 0) return max;

  // 終盤の追い込み: 負けていて残りラウンドが少ないなら大きく張る
  const remaining = state.totalRounds - state.roundIndex;
  const behind = state.accounts[smugglerId].home < state.accounts[inspectorId].home;
  if (behind && remaining <= 4) {
    return Math.min(max, Math.max(highestCall + 1, Math.floor(max * 0.9)));
  }

  const roll = rng();

  // 空のケースでダウトを消費させる
  if (roll < 0.1) return 0;

  // 「刺し」: 最高コール + 1匹。通れば大きく、外れても相手のコールを空振りさせる
  if (roll < 0.1 + doubtRate * 0.35 && highestCall + 1 <= max) {
    return highestCall + 1;
  }

  // 疑われにくいなら小口を積む
  if (roll < 0.75) {
    const ceiling = Math.min(max, Math.max(1, Math.floor(highestCall * 0.8)));
    return randInt(rng, 0, ceiling);
  }

  // 残りは中〜大口をランダムに
  return randInt(rng, Math.floor(max * 0.4), max);
}

/**
 * 査察官としての判断（AC-18-3 / AC-18-4）。
 *
 * 狙い:
 * - 有効なコールが1つも無ければ必ずパス（AC-18-4）。
 * - 相手が過去に大きく通してきているほど疑う。
 * - 自分の残高が薄いときは、外したときのペナルティが致命傷になるので慎重に。
 * - 1億コールは絶対に負けない（密輸上限も1億のため）ので、撃てるなら価値が高い。
 */
export function decideInspection(state: GameState, rng: Rng): Inspection {
  const enabled = availableCalls(state).filter((c) => c.enabled);
  if (enabled.length === 0) return { kind: 'pass' };

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const myHome = state.accounts[inspectorId].home;

  // 相手が過去に通した／没収された額の平均
  const theirRounds = state.history.filter((h) => h.smugglerId === smugglerId);
  const avgCase =
    theirRounds.length === 0
      ? MAX_SMUGGLE / 4
      : theirRounds.reduce((sum, h) => sum + h.caseAmount, 0) / theirRounds.length;

  // 平均が大きいほど疑う。0.15 〜 0.75 の範囲に収める。
  const aggression = Math.min(0.75, Math.max(0.15, avgCase / MAX_SMUGGLE + 0.15));

  // 終盤で負けているなら博打に出る
  const remaining = state.totalRounds - state.roundIndex;
  const behind = myHome < state.accounts[smugglerId].home;
  const desperation = behind && remaining <= 4 ? 0.25 : 0;

  if (rng() > aggression + desperation) return { kind: 'pass' };

  // コール額を選ぶ。相手の平均密輸額を上回る最小のコールを基本線にする。
  const sorted = [...enabled].sort((a, b) => a.value - b.value);
  const covering = sorted.find((c) => c.value >= avgCase);
  let picked = covering?.value ?? sorted[sorted.length - 1]?.value;
  if (picked === undefined) return { kind: 'pass' };

  // 外したときのペナルティが自国口座の 6割を超えるなら、1段階落とす
  if (penaltyFor(picked) > myHome * 0.6) {
    const safer = [...sorted].reverse().find((c) => penaltyFor(c.value) <= myHome * 0.6);
    if (safer !== undefined) picked = safer.value;
  }

  return { kind: 'doubt', call: picked };
}
