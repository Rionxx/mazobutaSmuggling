/**
 * Supabase 版のクライアント・トランスポート。
 *
 * 【CLAUDE.md §1.10】判定も秘匿もサーバ（Edge Function）が行う。
 * ここは HTTP と Realtime という副作用を閉じ込めるだけで、**判定を持たない**。
 *
 * 秘匿の要点:
 * - 盤面の取得は必ず Edge Function 経由。Postgres のテーブルは RLS で読めない。
 * - Realtime で購読するのは「変更があった」という通知のみで、盤面は含まれない。
 *   通知を受けたら自分のトークンで盤面を取り直す（＝自分向けに秘匿された状態が返る）。
 */

import type { ClientMessage, ServerMessage } from './protocol';
import type { ConnectionStatus, NetClientHandlers, Transport } from './client';

/** Edge Function の応答をこの時間まで待つ（ms） */
export const REQUEST_TIMEOUT_MS = 8000;

export interface SupabaseConfig {
  readonly url: string;
  readonly anonKey: string;
}

/** 環境変数から設定を読む。未設定なら null（＝WebSocket 版にフォールバック）。 */
export function readSupabaseConfig(): SupabaseConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (typeof url !== 'string' || url === '') return null;
  if (typeof anonKey !== 'string' || anonKey === '') return null;
  return { url, anonKey };
}

interface Session {
  code: string;
  token: string;
}

export class SupabaseTransport implements Transport {
  private session: Session | null = null;
  private realtime: { unsubscribe(): void } | null = null;
  private status: ConnectionStatus = 'idle';

  constructor(
    private readonly handlers: NetClientHandlers,
    private readonly config: SupabaseConfig,
  ) {}

  get isOpen(): boolean {
    return this.status === 'open';
  }

  connect(): void {
    // HTTP ベースなので事前接続は不要。最初の呼び出しで open になる。
    this.setStatus('idle');
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    this.handlers.onStatus(status);
  }

  private async call(action: string, payload: Record<string, unknown> = {}): Promise<void> {
    this.setStatus('connecting');
    // 応答が返らないまま UI が待ち続けないよう、必ず打ち切る
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${this.config.url}/functions/v1/game`, {
        method: 'POST',
        signal: abort.signal,
        headers: {
          'content-type': 'application/json',
          apikey: this.config.anonKey,
          authorization: `Bearer ${this.config.anonKey}`,
        },
        body: JSON.stringify({
          action,
          code: this.session?.code,
          token: this.session?.token,
          ...payload,
        }),
      });

      const data: unknown = await res.json();
      if (typeof data !== 'object' || data === null) {
        this.setStatus('error');
        return;
      }
      this.setStatus('open');

      const msg = data as ServerMessage & { room?: { code: string }; token?: string };

      if (msg.type === 'joined' && typeof msg.token === 'string' && msg.room !== undefined) {
        this.session = { code: msg.room.code, token: msg.token };
        this.subscribe(msg.room.code);
      }

      this.handlers.onMessage(msg);
    } catch {
      this.setStatus('error');
      this.handlers.onMessage({
        type: 'error',
        code: 'NETWORK',
        message:
          abort.signal.aborted
            ? 'Supabase の応答がありませんでした（タイムアウト）。'
            : 'Supabase に接続できませんでした。',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 変更通知を購読する。通知には盤面が含まれないため、
   * 受け取ったら改めて自分向けの状態を取りに行く。
   */
  private subscribe(code: string): void {
    void (async () => {
      const { createClient } = await import('@supabase/supabase-js');
      this.realtime?.unsubscribe();

      const client = createClient(this.config.url, this.config.anonKey, {
        auth: { persistSession: false },
      });

      const channel = client
        .channel(`room:${code}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'mazobuta', table: 'room_events', filter: `code=eq.${code}` },
          () => {
            void this.call('state');
          },
        )
        .subscribe();

      this.realtime = { unsubscribe: () => void client.removeChannel(channel) };
    })();
  }

  send(msg: ClientMessage): void {
    switch (msg.type) {
      case 'create-room':
        void this.call('create-room', { name: msg.name });
        return;
      case 'join-room':
        void this.call('join-room', { code: msg.code, name: msg.name });
        return;
      case 'rejoin':
        this.session = { code: msg.code, token: msg.token };
        this.subscribe(msg.code);
        void this.call('state');
        return;
      case 'start-game':
        void this.call('start-game', {
          roundsPerPlayer: msg.roundsPerPlayer,
          totalPerPlayer: msg.totalPerPlayer,
        });
        return;
      case 'submit-smuggle':
        void this.call('submit-smuggle', { amount: msg.amount });
        return;
      case 'doubt':
        void this.call('doubt', { call: msg.call });
        return;
      case 'ask-question':
        void this.call('ask-question', { questionId: msg.questionId });
        return;
      case 'answer-question':
        void this.call('answer-question', { answerId: msg.answerId });
        return;
      case 'pass':
      case 'next-round':
      case 'begin-interrogation':
      case 'press-further':
      case 'cancel-interrogation':
      case 'leave':
        void this.call(msg.type);
        return;
    }
  }

  close(): void {
    this.realtime?.unsubscribe();
    this.realtime = null;
    this.session = null;
    this.setStatus('closed');
  }
}
