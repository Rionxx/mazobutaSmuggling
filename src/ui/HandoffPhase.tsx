import { inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { Briefcase } from './art';

interface Props {
  state: GameState;
}

/**
 * 画面秘匿フェーズ。
 * state.caseAmount は存在するが、**このコンポーネントは絶対に描画しない**。
 */
export function HandoffPhase({ state }: Props) {
  const reveal = useGameStore((s) => s.reveal);
  const nameOf = useGameStore((s) => s.nameOf);
  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);

  return (
    <div className="phase handoff">
      <Briefcase state="sealed" size={140} className="handoff-case" />
      <h2 className="screen-title">ケースは封をされた</h2>
      <p className="handoff-lead">
        {nameOf(smugglerId)} は端末を伏せて、
        <br />
        <strong>{nameOf(inspectorId)}</strong> に渡してください。
      </p>
      <p className="note">中身は査察が終わるまで表示されません。覗いてもムダです。</p>

      <button type="button" className="btn btn-primary" onClick={reveal}>
        {nameOf(inspectorId)} が受け取った
      </button>
    </div>
  );
}
