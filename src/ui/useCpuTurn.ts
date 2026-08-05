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
      const decision = decideInspection(state, rng);
      action = decision.kind === 'pass' ? pass : () => doubt(decision.call);
    }

    if (action === null) return;
    const timer = setTimeout(action, THINK_MS);
    return () => clearTimeout(timer);
  }, [state, mode, submitSmuggle, reveal, pass, doubt, next]);

  return cpuActs;
}
