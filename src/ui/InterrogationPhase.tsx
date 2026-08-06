import { inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import {
  INTERROGATION_DISCLAIMER,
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
 * 質問の選択。査察画面の中に埋め込んで使う。
 * こうすることで、質問を選んでいる最中でもパス / ダウトを選べる。
 */
export function QuestionPicker({ state }: Props) {
  const it = useGameStore((s) => s.interrogation);
  const askQuestion = useGameStore((s) => s.askQuestion);

  const exchange = it.log.length;
  const last = it.log[it.log.length - 1];
  const lastTone =
    last === undefined
      ? null
      : (findQuestion(last.questionId)?.answers.find((a) => a.id === last.answerId)?.tone ?? null);

  const choices =
    lastTone === null
      ? questionsForRound(state.roundIndex, exchange)
      : followUpsFor(lastTone, state.roundIndex, exchange);

  return (
    <div className="question-picker">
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
    </div>
  );
}

/**
 * 【CLAUDE.md §1.9】問い詰めシーン（密輸人が答える側の画面）。
 * 演出のみ。ここから core の関数は一切呼ばない。
 * 回答のたびに査察官が「さらに追及する」か「打ち切る」かを選べる。
 */
export function InterrogationPhase({ state }: Props) {
  const it = useGameStore((s) => s.interrogation);
  const nameOf = useGameStore((s) => s.nameOf);
  const handToSmuggler = useGameStore((s) => s.handToSmuggler);
  const answerQuestion = useGameStore((s) => s.answerQuestion);
  const handBackToInspector = useGameStore((s) => s.handBackToInspector);

  const smuggler = nameOf(smugglerOf(state));
  const inspector = nameOf(inspectorOf(state));

  const question = it.questionId === null ? undefined : findQuestion(it.questionId);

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
