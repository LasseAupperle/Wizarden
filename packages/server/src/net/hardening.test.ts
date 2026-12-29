import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import type { ClientGameState } from '@wizarden/shared';
import { createWizardenServer, type WizardenServer } from '../index.js';
import { clientAddress, WrongCodeLimiter } from './rateLimit.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Phase 4/5 hardening — validation, rate limit, names, multi-tab (§15–17)', () => {
  let server: WizardenServer;
  let url: string;
  const clients: Socket[] = [];

  beforeEach(async () => {
    server = createWizardenServer({ roundSummaryMs: 10, trickHoldMs: 0 });
    url = `http://localhost:${await server.listen(0)}`;
  });
  afterEach(async () => {
    for (const c of clients) c.close();
    clients.length = 0;
    await server.close();
  });

  function connect(): Promise<Socket> {
    const s = ioClient(url, { transports: ['websocket'], forceNew: true });
    clients.push(s);
    return new Promise((res) => s.on('connect', () => res(s)));
  }
  const nextError = (s: Socket): Promise<{ code: string }> =>
    new Promise((res) => s.once('error', (e) => res(e)));

  it('rejects a malformed payload with MALFORMED_PAYLOAD', async () => {
    const s = await connect();
    const err = nextError(s);
    s.emit('room:create', 'not-an-object');
    expect((await err).code).toBe('MALFORMED_PAYLOAD');
  });

  it('rejects a blank name with NAME_INVALID', async () => {
    const s = await connect();
    const err = nextError(s);
    s.emit('room:create', { name: '   ' });
    expect((await err).code).toBe('NAME_INVALID');
  });

  it('rate-limits rapid room creation with RATE_LIMITED', async () => {
    const s = await connect();
    const errors: string[] = [];
    s.on('error', (e: { code: string }) => errors.push(e.code));
    for (let i = 0; i < 8; i++) s.emit('room:create', { name: `N${i}` });
    await sleep(60);
    expect(errors).toContain('RATE_LIMITED');
  });

  it('rejects an out-of-range bid payload as MALFORMED_PAYLOAD', async () => {
    const s = await connect();
    let state: ClientGameState | null = null;
    s.on('room:created', (p: { state: ClientGameState }) => (state = p.state));
    s.emit('room:create', { name: 'Host' });
    await sleep(20);
    expect(state).not.toBeNull();
    const err = nextError(s);
    s.emit('game:bid', { bid: 999 }); // > max
    expect((await err).code).toBe('MALFORMED_PAYLOAD');
  });

  it('multi-tab: rejoining from a new socket evicts the old one (SESSION_REPLACED)', async () => {
    const a = await connect();
    let token = '';
    a.on('room:created', (p: { token: string }) => (token = p.token));
    a.emit('room:create', { name: 'Solo' });
    await sleep(25);
    expect(token).not.toBe('');

    const aErr = nextError(a);
    const b = await connect();
    b.emit('room:rejoin', { token });
    expect((await aErr).code).toBe('SESSION_REPLACED');
  });

  // ---- names ----

  async function room(name = 'Anna'): Promise<{ s: Socket; code: string }> {
    const s = await connect();
    const created = new Promise<{ code: string }>((res) => s.once('room:created', res));
    s.emit('room:create', { name });
    return { s, code: (await created).code };
  }

  it('refuses a name someone in the room already has (NAME_TAKEN), then lets you pick another', async () => {
    const { code } = await room('Anna');
    const s = await connect();
    for (const name of ['Anna', ' anna ', 'ANNA']) {
      const err = nextError(s);
      s.emit('room:join', { name, code });
      expect((await err).code).toBe('NAME_TAKEN');
    }
    const joined = new Promise((res) => s.once('room:joined', res));
    s.emit('room:join', { name: 'Anna B', code });
    await joined;
    expect(server.roomManager.get(code)!.players.map((p) => p.name)).toEqual(['Anna', 'Anna B']);
  });

  it('a refused name does not cost you the room you are in', async () => {
    const { code } = await room('Anna');
    const mine = await room('ANNA');
    const err = nextError(mine.s);
    mine.s.emit('room:join', { name: 'Anna', code });
    expect((await err).code).toBe('NAME_TAKEN');
    expect(server.roomManager.get(mine.code)!.players).toHaveLength(1);
  });

  // ---- guessing room codes ----

  const tryCode = async (s: Socket, code: string, name = 'Eve'): Promise<string> => {
    const answer = new Promise<string>((res) => {
      s.once('error', (e: { code: string }) => res(e.code));
      s.once('room:joined', () => res('joined'));
    });
    s.emit('room:join', { name, code });
    const result = await answer;
    s.off('error').off('room:joined');
    return result;
  };

  it('stops guessing after 10 wrong codes, also from new connections', async () => {
    const { code } = await room();
    const wrong = code === 'AAAA' ? 'BBBB' : 'AAAA';
    for (let i = 0; i < 10; i++)
      expect(await tryCode(await connect(), wrong)).toBe('ROOM_NOT_FOUND');
    const s = await connect();
    expect(await tryCode(s, wrong)).toBe('RATE_LIMITED');
    expect(await tryCode(s, code)).toBe('RATE_LIMITED'); // no telling whether a guess was right
  });

  it('right codes never count: a whole table can join from one address', async () => {
    const { code } = await room();
    const wrong = code === 'AAAA' ? 'BBBB' : 'AAAA';
    for (let i = 0; i < 9; i++) await tryCode(await connect(), wrong); // a few typos
    for (let i = 1; i <= 5; i++) {
      expect(await tryCode(await connect(), code, `P${i}`)).toBe('joined');
    }
  });
});

describe('WrongCodeLimiter', () => {
  it('counts per address and allows one more try every 6 seconds', () => {
    vi.useFakeTimers();
    try {
      const l = new WrongCodeLimiter();
      for (let i = 0; i < 10; i++) l.countWrongCode('a');
      expect(l.isBlocked('a')).toBe(true);
      expect(l.isBlocked('b')).toBe(false);
      vi.advanceTimersByTime(6_100);
      expect(l.isBlocked('a')).toBe(false);
      l.countWrongCode('a');
      expect(l.isBlocked('a')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the player's address, not the proxy's", () => {
    const at = (headers: Record<string, string>) => clientAddress({ headers, address: '10.0.0.1' });
    expect(at({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' })).toBe('1.1.1.1');
    expect(at({ 'x-forwarded-for': '2.2.2.2, 10.9.9.9' })).toBe('2.2.2.2');
    expect(at({})).toBe('10.0.0.1');
  });
});
