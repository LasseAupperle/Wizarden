import { readFileSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@wizarden/shared';
import { RoomManager } from './rooms/roomManager.js';
import { SessionStore } from './rooms/sessions.js';
import { InMemoryLeaderboard, type LeaderboardStore } from './rooms/leaderboard.js';
import { RedisLeaderboard } from './rooms/redisLeaderboard.js';
import { registerSocketHandlers } from './net/handlers.js';
import { WrongCodeLimiter } from './net/rateLimit.js';
import { loadConfig } from './config.js';
import { startKeepAwake } from './keepAwake.js';
import { logger } from './logger.js';

// Cap inbound socket payloads well above any real intent but far below abuse
// (default is 1 MB). Our largest payload is a tiny JSON object.
const MAX_SOCKET_PAYLOAD_BYTES = 16 * 1024;

// How long an unfinished game keeps the server awake after its last human
// dropped (locked phones, mobile-data blips) before we let Render sleep.
const ABANDONED_GAME_GRACE_MS = 30 * 60 * 1000;

// Heartbeat: detect a dead connection (phone lost signal / switched network) in
// ≤ ~18s instead of Socket.IO's default ≤ 45s, so the seat shows as disconnected
// (and the game pauses for it) promptly. The client also re-checks on foreground.
const PING_INTERVAL_MS = 10_000;
const PING_TIMEOUT_MS = 8_000;

// Reported by /health. Read from this package's package.json (one level above
// both src/ and dist/) so it never drifts from the delivered build's version.
const SERVER_VERSION: string = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

export interface WizardenServerOptions {
  clientOrigin?: string;
  enableDebug?: boolean;
  roundSummaryMs?: number;
  botDelayMs?: number;
  leaderboard?: LeaderboardStore;
  redisUrl?: string;
  /** Override how long a finished trick is held on the table (tests: 0). */
  trickHoldMs?: number;
  /** Override the empty-lobby grace period (tests). */
  lobbyGraceMs?: number;
}

export interface WizardenServer {
  app: Express;
  httpServer: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  sessions: SessionStore;
  leaderboard: LeaderboardStore;
  listen: (port: number) => Promise<number>;
  close: () => Promise<void>;
}

export function createWizardenServer(options: WizardenServerOptions = {}): WizardenServer {
  const clientOrigin = options.clientOrigin ?? process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';
  const enableDebug = options.enableDebug ?? process.env.ENABLE_DEBUG === 'true';
  const allowedOrigins = Array.from(new Set([clientOrigin, 'http://localhost:5173']));

  const redisUrl = options.redisUrl ?? process.env.REDIS_URL?.trim();
  const leaderboard: LeaderboardStore =
    options.leaderboard ?? (redisUrl ? new RedisLeaderboard(redisUrl) : new InMemoryLeaderboard());
  if (redisUrl && !options.leaderboard) {
    logger.info('leaderboard: persistent (Redis)');
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet()); // security headers (§3)
  app.get('/health', (_req, res) => {
    res.json({ ok: true, name: 'wizarden-server', version: SERVER_VERSION });
  });
  app.get('/leaderboard', (_req, res) => {
    res.json({ entries: leaderboard.top(5) });
  });

  const httpServer = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'] },
    maxHttpBufferSize: MAX_SOCKET_PAYLOAD_BYTES,
    pingInterval: PING_INTERVAL_MS,
    pingTimeout: PING_TIMEOUT_MS,
  });

  const sessions = new SessionStore();
  const wrongCodes = new WrongCodeLimiter();
  const roomManager = new RoomManager(
    {
      enableDebug,
      roundSummaryMs: options.roundSummaryMs,
      botDelayMs: options.botDelayMs,
      trickHoldMs: options.trickHoldMs,
      leaderboard,
    },
    {
      lobbyGraceMs: options.lobbyGraceMs,
      onRemove: (code) => sessions.removeRoom(code), // rejoin then says "room closed"
    },
  );

  io.on('connection', (socket) => {
    registerSocketHandlers(io, socket, {
      roomManager,
      sessions,
      leaderboard,
      wrongCodes,
      enableDebug,
    });
  });

  return {
    app,
    httpServer,
    io,
    roomManager,
    sessions,
    leaderboard,
    listen: (port: number) =>
      new Promise<number>((resolve) => {
        httpServer.listen(port, () => {
          const addr = httpServer.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      }),
    close: () =>
      new Promise<void>((resolve) => {
        roomManager.dispose();
        io.close();
        httpServer.close(() => resolve());
      }),
  };
}

// Boot only when run directly (not when imported by tests).
const isMain = process.argv[1] ? import.meta.url === pathToFileURL(process.argv[1]).href : false;
if (isMain) {
  const config = loadConfig();
  const server = createWizardenServer({
    clientOrigin: config.clientOrigin,
    enableDebug: config.enableDebug,
    redisUrl: config.redisUrl,
  });
  void server.listen(config.port).then((boundPort) => {
    logger.info({ port: boundPort, debug: config.enableDebug }, 'server listening');
  });
  if (config.keepAwakeUrl) {
    startKeepAwake({
      baseUrl: config.keepAwakeUrl,
      shouldStayAwake: () => server.roomManager.anyNeedsServer(Date.now(), ABANDONED_GAME_GRACE_MS),
    });
    logger.info({ url: config.keepAwakeUrl }, 'keep-awake enabled while games are active');
  }
}
