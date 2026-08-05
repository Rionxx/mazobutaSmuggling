import { formatHiki } from '../theme/format';
import { nameOf } from '../theme/players';
import { standingsOf, type MatchRecord } from '../history/storage';

interface Props {
  records: readonly MatchRecord[];
  onClear(): void;
}

/** 【要件⑧】タイトル画面の戦績表示。 */
export function Standings({ records, onClear }: Props) {
  const s = standingsOf(records);
  if (s.total === 0) return null;

  return (
    <section className="standings">
      <h2 className="standings-title">これまでの戦績</h2>

      <div className="standings-row">
        <div className="standing">
          <span className="standing-num">{s.p1Wins}</span>
          <span className="standing-label">{nameOf('P1')} 勝</span>
        </div>
        <div className="standing">
          <span className="standing-num">{s.draws}</span>
          <span className="standing-label">引き分け</span>
        </div>
        <div className="standing">
          <span className="standing-num">{s.p2Wins}</span>
          <span className="standing-label">{nameOf('P2')} / CPU 勝</span>
        </div>
      </div>

      <ul className="history-list">
        {records.slice(0, 5).map((r, i) => (
          <li key={`${r.playedAt}-${i}`} className="history-item">
            <span className="history-mode">{r.mode === 'cpu' ? 'CPU' : '2人'}</span>
            <span className="history-rounds">{r.roundsPerPlayer}回</span>
            <span className="history-score">
              {formatHiki(r.homeP1)} 対 {formatHiki(r.homeP2)}
            </span>
            <span className="history-winner">
              {r.winner === null ? '引き分け' : `${nameOf(r.winner, r.mode)} 勝ち`}
            </span>
          </li>
        ))}
      </ul>

      <button type="button" className="btn btn-ghost btn-tiny" onClick={onClear}>
        戦績を消す
      </button>
    </section>
  );
}
