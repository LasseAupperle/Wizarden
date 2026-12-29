import { afterEach, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import type { ClientGameState } from '@wizarden/shared';
import { createWizardenServer, type WizardenServer } from '../index.js';

// Mobile reconnection: empty-lobby grace period, per-room reaping, and
// rejoin failures that say WHY (server restarted / room closed / removed).

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('rejoin robustness (mobile)', () => {
  let server: WizardenServer;
  let url: string;
  const sockets: Socket[] = [];

  async function boot(lobbyGraceMs: number): Promise<void> {
    server = createWizardenServer({ roundSummaryMs: 10, lobbyGraceMs, trickHoldMs: 0 });
    url = `http://localhost:${await server.listen(0)}`;
  }
  afterEach(async () => {
    for (const s of sockets) s.close();
    sockets.length = 0;
    await server.close();
  });

  async function connect(): Promise<Socket> {
    const s = ioClient(url, { transports: ['websocket'], forceNew: true });
    sockets.push(s);
    await new Promise<void>((res) => s.on('connect', () => res()));
    return s;
  }
  function once<T>(s: Socket, ev: string): Promise<T> {
    return new Promise((res) => s.once(ev, (p: T) => res(p)));
  }
  async function createRoom(name = 'Host') {
    const s = await connect();
    const p = once<{ code: string; token: string }>(s, 'room:created');
    s.emit('room:create', { name });
    return { s, ...(await p) };
  }
  async function rejoin(token: string) {
    const s = await connect();
    const ok = once<{ state: ClientGameState }>(s, 'room:joined').then((p) => ({
      ok: true as const,
      state: p.state,
    }));
    const err = once<{ code: string }>(s, 'error').then((e) => ({
      ok: false as const,
      code: e.code,
    }));
    s.emit('room:rejoin', { token });
    return Promise.race([ok, err]);
  }

  it('host backgrounds the tab to share the link: the lobby survives and they rejoin', async () => {
    await boot(10_000);
    const host = await createRoom();
    host.s.close(); // the only player drops (tab backgrounded)
    await sleep(50);
    expect(server.roomManager.get(host.code)).toBeDefined();

    // a friend can still join by code meanwhile
    const friend = await connect();
    const joined = once<{ code: string }>(friend, 'room:joined');
    friend.emit('room:join', { name: 'Bob', code: host.code });
    expect((await joined).code).toBe(host.code);

    const back = await rejoin(host.token);
    expect(back.ok).toBe(true);
  });

  it('an empty lobby closes after the grace period; rejoin then says ROOM_CLOSED', async () => {
    await boot(100);
    const host = await createRoom();
    host.s.close();
    await sleep(250);
    expect(server.roomManager.get(host.code)).toBeUndefined();
    expect(await rejoin(host.token)).toEqual({ ok: false, code: 'ROOM_CLOSED' });
  });

  it('a lobby closes immediately once everyone has left on purpose', async () => {
    await boot(10_000);
    const host = await createRoom();
    host.s.emit('room:leave', {});
    await sleep(50);
    expect(server.roomManager.get(host.code)).toBeUndefined();
  });

  it('an unknown token (server restarted, memory wiped) says SERVER_RESTARTED', async () => {
    await boot(10_000);
    expect(await rejoin('00000000-0000-4000-8000-000000000000')).toEqual({
      ok: false,
      code: 'SERVER_RESTARTED',
    });
  });

  it('another lobby emptying never reaps a started game whose players are all offline', async () => {
    await boot(50);
    // a started game, everyone briefly offline
    const host = await createRoom('A');
    const others = [await connect(), await connect()];
    for (const [i, o] of others.entries()) {
      const j = once(o, 'room:joined');
      o.emit('room:join', { name: `P${i}`, code: host.code });
      await j;
    }
    host.s.emit('game:start', {});
    await sleep(50);
    expect(server.roomManager.get(host.code)?.started).toBe(true);
    host.s.close();
    for (const o of others) o.close();
    await sleep(50);

    // an unrelated lobby empties and is reaped
    const other = await createRoom('Z');
    other.s.close();
    await sleep(200);
    expect(server.roomManager.get(other.code)).toBeUndefined();
    expect(server.roomManager.get(host.code)).toBeDefined();
    expect((await rejoin(host.token)).ok).toBe(true);
  });

  // ---- who is host ----

  const hostName = (code: string) =>
    server.roomManager.get(code)!.players.find((p) => p.isHost)?.name;
  async function join(code: string, name: string) {
    const s = await connect();
    const p = once<{ token: string }>(s, 'room:joined');
    s.emit('room:join', { name, code });
    return { s, ...(await p) };
  }

  it('a host who was alone while sharing the link is still host and can start', async () => {
    await boot(10_000);
    const host = await createRoom();
    host.s.close();
    await sleep(50);
    await join(host.code, 'Bob'); // first friend arrives while the host is away: stands in
    expect(hostName(host.code)).toBe('Bob');
    expect((await rejoin(host.token)).ok).toBe(true);
    expect(hostName(host.code)).toBe('Host');
    await join(host.code, 'Cara');

    sockets[2]!.emit('game:start', {}); // the host's new connection
    await sleep(50);
    expect(server.roomManager.get(host.code)!.started).toBe(true);
  });

  it('nobody else in the lobby: the host comes back as host', async () => {
    await boot(10_000);
    const host = await createRoom();
    host.s.close();
    await sleep(50);
    await rejoin(host.token);
    expect(hostName(host.code)).toBe('Host');
  });

  it('someone stands in while the host is away and hands the role back', async () => {
    await boot(10_000);
    const host = await createRoom();
    await join(host.code, 'Bob');
    host.s.close();
    await sleep(50);
    expect(hostName(host.code)).toBe('Bob');
    await rejoin(host.token);
    expect(hostName(host.code)).toBe('Host');
  });

  it('everyone offline at once: whoever returns first can host, then the owner', async () => {
    await boot(10_000);
    const host = await createRoom();
    const bob = await join(host.code, 'Bob');
    const cara = await join(host.code, 'Cara');
    host.s.emit('game:start', {});
    await sleep(50);
    for (const s of [cara.s, bob.s, host.s]) s.close();
    await sleep(50);
    await rejoin(cara.token);
    expect(hostName(host.code)).toBe('Cara');
    await rejoin(host.token);
    expect(hostName(host.code)).toBe('Host');
  });

  it('a host who leaves on purpose passes the room on for good', async () => {
    await boot(10_000);
    const host = await createRoom();
    const bob = await join(host.code, 'Bob');
    await join(host.code, 'Cara');
    host.s.emit('room:leave', {});
    await sleep(50);
    expect(hostName(host.code)).toBe('Bob');
    await join(host.code, 'Host'); // back through the code: an ordinary player now
    bob.s.close();
    await sleep(50);
    await rejoin(bob.token);
    expect(hostName(host.code)).toBe('Bob');
  });

  // ---- play again ----

  it('Play again leaves out players who left the game', async () => {
    await boot(10_000);
    const host = await createRoom();
    const quitter = await join(host.code, 'B'); // from the middle of the table
    for (const n of ['C', 'D']) await join(host.code, n);
    host.s.emit('game:start', {});
    await sleep(50);
    quitter.s.emit('room:leave', {});
    await sleep(50);
    host.s.emit('game:playAgain', {});
    await sleep(50);
    const room = server.roomManager.get(host.code)!;
    expect(room.started).toBe(false);
    expect(room.players.map((p) => p.name)).toEqual(['Host', 'C', 'D']);
    expect((await rejoin(quitter.token)).ok).toBe(false);
    await join(host.code, 'B'); // welcome back through the code
    host.s.emit('game:start', {});
    await sleep(50);
    expect(room.game!.players.map((p) => p.name)).toEqual(['Host', 'B', 'C', 'D']);
  });

  it('a removed player cannot act for the person who takes their seat', async () => {
    await boot(10_000);
    const host = await createRoom();
    const removed = await join(host.code, 'B');
    await join(host.code, 'C');
    host.s.emit('host:removePlayer', { seat: 1 });
    await sleep(50);
    await join(host.code, 'New'); // gets seat 1
    removed.s.emit('room:leave', {});
    await sleep(50);
    const names = server.roomManager.get(host.code)!.players.map((p) => p.name);
    expect(names).toEqual(['Host', 'New', 'C']);
  });

  // ---- one seat per connection ----

  it('a double tap on "Create room" makes one room', async () => {
    await boot(10_000);
    const s = await connect();
    const codes: string[] = [];
    s.on('room:created', (p: { code: string }) => codes.push(p.code));
    s.emit('room:create', { name: 'Host' });
    s.emit('room:create', { name: 'Host' });
    await sleep(50);
    expect(codes).toHaveLength(2);
    expect(new Set(codes).size).toBe(1);
    expect(server.roomManager.count()).toBe(1);
    // and once they are gone nothing keeps the server awake
    s.close();
    await sleep(50);
    expect(server.roomManager.anyNeedsServer(Date.now(), 0)).toBe(false);
  });

  it('a double tap on "Join" takes one seat', async () => {
    await boot(10_000);
    const host = await createRoom();
    const s = await connect();
    s.emit('room:join', { name: 'Bob', code: host.code });
    s.emit('room:join', { name: 'Bob', code: host.code });
    await sleep(50);
    expect(server.roomManager.get(host.code)!.players).toHaveLength(2);
  });

  it('joining another room frees the old lobby seat; an empty lobby closes', async () => {
    await boot(10_000);
    const mine = await createRoom('Bob');
    const theirs = await createRoom('Alice');
    mine.s.emit('room:join', { name: 'Bob', code: theirs.code });
    await sleep(50);
    expect(server.roomManager.get(mine.code)).toBeUndefined();
    expect(server.roomManager.get(theirs.code)!.players.map((p) => p.name)).toEqual([
      'Alice',
      'Bob',
    ]);
  });

  it('making a new room during a game keeps the old seat reserved, as when offline', async () => {
    await boot(10_000);
    const host = await createRoom();
    const bob = await join(host.code, 'Bob');
    await join(host.code, 'Cara');
    host.s.emit('game:start', {});
    await sleep(50);
    bob.s.emit('room:create', { name: 'Bob' });
    await sleep(50);
    const seat = server.roomManager.get(host.code)!.players[1]!;
    expect(seat).toMatchObject({ name: 'Bob', connected: false });
    expect((await rejoin(bob.token)).ok).toBe(true);
  });
});
