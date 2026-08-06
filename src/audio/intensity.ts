/**
 * 画面と局面から BGM の緊張度を決める。純粋関数（Web Audio に依存しない）。
 *
 * 0 に近いほど静穏、1 に近いほど張り詰めた響きになる。
 * 「開けるか通すか」を決める瞬間がいちばん高い。
 */

import type { Phase } from '../core/types';
import type { Screen } from '../appTypes';

export function sceneIntensity(screen: Screen, phase: Phase | null): number {
  if (screen === 'title' || screen === 'names' || screen === 'setup') return 0;
  if (screen === 'tutorial') return 0.2;
  if (screen === 'room') return 0.15;
  if (phase === null) return 0.15;

  switch (phase) {
    case 'setup':
      return 0.1;
    case 'smuggle':
      // 密輸人が額を選ぶ。静かに、しかし気は抜けない
      return 0.35;
    case 'handoff':
      // 端末を渡す間。いちばん静かにして間を作る
      return 0.2;
    case 'inspect':
      // 疑うかどうかを考えている
      return 0.6;
    case 'call':
      // コール額を宣言する直前。最も張り詰める
      return 1;
    case 'result':
      // 開封後。緊張を解く
      return 0.3;
    case 'finished':
      return 0.1;
  }
}
