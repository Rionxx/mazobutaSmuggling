import { INITIAL_FOREIGN, INITIAL_HOME, ROUNDS_CHOICES } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';

/** 【要件①】ターン数選択。選択値 = 各プレイヤーが密輸人を務める回数（CLAUDE.md §1.2） */
export function SetupScreen() {
  const start = useGameStore((s) => s.start);
  const goTitle = useGameStore((s) => s.goTitle);
  const mode = useGameStore((s) => s.mode);

  return (
    <div className="screen">
      <h2 className="screen-title">ターン数を選ぶ</h2>
      <p className="note">
        選んだ回数だけ、<strong>それぞれが密輸人を務めます</strong>。
        先攻・後攻で密輸の回数が同じになるので不公平は起きません。
      </p>

      <div className="turn-choices">
        {ROUNDS_CHOICES.map((n) => (
          <button key={n} type="button" className="btn btn-turn" onClick={() => start(n)}>
            <span className="turn-num">{n}</span>
            <span className="turn-label">回ずつ密輸</span>
            <span className="turn-total">全 {n * 2} ラウンド</span>
          </button>
        ))}
      </div>

      <div className="rule-brief">
        <h3>持ち物</h3>
        <ul>
          <li>
            自国口座（手元・勝敗を決める口座）… <strong>{formatHiki(INITIAL_HOME)}</strong>
          </li>
          <li>
            相手国口座（密輸の原資）… <strong>{formatHiki(INITIAL_FOREIGN)}</strong>
          </li>
        </ul>
        <p className="note">
          最後に<strong>自国口座</strong>が多い方の勝ち。相手国口座は数えません。
        </p>
      </div>

      <p className="note">対戦形式: {mode === 'cpu' ? 'CPU対戦' : '2人パス＆プレイ'}</p>

      <button type="button" className="btn btn-ghost" onClick={goTitle}>
        タイトルへ戻る
      </button>
    </div>
  );
}
