/**
 * 煽り・罵倒テキスト（CLAUDE.md §1.7 / §1.8）。
 *
 * - キャラクター・固有名詞は完全オリジナル。
 * - 露悪的すぎず、コミカルに。人格ではなく「判断」を茶化す。
 * - core を一切変更せず、RoundResult / GameState を読むだけ。
 *
 * 【要件⑧ 罵倒演出強化】状況別（0匹密輸 / 大型没収 / 大差 / 僅差 など）に候補を分ける。
 * 選択は決定的にする（同じ結果には同じ文言）ため、乱数ではなくラウンド番号でローテーションする。
 */

import {
  MAX_SMUGGLE,
  SMUGGLE_OPTIONS,
  type GameState,
  type PlayerId,
  type RoundResult,
  type Winner,
} from '../core/types';

/** 大型と見なす閾値: 密輸上限の半分（5000万匹） */
const BIG = MAX_SMUGGLE / 2;
/** 僅差と見なす閾値: 2500万匹 */
const CLOSE_MARGIN = 25_000_000;
/** 大差と見なす閾値: 2億匹 */
const BLOWOUT_MARGIN = 200_000_000;

export interface Taunt {
  /** 見出し的な一言 */
  readonly headline: string;
  /** 添える一言 */
  readonly jab: string;
  /** 演出の色味 */
  readonly tone: 'pass' | 'seize' | 'smuggle' | 'empty' | 'neutral';
}

/** 決定的に1件選ぶ。候補が空になることはない（AC-17-4）。 */
function pick<T>(candidates: readonly T[], seed: number): T {
  const first = candidates[Math.abs(seed) % candidates.length];
  if (first === undefined) throw new Error('taunt: 候補が空です');
  return first;
}

// --- ラウンド結果の煽り ---

const EMPTY_CASE_PASSED: readonly Taunt[] = [
  { headline: '空。', jab: '何も詰めずに運んだ。度胸か、ただの無駄足か。', tone: 'empty' },
  { headline: 'ケースは軽かった', jab: '0匹。国境を越えた空気の輸送、お疲れさま。', tone: 'empty' },
  { headline: '密輸額 0匹', jab: '査察官は何も奪えず、密輸人は何も得ていない。仲良し。', tone: 'empty' },
];

const EMPTY_CASE_DOUBTED: readonly Taunt[] = [
  { headline: 'カラ振り', jab: 'ケースは空。コールした分だけ、間抜けが際立つ。', tone: 'empty' },
  { headline: '没収額 0匹', jab: '勝ちは勝ち。ただし1匹も増えていない。', tone: 'empty' },
  { headline: '空箱にダウト', jab: '疑い深さだけが空回りした。', tone: 'empty' },
];

const PASS_SMALL: readonly Taunt[] = [
  { headline: '静かに通過', jab: '小口を積む地味な仕事。だが最後に効いてくる。', tone: 'pass' },
  { headline: '通った', jab: '疑われないほど小さい。それが狙いなら上出来。', tone: 'pass' },
  { headline: 'また一歩', jab: 'ちまちま運ぶ豚が、いちばん長生きする。', tone: 'pass' },
];

const PASS_BIG: readonly Taunt[] = [
  { headline: '大物が抜けた', jab: '開けていれば全部取れた。開けなかったのはあなたです。', tone: 'pass' },
  { headline: '素通り', jab: 'その大きさで通すか。査察官の目は節穴だったらしい。', tone: 'pass' },
  { headline: '丸ごと通過', jab: '今の、獲れましたよ。今の。', tone: 'pass' },
];

const SEIZE_SMALL: readonly Taunt[] = [
  { headline: '押収', jab: '小物を仕留めた。労力に見合ったかは知らない。', tone: 'seize' },
  { headline: '御用', jab: '当てたのは事実。額は控えめだが。', tone: 'seize' },
  { headline: '摘発', jab: 'せこい密輸には、せこい戦果。', tone: 'seize' },
];

const SEIZE_BIG: readonly Taunt[] = [
  { headline: '一網打尽', jab: '大量押収。密輸人の顔を見てあげてください。', tone: 'seize' },
  { headline: '全部いただく', jab: 'ケースの中身がまるごと国庫行き。豪快な献上だった。', tone: 'seize' },
  { headline: '大型摘発', jab: '欲をかいた分だけ、失うものも大きい。', tone: 'seize' },
];

const SMUGGLE_WIN: readonly Taunt[] = [
  { headline: '読み負け', jab: 'コールは届かなかった。おまけに罰金まで持っていかれる。', tone: 'smuggle' },
  { headline: '突破', jab: '疑ったのに、疑い方が足りなかった。いちばん高くつくパターン。', tone: 'smuggle' },
  { headline: '空振り', jab: '当てにいって外した。密輸人にとっては最高のごちそう。', tone: 'smuggle' },
];

const SMUGGLE_WIN_NARROW: readonly Taunt[] = [
  { headline: 'あと一段', jab: '選択肢ひとつ分の読み違い。当たっていれば全部取れていた。', tone: 'smuggle' },
  { headline: '紙一重', jab: 'そのズレを狙って詰められている。完全に読まれている。', tone: 'smuggle' },
];

/**
 * ラウンド結果に対する煽り。
 * 「密輸額がコールをわずかに上回った」ケースを別扱いにして、読み合いの痛みを強調する。
 */
export function tauntForRound(r: RoundResult): Taunt {
  const seed = r.roundIndex;

  if (r.caseAmount === 0) {
    return pick(r.outcome === 'pass' ? EMPTY_CASE_PASSED : EMPTY_CASE_DOUBTED, seed);
  }

  switch (r.outcome) {
    case 'pass':
      return pick(r.smuggled >= BIG ? PASS_BIG : PASS_SMALL, seed);
    case 'inspector-win':
      return pick(r.seized >= BIG ? SEIZE_BIG : SEIZE_SMALL, seed);
    case 'smuggler-win': {
      // 言い当て方式では「選択肢1つぶんだけずれた」ときを紙一重とみなす
      const call = r.call ?? 0;
      const sorted = [...SMUGGLE_OPTIONS].sort((a, b) => a - b);
      const callIndex = sorted.indexOf(call as (typeof sorted)[number]);
      const amountIndex = sorted.indexOf(r.caseAmount as (typeof sorted)[number]);
      const narrow =
        callIndex >= 0 && amountIndex >= 0 && Math.abs(callIndex - amountIndex) === 1;
      return pick(narrow ? SMUGGLE_WIN_NARROW : SMUGGLE_WIN, seed);
    }
  }
}

// --- 決着の煽り ---

const FINAL_BLOWOUT: readonly Taunt[] = [
  { headline: '完敗', jab: 'ここまで差がつくと、読み合いですらなかった。', tone: 'neutral' },
  { headline: '一方的', jab: '片方だけが太った。豚として正しい姿ではある。', tone: 'neutral' },
];

const FINAL_CLEAR: readonly Taunt[] = [
  { headline: '勝負あり', jab: '通した回数ではなく、通させなかった回数で決まった。', tone: 'neutral' },
  { headline: '決着', jab: '運んだ豚の数が、そのまま器の大きさになった。', tone: 'neutral' },
];

const FINAL_CLOSE: readonly Taunt[] = [
  { headline: '薄氷', jab: 'あと1回の判断が逆なら、結果も逆だった。', tone: 'neutral' },
  { headline: '僅差', jab: 'ほぼ互角。次は勝てる、と全員が思う負け方。', tone: 'neutral' },
];

const FINAL_DRAW: readonly Taunt[] = [
  { headline: '引き分け', jab: '1匹の差もつかなかった。もう一回やるしかない。', tone: 'neutral' },
  { headline: '完全な均衡', jab: '読み合った結果、何も動かなかった。芸術的な無駄。', tone: 'neutral' },
];

export interface FinalTaunt extends Taunt {
  readonly margin: number;
  readonly kind: 'blowout' | 'clear' | 'close' | 'draw';
}

export function tauntForFinal(state: GameState, winner: Winner): FinalTaunt {
  // 勝敗は第三国口座で決まる（CLAUDE.md §1.5）
  const margin = Math.abs(state.accounts.P1.third - state.accounts.P2.third);
  const seed = state.totalRounds + margin;

  if (winner.kind === 'draw') {
    return { ...pick(FINAL_DRAW, seed), margin, kind: 'draw' };
  }
  if (margin >= BLOWOUT_MARGIN) {
    return { ...pick(FINAL_BLOWOUT, seed), margin, kind: 'blowout' };
  }
  if (margin <= CLOSE_MARGIN) {
    return { ...pick(FINAL_CLOSE, seed), margin, kind: 'close' };
  }
  return { ...pick(FINAL_CLEAR, seed), margin, kind: 'clear' };
}

/** ペナルティが残高不足で打ち切られたときの一言（FR-09 の演出）。 */
export function tauntForShortPenalty(paid: number, requested: number): string | null {
  if (paid >= requested) return null;
  if (paid === 0) return '査察官の自国口座は空。罰金を取ろうにも、取るものがなかった。';
  return '査察官の自国口座が底をついた。払えたのはここまで。';
}

/** 密輸フェーズの煽り（入力前に表示する軽い挑発）。 */
export function tauntForSmuggler(state: GameState, smugglerId: PlayerId): string {
  const home = state.accounts[smugglerId].home;
  if (home === 0) return '原資はゼロ。もう運ぶ豚がいない。';
  if (home < MAX_SMUGGLE) return '残りは心もとない。ここからどう組み立てる。';
  const seed = state.roundIndex;
  return pick(
    [
      'いくら詰める。相手はあなたの顔を見ている。',
      '欲を出せば開けられる。出さなければ勝てない。',
      '前のラウンドの自分を、相手は覚えている。',
    ],
    seed,
  );
}
