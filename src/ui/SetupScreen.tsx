import { useState } from 'react';
import { ROUNDS_CHOICES, SMUGGLE_OPTIONS, TOTAL_CHOICES, type TotalPerPlayer } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';

/**
 * 【要件①】総額とターン数の選択。
 * 総額は CLAUDE.md §1.1、ターン数は §1.2。
 */
export function SetupScreen() {
  const start = useGameStore((s) => s.start);
  const goTitle = useGameStore((s) => s.goTitle);
  const mode = useGameStore((s) => s.mode);

  const [total, setTotal] = useState<TotalPerPlayer>(TOTAL_CHOICES[0] ?? 1_000_000_000);

  return (
    <div className="screen">
      <h2 className="screen-title">1人あたりの総額を選ぶ</h2>
      <p className="note">
        この額が<strong>自国口座（原資）</strong>に入った状態で始まります。
        原資を第三国口座へ運び込むのが目的です。
      </p>

      <div className="turn-choices">
        {TOTAL_CHOICES.map((n) => (
          <button
            key={n}
            type="button"
            className={`btn btn-turn${n === total ? ' is-selected' : ''}`}
            onClick={() => setTotal(n)}
          >
            <span className="turn-num">{n / 100_000_000}</span>
            <span className="turn-label">億匹</span>
          </button>
        ))}
      </div>

      <h2 className="screen-title">ターン数を選ぶ</h2>
      <p className="note">
        選んだ回数だけ、<strong>それぞれが密輸人を務めます</strong>。
        先攻・後攻で密輸の回数が同じになるので不公平は起きません。
      </p>

      <div className="turn-choices">
        {ROUNDS_CHOICES.map((n) => (
          <button key={n} type="button" className="btn btn-turn" onClick={() => start(n, total)}>
            <span className="turn-num">{n}</span>
            <span className="turn-label">回ずつ密輸</span>
            <span className="turn-total">全 {n * 2} ラウンド</span>
          </button>
        ))}
      </div>

      <div className="rule-brief">
        <h3>2つの口座</h3>
        <ul>
          <li>
            <strong>自国口座</strong>（原資）… 開始時 {formatHiki(total)}。
            ここから密輸します。<em>勝敗には数えません。</em>
          </li>
          <li>
            <strong>第三国口座</strong>（到達先）… 開始時 0匹。
            <strong>ここが多い方の勝ちです。</strong>
          </li>
        </ul>
        <p className="note">
          1ラウンドに詰められるのは{' '}
          {SMUGGLE_OPTIONS.map((n) => formatHiki(n)).join(' / ')} の4択（総額によらず固定）。
        </p>
      </div>

      <p className="note">対戦形式: {mode === 'cpu' ? 'CPU対戦' : '2人パス＆プレイ'}</p>

      <button type="button" className="btn btn-ghost" onClick={goTitle}>
        タイトルへ戻る
      </button>
    </div>
  );
}
