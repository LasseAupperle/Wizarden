// A single room: lobby players + sessions, wrapping a Game once started. Owns
// the ROUND_SUMMARY_MS auto-advance timer (the engine has no timer). Knows
// nothing about sockets — the net layer subscribes via onChange and projects.

import {
  ErrorCodes,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_PLAYERS_DEBUG,
  ROUND_SUMMARY_MS,
  TRICK_HOLD_MS,
  type ErrorCode,
  type GameMode,
  type PlayDecision,
  type SpecialType,
} from '@wizarden/shared';
import {
  advanceRound,
  applyBid,
  applyPlay,
  applyResolve,
  createGame,
  removePlayer,
  type ActionResult,
  type ResolvePayload,
} from '../engine/game.js';
import {
  awaitingDecisionSeats,
  playerAt as enginePlayerAt,
  type GameState,
} from '../engine/internalState.js';
import { validateSpecials } from '../engine/deck.js';
import { decideBotMove } from '../bots/randomBot.js';
import type { LeaderboardStore } from './leaderboard.js';

export interface RoomPlayer {
  seat: number;
  name: string;
  token: string | null;
  socketId: string | null;
  isHost: boolean;
  /** Made the room (or took it over for good): is host again whenever they're back. */
  isOwner: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface RoomOptions {
  roundSummaryMs?: number;
  enableDebug?: boolean;
  botDelayMs?: number;
  leaderboard?: LeaderboardStore;
  /** How long a finished trick stays on the table; 0 disables the hold. */
  trickHoldMs?: number;
}

export type RoomResult = ActionResult | { ok: false; error: { code: ErrorCode; message: string } };

const fail = (
  code: ErrorCode,
  message: string,
): { ok: false; error: { code: ErrorCode; message: string } } => ({
  ok: false,
  error: { code, message },
});

function randomSeed(): number {
  return (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
}

export class Room {
  readonly code: string;
  players: RoomPlayer[] = [];
  selectedSpecials: SpecialType[] = [];
  gameMode: GameMode = 'full';
  started = false;
  game: GameState | null = null;
  /** When a human was last seen connected (ms epoch) — for keep-awake grace. */
  lastHumanSeenAt = Date.now();

  /** Invoked after any state change (incl. the timer-driven auto-advance). */
  onChange: () => void = () => {};

  /** Broadcast bookkeeping so round:result / game:over / pause fire once per transition. */
  flags = {
    lastResultRound: -1,
    gameOverEmitted: false,
    paused: false,
    leaderboardRecorded: false,
  };

  private readonly roundSummaryMs: number;
  private readonly enableDebug: boolean;
  private readonly botDelayMs: number;
  private readonly leaderboard?: LeaderboardStore;
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly trickHoldMs: number;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSeenTrickSeq = 0;
  /** True while a just-finished trick is shown on the table (next lead waits). */
  holdingTrick = false;

  constructor(code: string, opts: RoomOptions = {}) {
    this.code = code;
    this.roundSummaryMs = opts.roundSummaryMs ?? ROUND_SUMMARY_MS;
    this.enableDebug = opts.enableDebug ?? false;
    this.botDelayMs = opts.botDelayMs ?? 250;
    this.leaderboard = opts.leaderboard;
    this.trickHoldMs = opts.trickHoldMs ?? TRICK_HOLD_MS;
  }

  // ---- lobby ----

  private nextSeat(): number {
    const used = new Set(this.players.map((p) => p.seat));
    let seat = 0;
    while (used.has(seat)) seat++;
    return seat;
  }

  addPlayer(name: string, opts: { socketId?: string | null; isBot?: boolean } = {}): RoomPlayer {
    const player: RoomPlayer = {
      seat: this.nextSeat(),
      name,
      token: null,
      socketId: opts.socketId ?? null,
      isHost: false, // see migrateHost
      isOwner: false,
      isBot: opts.isBot ?? false,
      connected: true,
    };
    this.players.push(player);
    this.players.sort((a, b) => a.seat - b.seat);
    this.migrateHost(); // the only one here stands in for a host who is away
    return player;
  }

  playerBySeat(seat: number): RoomPlayer | undefined {
    return this.players.find((p) => p.seat === seat);
  }

  playerByToken(token: string): RoomPlayer | undefined {
    return this.players.find((p) => p.token === token);
  }

  /** Is this name in use here? Upper/lower case makes no difference. */
  hasName(name: string): boolean {
    const plain = (n: string) => n.normalize('NFKC').toLowerCase();
    return this.players.some((p) => plain(p.name) === plain(name));
  }

  hostSeat(): number | null {
    return this.players.find((p) => p.isHost)?.seat ?? null;
  }

  isEmpty(): boolean {
    return this.players.every((p) => !p.connected && !p.isBot);
  }

  /** Nobody is here and nobody can come back: every human left or was removed. */
  isDeserted(): boolean {
    return this.players.every((p) => p.isBot || (!p.connected && p.token === null));
  }

  /** Lobby, game being played, or a finished game showing the final scores. */
  stage(): 'lobby' | 'playing' | 'finished' {
    if (!this.started || !this.game) return 'lobby';
    return this.game.phase === 'gameOver' ? 'finished' : 'playing';
  }

  /**
   * Does this room still need the server awake? Yes while any human is
   * connected, or — for an unfinished game — within `graceMs` of the last human
   * dropping (everyone's phone locked / mobile data blip), so the game survives
   * to be rejoined. Bot-only activity never counts.
   */
  needsServer(now: number, graceMs: number): boolean {
    if (this.players.some((p) => p.connected && !p.isBot)) return true;
    return this.stage() === 'playing' && now - this.lastHumanSeenAt < graceMs;
  }

  configureSpecials(seat: number, specials: SpecialType[]): RoomResult {
    if (this.started) return fail(ErrorCodes.gameInProgress, 'game already started');
    if (this.playerBySeat(seat)?.isHost !== true) return fail(ErrorCodes.notHost, 'host only');
    try {
      this.selectedSpecials = validateSpecials(specials);
    } catch (e) {
      return fail(ErrorCodes.invalidConfig, (e as Error).message);
    }
    return { ok: true, state: this.game ?? ({} as GameState) };
  }

  configureMode(seat: number, mode: GameMode): RoomResult {
    if (this.started) return fail(ErrorCodes.gameInProgress, 'game already started');
    if (this.playerBySeat(seat)?.isHost !== true) return fail(ErrorCodes.notHost, 'host only');
    if (mode !== 'full' && mode !== 'half') return fail(ErrorCodes.invalidConfig, 'bad game mode');
    this.gameMode = mode;
    return { ok: true, state: this.game ?? ({} as GameState) };
  }

  addBot(name = `Bot ${this.players.length}`): RoomResult {
    if (!this.enableDebug) return fail(ErrorCodes.debugDisabled, 'debug only');
    if (this.started) return fail(ErrorCodes.gameInProgress, 'game already started');
    if (this.players.length >= MAX_PLAYERS) return fail(ErrorCodes.roomFull, 'room full');
    this.addPlayer(name, { isBot: true });
    return { ok: true, state: {} as GameState };
  }

  removeBot(seat: number): RoomResult {
    if (!this.enableDebug) return fail(ErrorCodes.debugDisabled, 'debug only');
    if (this.started) return fail(ErrorCodes.gameInProgress, 'game already started');
    const p = this.playerBySeat(seat);
    if (!p || !p.isBot) return fail(ErrorCodes.badRequest, 'not a bot seat');
    this.players = this.players.filter((x) => x.seat !== seat);
    return { ok: true, state: {} as GameState };
  }

  // ---- start + actions ----

  start(seat: number): RoomResult {
    if (this.started) return fail(ErrorCodes.gameInProgress, 'already started');
    if (this.playerBySeat(seat)?.isHost !== true) return fail(ErrorCodes.notHost, 'host only');
    const min = this.enableDebug ? MIN_PLAYERS_DEBUG : MIN_PLAYERS;
    if (this.players.length < min || this.players.length > MAX_PLAYERS) {
      return fail(ErrorCodes.invalidConfig, `need ${min}-${MAX_PLAYERS} players`);
    }
    this.game = createGame({
      roomCode: this.code,
      players: this.players.map((p) => ({
        seat: p.seat,
        name: p.name,
        isBot: p.isBot,
        isHost: p.isHost,
      })),
      selectedSpecials: this.selectedSpecials,
      gameMode: this.gameMode,
      seed: randomSeed(),
    });
    this.started = true;
    this.flags = {
      lastResultRound: -1,
      gameOverEmitted: false,
      paused: false,
      leaderboardRecorded: false,
    };
    this.afterMutation();
    return { ok: true, state: this.game };
  }

  bid(seat: number, value: number): RoomResult {
    if (this.holdingTrick) return fail(ErrorCodes.notYourTurn, 'wait for the trick to clear');
    return this.commit(() => applyBid(this.requireGame(), seat, value));
  }

  play(seat: number, cardId: string, decision: PlayDecision): RoomResult {
    if (this.holdingTrick) return fail(ErrorCodes.notYourTurn, 'wait for the trick to clear');
    return this.commit(() => applyPlay(this.requireGame(), seat, cardId, decision));
  }

  resolve(seat: number, payload: ResolvePayload): RoomResult {
    return this.commit(() => applyResolve(this.requireGame(), seat, payload));
  }

  /** Back to the lobby with everyone who is still in the game. Players who left or
   *  were removed give up their seat (they can join again with the room code). */
  playAgain(seat: number): RoomResult {
    if (this.playerBySeat(seat)?.isHost !== true) return fail(ErrorCodes.notHost, 'host only');
    this.players = this.players.filter((p) => this.isActiveSeat(p.seat));
    this.clearTimer();
    this.endHold();
    this.lastSeenTrickSeq = 0;
    this.started = false;
    this.game = null;
    this.flags = {
      lastResultRound: -1,
      gameOverEmitted: false,
      paused: false,
      leaderboardRecorded: false,
    };
    return { ok: true, state: {} as GameState };
  }

  private requireGame(): GameState {
    if (!this.game) throw new Error('no active game');
    return this.game;
  }

  private commit(action: () => ActionResult): RoomResult {
    if (!this.started || !this.game) return fail(ErrorCodes.illegalMove, 'game not started');
    const result = action();
    if (result.ok) {
      this.game = result.state;
      this.afterMutation();
    }
    return result;
  }

  private afterMutation(): void {
    const finished = this.game?.round?.lastTrick;
    if (finished && finished.seq !== this.lastSeenTrickSeq) {
      this.lastSeenTrickSeq = finished.seq;
      this.startHold();
    }
    if (this.game?.phase === 'roundEnd') this.scheduleAdvance();
    if (this.game?.phase === 'gameOver' && !this.flags.leaderboardRecorded) {
      this.flags.leaderboardRecorded = true;
      this.recordLeaderboard();
    }
    this.recomputePause();
    this.driveBots();
  }

  /** Real (non-debug, non-bot, 3+ player) games update the persistent leaderboard. */
  private countsForLeaderboard(): boolean {
    if (!this.game) return false;
    if (this.players.some((p) => p.isBot)) return false;
    return this.game.initialPlayerCount >= MIN_PLAYERS;
  }

  private recordLeaderboard(): void {
    if (!this.leaderboard || !this.game || !this.countsForLeaderboard()) return;
    const contenders = (this.game.standings ?? []).filter((s) => s.inPlay);
    if (contenders.length === 0) return;
    const max = Math.max(...contenders.map((s) => s.totalScore));
    const winners = contenders.filter((s) => s.totalScore === max).map((s) => s.name);
    this.leaderboard.recordWin(winners, this.game.gameMode === 'half' ? 0.5 : 1);
  }

  // ---- bots (debug only) ----

  /** The seat of a bot that must act now (its turn or a decision it owes), else null. */
  private nextBotActor(): number | null {
    const g = this.game;
    if (!g) return null;
    if (
      g.currentTurnSeat != null &&
      (g.phase === 'bidding' || g.phase === 'trick') &&
      this.playerBySeat(g.currentTurnSeat)?.isBot
    ) {
      return g.currentTurnSeat;
    }
    for (const seat of awaitingDecisionSeats(g)) {
      if (this.playerBySeat(seat)?.isBot) return seat;
    }
    return null;
  }

  private driveBots(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    const g = this.game;
    if (!g || g.phase === 'gameOver' || this.holdingTrick) return;
    const seat = this.nextBotActor();
    if (seat === null) return;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.performBotMove(seat);
      this.onChange();
    }, this.botDelayMs);
  }

  private performBotMove(seat: number): void {
    if (!this.game) return;
    const move = decideBotMove(this.game, seat);
    if (!move) return;
    if (move.kind === 'bid') this.bid(seat, move.bid);
    else if (move.kind === 'play') this.play(seat, move.cardId, move.decision);
    else this.resolve(seat, move.payload);
  }

  // ---- disconnect / reconnect / departures (Phase 5) ----

  /** Is the seat still an active participant (in the lobby everyone is active)? */
  private isActiveSeat(seat: number): boolean {
    if (!this.started || !this.game) return true;
    return enginePlayerAt(this.game, seat)?.inPlay ?? false;
  }

  /** Mark a seat disconnected (seat retained). Returns whether the game now pauses. */
  markDisconnected(seat: number): void {
    const p = this.playerBySeat(seat);
    if (!p) return;
    p.connected = false;
    p.socketId = null;
    if (!p.isBot) this.lastHumanSeenAt = Date.now();
    this.migrateHost();
    this.recomputePause();
  }

  markReconnected(seat: number, socketId: string): void {
    const p = this.playerBySeat(seat);
    if (!p) return;
    p.connected = true;
    p.socketId = socketId;
    this.migrateHost(); // the owner gets the role back; a room without a host gets one
    this.recomputePause();
  }

  /** Voluntary leave / host removal. Lobby frees the seat; mid-game departs (§7.6). */
  leave(seat: number): RoomResult {
    const leaving = this.playerBySeat(seat);
    if (leaving?.connected && !leaving.isBot) this.lastHumanSeenAt = Date.now();
    if (!this.started || !this.game) {
      this.players = this.players.filter((p) => p.seat !== seat);
      this.migrateHost();
      return { ok: true, state: {} as GameState };
    }
    this.clearTimer();
    const result = removePlayer(this.game, seat);
    if (!result.ok) return result;
    this.game = result.state;
    const rp = this.playerBySeat(seat);
    if (rp) {
      rp.connected = false;
      rp.token = null; // invalidate; a rejoin must fail
      rp.socketId = null;
    }
    this.migrateHost();
    this.afterMutation();
    return { ok: true, state: this.game };
  }

  removeByHost(hostSeat: number, targetSeat: number): RoomResult {
    if (this.playerBySeat(hostSeat)?.isHost !== true) return fail(ErrorCodes.notHost, 'host only');
    if (!this.playerBySeat(targetSeat)) return fail(ErrorCodes.badRequest, 'unknown seat');
    return this.leave(targetSeat);
  }

  /**
   * Settle who is host. The owner is, whenever they are here; while they are away
   * someone who is here stands in. With everyone away (phones locked, the link
   * being shared) the role waits for the owner instead of vanishing. If the owner
   * leaves for good, the next host becomes the owner.
   */
  private migrateHost(): void {
    const active = this.players.filter((p) => this.isActiveSeat(p.seat));
    const humans = active.filter((p) => !p.isBot);
    const pool = humans.length > 0 ? humans : active; // bots only: debug games
    const owner = pool.find((p) => p.isOwner);
    const current = pool.find((p) => p.isHost);
    const here = [owner, current, ...pool].find((p) => p?.connected);
    const host = here ?? owner ?? current ?? pool[0];
    for (const p of this.players) {
      p.isHost = p === host;
      p.isOwner = p === (owner ?? host);
    }
  }

  /** Pause only while the game is waiting on a DISCONNECTED seat (its turn or a decision it owes). */
  recomputePause(): void {
    const g = this.game;
    if (!g) return;
    const awaited = new Set<number>();
    if (g.currentTurnSeat != null) awaited.add(g.currentTurnSeat);
    for (const s of awaitingDecisionSeats(g)) awaited.add(s);
    let paused = false;
    let name: string | null = null;
    for (const seat of awaited) {
      const rp = this.playerBySeat(seat);
      if (rp && !rp.connected && !rp.isBot) {
        paused = true;
        name = rp.name;
        break;
      }
    }
    g.paused = paused;
    g.pausedForName = name;
  }

  // ---- finished-trick hold (server-scheduled; the engine has no timers) ----

  private startHold(): void {
    if (this.trickHoldMs <= 0) return;
    this.endHold();
    this.holdingTrick = true;
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      this.holdingTrick = false;
      this.driveBots();
      this.onChange();
    }, this.trickHoldMs);
  }

  private endHold(): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.holdingTrick = false;
  }

  private scheduleAdvance(): void {
    this.clearTimer();
    // The round's last trick is shown first, then the summary for its full time.
    const delay = this.roundSummaryMs + (this.holdingTrick ? this.trickHoldMs : 0);
    this.advanceTimer = setTimeout(() => {
      this.advanceTimer = null;
      if (!this.game) return;
      const result = advanceRound(this.game);
      if (result.ok) this.game = result.state;
      this.afterMutation();
      this.onChange();
    }, delay);
  }

  private clearTimer(): void {
    if (this.advanceTimer) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
  }

  dispose(): void {
    this.clearTimer();
    this.endHold();
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }
}
