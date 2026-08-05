/**
 * 【要件⑧】CPU 戦略。密輸人・査察官の両方を担当する。
 *
 * 制約（CLAUDE.md §2）:
 * - core の純粋関数のみに依存する（cpu → core の一方向）。
 * - Math.random を直接使わない。乱数は Rng として注入する（AC-18-5: 決定性）。
 * - 合法手しか返さない（AC-18-2 〜 AC-18-4）。core 側でも再検証されるが、
 *   ここで違法手を作らないこと自体を責務とする。
 */

import {
  availableCalls,
  availableSmuggles,
  inspectorOf,
  penaltyFor,
  smugglerOf,
} from '../core/rules';
import { MAX_SMUGGLE, type CallOption, type GameState, type SmuggleOption } from '../core/types';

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

/** 相手（＝これから査察するプレイヤー）が過去にどれだけ疑ってきたか。 */
function doubtRateAgainst(state: GameState, inspectorId: string): number {
  const rounds = state.history.filter((h) => h.inspectorId === inspectorId);
  if (rounds.length === 0) return 0.5;
  const doubted = rounds.filter((h) => h.outcome !== 'pass').length;
  return doubted / rounds.length;
}

/** 重み付き抽選。候補は必ず1件以上ある（0匹は常に有効）。 */
function weightedPick(
  options: readonly { readonly value: SmuggleOption; readonly weight: number }[],
  rng: Rng,
): SmuggleOption {
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  if (total <= 0) return options[0]?.value ?? 0;
  let roll = rng() * total;
  for (const o of options) {
    roll -= o.weight;
    if (roll <= 0) return o.value;
  }
  return options[options.length - 1]?.value ?? 0;
}

/**
 * 密輸人としての判断（AC-18-2）。4択から選ぶ。
 *
 * 勝敗マトリクス（CLAUDE.md §1.3 / §1.4 の帰結）:
 *   1億は 2500万/5000万コールを抜ける。5000万は 2500万コールのみ抜ける。
 *   2500万と0匹はどのコールにも抜けない（ただし0匹は没収額も0）。
 *
 * 狙い:
 * - 査察官がダウトできないなら、選べる最大額を通す。
 * - よく疑ってくる相手には、相手が撃てる最大コールを上回る額を選ぶ。
 * - 疑ってこない相手には、無難に積む。
 * - 0匹を一定割合で混ぜ、ダウトを空振りさせる。
 */
export function decideSmuggle(state: GameState, rng: Rng): SmuggleOption {
  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);
  const options = availableSmuggles(state).filter((s) => s.enabled);
  const values = options.map((o) => o.value);
  const maxAvailable = values.reduce<SmuggleOption>((m, v) => (v > m ? v : m), 0);
  if (maxAvailable === 0) return 0;

  const enabledCalls = availableCalls(state).filter((c) => c.enabled);
  const highestCall = enabledCalls.reduce((m, c) => Math.max(m, c.value), 0);
  const doubtRate = doubtRateAgainst(state, inspectorId);

  // 査察官がダウトできない → 通し放題。選べる最大額を運ぶ。
  if (enabledCalls.length === 0) return maxAvailable;

  // 終盤で負けているなら、相手のコールを抜ける最小の額を狙う
  const remaining = state.totalRounds - state.roundIndex;
  const behind = state.accounts[smugglerId].home < state.accounts[inspectorId].home;
  if (behind && remaining <= 4) {
    const breaking = values.filter((v) => v > highestCall);
    if (breaking.length > 0) {
      return breaking.reduce<SmuggleOption>((m, v) => (v < m || m === 0 ? v : m), breaking[0]!);
    }
    return maxAvailable;
  }

  // 各選択肢に重みを付ける
  const weights = options.map((o) => {
    const v = o.value;
    if (v === 0) {
      // 疑い深い相手ほど 0匹が刺さる（ダウトを空振りさせられる）
      return 8 + doubtRate * 22;
    }
    if (v > highestCall) {
      // 相手のコール上限を抜ける額。疑い深い相手ほど価値が高い
      return 18 + doubtRate * 30;
    }
    // 抜けない額。疑われにくいときに積む
    return 22 - doubtRate * 12;
  });

  return weightedPick(
    options.map((o, i) => ({ value: o.value, weight: Math.max(1, weights[i] ?? 1) })),
    rng,
  );
}

/**
 * 査察官としての判断（AC-18-3 / AC-18-4）。
 *
 * - 有効なコールが1つも無ければ必ずパス（AC-18-4）。
 * - 相手の過去の密輸額の平均が大きいほど疑う。
 * - 外したときのペナルティが自国口座を大きく削るなら、コールを1段階落とす。
 */
export function decideInspection(state: GameState, rng: Rng): Inspection {
  const enabled = availableCalls(state).filter((c) => c.enabled);
  if (enabled.length === 0) return { kind: 'pass' };

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const myHome = state.accounts[inspectorId].home;

  const theirRounds = state.history.filter((h) => h.smugglerId === smugglerId);
  const avgCase =
    theirRounds.length === 0
      ? MAX_SMUGGLE / 4
      : theirRounds.reduce((sum, h) => sum + h.caseAmount, 0) / theirRounds.length;

  const aggression = Math.min(0.75, Math.max(0.15, avgCase / MAX_SMUGGLE + 0.15));
  const remaining = state.totalRounds - state.roundIndex;
  const behind = myHome < state.accounts[smugglerId].home;
  const desperation = behind && remaining <= 4 ? 0.25 : 0;

  if (rng() > aggression + desperation) return { kind: 'pass' };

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
