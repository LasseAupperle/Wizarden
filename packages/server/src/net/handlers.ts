// Socket event handlers: translate client intents into room/engine actions with
// server-side validation, then broadcast redacted state. The client holds no
// authority — every move is validated here. Every handler is wrapped so a thrown
// error becomes a clean error event (never a crash), and inbound payloads are
// shape-validated + rate-limited at the boundary (§15/§16).

import type { Server, Socket } from 'socket.io';
import {
  ClientEvents,
  ErrorCodes,
  MAX_PLAYERS,
  ServerEvents,
  type ClientToServerEvents,
  type ErrorCode,
  type ServerToClientEvents,
} from '@wizarden/shared';
import type { RoomManager } from '../rooms/roomManager.js';
import type { Room, RoomPlayer } from '../rooms/room.js';
import type { SessionStore } from '../rooms/sessions.js';
import type { LeaderboardStore } from '../rooms/leaderboard.js';
import type { ResolvePayload } from '../engine/game.js';
import { broadcastRoom, projectFor } from './broadcast.js';
import { BadPayload, cleanName, parse } from './validate.js';
import { clientAddress, SocketLimiter, type WrongCodeLimiter } from './rateLimit.js';
import { logger } from '../logger.js';

const LEADERBOARD_TOP = 5;

type Io = Server<ClientToServerEvents, ServerToClientEvents>;
type Sock = Socket<ClientToServerEvents, ServerToClientEvents>;

export interface HandlerDeps {
  roomManager: RoomManager;
  sessions: SessionStore;
  leaderboard: LeaderboardStore;
  wrongCodes: WrongCodeLimiter;
  enableDebug: boolean;
}

interface SocketCtx {
  roomCode?: string;
  seat?: number;
}

function emitError(socket: Sock, code: ErrorCode, message: string): void {
  socket.emit(ServerEvents.error, { code, message });
}

export function registerSocketHandlers(io: Io, socket: Sock, deps: HandlerDeps): void {
  const { roomManager, sessions, wrongCodes } = deps;
  const limiter = new SocketLimiter();
  const address = clientAddress(socket.handshake);

  const bindRoom = (room: Room) => {
    room.onChange = () => broadcastRoom(io, room);
  };

  // Loosely-typed event registration; payloads are validated by `parse.*` inside.
  const rawOn = socket.on.bind(socket) as unknown as (
    event: string,
    listener: (payload: unknown) => void,
  ) => void;

  /** Wrap a handler: malformed payload -> MALFORMED_PAYLOAD, anything else ->
   *  SERVER_ERROR (logged, no internals leaked). A failed action is a no-op. */
  const on = (event: string, handler: (payload: unknown) => void): void => {
    rawOn(event, (payload: unknown) => {
      try {
        handler(payload);
      } catch (e) {
        if (e instanceof BadPayload) {
          emitError(socket, ErrorCodes.malformedPayload, 'malformed request');
        } else {
          logger.error({ err: e, event }, 'handler error');
          emitError(socket, ErrorCodes.serverError, 'something went wrong');
        }
      }
    });
  };

  const withRoom = (fn: (room: Room, seat: number) => void): void => {
    const ctx = socket.data as SocketCtx;
    if (!ctx?.roomCode || ctx.seat === undefined)
      return emitError(socket, ErrorCodes.badRequest, 'not in a room');
    const room = roomManager.get(ctx.roomCode);
    if (!room) return emitError(socket, ErrorCodes.roomClosed, 'room no longer exists');
    // Seats are reused: someone who was removed must not act for whoever took theirs.
    if (!ownSeat()) return emitError(socket, ErrorCodes.removedFromGame, 'no longer in that game');
    fn(room, ctx.seat);
  };

  // ---- one seat per connection ----

  /** The seat this socket really holds (not one a newer tab took over). */
  const ownSeat = (): { room: Room; player: RoomPlayer } | null => {
    const ctx = socket.data as SocketCtx;
    if (!ctx?.roomCode || ctx.seat === undefined) return null;
    const room = roomManager.get(ctx.roomCode);
    const player = room?.playerBySeat(ctx.seat);
    return room && player && player.socketId === socket.id ? { room, player } : null;
  };

  /** Bind this socket to a seat and tell the client. */
  const enterRoom = (
    event: typeof ServerEvents.roomCreated | typeof ServerEvents.roomJoined,
    room: Room,
    player: RoomPlayer,
    token: string,
  ): void => {
    bindRoom(room);
    socket.data = { roomCode: room.code, seat: player.seat } satisfies SocketCtx;
    socket.join(room.code);
    socket.emit(event, { code: room.code, token, state: projectFor(room, player.seat) });
  };

  /** The connection is gone, but the seat stays reserved (pause if it's awaited). */
  const dropSeat = (room: Room, player: RoomPlayer): void => {
    room.markDisconnected(player.seat);
    io.to(room.code).emit(ServerEvents.peerDisconnected, { seat: player.seat, name: player.name });
    roomManager.reapIfAbandoned(room);
    broadcastRoom(io, room);
  };

  /**
   * Give up the current seat before taking another one. Without this a double tap
   * on "Create room" leaves a room behind whose player looks connected for ever
   * (and which keeps the server awake). A lobby seat is freed; a seat in a running
   * game stays reserved, as with a lost connection.
   */
  const releaseSeat = (): void => {
    const own = ownSeat();
    const { roomCode } = socket.data as SocketCtx;
    if (roomCode) socket.leave(roomCode);
    socket.data = {} satisfies SocketCtx;
    if (!own) return;
    if (own.room.started) dropSeat(own.room, own.player);
    else departSeat(own.room, own.player.seat);
  };

  // ---- lobby / membership ----

  on(ClientEvents.roomCreate, (raw) => {
    if (!limiter.create.take()) return emitError(socket, ErrorCodes.rateLimited, 'slow down');
    const { name } = parse.roomCreate(raw);
    const clean = cleanName(name);
    if (!clean) return emitError(socket, ErrorCodes.nameInvalid, 'please enter a name');
    const own = ownSeat();
    if (own?.player.token && !own.room.started && own.room.players.length === 1) {
      // Tapped twice: keep the room they just made (nobody else is in it yet).
      own.player.name = clean;
      return enterRoom(ServerEvents.roomCreated, own.room, own.player, own.player.token);
    }
    releaseSeat();
    const room = roomManager.createRoom();
    const player = room.addPlayer(clean, { socketId: socket.id });
    player.token = sessions.create(room.code, player.seat).token;
    enterRoom(ServerEvents.roomCreated, room, player, player.token);
  });

  on(ClientEvents.roomJoin, (raw) => {
    const { name, code } = parse.roomJoin(raw);
    const clean = cleanName(name);
    if (!clean) return emitError(socket, ErrorCodes.nameInvalid, 'please enter a name');
    if (wrongCodes.isBlocked(address))
      return emitError(socket, ErrorCodes.rateLimited, 'too many wrong codes');
    const room = roomManager.get(code);
    if (!room) {
      wrongCodes.countWrongCode(address);
      return emitError(socket, ErrorCodes.roomNotFound, 'room not found');
    }
    const own = ownSeat();
    if (own?.room === room && own.player.token) {
      // Tapped again: they are already in, don't seat them twice.
      return enterRoom(ServerEvents.roomJoined, room, own.player, own.player.token);
    }
    if (room.started) return emitError(socket, ErrorCodes.gameInProgress, 'game already started');
    if (room.players.length >= MAX_PLAYERS)
      return emitError(socket, ErrorCodes.roomFull, 'room is full');
    if (room.hasName(clean))
      return emitError(socket, ErrorCodes.nameTaken, 'someone here already has that name');
    releaseSeat();
    const player = room.addPlayer(clean, { socketId: socket.id });
    player.token = sessions.create(room.code, player.seat).token;
    enterRoom(ServerEvents.roomJoined, room, player, player.token);
    io.to(room.code).emit(ServerEvents.peerConnected, { seat: player.seat, name: player.name });
    broadcastRoom(io, room);
  });

  on(ClientEvents.roomRejoin, (raw) => {
    const { token } = parse.roomRejoin(raw);
    const session = sessions.get(token);
    if (!session) {
      // Tell the player WHY they can't get back in (spec §15).
      const why = sessions.endReason(token);
      if (why === 'removed')
        return emitError(socket, ErrorCodes.removedFromGame, 'no longer in that game');
      if (why === 'roomClosed') return emitError(socket, ErrorCodes.roomClosed, 'room closed');
      // Never seen: the server slept/restarted/redeployed and lost all games.
      return emitError(socket, ErrorCodes.serverRestarted, 'server restarted');
    }
    const room = roomManager.get(session.roomCode);
    if (!room) return emitError(socket, ErrorCodes.roomClosed, 'room closed');
    const player = room.playerBySeat(session.seat);
    if (!player) return emitError(socket, ErrorCodes.removedFromGame, 'no longer in that game');

    const own = ownSeat();
    if (own && own.player !== player) releaseSeat();

    // Multi-tab last-connection-wins (§17): evict any older live socket on this seat.
    const old = player.socketId;
    if (old && old !== socket.id) {
      const oldSock = io.sockets.sockets.get(old);
      if (oldSock) {
        oldSock.data = {} satisfies SocketCtx; // its disconnect must not touch the seat
        emitError(oldSock, ErrorCodes.sessionReplaced, 'this session was opened in another tab');
        oldSock.disconnect(true);
      }
    }

    room.markReconnected(player.seat, socket.id);
    enterRoom(ServerEvents.roomJoined, room, player, token);
    io.to(room.code).emit(ServerEvents.gameResumed, { seat: player.seat, name: player.name });
    broadcastRoom(io, room);
  });

  on(ClientEvents.lobbyConfigureSpecials, (raw) => {
    const { specials } = parse.specials(raw);
    withRoom((room, seat) => {
      const r = room.configureSpecials(seat, specials);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.lobbyConfigureMode, (raw) => {
    const { mode } = parse.mode(raw);
    withRoom((room, seat) => {
      const r = room.configureMode(seat, mode);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.leaderboardGet, () => {
    socket.emit(ServerEvents.leaderboardData, { entries: deps.leaderboard.top(LEADERBOARD_TOP) });
  });

  on(ClientEvents.lobbyAddBot, () => {
    withRoom((room) => {
      const r = room.addBot();
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.lobbyRemoveBot, (raw) => {
    const { seat } = parse.seat(raw);
    withRoom((room) => {
      const r = room.removeBot(seat);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  // ---- game ----

  on(ClientEvents.gameStart, () => {
    withRoom((room, seat) => {
      const r = room.start(seat);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.gameBid, (raw) => {
    if (!limiter.action.take()) return emitError(socket, ErrorCodes.rateLimited, 'slow down');
    const { bid } = parse.bid(raw);
    withRoom((room, seat) => {
      const r = room.bid(seat, bid);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.gamePlay, (raw) => {
    if (!limiter.action.take()) return emitError(socket, ErrorCodes.rateLimited, 'slow down');
    const { cardId, decision } = parse.play(raw);
    withRoom((room, seat) => {
      const r = room.play(seat, cardId, (decision ?? { type: 'none' }) as never);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.gameResolve, (raw) => {
    if (!limiter.action.take()) return emitError(socket, ErrorCodes.rateLimited, 'slow down');
    const payload = parse.resolve(raw);
    withRoom((room, seat) => {
      const r = room.resolve(seat, payload as ResolvePayload);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  on(ClientEvents.gamePlayAgain, () => {
    withRoom((room, seat) => {
      const r = room.playAgain(seat);
      if (!r.ok) return emitError(socket, r.error.code, r.error.message);
      broadcastRoom(io, room);
    });
  });

  // ---- departures (§7.6) ----

  const departSeat = (room: Room, seat: number): void => {
    const rp = room.playerBySeat(seat);
    const token = rp?.token ?? null;
    const name = rp?.name ?? '';
    const r = room.leave(seat);
    if (!r.ok) return emitError(socket, r.error.code, r.error.message);
    if (token) sessions.remove(token); // invalidate: a rejoin must now fail
    io.to(room.code).emit(ServerEvents.peerLeft, { seat, name });
    roomManager.reapIfAbandoned(room);
    broadcastRoom(io, room);
  };

  on(ClientEvents.roomLeave, () => {
    withRoom((room, seat) => {
      departSeat(room, seat);
      socket.data = {} satisfies SocketCtx;
      socket.leave(room.code);
    });
  });

  on(ClientEvents.hostRemovePlayer, (raw) => {
    const { seat } = parse.seat(raw);
    withRoom((room, hostSeat) => {
      if (room.playerBySeat(hostSeat)?.isHost !== true)
        return emitError(socket, ErrorCodes.notHost, 'host only');
      departSeat(room, seat);
    });
  });

  // ---- disconnect (seat retained; pause if the game was waiting on this seat) ----

  socket.on('disconnect', () => {
    // If the seat was taken over by a newer socket (multi-tab), this stale
    // disconnect must not flip the seat to disconnected.
    const own = ownSeat();
    if (own) dropSeat(own.room, own.player);
  });
}
