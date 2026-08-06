import type { GameState, PlayerId } from '../core/types';
import { formatHiki } from '../theme/format';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { PigFace, pigKindFor } from './art';

interface Props {
  state: GameState;
  mode?: GameMode;
  smugglerId: PlayerId;
  /** 勝敗確定後は自国口座を強調する */
  highlightHome?: boolean;
}

export function AccountsPanel({ state, mode = 'pvp', smugglerId, highlightHome = false }: Props) {
  const nameOf = useGameStore((s) => s.nameOf);
  return (
    <div className="accounts">
      {(['P1', 'P2'] as const).map((id) => (
        <div key={id} className={`account-card${id === smugglerId ? ' is-smuggler' : ''}`}>
          <div className="account-name">
            <PigFace
              kind={pigKindFor(id, mode)}
              expression={id === smugglerId ? 'sly' : 'neutral'}
              size={28}
              decorative
              className="account-avatar"
            />
            {nameOf(id)}
            <span className="role-tag">{id === smugglerId ? '密輸人' : '査察官'}</span>
          </div>
          <dl>
            <div className="row">
              <dt>自国口座</dt>
              <dd>{formatHiki(state.accounts[id].home)}</dd>
            </div>
            <div className={highlightHome ? 'row is-key' : 'row is-key'}>
              <dt>第三国口座</dt>
              <dd>{formatHiki(state.accounts[id].third)}</dd>
            </div>
          </dl>
        </div>
      ))}
    </div>
  );
}
