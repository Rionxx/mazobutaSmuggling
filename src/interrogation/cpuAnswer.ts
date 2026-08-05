/**
 * CPU が密輸人のとき、どの回答を選ぶか。
 *
 * 演出のみなので勝敗には影響しないが、CPU が毎回同じ温度で答えると
 * 「答えの温度＝密輸額」という誤った相関を人間が学習してしまう。
 * それを避けるため、**密輸額と回答の温度は意図的に無相関**にする。
 */

import type { Answer, Question } from './questions';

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

/** CPU が査察官のとき、尋問するかどうか。演出なので軽めの頻度にする。 */
export function shouldCpuInterrogate(rng: Rng): boolean {
  return rng() < 0.45;
}

/** CPU が査察官のとき、どの質問を投げるか。 */
export function chooseCpuQuestion(questions: readonly Question[], rng: Rng): Question {
  const index = Math.floor(rng() * questions.length);
  const picked = questions[Math.min(index, questions.length - 1)];
  if (picked === undefined) throw new Error('cpuAnswer: 質問候補が空です');
  return picked;
}
