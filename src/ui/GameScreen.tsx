import { roundNumberFor } from '../core/game';
import { smugglerOf } from '../core/rules';
import { useGameStore } from '../store/gameStore';
import { AccountsPanel } from './AccountsPanel';
import { CallPhase } from './CallPhase';
import { FinishedScreen } from './FinishedScreen';
import { HandoffPhase } from './HandoffPhase';
import { InspectPhase } from './InspectPhase';
import { InterrogationPhase } from './InterrogationPhase';
import { ResultPhase } from './ResultPhase';
import { SmugglePhase } from './SmugglePhase';
import { useCpuTurn } from './useCpuTurn';

export function GameScreen() {
  const cpuThinking = useCpuTurn();
  const state = useGameStore((s) => s.state);
  const interrogation = useGameStore((s) => s.interrogation);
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
  const interrogating =
    state.phase === 'inspect' && interrogation.stage !== 'idle' && interrogation.stage !== 'answered';
  // 秘匿フェーズと、端末を渡す尋問ステップでは口座パネルも出さない
  const hideAccounts =
    state.phase === 'handoff' ||
    interrogation.stage === 'to-smuggler' ||
    interrogation.stage === 'to-inspector';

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

      {!hideAccounts && <AccountsPanel state={state} smugglerId={smugglerId} />}

      {error !== null && (
        <div className="error-banner" role="alert">
          <span>{error.message}</span>
          <button type="button" className="btn btn-tiny" onClick={clearError}>
            閉じる
          </button>
        </div>
      )}

      {cpuThinking && !interrogating ? (
        <div className="phase cpu-thinking">
          <p className="cpu-thinking-text">豚長官が考えている…</p>
        </div>
      ) : (
        <>
          {state.phase === 'smuggle' && <SmugglePhase state={state} />}
          {state.phase === 'handoff' && <HandoffPhase state={state} />}
          {state.phase === 'inspect' &&
            (interrogating ? (
              <InterrogationPhase state={state} />
            ) : (
              <InspectPhase state={state} />
            ))}
          {state.phase === 'call' && <CallPhase state={state} />}
          {state.phase === 'result' && <ResultPhase state={state} />}
        </>
      )}
    </div>
  );
}
