import { useState } from 'react';
import { ROUNDS_CHOICES, TOTAL_CHOICES, type TotalPerPlayer } from '../core/types';
import { formatHiki } from '../theme/format';
import { useGameStore } from '../store/gameStore';
import { useOnlineStore } from '../store/onlineStore';
import { MAX_NAME_LENGTH, messageFor, validateName } from '../players/names';
import { ROOM_CODE_LENGTH, isValidRoomCode, normalizeRoomCode } from '../net/protocol';
import { backendName } from '../net/client';
import { OnlineGame } from './OnlineGame';

type Tab = 'choose' | 'create' | 'join';

/** オンライン対戦のロビー。ルーム作成 / コード入力で参加。 */
export function RoomScreen() {
  const goTitle = useGameStore((s) => s.goTitle);
  const names = useGameStore((s) => s.names);
  const setNames = useGameStore((s) => s.setNames);

  const online = useOnlineStore();
  const [tab, setTab] = useState<Tab>('choose');
  const [name, setName] = useState(names.P1);
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [total, setTotal] = useState<TotalPerPlayer>(TOTAL_CHOICES[0] ?? 1_000_000_000);
  const [copied, setCopied] = useState(false);

  // 対戦中はゲーム画面へ
  if (online.room !== null && online.room.started) {
    return <OnlineGame />;
  }

  const leaveAll = () => {
    online.leave();
    goTitle();
  };

  const commitName = (): string | null => {
    const r = validateName(name);
    if (!r.ok) {
      setLocalError(messageFor(r.error));
      return null;
    }
    setNames({ ...names, P1: r.value });
    setLocalError(null);
    return r.value;
  };

  // --- 入室後: 待機ロビー ---
  if (online.room !== null && online.you !== null) {
    const room = online.room;
    const me = room.players.find((p) => p.id === online.you);
    const opponent = room.players.find((p) => p.id !== online.you);
    const isHost = online.you === room.hostId;
    const ready = room.players.length >= 2;

    return (
      <div className="screen">
        <h2 className="screen-title">ルーム</h2>

        <div className="room-code-box">
          <span className="room-code-label">ルームコード</span>
          <span className="room-code">{room.code}</span>
          <span className="room-code-hint">この4文字を相手に伝えてください</span>
          <button
            type="button"
            className="btn btn-tiny"
            onClick={() => {
              void navigator.clipboard?.writeText(room.code).then(
                () => setCopied(true),
                () => setCopied(false),
              );
            }}
          >
            {copied ? 'コピーしました' : 'コードをコピー'}
          </button>
        </div>

        <div className="room-players">
          <div className="room-player">
            <span className="room-player-role">あなた</span>
            <span className="room-player-name">{me?.name ?? '—'}</span>
            <span className="room-player-seat">{online.you === 'P1' ? '先攻' : '後攻'}</span>
          </div>
          <div className={`room-player${opponent === undefined ? ' is-waiting' : ''}`}>
            <span className="room-player-role">対戦相手</span>
            <span className="room-player-name">
              {opponent === undefined ? '参加を待っています…' : opponent.name}
            </span>
            <span className="room-player-seat">
              {opponent === undefined ? '' : opponent.connected ? '接続中' : '切断中'}
            </span>
          </div>
        </div>

        {online.error !== null && <p className="error">{online.error}</p>}

        {isHost ? (
          <>
            <h3 className="room-subtitle">1人あたりの総額</h3>
            <div className="turn-choices">
              {TOTAL_CHOICES.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`btn btn-turn${n === total ? ' is-selected' : ''}`}
                  onClick={() => setTotal(n)}
                >
                  <span className="turn-num">{n / 100_000_000}</span>
                  <span className="turn-label">億匹</span>
                </button>
              ))}
            </div>

            <h3 className="room-subtitle">ターン数を選ぶ</h3>
            <p className="note">
              1人あたり {formatHiki(total)} で、選んだ回数だけそれぞれが密輸人を務めます。
              {!ready && ' もう1人が参加すると開始できます。'}
            </p>
            <div className="turn-choices">
              {ROUNDS_CHOICES.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="btn btn-turn"
                  disabled={!ready}
                  onClick={() => online.startGame(n, total)}
                >
                  <span className="turn-num">{n}</span>
                  <span className="turn-label">回ずつ密輸</span>
                  <span className="turn-total">全 {n * 2} ラウンド</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="note">
            ルーム作成者が総額とターン数を選ぶのを待っています…
          </p>
        )}

        <button type="button" className="btn btn-ghost" onClick={leaveAll}>
          ルームを出る
        </button>
      </div>
    );
  }

  // --- 入室前 ---
  return (
    <div className="screen">
      <h2 className="screen-title">オンライン対戦</h2>
      <p className="note">
        別々の端末で対戦します。密輸額はサーバから相手の端末へ送られないため、
        画面を伏せる必要はありません。
      </p>

      <label className="field">
        <span className="field-label">あなたの名前</span>
        <input
          className="field-input"
          type="text"
          maxLength={MAX_NAME_LENGTH * 2}
          autoComplete="off"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setLocalError(null);
          }}
        />
      </label>

      {tab === 'choose' && (
        <div className="menu">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const v = commitName();
              if (v === null) return;
              setTab('create');
              online.createRoom(v);
            }}
          >
            ルームを作る
            <span className="btn-sub">コードが発行されます</span>
          </button>
          <button type="button" className="btn" onClick={() => setTab('join')}>
            ルームに参加する
            <span className="btn-sub">相手のコードを入力します</span>
          </button>
        </div>
      )}

      {tab === 'create' && (
        <div className="room-pending">
          {online.status === 'error' || online.status === 'closed' || online.error !== null ? (
            <>
              <p className="error">
                {online.error ?? '対戦サーバに接続できませんでした。'}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const v = commitName();
                  if (v === null) return;
                  online.createRoom(v);
                }}
              >
                もう一度試す
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setTab('choose')}>
                戻る
              </button>
            </>
          ) : (
            <>
              <p className="cpu-thinking-text">ルームコードを発行しています…</p>
              <p className="note">
                {backendName() === 'supabase'
                  ? 'Supabase に問い合わせています。'
                  : 'ローカルの対戦サーバに接続しています。'}
              </p>
            </>
          )}
        </div>
      )}

      {tab === 'join' && (
        <>
          <label className="field">
            <span className="field-label">ルームコード（{ROOM_CODE_LENGTH}文字）</span>
            <input
              className="field-input code-input"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              value={code}
              placeholder="ABCD"
              onChange={(e) => {
                setCode(normalizeRoomCode(e.target.value));
                setLocalError(null);
              }}
            />
          </label>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!isValidRoomCode(code)}
            onClick={() => {
              const v = commitName();
              if (v === null) return;
              online.joinRoom(code, v);
            }}
          >
            参加する
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setTab('choose')}>
            戻る
          </button>
        </>
      )}

      {localError !== null && <p className="error">{localError}</p>}
      {online.error !== null && <p className="error">{online.error}</p>}
      {online.status === 'error' && backendName() === 'websocket' && (
        <p className="warn">
          対戦サーバに接続できません。<code>npm run server</code> が動いているか確認してください。
        </p>
      )}
      {online.status === 'error' && backendName() === 'supabase' && (
        <p className="warn">
          Supabase に接続できません。<code>.env</code> の <code>VITE_SUPABASE_URL</code> /{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> と、Edge Function{' '}
          <code>game</code> のデプロイを確認してください。
        </p>
      )}
      <p className="note backend-note">
        接続先: {backendName() === 'supabase' ? 'Supabase' : 'ローカルサーバ (ws)'}
      </p>

      <button type="button" className="btn btn-ghost" onClick={leaveAll}>
        タイトルへ戻る
      </button>
    </div>
  );
}
