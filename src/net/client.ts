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

export class NetClient implements Transport {
  private ws: WebSocket | null = null;
  private queue: ClientMessage[] = [];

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
      this.handlers.onStatus('error');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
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

    ws.onerror = () => this.handlers.onStatus('error');

    ws.onclose = () => {
      this.ws = null;
      this.handlers.onStatus('closed');
    };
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
    this.queue = [];
    const ws = this.ws;
    this.ws = null;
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
