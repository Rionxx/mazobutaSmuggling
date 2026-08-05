import { availableCalls, inspectorOf, penaltyFor, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { formatHiki } from '../theme/format';
import { nameOf } from '../theme/players';

interface Props {
  state: GameState;
  mode: GameMode;
}

/**
 * 【要件⑥】コール額の3択。
 * 有効/無効の判定もペナルティ額も core（availableCalls / penaltyFor）から取る。
 * UI 側では一切計算しない。
 */
export function CallPhase({ state, mode }: Props) {
  const doubt = useGameStore((s) => s.doubt);
  const cancelDoubt = useGameStore((s) => s.cancelDoubt);

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const calls = availableCalls(state);
  const inspectorHome = state.accounts[inspectorId].home;

  return (
    <div className="phase">
      <h2 className="screen-title">コール額を宣言する</h2>
      <p className="note">
        宣言した額<strong>以上</strong>が入っていれば、{nameOf(inspectorId, mode)} の勝ち。
        中身を全額没収します。
        <br />
        下回っていれば {nameOf(smugglerId, mode)} の勝ち。密輸は成立し、さらに
        <strong>コール額の50%</strong>をあなたが支払います。
      </p>

      <div className="call-limit">
        あなたの自国口座 <strong>{formatHiki(inspectorHome)}</strong> ／ 宣言できる上限{' '}
        <strong>{formatHiki(inspectorHome * 2)}</strong>
      </div>

      <div className="call-options">
        {calls.map((c) => (
          <button
            key={c.value}
            type="button"
            className="btn btn-call"
            disabled={!c.enabled}
            onClick={() => doubt(c.value)}
            title={c.reason ?? undefined}
          >
            <span className="call-amount">{formatHiki(c.value)}</span>
            <span className="call-penalty">
              {c.enabled
                ? `外すと ${formatHiki(penaltyFor(c.value))} を支払う`
                : (c.reason ?? '選択できません')}
            </span>
          </button>
        ))}
      </div>

      <button type="button" className="btn btn-ghost" onClick={cancelDoubt}>
        やっぱり査察の選択に戻る
      </button>
    </div>
  );
}
