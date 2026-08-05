import { inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { nameOf } from '../theme/players';

interface Props {
  state: GameState;
  mode: GameMode;
}

/**
 * 画面秘匿フェーズ。
 * state.caseAmount は存在するが、**このコンポーネントは絶対に描画しない**。
 */
export function HandoffPhase({ state, mode }: Props) {
  const reveal = useGameStore((s) => s.reveal);
  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);

  return (
    <div className="phase handoff">
      <div className="handoff-seal" aria-hidden="true">
        🐷
      </div>
      <h2 className="screen-title">ケースは封をされた</h2>
      <p className="handoff-lead">
        {nameOf(smugglerId, mode)} は端末を伏せて、
        <br />
        <strong>{nameOf(inspectorId, mode)}</strong> に渡してください。
      </p>
      <p className="note">中身は査察が終わるまで表示されません。覗いてもムダです。</p>

      <button type="button" className="btn btn-primary" onClick={reveal}>
        {nameOf(inspectorId, mode)} が受け取った
      </button>
    </div>
  );
}
