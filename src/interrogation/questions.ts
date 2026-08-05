/**
 * 【CLAUDE.md §1.9】問い詰め（尋問）フェーズのデータ。
 *
 * 確定仕様:
 * - 口座・判定・勝敗に一切影響しない **純粋な演出**。
 * - 密輸人は自由に嘘をつける。回答に真実の制約を課さない。
 * - したがって core には尋問ロジックを置かない（このモジュールは core を import しない）。
 *
 * 設計方針:
 * - 質問は「答えにくさ」の種類で分ける。
 *   量を問う / 断言させる / 前回と比較させる / 感情を突く / 相手の読みを読ませる。
 * - 回答は必ず3択。どれを選んでも**嘘にも本当にもなりうる**ようにする。
 *   「正直な回答」が1つしかないと、選択そのものが情報を漏らしてしまうため。
 * - 回答には温度差（強気 / はぐらかし / 弱気）を持たせ、
 *   ブラフの演技としてプレイヤーが選び分けられるようにする。
 */

export type AnswerTone = 'bold' | 'evasive' | 'meek';

export interface Answer {
  readonly id: string;
  readonly text: string;
  readonly tone: AnswerTone;
}

export interface Question {
  readonly id: string;
  /** 査察官が投げる問い */
  readonly text: string;
  /** 査察官側のボタンに出す短いラベル */
  readonly label: string;
  readonly answers: readonly [Answer, Answer, Answer];
}

export const QUESTIONS: readonly Question[] = [
  {
    id: 'q-amount',
    label: '量を問う',
    text: 'そのケース、ずいぶん持ち上げにくそうだな。中身は何匹だ。',
    answers: [
      { id: 'a1', text: '数える必要もない。空っぽだよ。', tone: 'bold' },
      { id: 'a2', text: '「何匹か」を答える義務は、こちらにはないはずですが。', tone: 'evasive' },
      { id: 'a3', text: '……多くはない。本当だ。少しだけだ。', tone: 'meek' },
    ],
  },
  {
    id: 'q-swear',
    label: '断言させる',
    text: '一つだけ答えろ。そのケースに、5,000万匹以上入っているか。',
    answers: [
      { id: 'a1', text: '入っていない。誓ってもいい。', tone: 'bold' },
      { id: 'a2', text: 'あなたが開ければ分かることでしょう。どうぞ。', tone: 'evasive' },
      { id: 'a3', text: 'そんな大それた真似、僕にできると思いますか。', tone: 'meek' },
    ],
  },
  {
    id: 'q-compare',
    label: '前回と比べさせる',
    text: '前のラウンドと比べて、多いか、少ないか。それだけでいい。',
    answers: [
      { id: 'a1', text: '前より多い。だから何だ。', tone: 'bold' },
      { id: 'a2', text: '前回のことは忘れました。毎回、同じ気持ちで詰めています。', tone: 'evasive' },
      { id: 'a3', text: '前より少ない。だいぶ、慎重になったので。', tone: 'meek' },
    ],
  },
  {
    id: 'q-sweat',
    label: '動揺を突く',
    text: 'さっきから手が震えているぞ。何をそんなに怖がっている。',
    answers: [
      { id: 'a1', text: '寒いだけだ。この国境、風が強い。', tone: 'bold' },
      { id: 'a2', text: '疑われているのに震えない人がいたら、そちらの方が怖いのでは。', tone: 'evasive' },
      { id: 'a3', text: '怖いですよ。あなたに開けられるのが。', tone: 'meek' },
    ],
  },
  {
    id: 'q-mirror',
    label: '読みを読ませる',
    text: '私がこのケースを開けると思うか。正直に言え。',
    answers: [
      { id: 'a1', text: '開けるだろうな。あなたは今、負けているから。', tone: 'bold' },
      { id: 'a2', text: 'さあ。あなたの財布と相談すればいいのでは。', tone: 'evasive' },
      { id: 'a3', text: '開けないでほしい、とは思っています。', tone: 'meek' },
    ],
  },
  {
    id: 'q-bribe',
    label: '揺さぶる',
    text: '正直に言えば、今回は見逃してやってもいい。どうする。',
    answers: [
      { id: 'a1', text: 'その言葉、録音しておけばよかったな。', tone: 'bold' },
      { id: 'a2', text: '見逃す気があるなら、最初から呼び止めていないでしょう。', tone: 'evasive' },
      { id: 'a3', text: '……本当に、見逃してくれますか。', tone: 'meek' },
    ],
  },
  {
    id: 'q-empty',
    label: '空を疑う',
    text: 'いやに落ち着いているな。まさか、空のケースを運んでいるのか。',
    answers: [
      { id: 'a1', text: 'ご想像にお任せします。開ければ分かる。', tone: 'bold' },
      { id: 'a2', text: '空のケースを運ぶ人間が、この世にいると思いますか。', tone: 'evasive' },
      { id: 'a3', text: '空です。……信じてもらえないでしょうけど。', tone: 'meek' },
    ],
  },
  {
    id: 'q-career',
    label: '経歴を突く',
    text: 'お前、これで何度目だ。そろそろ顔を覚えたぞ。',
    answers: [
      { id: 'a1', text: '覚えてもらえて光栄だ。まだ一度も捕まっていないがな。', tone: 'bold' },
      { id: 'a2', text: '毎日たくさんの豚が国境を越えます。私だけ見ないでください。', tone: 'evasive' },
      { id: 'a3', text: '今日で最後にするつもりです。本当です。', tone: 'meek' },
    ],
  },
];

/** 決定的に3問を選ぶ（同じラウンドでは同じ3問が出る）。 */
export function questionsForRound(roundIndex: number, count = 3): readonly Question[] {
  const total = QUESTIONS.length;
  const picked: Question[] = [];
  for (let i = 0; i < Math.min(count, total); i += 1) {
    // ラウンドごとに開始位置をずらし、素数ステップで巡回させる
    const q = QUESTIONS[(roundIndex * 3 + i * 5) % total];
    if (q !== undefined && !picked.includes(q)) picked.push(q);
  }
  // 重複で数が足りない場合は先頭から補う
  for (const q of QUESTIONS) {
    if (picked.length >= Math.min(count, total)) break;
    if (!picked.includes(q)) picked.push(q);
  }
  return picked;
}

export function findQuestion(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

/** 査察官がこの尋問から得られる情報は「回答の温度」だけ、という注意書き。 */
export const INTERROGATION_DISCLAIMER =
  '密輸人は自由に嘘をつけます。この回答は口座にも判定にも影響しません。';
