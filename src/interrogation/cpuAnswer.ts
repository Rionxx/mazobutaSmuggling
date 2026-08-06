/**
 * CPU の尋問まわりの判断。
 *
 * 演出のみなので勝敗には影響しないが、CPU が毎回同じ温度で答えると
 * 「答えの温度＝密輸額」という誤った相関を人間が学習してしまう。
 * それを避けるため、**密輸額と回答の温度は意図的に無相関**にする。
 */

import type { Answer, Question } from './questions';
import { MAX_EXCHANGES } from './questions';

export type Rng = () => number;

/**
 * 回答を選ぶ。密輸額を引数に取らないのは、相関を作らないことを
 * 型のレベルで保証するため。
 */
export function chooseCpuAnswer(question: Question, rng: Rng): Answer {
  const index = Math.floor(rng() * question.answers.length);
  const picked = question.answers[Math.min(index, question.answers.length - 1)];
  if (picked === undefined) throw new Error('cpuAnswer: 回答候補が空です');
  return picked;
}

/** CPU が査察官のとき、そもそも問い詰めるかどうか。 */
export function shouldCpuInterrogate(rng: Rng): boolean {
  return rng() < 0.55;
}

/**
 * CPU が査察官のとき、回答を聞いたあとさらに追及するか。
 *
 * 往復が進むほど打ち切りやすくする（延々と続くとテンポが悪いため）。
 * 上限に達したら必ず打ち切る。
 */
export function shouldCpuPressFurther(exchangeCount: number, rng: Rng): boolean {
  if (exchangeCount >= MAX_EXCHANGES) return false;
  const chance = exchangeCount === 1 ? 0.5 : 0.25;
  return rng() < chance;
}

/** CPU が査察官のとき、どの質問を投げるか。 */
export function chooseCpuQuestion(questions: readonly Question[], rng: Rng): Question {
  const index = Math.floor(rng() * questions.length);
  const picked = questions[Math.min(index, questions.length - 1)];
  if (picked === undefined) throw new Error('cpuAnswer: 質問候補が空です');
  return picked;
}
