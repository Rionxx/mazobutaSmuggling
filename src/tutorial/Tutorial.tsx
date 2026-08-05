import { useState } from 'react';
import { smugglerOf } from '../core/rules';
import { useGameStore } from '../store/gameStore';
import { AccountsPanel } from '../ui/AccountsPanel';
import { formatHiki } from '../theme/format';
import { advance, createTutorial, currentStep, totalSteps } from './runner';
import { markTutorialSeen } from './seen';

/** 説明文中の **強調** を太字にする。 */
function renderBody(text: string) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? <strong key={i}>{part}</strong> : <span key={i}>{part}</span>,
  );
}

export function Tutorial() {
  const goTitle = useGameStore((s) => s.goTitle);
  const goSetup = useGameStore((s) => s.goSetup);
  const [t, setT] = useState(createTutorial);

  const step = currentStep(t);

  if (t.done || step === undefined) {
    markTutorialSeen();
    return (
      <div className="screen tutorial">
        <h2 className="screen-title">研修終了</h2>
        <p className="note">
          パスは安全に相手を太らせ、ダウトは当たれば没収・外せばペナルティ。
          <br />
          あとは相手の顔を見て決めてください。
        </p>
        <div className="menu">
          <button type="button" className="btn btn-primary" onClick={() => goSetup('pvp')}>
            2人で対戦する
          </button>
          <button type="button" className="btn" onClick={() => goSetup('cpu')}>
            CPUと対戦する
          </button>
          <button type="button" className="btn btn-ghost" onClick={goTitle}>
            タイトルへ
          </button>
        </div>
      </div>
    );
  }

  const r = t.game.lastResult;

  return (
    <div className="screen tutorial">
      <div className="round-bar">
        <span className="round-count">
          チュートリアル {t.stepIndex + 1} / {totalSteps()}
        </span>
        <button type="button" className="btn btn-tiny" onClick={goTitle}>
          やめる
        </button>
      </div>

      {step.showAccounts && (
        <AccountsPanel state={t.game} mode="pvp" smugglerId={smugglerOf(t.game)} />
      )}

      <div className="phase tutorial-step">
        <h2 className="screen-title">{step.title}</h2>

        {step.showResult && r !== null && (
          <div className="case-open">
            <span className="case-label">ケースの中身</span>
            <span className="case-amount">{formatHiki(r.caseAmount)}</span>
          </div>
        )}

        {step.body.map((para, i) => (
          <p key={i} className="tutorial-para">
            {renderBody(para)}
          </p>
        ))}

        <button type="button" className="btn btn-primary" onClick={() => setT(advance(t))}>
          {step.cta}
        </button>
      </div>
    </div>
  );
}
