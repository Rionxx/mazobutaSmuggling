/**
 * オンライン対戦サーバ（WebSocket）。
 *
 * 起動: npm run server
 * 既定ポート 8787。環境変数 PORT で変更可能。
 *
 * このファイルは I/O（WebSocket・接続管理）だけを担当し、
 * ゲームロジックは server/rooms.ts 経由で src/core を再利用する。
 */

import { WebSocketServer, type WebSocket } from 'ws';
import { validateName } from '../src/players/names';
import { isValidRoomCode, normalizeRoomCode, type ClientMessage, type ServerMessage } from '../src/net/protocol';
import { RoomStore, broadcastState, handleGameMessage, roomView, type Room, type Seat } from './rooms';

const PORT = Number(process.env['PORT'] ?? 8787);
/** 誰も繋がっていないルームを掃除するまでの時間 */
const ROOM_TTL_MS = 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
/** 1メッセージの最大バイト数（雑な入力を弾く） */
const MAX_MESSAGE_BYTES = 4096;

const store = new RoomStore();
const wss = new WebSocketServer({ port: PORT });

interface Session {
  room: Room;
  seat: Seat;
}

const sessions = new Map<WebSocket, Session>();

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function sendError(ws: WebSocket, code: string, message: string): void {
  send(ws, { type: 'error', code, message });
}

function parseMessage(raw: string): ClientMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    if (typeof (parsed as { type?: unknown }).type !== 'string') return null;
    return parsed as ClientMessage;
  } catch {
    return null;
  }
}

function attach(ws: WebSocket, room: Room, seat: Seat): void {
  seat.send = (msg) => send(ws, msg);
  seat.connected = true;
  sessions.set(ws, { room, seat });
}

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    const raw = data.toString();
    if (raw.length > MAX_MESSAGE_BYTES) {
      return sendError(ws, 'TOO_LARGE', 'メッセージが大きすぎます。');
    }

    const msg = parseMessage(raw);
    if (msg === null) return sendError(ws, 'BAD_MESSAGE', 'メッセージを解釈できませんでした。');

    const session = sessions.get(ws);

    // --- 入室前のメッセージ ---
    if (session === undefined) {
      if (msg.type === 'create-room') {
        const name = validateName(msg.name);
        if (!name.ok) return sendError(ws, 'BAD_NAME', '名前を確認してください。');

        const room = store.create();
        const seat = store.addSeat(room, 'P1', name.value);
        room.hostId = 'P1';
        attach(ws, room, seat);
        send(ws, { type: 'joined', you: 'P1', token: seat.token, room: roomView(room) });
        return;
      }

      if (msg.type === 'join-room') {
        const name = validateName(msg.name);
        if (!name.ok) return sendError(ws, 'BAD_NAME', '名前を確認してください。');

        const code = normalizeRoomCode(msg.code);
        if (!isValidRoomCode(code)) {
          return sendError(ws, 'BAD_CODE', 'ルームコードは英数字4文字です。');
        }
        const room = store.get(code);
        if (room === undefined) {
          return sendError(ws, 'NO_ROOM', 'そのルームコードは見つかりませんでした。');
        }
        const free = store.freeSeat(room);
        if (free === undefined) {
          return sendError(ws, 'ROOM_FULL', 'そのルームはすでに2人揃っています。');
        }

        const seat = store.addSeat(room, free, name.value);
        attach(ws, room, seat);
        send(ws, { type: 'joined', you: free, token: seat.token, room: roomView(room) });
        broadcastState(room);
        return;
      }

      if (msg.type === 'rejoin') {
        const room = store.get(normalizeRoomCode(msg.code));
        if (room === undefined) return sendError(ws, 'NO_ROOM', 'ルームが見つかりません。');

        const seat = [...room.seats.values()].find((s) => s.token === msg.token);
        if (seat === undefined) return sendError(ws, 'BAD_TOKEN', '再接続できませんでした。');

        attach(ws, room, seat);
        send(ws, { type: 'joined', you: seat.playerId, token: seat.token, room: roomView(room) });
        broadcastState(room);
        return;
      }

      return sendError(ws, 'NOT_IN_ROOM', 'まずルームを作成するか参加してください。');
    }

    // --- 入室後のメッセージ ---
    if (msg.type === 'leave') {
      sessions.delete(ws);
      session.room.seats.delete(session.seat.playerId);
      for (const other of session.room.seats.values()) {
        other.send?.({ type: 'opponent-left' });
      }
      if (session.room.seats.size === 0) store.delete(session.room.code);
      return;
    }

    if (msg.type === 'create-room' || msg.type === 'join-room' || msg.type === 'rejoin') {
      return sendError(ws, 'ALREADY_IN_ROOM', 'すでにルームに入っています。');
    }

    handleGameMessage(session.room, session.seat, msg);
  });

  ws.on('close', () => {
    const session = sessions.get(ws);
    if (session === undefined) return;
    sessions.delete(ws);

    // 席は残す（再接続できるように）。相手には切断を伝える。
    session.seat.connected = false;
    session.seat.send = null;
    for (const other of session.room.seats.values()) {
      if (other.playerId !== session.seat.playerId) {
        other.send?.({ type: 'room-update', room: roomView(session.room) });
      }
    }
  });

  ws.on('error', () => {
    // 個別の接続エラーでサーバを落とさない
  });
});

const sweeper = setInterval(() => {
  const removed = store.sweep(ROOM_TTL_MS);
  if (removed > 0) console.log(`[rooms] 空きルームを ${removed} 件掃除しました`);
}, SWEEP_INTERVAL_MS);

wss.on('close', () => clearInterval(sweeper));

console.log(`マゾ豚密輸ゲーム 対戦サーバ: ws://localhost:${PORT}`);
