/**
 * オンライン対戦のクライアント側トランスポート。
 * WebSocket という副作用をここに閉じ込める。**判定は一切持たない**（判定はサーバ上の core）。
 */

import type { ClientMessage, ServerMessage } from './protocol';

export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

export interface NetClientHandlers {
  onMessage(msg: ServerMessage): void;
  onStatus(status: ConnectionStatus): void;
}

/** WebSocket 版と Supabase 版で共通の口。store はこの型しか知らない。 */
export interface Transport {
  readonly isOpen: boolean;
  connect(): void;
  send(msg: ClientMessage): void;
  close(): void;
}

/** 開発時は同一ホストの 8787、本番は同一オリジンの /ws を想定する。 */
export function defaultServerUrl(): string {
  const configured = import.meta.env.VITE_GAME_SERVER;
  if (typeof configured === 'string' && configured !== '') return configured;

  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (location.port === '5173') return `${proto}//${location.hostname}:8787`;
  return `${proto}//${location.host}/ws`;
}

/** 接続がこの時間内に確立しなければ失敗とみなす（ms） */
export const CONNECT_TIMEOUT_MS = 6000;

export class NetClient implements Transport {
  private ws: WebSocket | null = null;
  private queue: ClientMessage[] = [];
  /** 一度でも open したか。未接続のまま閉じた場合と区別する */
  private everOpened = false;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly handlers: NetClientHandlers,
    private readonly url: string = defaultServerUrl(),
  ) {}

  get isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  connect(): void {
    if (this.ws !== null) return;
    this.handlers.onStatus('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.failed('対戦サーバの URL が不正です。');
      return;
    }
    this.ws = ws;

    // 接続が確立しないまま放置されると UI が待ち続けるため、必ず打ち切る
    this.connectTimer = setTimeout(() => {
      if (this.everOpened) return;
      this.failed('対戦サーバに接続できませんでした（タイムアウト）。');
      ws.close();
    }, CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      this.everOpened = true;
      this.clearTimer();
      this.handlers.onStatus('open');
      const pending = this.queue;
      this.queue = [];
      for (const msg of pending) this.send(msg);
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      try {
        const parsed: unknown = JSON.parse(event.data);
        if (typeof parsed === 'object' && parsed !== null && 'type' in parsed) {
          this.handlers.onMessage(parsed as ServerMessage);
        }
      } catch {
        // 壊れたメッセージは黙って捨てる
      }
    };

    // onerror の直後に onclose が来るため、ここで 'error' を出しても
    // 続く onclose の 'closed' に上書きされてしまう。
    // 状態の確定は onclose 側で everOpened を見て行う。
    ws.onerror = () => {
      /* onclose に任せる */
    };

    ws.onclose = () => {
      this.clearTimer();
      this.ws = null;
      if (this.everOpened) {
        this.handlers.onStatus('closed');
      } else {
        // 一度も繋がらなかった = 接続失敗。'closed' で終わらせると
        // UI が「接続中」のまま止まって見えるため、必ず 'error' にする。
        this.failed('対戦サーバに接続できませんでした。');
      }
    };
  }

  private clearTimer(): void {
    if (this.connectTimer !== null) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  /** 失敗を状態とメッセージの両方で伝える。 */
  private failed(message: string): void {
    this.clearTimer();
    this.queue = [];
    this.handlers.onStatus('error');
    this.handlers.onMessage({ type: 'error', code: 'CONNECT_FAILED', message });
  }

  /** 接続前に呼ばれた場合はキューに積み、open 後にまとめて送る。 */
  send(msg: ClientMessage): void {
    if (this.ws === null || this.ws.readyState === WebSocket.CONNECTING) {
      this.queue.push(msg);
      this.connect();
      return;
    }
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  close(): void {
    this.clearTimer();
    this.queue = [];
    const ws = this.ws;
    this.ws = null;
    this.everOpened = false;
    if (ws !== null && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  }
}


/**
 * 環境に応じてトランスポートを選ぶ。
 * VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY があれば Supabase、
 * なければローカルの WebSocket サーバ（npm run server）を使う。
 */
export async function createTransport(handlers: NetClientHandlers): Promise<Transport> {
  const { readSupabaseConfig, SupabaseTransport } = await import('./supabaseTransport');
  const config = readSupabaseConfig();
  if (config !== null) return new SupabaseTransport(handlers, config);
  return new NetClient(handlers);
}

/** いま使われるバックエンドの名前（UI の案内に使う）。 */
export function backendName(): 'supabase' | 'websocket' {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return typeof url === 'string' && url !== '' && typeof key === 'string' && key !== ''
    ? 'supabase'
    : 'websocket';
}
