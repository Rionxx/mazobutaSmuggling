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
 * 勝敗マトリクス（CLAUDE.md §1.4）: 没収されるのは**額を言い当てられたときだけ**。
 * したがって密輸人の課題は「相手が言い当てそうな額を避ける」ことに尽きる。
 *
 * 狙い:
 * - 大きい額ほど通ったときの利得が大きいので、基本は大きく出したい。
 * - ただし自分が繰り返した額は読まれる。過去に自分が出した額ほど選びにくくする。
 * - 相手が実際にコールしてきた額は避ける。
 * - 0匹は利得ゼロだが、相手のダウトを完全に空振りさせられる（ペナルティも0）。
 */
export function decideSmuggle(state: GameState, rng: Rng): SmuggleOption {
  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);
  const options = availableSmuggles(state).filter((s) => s.enabled);
  const maxAvailable = options.reduce<SmuggleOption>((m, o) => (o.value > m ? o.value : m), 0);
  if (maxAvailable === 0) return 0;

  const enabledCalls = availableCalls(state).filter((c) => c.enabled);
  // 査察官がダウトできない → 言い当てられる心配がない。選べる最大額を運ぶ。
  if (enabledCalls.length === 0) return maxAvailable;

  const doubtRate = doubtRateAgainst(state, inspectorId);
  // 自分が過去に出した額（読まれている可能性）
  const myPast = state.history.filter((h) => h.smugglerId === smugglerId);
  // 相手が過去にコールしてきた額（次も撃ってきそうな額）
  const theirCalls = state.history.filter((h) => h.inspectorId === inspectorId && h.call !== null);

  const weights = options.map((o) => {
    const v = o.value;
    let w: number;

    if (v === 0) {
      // 利得はないが、相手のダウトを確実に空振りさせられる。
      // 疑い深い相手ほど価値が上がるが、積み上げには寄与しないので控えめに。
      w = 6 + doubtRate * 16;
    } else {
      // 通ったときの利得に比例させる（大きいほど魅力的）
      w = 10 + (v / MAX_SMUGGLE) * 26;
    }

    // 自分が繰り返している額は読まれやすいので下げる
    const repeats = myPast.filter((h) => h.caseAmount === v).length;
    w *= Math.max(0.35, 1 - repeats * 0.18);

    // 相手が実際に撃ってきた額は避ける
    const called = theirCalls.filter((h) => h.call === v).length;
    w *= Math.max(0.3, 1 - called * 0.28);

    return Math.max(1, w);
  });

  return weightedPick(
    options.map((o, i) => ({ value: o.value, weight: weights[i] ?? 1 })),
    rng,
  );
}

/**
 * 査察官としての判断（AC-18-3 / AC-18-4）。
 *
 * 言い当て方式なので、査察官の課題は「相手が今回いくら詰めたかを当てる」ことだけ。
 *
 * 重要な点として、**ペナルティは密輸額の 50% であってコール額に依存しない**。
 * つまり「安全なコール額」というものが存在せず、
 * どの額を選んでも外したときの支払いは同じになる。
 * したがって選ぶべきは常に「いちばん出そうな額」であり、
 * 悩むのは「そもそもダウトするか否か」だけになる。
 *
 * - 有効なコールが1つも無ければ必ずパス（AC-18-4）。
 * - 相手の過去の傾向から最頻値を推定し、それに最も近い有効なコールを選ぶ。
 * - 傾向が読めないうちは当たりにくいので慎重にする。
 */
export function decideInspection(state: GameState, rng: Rng): Inspection {
  const enabled = availableCalls(state).filter((c) => c.enabled);
  if (enabled.length === 0) return { kind: 'pass' };

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const myHome = state.accounts[inspectorId].home;
  const theirRounds = state.history.filter((h) => h.smugglerId === smugglerId);

  // 相手が最も多く出している額を推定する
  const tally = new Map<number, number>();
  for (const h of theirRounds) {
    tally.set(h.caseAmount, (tally.get(h.caseAmount) ?? 0) + 1);
  }
  let guess = MAX_SMUGGLE / 2;
  let best = 0;
  for (const [value, count] of tally) {
    if (count > best) {
      best = count;
      guess = value;
    }
  }

  // 当たりそうな確信の度合い。履歴が少ないうちは低い。
  const samples = theirRounds.length;
  const confidence = samples === 0 ? 0 : Math.min(0.6, (best / samples) * (samples / (samples + 3)));

  // 外したときの想定損失が自国口座に対して重いほど慎重になる
  const exposure = Math.min(1, penaltyFor(MAX_SMUGGLE) / Math.max(1, myHome));
  const caution = exposure * 0.3;

  const remaining = state.totalRounds - state.roundIndex;
  const behind = state.accounts[inspectorId].third < state.accounts[smugglerId].third;
  const desperation = behind && remaining <= 4 ? 0.3 : 0;

  const willDoubt = 0.12 + confidence + desperation - caution;
  if (rng() > willDoubt) return { kind: 'pass' };

  // 推定値にいちばん近い有効なコールを選ぶ。
  // ペナルティはコール額に依存しないので、額を下げて逃げる意味はない。
  let picked = enabled[0]!.value;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const c of enabled) {
    const distance = Math.abs(c.value - guess);
    if (distance < bestDistance) {
      bestDistance = distance;
      picked = c.value;
    }
  }

  return { kind: 'doubt', call: picked };
}
