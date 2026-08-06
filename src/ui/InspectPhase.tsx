import { canDoubt, inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';
import { InterrogationLog } from './InterrogationPhase';
import { MAX_EXCHANGES } from '../interrogation/questions';

interface Props {
  state: GameState;
}

/** 査察官がパス / ダウトを選ぶ。密輸額はまだ表示しない。 */
export function InspectPhase({ state }: Props) {
  const pass = useGameStore((s) => s.pass);
  const chooseDoubt = useGameStore((s) => s.chooseDoubt);
  const nameOf = useGameStore((s) => s.nameOf);
  const beginInterrogation = useGameStore((s) => s.beginInterrogation);
  const interrogation = useGameStore((s) => s.interrogation);

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const doubtable = canDoubt(state);

  return (
    <div className="phase">
      <h2 className="screen-title">{nameOf(inspectorId)} の査察</h2>
      <p className="note">
        {nameOf(smugglerId)} がケースに何匹詰めたかは分かりません。
        <br />
        通しますか、それとも開けますか。
      </p>

      <InterrogationLog />

      {interrogation.log.length < MAX_EXCHANGES && (
        <button type="button" className="btn btn-interrogate" onClick={beginInterrogation}>
          {interrogation.log.length === 0 ? '問い詰める' : 'もう一度問い詰める'}
          <span className="btn-sub">
            {interrogation.log.length === 0
              ? `1ラウンドに ${MAX_EXCHANGES} 回まで。答えは嘘かもしれない`
              : `あと ${MAX_EXCHANGES - interrogation.log.length} 回`}
          </span>
        </button>
      )}

      <div className="choice-row">
        <button type="button" className="btn btn-primary" onClick={pass}>
          パス
          <span className="btn-sub">中身をそのまま通す</span>
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={chooseDoubt}
          disabled={!doubtable}
        >
          ダウト
          <span className="btn-sub">
            {doubtable ? 'コール額を宣言して開ける' : '自国口座が足りず宣言できない'}
          </span>
        </button>
      </div>

      {!doubtable && (
        <p className="warn">
          あなたの自国口座は {formatHiki(state.accounts[inspectorId].home)}。
          最小コール額 {formatHiki(25_000_000)} でも自国口座の2倍を超えるため、
          このラウンドはダウトできません。
        </p>
      )}
    </div>
  );
}
