import type { Server as HttpServer } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { URL } from "url";
import { Ball } from "../models/Ball";
import type { BallPayload } from "../types";

interface ClientState {
  socket: WebSocket;
  matchId: string;
  catchingUp: boolean;
  buffer: BallPayload[];
  eventBuffer: unknown[];
  lastSentSeq: number;
}

const clients = new Set<ClientState>();
let wss: WebSocketServer | null = null;

function send(state: ClientState, message: unknown) {
  if (state.socket.readyState === WebSocket.OPEN) {
    state.socket.send(JSON.stringify(message));
  }
}

export function broadcastBall(ball: BallPayload) {
  for (const client of clients) {
    if (client.matchId !== ball.matchId || client.socket.readyState !== WebSocket.OPEN) continue;

    if (client.catchingUp) {
      if (ball.seq > client.lastSentSeq) client.buffer.push(ball);
      continue;
    }

    if (ball.seq > client.lastSentSeq) {
      send(client, ball);
      client.lastSentSeq = ball.seq;
    }
  }
}

export function attachWebSocketServer(server: HttpServer) {
  wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    let url: URL;
    try {
      url = new URL(request.url ?? "/", `http://${request.headers.host}`);
    } catch {
      socket.destroy();
      return;
    }

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    wss!.handleUpgrade(request, socket, head, (ws) => {
      wss!.emit("connection", ws, request);
    });
  });

  wss.on("connection", async (socket: WebSocket, request) => {
    const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
    const matchId = url.searchParams.get("matchId");
    const sinceRaw = url.searchParams.get("since") ?? "0";
    const since = Number(sinceRaw);

    if (!matchId || !Number.isSafeInteger(since) || since < 0) {
      socket.close(1008, "Invalid matchId or since");
      return;
    }

    const state: ClientState = {
      socket,
      matchId,
      catchingUp: true,
      buffer: [],
      eventBuffer: [],
      lastSentSeq: since
    };
    clients.add(state);

    socket.on("close", () => clients.delete(state));
    socket.on("error", () => clients.delete(state));

    try {
      // Register first, then capture a high-water mark. Events arriving during
      // replay are buffered and flushed after historical records are sent.
      const latest = await Ball.findOne({ matchId }).sort({ seq: -1 }).select({ seq: 1 }).lean();
      const highWater = latest?.seq ?? 0;

      const missed = await Ball.find({
        matchId,
        seq: { $gt: since, $lte: highWater }
      }).sort({ seq: 1 }).lean();

      for (const ball of missed) {
        if (socket.readyState !== WebSocket.OPEN) return;
        const payload = toBallPayload(ball);
        send(state, payload);
        state.lastSentSeq = payload.seq;
      }

      state.buffer.sort((a, b) => a.seq - b.seq);
      for (const ball of state.buffer) {
        if (ball.seq > state.lastSentSeq) {
          send(state, ball);
          state.lastSentSeq = ball.seq;
        }
      }
      state.buffer = [];
      for (const message of state.eventBuffer) send(state, message);
      state.eventBuffer = [];
      state.catchingUp = false;
    } catch (error) {
      console.error("WebSocket replay failed:", error);
      socket.close(1011, "Replay failed");
      clients.delete(state);
    }
  });

  return wss;
}

function toBallPayload(ball: any): BallPayload {
  const legalBalls = Number(ball.legalBalls ?? 0);
  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  return {
    type: "ball",
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    runs: ball.runs,
    batterRuns: ball.batterRuns,
    extras: ball.extras,
    extraType: ball.extraType,
    legalDelivery: ball.legalDelivery,
    wicket: ball.wicket,
    batsman: ball.batsman,
    bowler: ball.bowler,
    totalRuns: ball.totalRuns,
    totalWickets: ball.totalWickets,
    legalBalls,
    overs,
    runRate: Number(ball.runRate ?? 0),
    commentary: ball.commentary ?? null,
    createdAt: new Date(ball.createdAt).toISOString()
  };
}

export function getConnectedClientCount(matchId?: string): number {
  return [...clients].filter(c => !matchId || c.matchId === matchId).length;
}
export function broadcastEvent(matchId: string, message: unknown) {
  for (const client of clients) {
    if (client.matchId !== matchId || client.socket.readyState !== WebSocket.OPEN) continue;
    if (client.catchingUp) {
      client.eventBuffer.push(message);
      continue;
    }
    send(client, message);
  }
}