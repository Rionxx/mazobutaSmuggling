import { availableCalls, inspectorOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';

interface Props {
  state: GameState;
}

/**
 * 【要件⑥】コール額の3択。
 * 有効/無効の判定もペナルティ額も core（availableCalls / penaltyFor）から取る。
 * UI 側では一切計算しない。
 */
export function CallPhase({ state }: Props) {
  const doubt = useGameStore((s) => s.doubt);
  const cancelDoubt = useGameStore((s) => s.cancelDoubt);
  const nameOf = useGameStore((s) => s.nameOf);

  const inspectorId = inspectorOf(state);
  const calls = availableCalls(state);
  const inspectorHome = state.accounts[inspectorId].home;

  return (
    <div className="phase">
      <h2 className="screen-title">コール額を宣言する</h2>
      <p className="note">
        中身が宣言した額と<strong>ぴったり同じ</strong>なら {nameOf(inspectorId)} の勝ち。
        全額を没収して第三国口座に入れます。
        <br />
        <strong>1匹でもずれたら外れ</strong>です。多すぎても少なすぎても没収できず、
        密輸が成立したうえに<strong>中身の50%</strong>をあなたが支払います。
      </p>

      <div className="call-limit">
        あなたの自国口座 <strong>{formatHiki(inspectorHome)}</strong> ／ 宣言できる上限{' '}
        <strong>{formatHiki(inspectorHome * 2)}</strong>
      </div>

      <p className="warn">
        外したときの支払いは<strong>中身の額</strong>で決まります。
        どのコールを選んでも支払い額は変わらないので、
        安全に逃げる選択肢はありません。当てにいくだけです。
      </p>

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
                ? 'ちょうどこの数だと言い当てる'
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
