import { useEffect, useRef } from 'react';
import { judgeWinner } from '../core/game';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { formatHiki } from '../theme/format';
import { nameOf } from '../theme/players';
import { tauntForFinal } from '../theme/taunt';
import { saveRecord } from '../history/storage';

interface Props {
  state: GameState;
  mode: GameMode;
}

export function FinishedScreen({ state, mode }: Props) {
  const goTitle = useGameStore((s) => s.goTitle);
  const goSetup = useGameStore((s) => s.goSetup);

  const winner = judgeWinner(state);
  const taunt = tauntForFinal(state, winner);

  // 【要件⑧】対戦結果を localStorage へ保存する。StrictMode の二重実行で
  // 二重保存されないよう ref でガードする。
  const saved = useRef(false);
  useEffect(() => {
    if (saved.current) return;
    saved.current = true;
    saveRecord({
      playedAt: new Date().toISOString(),
      mode,
      roundsPerPlayer: state.roundsPerPlayer,
      homeP1: state.accounts.P1.home,
      homeP2: state.accounts.P2.home,
      winner: winner.kind === 'win' ? winner.playerId : null,
    });
  }, [mode, state, winner]);

  return (
    <div className="screen finished">
      <h2 className="screen-title">決着</h2>

      <p className="final-verdict">
        {winner.kind === 'draw'
          ? '引き分け。1匹の差もつかなかった。'
          : `${nameOf(winner.playerId, mode)} の勝ち`}
      </p>

      <div className="final-scores">
        {(['P1', 'P2'] as const).map((id) => (
          <div
            key={id}
            className={`final-card${
              winner.kind === 'win' && winner.playerId === id ? ' is-winner' : ''
            }`}
          >
            <div className="final-name">{nameOf(id, mode)}</div>
            <div className="final-home">{formatHiki(state.accounts[id].home)}</div>
            <div className="final-foreign">
              相手国口座 {formatHiki(state.accounts[id].foreign)}（判定に含まない）
            </div>
          </div>
        ))}
      </div>

      <div className="taunt taunt-final">
        <p className="taunt-headline">{taunt.headline}</p>
        <p className="taunt-jab">{taunt.jab}</p>
      </div>

      <p className="note">差は {formatHiki(taunt.margin)}。</p>

      <div className="menu">
        <button type="button" className="btn btn-primary" onClick={() => goSetup(mode)}>
          もう一度
        </button>
        <button type="button" className="btn btn-ghost" onClick={goTitle}>
          タイトルへ
        </button>
      </div>
    </div>
  );
}
