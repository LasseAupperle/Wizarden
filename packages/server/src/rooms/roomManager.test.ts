import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoomManager } from './roomManager.js';
import type { Room } from './room.js';

const MIN = 60_000;
const HOUR = 60 * MIN;

describe('empty rooms are cleaned up', () => {
  let rooms: RoomManager;
  let room: Room;
  const removed: string[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    removed.length = 0;
    rooms = new RoomManager({ trickHoldMs: 0 }, { onRemove: (c) => removed.push(c) });
    room = rooms.createRoom();
    for (const seat of [0, 1, 2]) {
      room.addPlayer(`P${seat}`, { socketId: `s${seat}` }).token = `t${seat}`;
    }
  });
  afterEach(() => {
    rooms.dispose();
    vi.useRealTimers();
  });

  const drop = (...seats: number[]) => {
    for (const seat of seats) {
      room.markDisconnected(seat);
      rooms.reapIfAbandoned(room);
    }
  };
  const leave = (...seats: number[]) => {
    for (const seat of seats) {
      room.leave(seat);
      rooms.reapIfAbandoned(room);
    }
  };
  const finish = () => {
    room.start(0);
    room.game!.phase = 'gameOver';
  };

  it('a finished game goes 30 minutes after the last player is gone', () => {
    finish();
    drop(0, 1);
    vi.advanceTimersByTime(HOUR); // someone is still looking at the scores
    expect(rooms.count()).toBe(1);
    drop(2);
    vi.advanceTimersByTime(29 * MIN);
    expect(rooms.count()).toBe(1);
    vi.advanceTimersByTime(2 * MIN);
    expect(rooms.count()).toBe(0);
    expect(removed).toEqual([room.code]);
  });

  it('coming back restarts the clock', () => {
    finish();
    drop(0, 1, 2);
    vi.advanceTimersByTime(20 * MIN);
    room.markReconnected(0, 'new');
    vi.advanceTimersByTime(20 * MIN);
    expect(rooms.count()).toBe(1);
    drop(0);
    vi.advanceTimersByTime(20 * MIN);
    expect(rooms.count()).toBe(1);
    vi.advanceTimersByTime(11 * MIN);
    expect(rooms.count()).toBe(0);
  });

  it('a game being played is kept for hours, not for ever', () => {
    room.start(0);
    drop(0, 1, 2);
    vi.advanceTimersByTime(11 * HOUR);
    expect(rooms.count()).toBe(1);
    vi.advanceTimersByTime(2 * HOUR);
    expect(rooms.count()).toBe(0);
  });

  it('an old lobby timer never closes a game that has started since', () => {
    drop(0, 1, 2);
    vi.advanceTimersByTime(5 * MIN);
    for (const seat of [0, 1, 2]) room.markReconnected(seat, `new${seat}`);
    room.start(0);
    vi.advanceTimersByTime(4 * MIN);
    drop(0, 1, 2); // everyone briefly offline when the lobby's 10 minutes are up
    vi.advanceTimersByTime(5 * MIN);
    expect(rooms.count()).toBe(1);
  });

  it('closes at once when everybody left on purpose', () => {
    finish();
    leave(0, 1);
    expect(rooms.count()).toBe(1);
    leave(2);
    expect(rooms.count()).toBe(0);
  });
});
