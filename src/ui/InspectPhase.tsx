import { canDoubt, inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { formatHiki } from '../theme/format';
import { nameOf } from '../theme/players';

interface Props {
  state: GameState;
  mode: GameMode;
}

/** 査察官がパス / ダウトを選ぶ。密輸額はまだ表示しない。 */
export function InspectPhase({ state, mode }: Props) {
  const pass = useGameStore((s) => s.pass);
  const chooseDoubt = useGameStore((s) => s.chooseDoubt);

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const doubtable = canDoubt(state);

  return (
    <div className="phase">
      <h2 className="screen-title">{nameOf(inspectorId, mode)} の査察</h2>
      <p className="note">
        {nameOf(smugglerId, mode)} がケースに何匹詰めたかは分かりません。
        <br />
        通しますか、それとも開けますか。
      </p>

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
