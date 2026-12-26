// Tunable + structural constants. Single source for the rounds table, deck
// composition, and timings (so the engine stays free of magic numbers).

import type { Suit } from './cards.js';

// Base deck: 4 suits x 1..13 = 52 number cards + 4 wizards + 4 jesters = 60.
export const BASE_DECK_SIZE = 60;
export const SUIT_MIN = 1;
export const SUIT_MAX = 13;
export const WIZARD_COUNT = 4;
export const JESTER_COUNT = 4;

// Rounds are fixed at game start by the INITIAL player count: 60 / players.
// (Every supported player count divides 60 evenly.)
export const ROUNDS_BY_PLAYER_COUNT: Readonly<Record<number, number>> = {
  3: 20,
  4: 15,
  5: 12,
  6: 10,
} as const;

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const MIN_PLAYERS_DEBUG = 2; // 2 seats allowed only behind the debug flag

export function roundsForPlayerCount(players: number): number {
  const rounds = ROUNDS_BY_PLAYER_COUNT[players];
  if (rounds === undefined) {
    throw new Error(`Unsupported player count for rounds table: ${players}`);
  }
  return rounds;
}

// Game modes (§23.3). Full = standard round count; Half = ceil(full / 2).
export type GameMode = 'full' | 'half';

export function roundsForMode(fullRounds: number, mode: GameMode): number {
  return mode === 'half' ? Math.ceil(fullRounds / 2) : fullRounds;
}

// Supported UI locales (§23.2). English is the default.
export type Locale = 'en' | 'nl' | 'de';
export const LOCALES: readonly Locale[] = ['en', 'nl', 'de'] as const;
export type ThemeMode = 'light' | 'dark';
/** Visual theme, picked by each player on their own device. */
export type ThemeLook = 'bookplate' | 'runestone';

// Juggler ranks at 7.5, Cloud at 9.75 (within their announced suit).
export const JUGGLER_RANK = 7.5;
export const CLOUD_RANK = 9.75;

// Scoring.
export const CORRECT_BID_BASE = 20;
export const CORRECT_BID_PER_TRICK = 10;
export const WRONG_BID_PENALTY_PER_OFF = 10;

// Round-end summary hold (ms) before the server auto-advances to the next round.
export const ROUND_SUMMARY_MS = 5000;

/** How long a finished trick stays on the table (winner highlighted) before the
 *  next lead may play. Server-scheduled; the engine stays pure. */
export const TRICK_HOLD_MS = 2000;

// Room codes: 4-6 uppercase alphanumerics, excluding ambiguous chars (O/0/I/1).
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 4;

// Trump-colour ordering helper (stable display order).
export const SUIT_ORDER: readonly Suit[] = ['red', 'blue', 'green', 'yellow'] as const;
