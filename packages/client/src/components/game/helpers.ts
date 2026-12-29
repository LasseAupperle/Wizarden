// Pure view helpers for the game screen. No rules here: which cards you may play
// (and what they need declared) comes from the server in `game.playable`.
import type { Card, ClientGameState, PlayerPublic, Suit } from '@wizarden/shared';

const KIND_ORDER: Record<Card['kind'], number> = { jester: 0, number: 1, special: 2, wizard: 3 };
const SUIT_ORDER: Record<Suit, number> = { red: 0, blue: 1, green: 2, yellow: 3 };

/** Stable, readable hand order: by kind, then suit, then value. */
export function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (a.kind === 'number' && b.kind === 'number') {
      return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.value - b.value;
    }
    return a.id.localeCompare(b.id);
  });
}

/** All players in play order starting with you (you, next, next…). */
export function playOrderFromYou(game: ClientGameState): PlayerPublic[] {
  const n = game.players.length;
  const idx = game.players.findIndex((p) => p.seat === game.yourSeat);
  if (idx < 0) return game.players;
  return Array.from({ length: n }, (_, i) => game.players[(idx + i) % n]!);
}

export const nameOf = (game: ClientGameState, seat: number | null | undefined): string =>
  game.players.find((p) => p.seat === seat)?.name ?? '';

/** Sum of bids placed so far this round. */
export const bidsSoFar = (game: ClientGameState): number =>
  game.players.reduce((sum, p) => sum + (p.inPlay && p.bid != null ? p.bid : 0), 0);

/** Points with their sign: +30 / −10. */
export const signed = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
