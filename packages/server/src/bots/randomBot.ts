// Debug-only random-but-legal bot. Given the full server-side GameState and a
// seat, it returns one legal action: a legal bid, a legal play (with a valid
// PlayDecision), or a valid resolution for whatever decision the seat owes.
// Never produces an illegal move. Randomness is fine here (debug only).

import { SUITS, type PlayChoice, type PlayDecision, type Suit } from '@wizarden/shared';
import type { ResolvePayload } from '../engine/game.js';
import { playerAt, type GameState } from '../engine/internalState.js';
import { playableCards } from '../engine/resolve.js';

export type BotMove =
  | { kind: 'bid'; bid: number }
  | { kind: 'play'; cardId: string; decision: PlayDecision }
  | { kind: 'resolve'; payload: ResolvePayload };

const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
const randInt = (maxInclusive: number): number => Math.floor(Math.random() * (maxInclusive + 1));
const randSuit = (): Suit => pick(SUITS);

const randAs = (): 'wizard' | 'jester' => pick(['wizard', 'jester'] as const);

function declare(choice: PlayChoice | null): PlayDecision {
  if (choice === 'wizardOrJester') return { type: 'shapeshifter', as: randAs() };
  if (choice === 'suit') return { type: 'announceSuit', suit: randSuit() };
  return { type: 'none' };
}

function resolvePayload(
  game: GameState,
  seat: number,
  kind: NonNullable<GameState['decisions'][number]>['kind'],
): ResolvePayload {
  const p = playerAt(game, seat)!;
  const decision = game.decisions[seat]!;
  switch (kind) {
    case 'chooseTrump':
      return { suit: randSuit() };
    case 'werewolfSwap':
      return { suit: Math.random() < 0.15 ? null : randSuit() };
    case 'cloudAdjust': {
      const bid = p.bid ?? 0;
      return { delta: bid === 0 ? 1 : pick([1, -1] as const) };
    }
    case 'witchSwap': {
      const trickCardIds = decision.kind === 'witchSwap' ? decision.trickCardIds : [];
      return { takeId: pick(trickCardIds), giveId: pick(p.hand).id };
    }
    case 'jugglerPass':
      return { cardId: pick(p.hand).id };
    case 'copyChoice':
      return decision.kind === 'copyChoice' && decision.choice === 'wizardOrJester'
        ? { as: randAs() }
        : { suit: randSuit() };
    default:
      return { suit: randSuit() };
  }
}

/** Decide one legal move for `seat`, or null if the seat is not the actor. */
export function decideBotMove(game: GameState, seat: number): BotMove | null {
  const p = playerAt(game, seat);
  if (!p) return null;

  const decision = game.decisions[seat];
  if (decision) return { kind: 'resolve', payload: resolvePayload(game, seat, decision.kind) };

  if (game.phase === 'bidding' && game.currentTurnSeat === seat) {
    return { kind: 'bid', bid: randInt(game.round?.cardsThisRound ?? 0) };
  }

  const playable = playableCards(game, seat);
  if (playable.length === 0) return null;
  const { cardId, choice } = pick(playable);
  return { kind: 'play', cardId, decision: declare(choice) };
}
