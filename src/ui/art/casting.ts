/**
 * 誰にどの絵を、どの表情で出すか。純粋関数なのでテストできる。
 *
 * 表情はゲームの結果から機械的に決まる。
 * 「勝った側が得意げ、負けた側が青ざめる」という素直な対応にして、
 * 表情そのものが情報を漏らさないようにしている
 * （表情が出るのは**開封後**だけなので、読み合いには影響しない）。
 */

import type { PlayerId, RoundResult, Winner } from '../../core/types';
import type { GameMode } from '../../appTypes';
import type { Expression, PigKind } from './PigFace';

/** そのプレイヤーをどのキャラクターで描くか。 */
export function pigKindFor(id: PlayerId, mode: GameMode): PigKind {
  if (mode === 'cpu' && id === 'P2') return 'cpu';
  return id === 'P1' ? 'buhita' : 'tonbi';
}

/**
 * ラウンド結果を受けた表情。
 * viewer から見て「自分が得したか損したか」で決める。
 */
export function expressionForResult(result: RoundResult, viewer: PlayerId): Expression {
  const isSmuggler = viewer === result.smugglerId;

  if (result.caseAmount === 0 && result.outcome !== 'pass') {
    // 空のケースにダウトされた。密輸人はしてやったり、査察官は間抜け
    return isSmuggler ? 'sly' : 'shock';
  }

  switch (result.outcome) {
    case 'pass':
      if (result.smuggled === 0) return 'neutral';
      return isSmuggler ? 'sly' : 'worried';
    case 'inspector-win':
      // 没収された
      return isSmuggler ? 'shock' : 'smug';
    case 'smuggler-win':
      // 査察官が外し、ペナルティまで払った
      return isSmuggler ? 'smug' : 'angry';
  }
}

/** 決着時の表情。 */
export function expressionForFinal(winner: Winner, viewer: PlayerId): Expression {
  if (winner.kind === 'draw') return 'neutral';
  return winner.playerId === viewer ? 'smug' : 'worried';
}
