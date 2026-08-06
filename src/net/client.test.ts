/**
 * 対応: 不具合②（ルームコードの発行が終わらない）の回帰テスト
 *
 * 【原因】接続に失敗すると onerror → onclose の順にイベントが来る。
 * onerror で 'error' にしても、続く onclose の 'closed' に**上書きされていた**。
 * 画面は 'error' しか失敗として扱っていなかったため、
 * 「ルームコードを発行しています…」の表示から永久に進まなかった。
 *
 * 接続できなかった場合は必ず 'error' で終わることを固定する。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONNECT_TIMEOUT_MS, NetClient } from './client';
import type { ConnectionStatus, NetClientHandlers } from './client';
import type { ServerMessage } from './protocol';

/** 手動でイベントを発火できる WebSocket のスタブ */
class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readyState = FakeWebSocket.CONNECTING;
  sent: string[] = [];

  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.();
  }

  // --- テストから叩くヘルパ ---
  simulateOpen(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  /** 接続失敗。ブラウザ同様 onerror → onclose の順で発火する */
  simulateFailure(): void {
    this.onerror?.();
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.();
  }
}

function harness() {
  const statuses: ConnectionStatus[] = [];
  const messages: ServerMessage[] = [];
  const handlers: NetClientHandlers = {
    onStatus: (s) => statuses.push(s),
    onMessage: (m) => messages.push(m),
  };
  return { statuses, messages, handlers };
}

describe('不具合②: 接続失敗が「接続中」のまま止まる', () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('【回帰】onerror → onclose と来ても、最終状態は error（closed で上書きしない）', () => {
    const { statuses, handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:1');
    client.send({ type: 'create-room', name: 'テスト' });

    FakeWebSocket.instances[0]?.simulateFailure();

    // かつては ['connecting', 'error', 'closed'] となり、
    // 画面が 'closed' を失敗と見なせず待ち続けていた
    expect(statuses[statuses.length - 1]).toBe('error');
    expect(statuses).not.toContain('closed');
  });

  it('接続失敗のときは理由がメッセージとしても届く', () => {
    const { messages, handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:1');
    client.send({ type: 'create-room', name: 'テスト' });

    FakeWebSocket.instances[0]?.simulateFailure();

    const err = messages.find((m) => m.type === 'error');
    expect(err).toBeDefined();
    expect(err).toMatchObject({ type: 'error', code: 'CONNECT_FAILED' });
  });

  it('応答が無いまま放置されてもタイムアウトで error になる', () => {
    const { statuses, messages, handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:1');
    client.send({ type: 'create-room', name: 'テスト' });

    // 接続中のまま何も起きない状況
    expect(statuses[statuses.length - 1]).toBe('connecting');

    vi.advanceTimersByTime(CONNECT_TIMEOUT_MS + 10);

    expect(statuses).toContain('error');
    expect(messages.some((m) => m.type === 'error')).toBe(true);
  });

  it('接続に成功した場合は open になり、キューが送信される', () => {
    const { statuses, handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:8787');
    client.send({ type: 'create-room', name: 'テスト' });

    const ws = FakeWebSocket.instances[0];
    expect(ws).toBeDefined();
    ws!.simulateOpen();

    expect(statuses).toContain('open');
    expect(ws!.sent).toHaveLength(1);
    expect(JSON.parse(ws!.sent[0]!)).toEqual({ type: 'create-room', name: 'テスト' });
  });

  it('一度 open したあとの切断は closed（失敗ではない）', () => {
    const { statuses, handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:8787');
    client.send({ type: 'create-room', name: 'テスト' });

    const ws = FakeWebSocket.instances[0];
    ws!.simulateOpen();
    ws!.close();

    expect(statuses[statuses.length - 1]).toBe('closed');
  });

  it('open 後はタイムアウトが発火しない', () => {
    const { statuses, handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:8787');
    client.send({ type: 'create-room', name: 'テスト' });

    FakeWebSocket.instances[0]?.simulateOpen();
    vi.advanceTimersByTime(CONNECT_TIMEOUT_MS * 3);

    expect(statuses).not.toContain('error');
  });

  it('失敗後はキューが破棄され、古いメッセージが後から飛ばない', () => {
    const { handlers } = harness();
    const client = new NetClient(handlers, 'ws://localhost:1');
    client.send({ type: 'create-room', name: 'テスト' });
    FakeWebSocket.instances[0]?.simulateFailure();

    // 再接続したときに、失敗前のメッセージが混ざらないこと
    client.send({ type: 'join-room', code: 'ABCD', name: 'テスト' });
    const second = FakeWebSocket.instances[1];
    expect(second).toBeDefined();
    second!.simulateOpen();

    expect(second!.sent).toHaveLength(1);
    expect(JSON.parse(second!.sent[0]!)).toMatchObject({ type: 'join-room' });
  });
});
