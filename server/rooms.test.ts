/**
 * 対応: FR-22 / FR-23（サーバ権威）
 *
 * 検証したいこと:
 * - 手番でないプレイヤーの操作を必ず弾く（クライアントを信用しない）
 * - 各クライアントへ送られたペイロードに密輸額が漏れない
 * - サーバの判定結果が core を直接呼んだ結果と一致する（ロジックの複製がない）
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { doubt, pass, revealToInspector, submitSmuggle } from '../src/core/game';
import { newGame, unwrap } from '../src/core/testHelpers';
import type { PlayerId } from '../src/core/types';
import type { ServerMessage } from '../src/net/protocol';
import { RoomStore, broadcastState, generateRoomCode, handleGameMessage, type Room } from './rooms';

/** 決定的な乱数 */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

interface Harness {
  room: Room;
  sent: Record<PlayerId, ServerMessage[]>;
  store: RoomStore;
}

function setup(): Harness {
  const store = new RoomStore(makeRng(1), () => 1_000_000);
  const room = store.create();
  const sent: Record<PlayerId, ServerMessage[]> = { P1: [], P2: [] };

  for (const id of ['P1', 'P2'] as const) {
    const seat = store.addSeat(room, id, `プレイヤー${id}`);
    seat.send = (msg) => sent[id].push(msg);
  }
  return { room, sent, store };
}

function seatOf(h: Harness, id: PlayerId) {
  const seat = h.room.seats.get(id);
  if (seat === undefined) throw new Error('no seat');
  return seat;
}

function lastState(h: Harness, id: PlayerId) {
  const states = h.sent[id].filter((m) => m.type === 'state');
  return states[states.length - 1] as Extract<ServerMessage, { type: 'state' }> | undefined;
}

function errorsOf(h: Harness, id: PlayerId) {
  return h.sent[id].filter((m) => m.type === 'error') as Extract<
    ServerMessage,
    { type: 'error' }
  >[];
}

describe('FR-23 ルームコードの発行', () => {
  it('AC-23-1: 4文字で、許可された文字だけを使う', () => {
    const rng = makeRng(42);
    for (let i = 0; i < 500; i += 1) {
      const code = generateRoomCode(rng);
      expect(code).toHaveLength(4);
      expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/);
    }
  });

  it('AC-23-2: 既存コードと衝突しないコードが払い出される', () => {
    const store = new RoomStore(makeRng(7), () => 0);
    const codes = new Set<string>();
    for (let i = 0; i < 300; i += 1) {
      codes.add(store.create().code);
    }
    expect(codes.size).toBe(300);
    expect(store.size).toBe(300);
  });

  it('AC-23-3: 空きルームは TTL 経過後に掃除される', () => {
    let now = 0;
    const store = new RoomStore(makeRng(3), () => now);
    const room = store.create();
    store.addSeat(room, 'P1', 'テスト');
    seatDisconnect(room);
    expect(store.size).toBe(1);

    now = 1000;
    expect(store.sweep(2000)).toBe(0); // まだ新しい
    now = 10_000;
    expect(store.sweep(2000)).toBe(1);
    expect(store.size).toBe(0);
  });

  function seatDisconnect(room: Room) {
    for (const s of room.seats.values()) s.connected = false;
  }
});

describe('FR-23 サーバ権威: 手番でない操作を弾く', () => {
  let h: Harness;
  beforeEach(() => {
    h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    h.sent.P1 = [];
    h.sent.P2 = [];
  });

  it('AC-23-4: ホスト以外は start-game できない', () => {
    const fresh = setup();
    handleGameMessage(fresh.room, seatOf(fresh, 'P2'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    expect(errorsOf(fresh, 'P2')[0]?.code).toBe('NOT_HOST');
    expect(fresh.room.game).toBeNull();
  });

  it('AC-23-5: 密輸人でない側は密輸額を提出できない', () => {
    // roundIndex 0 の密輸人は P1
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'submit-smuggle', amount: 100_000_000 });
    expect(errorsOf(h, 'P2')[0]?.code).toBe('NOT_YOUR_TURN');
    expect(h.room.game?.phase).toBe('smuggle');
  });

  it('AC-23-6: 査察官でない側はパス / ダウトできない', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 50_000_000 });
    h.sent.P1 = [];

    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'pass' });
    expect(errorsOf(h, 'P1')[0]?.code).toBe('NOT_YOUR_TURN');

    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'doubt', call: 25_000_000 });
    expect(errorsOf(h, 'P1')[1]?.code).toBe('NOT_YOUR_TURN');
    expect(h.room.game?.phase).toBe('inspect');
  });

  it('AC-23-7: 4択にない密輸額はサーバが拒否する', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), {
      type: 'submit-smuggle',
      amount: 30_000_000 as never,
    });
    expect(errorsOf(h, 'P1')[0]?.code).toBe('AMOUNT_NOT_ALLOWED');
    expect(h.room.game?.phase).toBe('smuggle');
  });

  it('AC-23-8: 無効なコール額はサーバが拒否する', () => {
    h.room.game = {
      ...h.room.game!,
      accounts: { ...h.room.game!.accounts, P2: { home: 12_000_000, third: 0 } },
    };
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 50_000_000 });
    h.sent.P2 = [];
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'doubt', call: 25_000_000 });
    expect(errorsOf(h, 'P2')[0]?.code).toBe('CALL_NOT_AVAILABLE');
  });

  it('AC-23-9: 尋問に答えられるのは密輸人だけ', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 25_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'begin-interrogation' });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'ask-question', questionId: 'q-amount' });
    h.sent.P2 = [];

    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'answer-question', answerId: 'a1' });
    expect(errorsOf(h, 'P2')[0]?.code).toBe('NOT_YOUR_TURN');

    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'answer-question', answerId: 'a1' });
    expect(h.room.interrogation.stage).toBe('answered');
    expect(h.room.interrogation.answerId).toBe('a1');
  });

  it('AC-23-10: 追及は1ラウンドに3往復まで', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 25_000_000 });

    // 3往復ぶん会話する
    for (let i = 0; i < 3; i += 1) {
      handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'begin-interrogation' });
      handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'ask-question', questionId: 'q-amount' });
      handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'answer-question', answerId: 'a1' });
    }
    expect(h.room.interrogation.log).toHaveLength(3);
    h.sent.P2 = [];

    // 4往復目は拒否される
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'begin-interrogation' });
    expect(errorsOf(h, 'P2')[0]?.code).toBe('MAX_EXCHANGES');

    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'press-further' });
    expect(errorsOf(h, 'P2')[1]?.code).toBe('MAX_EXCHANGES');
  });

  it('AC-23-14: press-further は査察官のみ、会話ログが積み上がる', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 25_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'begin-interrogation' });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'ask-question', questionId: 'q-amount' });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'answer-question', answerId: 'a2' });
    expect(h.room.interrogation.log).toEqual([{ questionId: 'q-amount', answerId: 'a2' }]);

    h.sent.P1 = [];
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'press-further' });
    expect(errorsOf(h, 'P1')[0]?.code).toBe('NOT_YOUR_TURN');

    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'press-further' });
    expect(h.room.interrogation.stage).toBe('asking');
    expect(h.room.interrogation.log).toHaveLength(1);

    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'ask-question', questionId: 'q-swear' });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'answer-question', answerId: 'a3' });
    expect(h.room.interrogation.log).toEqual([
      { questionId: 'q-amount', answerId: 'a2' },
      { questionId: 'q-swear', answerId: 'a3' },
    ]);
  });

  it('【回帰】回答したあとでも cancel-interrogation で idle に戻る', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 25_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'begin-interrogation' });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'ask-question', questionId: 'q-amount' });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'answer-question', answerId: 'a1' });
    expect(h.room.interrogation.used).toBe(true);

    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'cancel-interrogation' });
    // かつては used のとき 'answered' に戻り、会話から抜け出せなかった
    expect(h.room.interrogation.stage).toBe('idle');
    expect(h.room.interrogation.log).toHaveLength(1);

    // 打ち切ったあとパスできる
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'pass' });
    expect(h.room.game?.phase).toBe('result');
  });

  it('尋問状態は次のラウンドでリセットされる', () => {
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 25_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'begin-interrogation' });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'ask-question', questionId: 'q-amount' });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'answer-question', answerId: 'a1' });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'pass' });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'next-round' });

    expect(h.room.interrogation).toEqual({
      stage: 'idle',
      questionId: null,
      answerId: null,
      used: false,
      log: [],
    });
  });
});

describe('FR-22 送信ペイロードに密輸額が漏れない', () => {
  it('AC-22-12: 査察官へ送られた state に密輸額が含まれない', () => {
    const h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    h.sent.P1 = [];
    h.sent.P2 = [];

    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 100_000_000 });

    const toInspector = lastState(h, 'P2');
    expect(toInspector).toBeDefined();
    expect(toInspector!.state.caseAmount).toBeNull();
    expect(toInspector!.state.myCaseAmount).toBeNull();
    // 口座残高（公開情報）を除いた部分に密輸額が現れないこと
    const {
      accounts: _a,
      history: _h,
      lastResult: _l,
      totalPerPlayer: _t,
      ...rest
    } = toInspector!.state;
    expect(JSON.stringify(rest)).not.toContain('100000000');

    const toSmuggler = lastState(h, 'P1');
    expect(toSmuggler!.state.myCaseAmount).toBe(100_000_000);
  });

  it('AC-22-13: 開封後は両者の state に密輸額が入る', () => {
    const h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 100_000_000 });
    h.sent.P1 = [];
    h.sent.P2 = [];

    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'doubt', call: 50_000_000 });

    expect(lastState(h, 'P2')!.state.caseAmount).toBe(100_000_000);
    expect(lastState(h, 'P1')!.state.caseAmount).toBe(100_000_000);
  });

  it('broadcastState は接続中の全員へ送る', () => {
    const h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    h.sent.P1 = [];
    h.sent.P2 = [];
    broadcastState(h.room);
    expect(lastState(h, 'P1')).toBeDefined();
    expect(lastState(h, 'P2')).toBeDefined();
  });
});

describe('FR-23 サーバの判定は core と一致する（ロジックの複製がない）', () => {
  it('AC-23-11: パスの結果が core 直呼びと一致する', () => {
    const h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 25_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'pass' });

    const expected = unwrap(
      pass(unwrap(revealToInspector(unwrap(submitSmuggle(newGame(10), 25_000_000))))),
    );
    expect(h.room.game).toEqual(expected);
  });

  it('AC-23-12: ダウトの結果が core 直呼びと一致する', () => {
    const h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'submit-smuggle', amount: 100_000_000 });
    handleGameMessage(h.room, seatOf(h, 'P2'), { type: 'doubt', call: 50_000_000 });

    const expected = unwrap(
      doubt(
        unwrap(revealToInspector(unwrap(submitSmuggle(newGame(10), 100_000_000)))),
        50_000_000,
      ),
    );
    expect(h.room.game).toEqual(expected);
  });

  it('AC-23-13: ゲームを最後まで進行でき、不変条件が保たれる', () => {
    const h = setup();
    handleGameMessage(h.room, seatOf(h, 'P1'), { type: 'start-game', roundsPerPlayer: 10, totalPerPlayer: 1_000_000_000 });

    let guard = 0;
    while (h.room.game !== null && h.room.game.phase !== 'finished') {
      guard += 1;
      if (guard > 200) throw new Error('did not terminate');

      const g = h.room.game;
      const smuggler: PlayerId = g.roundIndex % 2 === 0 ? 'P1' : 'P2';
      const inspector: PlayerId = smuggler === 'P1' ? 'P2' : 'P1';

      if (g.phase === 'smuggle') {
        handleGameMessage(h.room, seatOf(h, smuggler), {
          type: 'submit-smuggle',
          amount: 25_000_000,
        });
      } else if (g.phase === 'inspect') {
        handleGameMessage(h.room, seatOf(h, inspector), { type: 'pass' });
      } else if (g.phase === 'result') {
        handleGameMessage(h.room, seatOf(h, inspector), { type: 'next-round' });
      }
    }

    const g = h.room.game!;
    expect(g.phase).toBe('finished');
    expect(g.history).toHaveLength(20);
    const total =
      g.accounts.P1.home + g.accounts.P1.third + g.accounts.P2.home + g.accounts.P2.third;
    expect(total).toBe(2_000_000_000);
  });
});
