import type { GameState, PlayerId } from '../core/types';
import { formatHiki } from '../theme/format';
import { nameOf } from '../theme/players';
import type { GameMode } from '../appTypes';

interface Props {
  state: GameState;
  mode: GameMode;
  smugglerId: PlayerId;
  /** 勝敗確定後は自国口座を強調する */
  highlightHome?: boolean;
}

export function AccountsPanel({ state, mode, smugglerId, highlightHome = false }: Props) {
  return (
    <div className="accounts">
      {(['P1', 'P2'] as const).map((id) => (
        <div key={id} className={`account-card${id === smugglerId ? ' is-smuggler' : ''}`}>
          <div className="account-name">
            {nameOf(id, mode)}
            <span className="role-tag">{id === smugglerId ? '密輸人' : '査察官'}</span>
          </div>
          <dl>
            <div className={highlightHome ? 'row is-key' : 'row'}>
              <dt>自国口座</dt>
              <dd>{formatHiki(state.accounts[id].home)}</dd>
            </div>
            <div className="row">
              <dt>相手国口座</dt>
              <dd>{formatHiki(state.accounts[id].foreign)}</dd>
            </div>
          </dl>
        </div>
      ))}
    </div>
  );
}
