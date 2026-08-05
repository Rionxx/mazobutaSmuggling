import { inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import {
  INTERROGATION_DISCLAIMER,
  MAX_EXCHANGES,
  findQuestion,
  followUpsFor,
  questionsForRound,
} from '../interrogation/questions';

interface Props {
  state: GameState;
}

const TONE_LABEL = { bold: '強気', evasive: 'はぐらかす', meek: '弱気' } as const;

/** これまでのやり取りを会話として表示する。 */
export function ConversationLog({ compact = false }: { compact?: boolean }) {
  const log = useGameStore((s) => s.interrogation.log);
  if (log.length === 0) return null;

  return (
    <div className={compact ? 'conversation is-compact' : 'conversation'}>
      {log.map((ex, i) => {
        const q = findQuestion(ex.questionId);
        const a = q?.answers.find((x) => x.id === ex.answerId);
        if (q === undefined || a === undefined) return null;
        return (
          <div key={`${ex.questionId}-${i}`} className="conversation-turn">
            <p className="line line-q">
              <span className="line-who">査察官</span>
              <span className="line-text">「{q.text}」</span>
            </p>
            <p className={`line line-a tone-${a.tone}`}>
              <span className="line-who">密輸人</span>
              <span className="line-text">「{a.text}」</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * 【CLAUDE.md §1.9】問い詰めシーン。
 * 演出のみ。ここから core の関数は一切呼ばない。
 * 回答のたびに査察官が「さらに追及する」か「打ち切る」かを選べる。
 */
export function InterrogationPhase({ state }: Props) {
  const it = useGameStore((s) => s.interrogation);
  const nameOf = useGameStore((s) => s.nameOf);
  const askQuestion = useGameStore((s) => s.askQuestion);
  const handToSmuggler = useGameStore((s) => s.handToSmuggler);
  const answerQuestion = useGameStore((s) => s.answerQuestion);
  const handBackToInspector = useGameStore((s) => s.handBackToInspector);
  const pressFurther = useGameStore((s) => s.pressFurther);
  const cancelInterrogation = useGameStore((s) => s.cancelInterrogation);

  const smuggler = nameOf(smugglerOf(state));
  const inspector = nameOf(inspectorOf(state));

  const question = it.questionId === null ? undefined : findQuestion(it.questionId);
  const exchange = it.log.length;
  const lastTone = (() => {
    const last = it.log[it.log.length - 1];
    if (last === undefined) return null;
    const q = findQuestion(last.questionId);
    return q?.answers.find((a) => a.id === last.answerId)?.tone ?? null;
  })();

  // ① 査察官が質問を選ぶ
  if (it.stage === 'asking') {
    const choices =
      lastTone === null
        ? questionsForRound(state.roundIndex, exchange)
        : followUpsFor(lastTone, state.roundIndex, exchange);

    return (
      <div className="phase interrogation">
        <h2 className="screen-title">
          {exchange === 0 ? `${smuggler} を問い詰める` : `さらに追及する（${exchange + 1}問目）`}
        </h2>

        <ConversationLog compact />

        <p className="note">
          投げる質問を1つ選びます。{INTERROGATION_DISCLAIMER}
        </p>

        <div className="question-options">
          {choices.map((q) => (
            <button
              key={q.id}
              type="button"
              className="btn btn-question"
              onClick={() => askQuestion(q.id)}
            >
              <span className="question-label">{q.label}</span>
              <span className="question-text">「{q.text}」</span>
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-ghost" onClick={cancelInterrogation}>
          {exchange === 0 ? 'やめて査察の選択に戻る' : '追及をやめて査察の選択へ'}
        </button>
      </div>
    );
  }

  // ② 端末を密輸人へ渡す（パス＆プレイのみ）
  if (it.stage === 'to-smuggler') {
    return (
      <div className="phase handoff">
        <div className="handoff-seal" aria-hidden="true">
          🎙️
        </div>
        <h2 className="screen-title">尋問</h2>
        <p className="handoff-lead">
          端末を <strong>{smuggler}</strong> に渡してください。
        </p>
        <p className="note">{inspector} からの質問が表示されます。</p>
        <button type="button" className="btn btn-primary" onClick={handToSmuggler}>
          {smuggler} が受け取った
        </button>
      </div>
    );
  }

  // ③ 密輸人が回答を選ぶ
  if (it.stage === 'answering' && question !== undefined) {
    return (
      <div className="phase interrogation">
        <h2 className="screen-title">{inspector} の質問</h2>

        <ConversationLog compact />

        <blockquote className="question-bubble">「{question.text}」</blockquote>

        <p className="note">
          どう答えても構いません。<strong>嘘をついても罰はありません。</strong>
          回答は口座にも判定にも影響しません。
        </p>

        <div className="answer-options">
          {question.answers.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`btn btn-answer tone-${a.tone}`}
              onClick={() => answerQuestion(a.id)}
            >
              <span className="answer-tone">{TONE_LABEL[a.tone]}</span>
              <span className="answer-text">「{a.text}」</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ④ 端末を査察官へ返す（パス＆プレイのみ）
  if (it.stage === 'to-inspector') {
    return (
      <div className="phase handoff">
        <div className="handoff-seal" aria-hidden="true">
          🎙️
        </div>
        <h2 className="screen-title">回答した</h2>
        <p className="handoff-lead">
          端末を <strong>{inspector}</strong> に返してください。
        </p>
        <p className="note">回答内容はまだ表示されていません。</p>
        <button type="button" className="btn btn-primary" onClick={handBackToInspector}>
          {inspector} が受け取った
        </button>
      </div>
    );
  }

  // ⑤ 回答を見て、追及するか打ち切るかを選ぶ
  if (it.stage === 'answered') {
    const canPress = it.log.length < MAX_EXCHANGES;
    return (
      <div className="phase interrogation">
        <h2 className="screen-title">{smuggler} の返答</h2>

        <ConversationLog />

        <p className="note">
          {canPress
            ? `まだ追及できます（あと ${MAX_EXCHANGES - it.log.length} 回）。それとも、ここで判断しますか。`
            : `これ以上は追及できません（1ラウンド ${MAX_EXCHANGES} 回まで）。`}
        </p>

        <div className="choice-row">
          <button
            type="button"
            className="btn btn-interrogate"
            onClick={pressFurther}
            disabled={!canPress}
          >
            さらに追及する
            <span className="btn-sub">
              {canPress ? '別の角度から聞き直す' : `${MAX_EXCHANGES}回に達しました`}
            </span>
          </button>
          <button type="button" className="btn btn-primary" onClick={cancelInterrogation}>
            話を打ち切る
            <span className="btn-sub">パス / ダウトを選ぶ</span>
          </button>
        </div>
      </div>
    );
  }

  return null;
}

/** 査察画面の上に出す、これまでのやり取りの記録。 */
export function InterrogationLog() {
  const log = useGameStore((s) => s.interrogation.log);
  if (log.length === 0) return null;

  return (
    <div className="interrogation-log">
      <ConversationLog compact />
      <p className="log-note">{INTERROGATION_DISCLAIMER}</p>
    </div>
  );
}
