/**
 * チュートリアルの台本。
 *
 * 【重要】判定は実ゲームと同じ core をそのまま使う（CLAUDE.md §2）。
 * ここにはロジックを一切書かず、「どの操作を、どんな説明とともに見せるか」だけを定義する。
 */

import type { CallOption } from '../core/types';

export type TutorialAction =
  | { readonly kind: 'explain' }
  | { readonly kind: 'smuggle'; readonly amount: number }
  | { readonly kind: 'reveal' }
  | { readonly kind: 'pass' }
  | { readonly kind: 'doubt'; readonly call: CallOption }
  | { readonly kind: 'next' }
  | { readonly kind: 'finish' };

export interface TutorialStep {
  readonly id: string;
  readonly title: string;
  /** 説明文。段落ごとに配列。 */
  readonly body: readonly string[];
  /** 「次へ」ボタンの文言 */
  readonly cta: string;
  /** このステップで core に対して行う操作 */
  readonly action: TutorialAction;
  /** 口座パネルを表示するか（秘匿の説明時は隠す） */
  readonly showAccounts: boolean;
  /** 直近のラウンド結果を表示するか */
  readonly showResult: boolean;
}

/**
 * ラウンド1: パスを体験する（密輸額 3000万匹）
 * ラウンド2: ダウトを体験する（密輸額 6000万匹 / コール 5000万匹 → 密輸人の勝ち + ペナルティ）
 *
 * ラウンド2で「密輸人の勝ち」を見せるのは、ペナルティという
 * このゲーム最大の振れ幅を体験させるため。
 */
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'intro',
    title: '2つの口座',
    body: [
      'あなたは豚の密輸人です。口座は2つあります。',
      '「自国口座」は手持ちの原資。ここから豚を持ち出します。**勝敗には数えません。**',
      '「第三国口座」は密輸の到達先。**ここに運び込んだ豚の数で勝敗が決まります。**',
    ],
    cta: 'ケースを開く',
    action: { kind: 'explain' },
    showAccounts: true,
    showResult: false,
  },
  {
    id: 'smuggle',
    title: 'ケースに詰める',
    body: [
      '密輸人は 0匹 / 2,500万匹 / 5,000万匹 / 1億匹 の4択からケースに詰めます。',
      '自国口座の残高で足りない選択肢は選べません。ここでは 2,500万匹 を詰めてみましょう。',
    ],
    cta: '2,500万匹 を詰める',
    action: { kind: 'smuggle', amount: 25_000_000 },
    showAccounts: true,
    showResult: false,
  },
  {
    id: 'handoff',
    title: '相手に見せない',
    body: [
      'ケースを閉じたら、端末を伏せて査察官に渡します。',
      '査察官は中身を知りません。ここが読み合いの起点です。',
    ],
    cta: '査察官が受け取った',
    action: { kind: 'reveal' },
    showAccounts: false,
    showResult: false,
  },
  {
    id: 'pass',
    title: '選択肢①「パス」',
    body: [
      '査察官には2つの選択肢があります。まずは「パス」。',
      'パスすると、ケースの中身はそのまま密輸人の第三国口座へ入ります。査察官の口座は1匹も動きません。',
      '安全ですが、相手を太らせ続けることになります。',
    ],
    cta: 'パスする',
    action: { kind: 'pass' },
    showAccounts: true,
    showResult: false,
  },
  {
    id: 'pass-result',
    title: 'パスの結果',
    body: [
      '2,500万匹が、自国口座から第三国口座へ移りました。',
      '密輸人の総額は変わりません。変わったのは「勝敗に数える口座」の中身です。',
    ],
    cta: '次は「ダウト」を見る',
    action: { kind: 'next' },
    showAccounts: true,
    showResult: true,
  },
  {
    id: 'round2-smuggle',
    title: '密輸人が交代',
    body: [
      '密輸人と査察官は毎ラウンド交代します。選んだターン数だけ、お互いが同じ回数の密輸を行います。',
      '今度は 5,000万匹 を詰めてみます。',
    ],
    cta: '5,000万匹 を詰める',
    action: { kind: 'smuggle', amount: 50_000_000 },
    showAccounts: true,
    showResult: false,
  },
  {
    id: 'round2-handoff',
    title: 'もう一度、伏せて渡す',
    body: ['査察官はまた中身を知りません。'],
    cta: '査察官が受け取った',
    action: { kind: 'reveal' },
    showAccounts: false,
    showResult: false,
  },
  {
    id: 'doubt',
    title: '選択肢②「ダウト」',
    body: [
      'もう1つの選択肢が「ダウト」。コール額を 2,500万匹 / 5,000万匹 / 1億匹 の3択から宣言します。密輸は4択、コールは3択です。',
      'コール額は「**ケースには X 匹以上入っている**」という主張です。',
      '中身が宣言額 **以上** なら査察官の勝ち。中身を全額没収し、査察官の第三国口座に入ります。',
      '中身が宣言額を **下回れば** 査察官の外れ。密輸は成立し、さらに **中身の50%** を査察官が密輸人へ支払います。',
      'なお、自国口座の2倍を超えるコールは宣言できません。',
      'ここでは 1億匹 でコールしてみましょう。中身は 5,000万匹 です。',
    ],
    cta: '1億匹 でコールする',
    action: { kind: 'doubt', call: 100_000_000 },
    showAccounts: true,
    showResult: false,
  },
  {
    id: 'doubt-result',
    title: 'ダウトの結果とペナルティ',
    body: [
      '中身 5,000万匹 < コール 1億匹。査察官の外れです。',
      '5,000万匹は無事に第三国口座へ入り、さらにペナルティ 2,500万匹（中身の50%）が査察官から密輸人へ移りました。',
      '1回の読み違いで 7,500万匹の差がつきます。これがダウトの重さです。',
    ],
    cta: '勝利条件を確認する',
    action: { kind: 'explain' },
    showAccounts: true,
    showResult: true,
  },
  {
    id: 'win',
    title: '勝利条件',
    body: [
      '規定ラウンドを終えた時点で、**第三国口座**が多い方の勝ち。同数なら引き分けです。',
      '自国口座（原資）にどれだけ豚が残っていても、勝敗には一切関係ありません。運び込んだ豚だけが数えられます。',
      '通すか、開けるか。あなたの豚を守れるのはあなただけです。',
    ],
    cta: 'チュートリアルを終える',
    action: { kind: 'finish' },
    showAccounts: true,
    showResult: false,
  },
];
