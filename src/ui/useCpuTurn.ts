/**
 * 【要件⑧】CPU の手番を進めるフック。
 *
 * 乱数（Math.random）と時間（setTimeout）という副作用はここに閉じ込め、
 * src/cpu/strategy.ts は純粋なまま保つ。
 */

import { useEffect, useRef } from 'react';
import { inspectorOf, smugglerOf } from '../core/rules';
import { decideInspection, decideSmuggle, type Rng } from '../cpu/strategy';
import { useGameStore } from '../store/gameStore';
import { isCpu } from '../players/names';
import { chooseCpuAnswer, chooseCpuQuestion, shouldCpuInterrogate } from '../interrogation/cpuAnswer';
import { questionsForRound } from '../interrogation/questions';

/** CPU が考えているように見せるための待ち時間（ms） */
const THINK_MS = 800;

export function useCpuTurn(): boolean {
  const mode = useGameStore((s) => s.mode);
  const state = useGameStore((s) => s.state);
  const submitSmuggle = useGameStore((s) => s.submitSmuggle);
  const reveal = useGameStore((s) => s.reveal);
  const pass = useGameStore((s) => s.pass);
  const doubt = useGameStore((s) => s.doubt);
  const next = useGameStore((s) => s.next);

  const rngRef = useRef<Rng>(() => Math.random());

  const interrogation = useGameStore((s) => s.interrogation);
  const beginInterrogation = useGameStore((s) => s.beginInterrogation);
  const askQuestion = useGameStore((s) => s.askQuestion);
  const handToSmuggler = useGameStore((s) => s.handToSmuggler);
  const answerQuestion = useGameStore((s) => s.answerQuestion);
  const handBackToInspector = useGameStore((s) => s.handBackToInspector);

  const cpuActs =
    state !== null &&
    mode === 'cpu' &&
    ((state.phase === 'smuggle' && isCpu(smugglerOf(state), mode)) ||
      (state.phase === 'handoff' && isCpu(inspectorOf(state), mode)) ||
      (state.phase === 'inspect' && isCpu(inspectorOf(state), mode)));

  useEffect(() => {
    if (state === null || mode !== 'cpu') return;

    const rng = rngRef.current;
    let action: (() => void) | null = null;

    if (state.phase === 'smuggle' && isCpu(smugglerOf(state), mode)) {
      const amount = decideSmuggle(state, rng);
      action = () => submitSmuggle(amount);
    } else if (state.phase === 'handoff' && isCpu(inspectorOf(state), mode)) {
      // CPU が査察官なので、受け渡し演出は不要。すぐ受け取る。
      action = reveal;
    } else if (state.phase === 'inspect' && isCpu(inspectorOf(state), mode)) {
      // CPU が査察官: まれに問い詰めてから判断する（演出のみ）
      if (interrogation.stage === 'idle' && !interrogation.used && shouldCpuInterrogate(rng)) {
        const q = chooseCpuQuestion(questionsForRound(state.roundIndex), rng);
        action = () => {
          beginInterrogation();
          askQuestion(q.id);
        };
      } else if (interrogation.stage === 'to-smuggler') {
        // 密輸人（人間）が答えるので、CPU 側は受け渡しを飛ばすだけ
        action = handToSmuggler;
      } else if (interrogation.stage === 'to-inspector') {
        action = handBackToInspector;
      } else if (interrogation.stage === 'asking') {
        const q = chooseCpuQuestion(questionsForRound(state.roundIndex), rng);
        action = () => askQuestion(q.id);
      } else {
        const decision = decideInspection(state, rng);
        action = decision.kind === 'pass' ? pass : () => doubt(decision.call);
      }
    } else if (
      state.phase === 'inspect' &&
      isCpu(smugglerOf(state), mode) &&
      interrogation.stage === 'answering'
    ) {
      // CPU が密輸人として尋問に答える
      const q = questionsForRound(state.roundIndex).find((x) => x.id === interrogation.questionId);
      if (q !== undefined) {
        const a = chooseCpuAnswer(q, rng);
        action = () => answerQuestion(a.id);
      }
    }

    if (action === null) return;
    const timer = setTimeout(action, THINK_MS);
    return () => clearTimeout(timer);
  }, [
    state,
    mode,
    interrogation,
    submitSmuggle,
    reveal,
    pass,
    doubt,
    next,
    beginInterrogation,
    askQuestion,
    handToSmuggler,
    answerQuestion,
    handBackToInspector,
  ]);

  return cpuActs;
}
