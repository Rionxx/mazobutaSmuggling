import { roundNumberFor } from '../core/game';
import { smugglerOf } from '../core/rules';
import { useGameStore } from '../store/gameStore';
import { AccountsPanel } from './AccountsPanel';
import { CallPhase } from './CallPhase';
import { FinishedScreen } from './FinishedScreen';
import { HandoffPhase } from './HandoffPhase';
import { InspectPhase } from './InspectPhase';
import { ResultPhase } from './ResultPhase';
import { SmugglePhase } from './SmugglePhase';
import { useCpuTurn } from './useCpuTurn';

export function GameScreen() {
  const cpuThinking = useCpuTurn();
  const state = useGameStore((s) => s.state);
  const mode = useGameStore((s) => s.mode);
  const error = useGameStore((s) => s.error);
  const clearError = useGameStore((s) => s.clearError);
  const goTitle = useGameStore((s) => s.goTitle);

  if (state === null) return null;

  if (state.phase === 'finished') {
    return <FinishedScreen state={state} mode={mode} />;
  }

  const smugglerId = smugglerOf(state);
  // 秘匿フェーズでは口座パネルも出さない（相手の残高から密輸額を推測されないため）
  const hideAccounts = state.phase === 'handoff';

  return (
    <div className="screen game-screen">
      <div className="round-bar">
        <span className="round-count">
          ラウンド {state.roundIndex + 1} / {state.totalRounds}
        </span>
        <span className="round-sub">
          （各自 {roundNumberFor(state)} / {state.roundsPerPlayer} 回目の密輸）
        </span>
        <button type="button" className="btn btn-tiny" onClick={goTitle}>
          中断
        </button>
      </div>

      {!hideAccounts && <AccountsPanel state={state} mode={mode} smugglerId={smugglerId} />}

      {error !== null && (
        <div className="error-banner" role="alert">
          <span>{error.message}</span>
          <button type="button" className="btn btn-tiny" onClick={clearError}>
            閉じる
          </button>
        </div>
      )}

      {cpuThinking ? (
        <div className="phase cpu-thinking">
          <p className="cpu-thinking-text">豚長官が考えている…</p>
        </div>
      ) : (
        <>
          {state.phase === 'smuggle' && <SmugglePhase state={state} mode={mode} />}
      {state.phase === 'handoff' && <HandoffPhase state={state} mode={mode} />}
      {state.phase === 'inspect' && <InspectPhase state={state} mode={mode} />}
      {state.phase === 'call' && <CallPhase state={state} mode={mode} />}
          {state.phase === 'result' && <ResultPhase state={state} mode={mode} />}
        </>
      )}
    </div>
  );
}
