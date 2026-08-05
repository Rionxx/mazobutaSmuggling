/**
 * 【要件⑧/⑤】CPU の手番を進めるフック。
 *
 * 乱数（Math.random）と時間（setTimeout）という副作用はここに閉じ込め、
 * src/cpu/strategy.ts と src/interrogation/cpuAnswer.ts は純粋なまま保つ。
 *
 * CPU は査察官のときも密輸人のときも会話に参加する（CLAUDE.md §1.9）。
 */

import { useEffect, useRef } from 'react';
import { inspectorOf, smugglerOf } from '../core/rules';
import { decideInspection, decideSmuggle, type Rng } from '../cpu/strategy';
import {
  chooseCpuAnswer,
  chooseCpuQuestion,
  shouldCpuInterrogate,
  shouldCpuPressFurther,
} from '../interrogation/cpuAnswer';
import { findQuestion, followUpsFor, questionsForRound } from '../interrogation/questions';
import { useGameStore } from '../store/gameStore';
import { isCpu } from '../players/names';

/** CPU が考えているように見せるための待ち時間（ms） */
const THINK_MS = 800;
/** 会話の間は少しゆっくりにして、読む時間を作る */
const TALK_MS = 1400;
/** 画面の切り替えだけのステップは短く */
const STEP_MS = 300;

export function useCpuTurn(): boolean {
  const mode = useGameStore((s) => s.mode);
  const state = useGameStore((s) => s.state);
  const interrogation = useGameStore((s) => s.interrogation);

  const submitSmuggle = useGameStore((s) => s.submitSmuggle);
  const reveal = useGameStore((s) => s.reveal);
  const pass = useGameStore((s) => s.pass);
  const doubt = useGameStore((s) => s.doubt);
  const beginInterrogation = useGameStore((s) => s.beginInterrogation);
  const askQuestion = useGameStore((s) => s.askQuestion);
  const handToSmuggler = useGameStore((s) => s.handToSmuggler);
  const answerQuestion = useGameStore((s) => s.answerQuestion);
  const handBackToInspector = useGameStore((s) => s.handBackToInspector);
  const pressFurther = useGameStore((s) => s.pressFurther);
  const cancelInterrogation = useGameStore((s) => s.cancelInterrogation);

  const rngRef = useRef<Rng>(() => Math.random());

  const cpuIsSmuggler = state !== null && isCpu(smugglerOf(state), mode);
  const cpuIsInspector = state !== null && isCpu(inspectorOf(state), mode);

  /** CPU が操作中で、人間の入力を待っていない状態か */
  const cpuActs =
    state !== null &&
    mode === 'cpu' &&
    ((state.phase === 'smuggle' && cpuIsSmuggler) ||
      (state.phase === 'handoff' && cpuIsInspector) ||
      (state.phase === 'inspect' &&
        ((cpuIsInspector && interrogation.stage !== 'answering') ||
          (cpuIsSmuggler && interrogation.stage === 'answering'))));

  useEffect(() => {
    if (state === null || mode !== 'cpu') return;

    const rng = rngRef.current;
    let action: (() => void) | null = null;
    let delay = THINK_MS;

    // --- CPU が密輸人 ---
    if (state.phase === 'smuggle' && cpuIsSmuggler) {
      const amount = decideSmuggle(state, rng);
      action = () => submitSmuggle(amount);
    } else if (state.phase === 'inspect' && cpuIsSmuggler && interrogation.stage === 'answering') {
      // CPU が尋問に答える
      const q =
        interrogation.questionId === null ? undefined : findQuestion(interrogation.questionId);
      if (q !== undefined) {
        const a = chooseCpuAnswer(q, rng);
        action = () => answerQuestion(a.id);
        delay = TALK_MS;
      }
    } else if (state.phase === 'inspect' && cpuIsSmuggler && interrogation.stage === 'to-smuggler') {
      action = handToSmuggler;
      delay = STEP_MS;
    }

    // --- CPU が査察官 ---
    else if (state.phase === 'handoff' && cpuIsInspector) {
      // CPU が査察官なので端末の受け渡し演出は不要
      action = reveal;
      delay = STEP_MS;
    } else if (state.phase === 'inspect' && cpuIsInspector) {
      const stage = interrogation.stage;

      if (stage === 'to-smuggler') {
        // 人間が密輸人。回答画面へ進める
        action = handToSmuggler;
        delay = STEP_MS;
      } else if (stage === 'to-inspector') {
        action = handBackToInspector;
        delay = STEP_MS;
      } else if (stage === 'asking') {
        const last = interrogation.log[interrogation.log.length - 1];
        const lastTone =
          last === undefined
            ? null
            : (findQuestion(last.questionId)?.answers.find((a) => a.id === last.answerId)?.tone ??
              null);
        const choices =
          lastTone === null
            ? questionsForRound(state.roundIndex, interrogation.log.length)
            : followUpsFor(lastTone, state.roundIndex, interrogation.log.length);
        const q = chooseCpuQuestion(choices, rng);
        action = () => askQuestion(q.id);
        delay = TALK_MS;
      } else if (stage === 'answered') {
        // 回答を読んでから、追及するか打ち切るかを決める
        action = shouldCpuPressFurther(interrogation.log.length, rng)
          ? pressFurther
          : cancelInterrogation;
        delay = TALK_MS;
      } else if (stage === 'idle') {
        if (interrogation.log.length === 0 && shouldCpuInterrogate(rng)) {
          action = beginInterrogation;
          delay = TALK_MS;
        } else {
          const decision = decideInspection(state, rng);
          action = decision.kind === 'pass' ? pass : () => doubt(decision.call);
        }
      }
    }

    if (action === null) return;
    const timer = setTimeout(action, delay);
    return () => clearTimeout(timer);
  }, [
    state,
    mode,
    interrogation,
    cpuIsSmuggler,
    cpuIsInspector,
    submitSmuggle,
    reveal,
    pass,
    doubt,
    beginInterrogation,
    askQuestion,
    handToSmuggler,
    answerQuestion,
    handBackToInspector,
    pressFurther,
    cancelInterrogation,
  ]);

  return cpuActs;
}
