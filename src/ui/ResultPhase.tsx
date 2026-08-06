import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';
import { tauntForRound, tauntForShortPenalty } from '../theme/taunt';
import { Briefcase, PigFace, expressionForResult, pigKindFor } from './art';

interface Props {
  state: GameState;
}

export function ResultPhase({ state }: Props) {
  const next = useGameStore((s) => s.next);
  const nameOf = useGameStore((s) => s.nameOf);
  const mode = useGameStore((s) => s.mode);
  const r = state.lastResult;
  if (r === null) return null;

  const isLast = state.roundIndex + 1 >= state.totalRounds;
  const taunt = tauntForRound(r);
  const shortPenalty = tauntForShortPenalty(r.penaltyPaid, r.penaltyRequested);
  const smuggler = nameOf(r.smugglerId);
  const inspector = nameOf(r.inspectorId);

  return (
    <div className="phase result">
      <h2 className="screen-title">開封</h2>

      <div className={`taunt taunt-${taunt.tone}`}>
        <p className="taunt-headline">{taunt.headline}</p>
        <p className="taunt-jab">{taunt.jab}</p>
      </div>

      <div className="case-open">
        <Briefcase
          state="open"
          cargo={r.caseAmount === 0 ? 0 : r.caseAmount >= 100_000_000 ? 3 : r.caseAmount >= 50_000_000 ? 2 : 1}
          size={150}
        />
        <span className="case-label">ケースの中身</span>
        <span className="case-amount">{formatHiki(r.caseAmount)}</span>
      </div>

      <div className="reaction-row">
        <figure className="reaction">
          <PigFace
            kind={pigKindFor(r.smugglerId, mode)}
            expression={expressionForResult(r, r.smugglerId)}
            size={62}
            decorative
          />
          <figcaption>{smuggler}</figcaption>
        </figure>
        <figure className="reaction">
          <PigFace
            kind={pigKindFor(r.inspectorId, mode)}
            expression={expressionForResult(r, r.inspectorId)}
            size={62}
            decorative
          />
          <figcaption>{inspector}</figcaption>
        </figure>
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
          {shortPenalty !== null && (
            <>
              <br />
              （本来は {formatHiki(r.penaltyRequested)}。{shortPenalty}）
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
