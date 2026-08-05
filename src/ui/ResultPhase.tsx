import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { formatHiki } from '../theme/format';
import { nameOf } from '../theme/players';

interface Props {
  state: GameState;
  mode: GameMode;
}

export function ResultPhase({ state, mode }: Props) {
  const next = useGameStore((s) => s.next);
  const r = state.lastResult;
  if (r === null) return null;

  const isLast = state.roundIndex + 1 >= state.totalRounds;
  const smuggler = nameOf(r.smugglerId, mode);
  const inspector = nameOf(r.inspectorId, mode);

  return (
    <div className="phase result">
      <h2 className="screen-title">開封</h2>

      <div className="case-open">
        <span className="case-label">ケースの中身</span>
        <span className="case-amount">{formatHiki(r.caseAmount)}</span>
      </div>

      {r.outcome === 'pass' && (
        <p className="verdict verdict-pass">
          {inspector} はパスした。{smuggler} は {formatHiki(r.smuggled)} を自国口座へ運び込んだ。
        </p>
      )}

      {r.outcome === 'inspector-win' && (
        <p className="verdict verdict-seize">
          {inspector} のコールは {formatHiki(r.call ?? 0)}。中身は {formatHiki(r.caseAmount)}。
          <br />
          <strong>査察官の勝ち。</strong>
          {r.seized === 0
            ? '……が、ケースは空だった。没収できたのは 0匹。'
            : `${formatHiki(r.seized)} を没収した。`}
        </p>
      )}

      {r.outcome === 'smuggler-win' && (
        <p className="verdict verdict-smuggle">
          {inspector} のコールは {formatHiki(r.call ?? 0)}。中身は {formatHiki(r.caseAmount)}。
          <br />
          <strong>密輸人の勝ち。</strong>
          {formatHiki(r.smuggled)} は無事に通り、さらにペナルティ {formatHiki(r.penaltyPaid)} が
          {inspector} から {smuggler} へ支払われた。
          {r.penaltyPaid < r.penaltyRequested && (
            <>
              <br />
              （本来のペナルティは {formatHiki(r.penaltyRequested)} だが、
              {inspector} の自国口座が尽きたため {formatHiki(r.penaltyPaid)} で打ち止め）
            </>
          )}
        </p>
      )}

      <button type="button" className="btn btn-primary" onClick={next}>
        {isLast ? '決着を見る' : '次のラウンドへ'}
      </button>
    </div>
  );
}
