import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';
import { useOnlineStore } from '../store/onlineStore';
import { GameScreen } from './GameScreen';

/**
 * オンライン対戦のゲーム画面。
 *
 * サーバから届いた**秘匿済みの**状態を gameStore へ流し込み、
 * 既存のフェーズ表示をそのまま使う。描画経路を1本に保つのが狙い。
 */
export function OnlineGame() {
  const publicState = useOnlineStore((s) => s.publicState);
  const interrogation = useOnlineStore((s) => s.interrogation);
  const room = useOnlineStore((s) => s.room);
  const you = useOnlineStore((s) => s.you);
  const opponentLeft = useOnlineStore((s) => s.opponentLeft);
  const leave = useOnlineStore((s) => s.leave);
  const gameState = useOnlineStore((s) => s.gameState);

  const goTitle = useGameStore((s) => s.goTitle);

  // サーバの状態を gameStore へ同期する
  useEffect(() => {
    if (publicState === null) return;
    useGameStore.setState({ state: gameState(), mode: 'online', screen: 'room' });
  }, [publicState, gameState]);

  // 尋問（演出）の状態も同期する。オンラインでは端末の受け渡しが無いため
  // to-smuggler / to-inspector の中継ステップは存在しない。
  useEffect(() => {
    if (interrogation === null) return;
    useGameStore.setState({
      interrogation: {
        stage: interrogation.stage,
        questionId: interrogation.questionId,
        answerId: interrogation.answerId,
        used: interrogation.used,
        log: interrogation.log,
      },
    });
  }, [interrogation]);

  // 相手の登録名を表示に反映する
  useEffect(() => {
    if (room === null) return;
    const p1 = room.players.find((p) => p.id === 'P1');
    const p2 = room.players.find((p) => p.id === 'P2');
    useGameStore.setState({
      names: {
        P1: p1?.name ?? 'プレイヤー1',
        P2: p2?.name ?? 'プレイヤー2',
      },
    });
  }, [room]);

  if (opponentLeft) {
    return (
      <div className="screen">
        <h2 className="screen-title">対戦相手が退出しました</h2>
        <p className="note">この対戦は続けられません。</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            leave();
            goTitle();
          }}
        >
          タイトルへ戻る
        </button>
      </div>
    );
  }

  if (publicState === null) {
    return (
      <div className="screen">
        <p className="note">対戦の準備をしています…</p>
      </div>
    );
  }

  const opponent = room?.players.find((p) => p.id !== you);

  return (
    <>
      {opponent !== undefined && !opponent.connected && (
        <div className="warn online-warn">
          {opponent.name} が切断しました。再接続を待っています…
        </div>
      )}
      <GameScreen />
    </>
  );
}
