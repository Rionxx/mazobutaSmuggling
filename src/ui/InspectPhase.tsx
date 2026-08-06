import { canDoubt, inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';
import { MAX_EXCHANGES } from '../interrogation/questions';
import { ConversationLog, QuestionPicker } from './InterrogationPhase';

interface Props {
  state: GameState;
}

/**
 * 査察官がパス / ダウトを選ぶ画面。密輸額はまだ表示しない。
 *
 * 【重要】問い詰めの途中であっても、**パス / ダウトは常に選べる**。
 * 会話に入ると抜け出せない、という状態を作らないため。
 */
export function InspectPhase({ state }: Props) {
  const pass = useGameStore((s) => s.pass);
  const chooseDoubt = useGameStore((s) => s.chooseDoubt);
  const nameOf = useGameStore((s) => s.nameOf);
  const beginInterrogation = useGameStore((s) => s.beginInterrogation);
  const cancelInterrogation = useGameStore((s) => s.cancelInterrogation);
  const interrogation = useGameStore((s) => s.interrogation);

  const inspectorId = inspectorOf(state);
  const smugglerId = smugglerOf(state);
  const doubtable = canDoubt(state);

  const exchanges = interrogation.log.length;
  const canAsk = exchanges < MAX_EXCHANGES;
  const picking = interrogation.stage === 'asking';

  return (
    <div className="phase">
      <h2 className="screen-title">{nameOf(inspectorId)} の査察</h2>
      <p className="note">
        {nameOf(smugglerId)} がケースに何匹詰めたかは分かりません。
        <br />
        通しますか、それとも開けますか。
      </p>

      {exchanges > 0 && <ConversationLog />}

      {picking ? (
        <>
          <QuestionPicker state={state} />
          <button type="button" className="btn btn-ghost" onClick={cancelInterrogation}>
            質問をやめる
          </button>
        </>
      ) : (
        canAsk && (
          <button type="button" className="btn btn-interrogate" onClick={beginInterrogation}>
            {exchanges === 0 ? '問い詰める' : 'さらに追及する'}
            <span className="btn-sub">
              {exchanges === 0
                ? `1ラウンドに ${MAX_EXCHANGES} 回まで。答えは嘘かもしれない`
                : `あと ${MAX_EXCHANGES - exchanges} 回`}
            </span>
          </button>
        )
      )}

      {!canAsk && (
        <p className="note">これ以上は追及できません（1ラウンド {MAX_EXCHANGES} 回まで）。</p>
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
