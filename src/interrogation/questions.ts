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
  /** 追撃専用の質問（最初の1問目には出さない） */
  readonly followUpOnly?: true;
}

/** 1ラウンドで許される追及の最大往復数（CLAUDE.md §1.9） */
export const MAX_EXCHANGES = 3;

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
  {
    id: 'q-press-bold',
    label: '強気を試す',
    text: 'ずいぶん強気だな。ならば、その言葉のまま開けさせてもらうが構わないな。',
    followUpOnly: true,
    answers: [
      { id: 'a1', text: 'どうぞ。開けて、何も出てこなかったときの顔が見たい。', tone: 'bold' },
      { id: 'a2', text: '構うも何も、決めるのはあなたでしょう。', tone: 'evasive' },
      { id: 'a3', text: '……いや、待ってくれ。開ける必要はない。', tone: 'meek' },
    ],
  },
  {
    id: 'q-press-evasive',
    label: '逃げ道を塞ぐ',
    text: 'はぐらかすな。「入っている」か「入っていない」か、二つに一つだ。',
    followUpOnly: true,
    answers: [
      { id: 'a1', text: '入っている。それで満足か。', tone: 'bold' },
      { id: 'a2', text: '二つに一つで答えられる話なら、査察はいらないでしょう。', tone: 'evasive' },
      { id: 'a3', text: '入っていません。……たぶん、あなたが思っているほどは。', tone: 'meek' },
    ],
  },
  {
    id: 'q-press-meek',
    label: '畳みかける',
    text: '声が小さくなったな。今なら聞いてやる。何匹だ。',
    followUpOnly: true,
    answers: [
      { id: 'a1', text: '急に優しくなったな。何か企んでいるだろう。', tone: 'bold' },
      { id: 'a2', text: '聞いてやる、の「やる」が引っかかります。', tone: 'evasive' },
      { id: 'a3', text: '……本当に、たいした数じゃないんです。', tone: 'meek' },
    ],
  },
  {
    id: 'q-press-repeat',
    label: '同じ問いを繰り返す',
    text: 'もう一度聞く。ケースの中身は何匹だ。さっきと同じ答えができるか。',
    followUpOnly: true,
    answers: [
      { id: 'a1', text: '何度聞かれても同じだ。', tone: 'bold' },
      { id: 'a2', text: '同じ質問には同じ価値しかありませんよ。', tone: 'evasive' },
      { id: 'a3', text: 'さっきと……同じです。同じ、です。', tone: 'meek' },
    ],
  },
];

/** 1問目に出せる質問（追撃専用を除く）。 */
const OPENERS: readonly Question[] = QUESTIONS.filter((q) => q.followUpOnly !== true);

/** 決定的に3問を選ぶ（同じラウンド・同じ往復数なら同じ3問が出る）。 */
export function questionsForRound(
  roundIndex: number,
  exchange = 0,
  count = 3,
): readonly Question[] {
  // 1問目は導入向きの質問から、2問目以降は追撃質問も混ぜる
  const pool = exchange === 0 ? OPENERS : QUESTIONS;
  const total = pool.length;
  const picked: Question[] = [];

  for (let i = 0; i < Math.min(count, total); i += 1) {
    const q = pool[(roundIndex * 3 + exchange * 7 + i * 5) % total];
    if (q !== undefined && !picked.includes(q)) picked.push(q);
  }
  for (const q of pool) {
    if (picked.length >= Math.min(count, total)) break;
    if (!picked.includes(q)) picked.push(q);
  }
  return picked;
}

/**
 * 直前の回答の温度に応じた追撃質問を選ぶ。
 * 「強気には食い下がる / 弱気には畳みかける / はぐらかしには言い直させる」
 * という方向で、会話が噛み合っているように見せる。
 */
export function followUpsFor(
  tone: AnswerTone,
  roundIndex: number,
  exchange: number,
  count = 3,
): readonly Question[] {
  const preferred = FOLLOW_UP_BY_TONE[tone];
  const picked: Question[] = [];

  for (const id of preferred) {
    const q = findQuestion(id);
    if (q !== undefined && !picked.includes(q)) picked.push(q);
    if (picked.length >= count) break;
  }
  // 足りなければ通常の出題から補う
  for (const q of questionsForRound(roundIndex, exchange, count)) {
    if (picked.length >= count) break;
    if (!picked.includes(q)) picked.push(q);
  }
  return picked.slice(0, count);
}

const FOLLOW_UP_BY_TONE: Record<AnswerTone, readonly string[]> = {
  // 強気で返してきた → その強気を試す
  bold: ['q-press-bold', 'q-swear', 'q-mirror'],
  // はぐらかされた → 逃げ道を塞ぐ
  evasive: ['q-press-evasive', 'q-amount', 'q-swear'],
  // 弱気に出てきた → 畳みかける
  meek: ['q-press-meek', 'q-bribe', 'q-empty'],
};

export function findQuestion(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

/** 査察官がこの尋問から得られる情報は「回答の温度」だけ、という注意書き。 */
export const INTERROGATION_DISCLAIMER =
  '密輸人は自由に嘘をつけます。この回答は口座にも判定にも影響しません。';
