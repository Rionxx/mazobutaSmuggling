import { inspectorOf, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import {
  INTERROGATION_DISCLAIMER,
  findQuestion,
  questionsForRound,
} from '../interrogation/questions';

interface Props {
  state: GameState;
}

/**
 * 【CLAUDE.md §1.9】問い詰めシーン。
 * 演出のみ。ここから core の関数は一切呼ばない。
 */
export function InterrogationPhase({ state }: Props) {
  const it = useGameStore((s) => s.interrogation);
  const nameOf = useGameStore((s) => s.nameOf);
  const askQuestion = useGameStore((s) => s.askQuestion);
  const handToSmuggler = useGameStore((s) => s.handToSmuggler);
  const answerQuestion = useGameStore((s) => s.answerQuestion);
  const handBackToInspector = useGameStore((s) => s.handBackToInspector);
  const cancelInterrogation = useGameStore((s) => s.cancelInterrogation);

  const smugglerId = smugglerOf(state);
  const inspectorId = inspectorOf(state);
  const smuggler = nameOf(smugglerId);
  const inspector = nameOf(inspectorId);

  const question = it.questionId === null ? undefined : findQuestion(it.questionId);

  // ① 査察官が質問を選ぶ
  if (it.stage === 'asking') {
    const choices = questionsForRound(state.roundIndex);
    return (
      <div className="phase interrogation">
        <h2 className="screen-title">{smuggler} を問い詰める</h2>
        <p className="note">投げる質問を1つ選びます。{INTERROGATION_DISCLAIMER}</p>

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
          やめて査察の選択に戻る
        </button>
      </div>
    );
  }

  // ② 端末を密輸人へ渡す
  if (it.stage === 'to-smuggler') {
    return (
      <div className="phase handoff">
        <div className="handoff-seal" aria-hidden="true">
          🎙️
        </div>
        <h2 className="screen-title">尋問</h2>
        <p className="handoff-lead">
          端末を <strong>{smuggler}</strong> に渡してください。
          <br />
          {inspector} からの質問が表示されます。
        </p>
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
              <span className="answer-tone">
                {a.tone === 'bold' ? '強気' : a.tone === 'evasive' ? 'はぐらかす' : '弱気'}
              </span>
              <span className="answer-text">「{a.text}」</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ④ 端末を査察官へ返す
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

/** 尋問が済んだあと、査察画面の上に表示するやり取りの記録。 */
export function InterrogationLog() {
  const it = useGameStore((s) => s.interrogation);
  const question = it.questionId === null ? undefined : findQuestion(it.questionId);
  const answer =
    question === undefined || it.answerId === null
      ? undefined
      : question.answers.find((a) => a.id === it.answerId);

  if (question === undefined || answer === undefined) return null;

  return (
    <div className="interrogation-log">
      <p className="log-q">Q:「{question.text}」</p>
      <p className={`log-a tone-${answer.tone}`}>A:「{answer.text}」</p>
      <p className="log-note">{INTERROGATION_DISCLAIMER}</p>
    </div>
  );
}
