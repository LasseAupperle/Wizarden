# Wizarden — Claude Code Build Spec

**Spec version:** 1.2
**Repo:** https://github.com/LasseAupperle/Wizarden
**Canonical rules reference:** `wizard-30-year-edition-rules.md` (provided alongside this spec — the game engine must conform to it exactly).

This document is the build plan for **Wizarden**, a personal-use, mobile-first, real-time multiplayer implementation of *Wizard — 30-Year Edition*. It is written to be built **piece by piece in numbered phases**, each ending in a **runnable pass/fail acceptance gate** (an automated test or a documented run). Build phases in order; do not start a phase until the previous phase's gate passes.

---

## Changelog

**v1.2** — two behaviour changes requested after the v1.1 review:
- **Round advance is now automatic.** After scoring, the round-end summary shows for a fixed delay (`ROUND_SUMMARY_MS`, scheduled by the server) and the next round then starts on its own; the `game:nextRound` host action is removed. The scoreboard popup stays available throughout. The engine stays pure — only the server schedules the delay.
- **The game continues when a player leaves or is kicked**, as long as **3+ players remain**. A mid-round departure **voids the in-progress round and re-deals the same round number** to the remaining players; the original total round count is preserved; turn order and the start marker skip the departed seat. A departure that would leave **fewer than 3** players ends the game with final standings. See §7.6.

**v1.1 (review pass)** — corrected/clarified after a full review of v1.0:
- **Round count is fixed by player count (60 ÷ players = 20/15/12/10), not derived from deck size.** The full deck is reshuffled every round; the last round flips a trump card only when specials are in play.
- **The Juggler's card pass is each player's choice**, modelled as a *collective* pending decision (every seat with cards picks a card to pass). Added the `jugglerPass` decision and an `awaitingDecisionSeats` field; the pending-decision model supports multiple simultaneous owners.
- Added (now superseded by v1.2) round-advance handling; defined mid-game removal, mid-game join rejection, and reconnect-token-failure handling.
- Clarified the Werewolf-in-hand + Wizard-flipped edge case, the pause rule for collective/disconnected decisions, debug-mode env gating, room-code format, and room cleanup.

---

## 0. How to read and use this spec

- **The rulebook `.md` is the source of truth for game rules.** Where this spec restates a rule, it is a convenience; if anything here contradicts the rulebook, the rulebook wins, and you must surface the contradiction rather than guessing.
- **Over-specification is intentional.** Implement what each section asks for. If a requirement is genuinely ambiguous or you must make an assumption, stop and state the assumption explicitly in a comment and in your summary, rather than silently choosing.
- **Build order is mandatory.** Engine and core logic are built and tested *before* any UI. Tests are written *within* the same phase as the code they cover, not deferred.
- **Design for change, not for cleverness.** See §4 design principles. The special-card system in particular must be **additive**: adding or changing a card is a new small unit, never an edit that risks breaking the base game or other cards.

---

## 1. What we are building

A web app where 3–6 friends, mostly on phones, play a full game of Wizard (30-Year Edition) together in real time. One person creates a room and shares a short code/link; others join by name. The server is the sole authority on game state and fully enforces the rules. All 9 special cards are implemented, with the host choosing which subset is in play per game. The experience must survive flaky mobile connections: a dropped player keeps their seat and rejoins where they left off, and if someone leaves for good the rest can keep playing.

**Out of scope is defined explicitly in §10. Read it before building.**

---

## 2. Tech stack & deployment

| Layer | Choice |
|-------|--------|
| Monorepo | pnpm workspaces |
| Language | TypeScript (strict) everywhere |
| Shared contracts | `@wizarden/shared` package |
| Backend | Node + Express + **Socket.IO** (`@wizarden/server`) → deployed on **Render** |
| Game engine | Pure TypeScript module inside the server (`server/src/engine`), zero IO/transport imports |
| Frontend | React 19 + Vite + TypeScript + Tailwind + **Zustand** (`@wizarden/client`) → deployed on **Netlify** |
| Tests | **Vitest** on both server and client; `socket.io-client` for server integration tests |
| Real-time | Socket.IO (chosen for built-in rooms + reconnection primitives) |
| Persistence | **None.** Game state is in-memory on the server (see §10). |

**Environment variables**
- Client build: `VITE_SERVER_URL` — the Render backend URL. `VITE_ENABLE_DEBUG` — `"true"` enables debug-only UI (bots, 2-seat start).
- Server runtime: `CLIENT_ORIGIN` — the Netlify origin, used for CORS + Socket.IO `cors.origin`; `PORT` — provided by Render; `ENABLE_DEBUG` — `"true"` enables debug-only server actions (bots, 2-seat start).

The client must read the backend URL only from `VITE_SERVER_URL` (no hardcoded URLs). The server must allow exactly `CLIENT_ORIGIN` (plus `http://localhost:5173` for local dev) for CORS and Socket.IO. Debug actions/UI must be inert unless the corresponding debug env flag is set. Tunable timings (e.g. `ROUND_SUMMARY_MS`, the round-summary display duration before auto-advance) live as named constants in `shared/src/constants.ts`.

---

## 3. Repository structure

A pnpm monorepo. Create exactly this top-level layout (files listed are the *intended* set; add supporting files as needed, but keep names stable so later phases can reference them):

```
Wizarden/
├─ package.json                  # root: workspaces, scripts (dev, build, test, lint)
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ CLAUDE.md                     # lean: stack, commands, conventions, standing prefs (hub)
├─ README.md
├─ packages/
│  ├─ shared/                    # @wizarden/shared — contracts only, no runtime logic
│  │  ├─ package.json
│  │  ├─ tsconfig.json
│  │  └─ src/
│  │     ├─ index.ts
│  │     ├─ cards.ts             # Card model, suits, special types, card identity
│  │     ├─ state.ts             # GameState, RoundState, Player, Trick, phases, scores
│  │     ├─ decisions.ts         # PendingDecision union
│  │     ├─ events.ts            # Socket event names + payload contracts (C→S, S→C)
│  │     └─ constants.ts         # rounds-per-player-count table, deck composition, ROUND_SUMMARY_MS, etc.
│  ├─ server/                    # @wizarden/server
│  │  ├─ package.json
│  │  ├─ tsconfig.json
│  │  └─ src/
│  │     ├─ index.ts             # express + socket.io bootstrap, CORS, health route
│  │     ├─ engine/              # PURE — imports only @wizarden/shared
│  │     │  ├─ deck.ts           # build/shuffle/deal (reshuffle full deck each round)
│  │     │  ├─ game.ts           # Game aggregate: lifecycle state machine
│  │     │  ├─ round.ts          # round lifecycle (deal→trump→prebid→bid→tricks→score)
│  │     │  ├─ trick.ts          # trick resolution pipeline (the ordered resolver)
│  │     │  ├─ scoring.ts        # scoring rules
│  │     │  ├─ rng.ts            # seedable RNG (deterministic tests)
│  │     │  └─ cards/            # one behavior unit per special card (OCP plug-ins)
│  │     │     ├─ registry.ts    # CardBehavior registry + lookup
│  │     │     ├─ types.ts       # CardBehavior interface + engine-internal helper types
│  │     │     ├─ dragon.ts  fairy.ts  bomb.ts  werewolf.ts
│  │     │     ├─ juggler.ts cloud.ts  witch.ts vampire.ts shapeshifter.ts
│  │     ├─ rooms/
│  │     │  ├─ roomManager.ts    # create/join/find rooms, code generation, cleanup
│  │     │  ├─ room.ts           # a single room: players, sessions, wraps a Game, schedules auto-advance
│  │     │  └─ sessions.ts       # session token ↔ seat identity
│  │     ├─ net/
│  │     │  ├─ handlers.ts       # socket event handlers → engine actions
│  │     │  ├─ broadcast.ts      # per-player redacted state projection
│  │     │  └─ reconnect.ts      # disconnect/reconnect/host-migration/departure logic
│  │     └─ bots/
│  │        └─ randomBot.ts      # debug-only legal-move bot
│  └─ client/                    # @wizarden/client
│     ├─ package.json
│     ├─ tsconfig.json
│     ├─ index.html
│     ├─ vite.config.ts
│     └─ src/
│        ├─ main.tsx  App.tsx
│        ├─ net/socket.ts        # socket client wrapper, (re)connect, token persistence
│        ├─ store/gameStore.ts   # Zustand store (mirrors server state for this player)
│        ├─ screens/             # Landing, Lobby, Game, GameOver
│        ├─ components/          # Hand, Table, TrickArea, OpponentSeat, BidInput,
│        │                       # TrumpIndicator, Scoreboard (popup), DecisionPrompt,
│        │                       # SpecialCardPicker, ConnectionBanner, Card
│        ├─ sound/placeCard.ts   # place-card sound effect loader/player
│        └─ styles/
```

**Hard structural rules**
- `packages/shared` contains **types, enums, constants, and pure trivial helpers only** — no game logic, no Socket.IO, no React.
- `server/src/engine/**` imports **only** from `@wizarden/shared`. It must never import Socket.IO, Express, the rooms layer, timers, or anything stateful/IO. This is what makes the engine unit-testable in isolation and is enforced by review.
- `client/**` imports `@wizarden/shared` for types and **never** imports the engine. The client holds **no authority**; it renders server-provided state and sends intents.

---

## 4. Architecture & design principles

**Server-authoritative.** The server holds the only true `GameState`. Clients send *intents* (place bid, play card, resolve a decision). The server validates every intent against the engine, mutates state via the engine, then broadcasts updated, per-player-redacted state. Clients never compute outcomes.

**Pure engine, injected randomness, no timers.** The engine is deterministic given its inputs. Randomness (shuffle) comes through an injected seedable RNG (`rng.ts`) so tests reproduce exact deals. The engine exposes pure transition functions / an aggregate that takes the current state + an action and returns the next state (plus any events/pending decision). No wall-clock, no IO, no globals — including the automatic round advance, which the engine exposes as a pure transition while the *server* schedules its timing.

**Open/Closed for cards.** The base game (number cards, Wizard, Jester) is complete on its own. Every special card is a **`CardBehavior` plug-in** registered in `cards/registry.ts`. The trick resolver and round lifecycle call into behaviors through the `CardBehavior` interface at well-defined hook points; they do **not** contain per-card `if (card === 'dragon')` branches. Adding a card = add one file + register it. Changing one card's rule must not touch another card's file or the base engine.

**Single responsibility / composition.** `deck` builds/shuffles/deals; `round` owns the round state machine; `trick` owns trick resolution; `scoring` owns scoring; `cards/*` own per-card effects. The rooms/net/bots layers are separate from the engine and depend on it, never the reverse. Compose these; do not build a god-object.

**Program to the shared contracts.** All cross-boundary shapes (engine↔server, server↔client) are the types in `@wizarden/shared`. There is exactly one definition of a `Card`, a `GameState`, and each socket payload. If a shape needs to change, change it in `shared` and let TypeScript surface every call site.

**Pending-decision model (critical).** Several actions pause the flow to await *specific* player input. Model these uniformly as pending decisions on the state. Most are **single-owner** (one seat must act: choose trump, werewolf swap, cloud adjust, witch swap). One is **collective** (the Juggler pass: every seat with cards must each pick a card). The server therefore tracks a *set* of outstanding decisions (a map of seat → decision); a single-owner decision is a set of size one, the Juggler pass is a set sized to the number of participating seats. The engine advances until the round step completes or one/more decisions are raised, then waits. Each client is told only its **own** outstanding decision (others are hidden) plus the public list of which seats still owe a decision. This keeps mandatory/automatic timing (e.g. the Werewolf swap) impossible to skip or break, and reconnect restores it.

---

## 5. Module-linkage map (data flow)

```
            ┌─────────────────────────── @wizarden/shared ───────────────────────────┐
            │  Card model · GameState/RoundState · PendingDecision · Socket events     │
            └───────▲───────────────────────▲───────────────────────────▲────────────┘
                    │ (types only)           │ (types only)              │ (types only)
        ┌───────────┴──────────┐   ┌─────────┴──────────────┐   ┌────────┴───────────┐
        │   server/src/engine  │   │  server/src/{rooms,net}│   │  client/src         │
        │   (PURE)             │   │                        │   │                     │
        │  deck→round→trick    │   │  RoomManager           │   │  socket.ts          │
        │  scoring             │   │   └─ Room ─ wraps ─ Game (engine)              ──┼── Socket.IO ──┐
        │  cards/* (behaviors) │◄──┤  net/handlers (intent→engine action)            │               │
        │  rng                 │   │  net/broadcast (redact per player)──────────────┼──► gameStore ──┤
        └──────────────────────┘   │  net/reconnect (seat/session/host/departures)   │   (Zustand)    │
                                    │  bots/randomBot (debug) ───────────────────────┼──► screens ────┘
                                    └────────────────────────────────────────────────┘   components
```

Flow of one player action: **client component** → `socket.ts emit(intent)` → **server `net/handlers`** validates seat/turn → calls **engine action** on the room's `Game` → engine returns next state (+ optional decisions/round result) → **`net/broadcast`** projects redacted state per seat → emits to clients → **`gameStore`** updates → **components** re-render. The round auto-advance is scheduled by the room after `round:result`.

---

## 6. Shared contracts (`@wizarden/shared`)

Define these precisely. Signatures below are the contract; you may add fields if a later phase needs them, but do not remove or repurpose these without updating all call sites.

### 6.1 Cards (`cards.ts`)

```ts
export type Suit = 'red' | 'blue' | 'green' | 'yellow';

export type SpecialType =
  | 'dragon' | 'fairy' | 'bomb' | 'werewolf' | 'juggler'
  | 'cloud' | 'witch' | 'vampire' | 'shapeshifter';

export type Card =
  | { kind: 'number'; id: string; suit: Suit; value: number }   // value 1..13
  | { kind: 'wizard'; id: string }                              // 4 copies
  | { kind: 'jester'; id: string }                              // 4 copies
  | { kind: 'special'; id: string; special: SpecialType };      // 1 copy each

// Decisions attached to a play at the moment of playing:
export type PlayDecision =
  | { type: 'none' }
  | { type: 'shapeshifter'; as: 'wizard' | 'jester' }
  | { type: 'announceSuit'; suit: Suit };       // juggler & cloud announce a suit
```

- `id` is a stable unique identifier per physical card (used for transport, animation keys, and the Witch/Juggler swap/pass mechanics). Wizards/Jesters have distinct ids per copy.
- Base deck = 52 number cards (4 suits × 1–13) + 4 wizard + 4 jester = **60**. The 9 specials are single copies.

### 6.2 State (`state.ts`)

```ts
export type Phase =
  | 'lobby' | 'dealing' | 'trumpDecision' | 'preBid' | 'bidding'
  | 'trick' | 'trickResolving' | 'scoring' | 'roundEnd' | 'gameOver';

export interface PlayerPublic {
  seat: number;            // 0-based; fluid in lobby, FIXED at game start
  name: string;
  connected: boolean;      // socket connection status
  inPlay: boolean;         // false once a player has left/been removed mid-game; kept for scoreboard history
  isHost: boolean;
  isBot: boolean;
  bid: number | null;      // null until they have bid this round
  tricksWon: number;       // this round
  handCount: number;       // number of cards (public); contents are private
  totalScore: number;
}

export interface TrickPlay { seat: number; card: Card; decision: PlayDecision; }

export interface RoundResult {            // per round, per player
  seat: number; bid: number; tricksWon: number; delta: number; total: number;
}

// What a given client receives (their own hand is included; others' hands are counts):
export interface ClientGameState {
  roomCode: string;
  phase: Phase;
  players: PlayerPublic[];
  yourSeat: number;
  yourHand: Card[];                 // empty in lobby
  roundNumber: number;              // 1-based
  totalRounds: number;              // fixed at game start; unchanged if players later leave
  startMarkerSeat: number;
  currentTurnSeat: number | null;   // the single seat to act (bidder / card to play);
                                    // null during collective decisions and non-turn phases
  awaitingDecisionSeats: number[];  // seats that still owe a pending decision (single or collective)
  trumpCard: Card | null;           // the flipped card (null if none / last base round)
  trumpSuit: Suit | null;           // resolved trump colour (null = no trump)
  currentTrick: TrickPlay[];
  selectedSpecials: SpecialType[];  // which specials are in play this game
  pendingDecision: PendingDecision | null;  // THIS player's own outstanding decision, else null
  paused: boolean;                  // true while waiting on a disconnected player
  pausedForName: string | null;
  scoreboard: RoundResult[][];      // [round][player]; for the popup
  lastRoundResult: RoundResult[] | null;  // for the round-end summary
  gameOver: { standings: PlayerPublic[] } | null;
}
```

The **server** holds a richer internal `GameState` (full hands for all seats, the undealt pile, the round's trump-determining card retained for the Vampire, RNG state, the map of outstanding decisions, etc.). `ClientGameState` is the redacted projection produced by `net/broadcast`. Hands of other players are never sent.

### 6.3 Pending decisions (`decisions.ts`)

```ts
export type PendingDecision =
  | { kind: 'chooseTrump'; seat: number }                 // a Wizard/Dragon/etc. was flipped
  | { kind: 'werewolfSwap'; seat: number }                // holder must swap + choose trump pre-bid
  | { kind: 'cloudAdjust'; seat: number }                 // trick winner adjusts bid ±1
  | { kind: 'witchSwap'; seat: number; trickCardIds: string[] } // choose card to take + give
  | { kind: 'jugglerPass'; seat: number }                 // each player picks one hand card to pass
  | { kind: 'copyChoice'; seat: number; choice: PlayChoice }; // Vampire declares for a freshly flipped card (§27)
```

- `chooseTrump`, `werewolfSwap`, `cloudAdjust`, `witchSwap`, `copyChoice` are **single-owner** (exactly one is outstanding at a time, for the named seat).
- `jugglerPass` is **collective**: one is raised per participating seat simultaneously; the pass executes only once **all** participants have submitted.
- Resolution intents from the client (see events) carry the matching payload (chosen suit; chosen ±1; take-id + give-id; card-id to pass).

### 6.4 Socket events (`events.ts`)

Name the events as constants and define payloads. **Client → Server:**

| Event | Payload | Notes |
|-------|---------|-------|
| `room:create` | `{ name }` | returns room code; creator becomes host + seat 0 |
| `room:join` | `{ name, code }` | **lobby only** — rejected if the game is already in progress |
| `room:rejoin` | `{ token }` | reconnect into an existing seat; valid at any phase |
| `room:leave` | `{}` | voluntary leave; mid-game handled per §7.6 |
| `lobby:configureSpecials` | `{ specials: SpecialType[] }` | host only; Dragon/Fairy must both be present or both absent |
| `lobby:addBot` / `lobby:removeBot` | `{ seat? }` | **debug only** (`ENABLE_DEBUG`) |
| `game:start` | `{}` | host only; requires 3–6 seats (2 allowed only in debug) |
| `game:bid` | `{ bid }` | current bidder only; `0..n` |
| `game:play` | `{ cardId, decision: PlayDecision }` | current player only; must be legal |
| `game:resolve` | `{ suit }` \| `{ delta: 1 \| -1 }` \| `{ takeId, giveId }` \| `{ cardId }` | only a seat with that outstanding decision; shape matches the decision kind (`cardId` = the Juggler pass) |
| `host:removePlayer` | `{ seat }` | host only; lobby frees the seat, mid-game continues if 3+ remain else ends the game (§7.6) |
| `game:playAgain` | `{}` | host only; returns the room to lobby without players who left, scores reset |

*(Round advance is automatic — there is no client event for it; see §7.1 step 6.)*

**Server → Client:**

| Event | Payload |
|-------|---------|
| `room:created` / `room:joined` | `{ code, token, state: ClientGameState }` |
| `state:update` | `ClientGameState` (redacted for the recipient — authoritative) |
| `decision:prompt` | `PendingDecision` (only to the owning seat) |
| `round:result` | `RoundResult[]` |
| `game:over` | `{ standings: PlayerPublic[] }` |
| `peer:connected` / `peer:disconnected` / `peer:left` | `{ seat, name }` (advisory; `state:update` is authoritative) |
| `game:paused` / `game:resumed` | `{ seat?, name? }` |
| `error` | `{ code, message }` |

The token returned on create/join is the **session token**; the client persists it (localStorage) and uses `room:rejoin` to restore its seat after a reconnect or refresh. If `room:rejoin` fails (unknown/expired token or room — e.g. the server restarted and lost in-memory state, or the seat was removed), the server returns `error` with a distinct code and the client must **clear the stored token and return to the Landing screen** rather than getting stuck.

### 6.5 `CardBehavior` interface (`server/src/engine/cards/types.ts`)

This is the plug-in contract. Define it so each special card is one self-contained unit. Suggested shape (you may refine signatures, but keep the hook *points* and their ordering semantics). The helper types `EngineCtx`, `RankInfo`, and `StageResult` are **engine-internal** (defined in this file, not in `@wizarden/shared`); `ResolveStage` is the ordered post-winner stage enum **`'bomb' | 'juggler' | 'cloud' | 'witch'`** matching §7.2 steps 2–5.

```ts
export type TrumpFlipOutcome =
  | { type: 'chooseTrump' }     // owner picks the trump suit (raise chooseTrump decision)
  | { type: 'noTrump' };        // no trump this round

export type LeadConstraint =
  | { type: 'asWizard' }        // led like a Wizard: others may play anything
  | { type: 'asJester' }        // led like a Jester: free until a number/Wizard appears
  | { type: 'followAnnounced'; suit: Suit }; // juggler/cloud lead: announced suit must be followed

export type ResolveStage = 'bomb' | 'juggler' | 'cloud' | 'witch';

export interface CardBehavior {
  readonly special: SpecialType;

  // Called when this special card is the flipped trump-determining card.
  onTrumpFlip(ctx: EngineCtx): TrumpFlipOutcome;

  // Called when this special card is the FIRST card led in a trick.
  leadConstraint(play: TrickPlay): LeadConstraint;

  // What must be declared when playing it: 'suit', 'wizardOrJester' or nothing.
  playChoice?(ctx: EngineCtx): PlayChoice | null;

  // Pre-bid mandatory step (Werewolf only). Most return undefined.
  preBid?(ctx: EngineCtx): PendingDecision | void;

  // Contribution to winner determination (Dragon/Fairy/Wizard-likeness etc.).
  // The resolver composes these; behaviors must not directly mutate state here.
  rankContribution?(play: TrickPlay, ctx: EngineCtx): RankInfo;

  // Ordered post-resolution hooks. Stage is one of ResolveStage, applied in §7.2 order.
  // `play` is this card's own play; a Vampire hands its own play to the card it copies.
  onStage?(stage: ResolveStage, ctx: EngineCtx, play: TrickPlay): StageResult; // may raise pending decision(s)

  // Play-time identity resolution (Vampire copies the round's trump card).
  onPlayResolveIdentity?(ctx: EngineCtx): void;
}
```

`registry.ts` maps `SpecialType → CardBehavior`. The resolver and round code iterate the **registry**, never hardcode card names. `EngineCtx` gives behaviors read access to the current trick/round/game and a controlled way to enqueue effects/decisions — design it so behaviors cannot reach outside the engine.

---

## 7. Canonical rules the engine must implement

**Authoritative source: `wizard-30-year-edition-rules.md`.** This section restates the parts most likely to be mis-implemented. Cross-check each against the rulebook; if you find a discrepancy, flag it.

### 7.1 Round lifecycle (must be enforced in this order)

1. **Deal.** **At the start of every round, reshuffle the full deck** (the 60 base cards plus the selected specials) and deal *n* cards to each active player in round *n*; the remaining cards form a face-down pile. **The number of rounds is fixed at game start from the *initial* player count, derived from the 60-card base deck, and does NOT change when specials are added or when players later leave:** 3 players → 20 rounds, 4 → 15, 5 → 12, 6 → 10 (i.e. 60 ÷ initial players). Because every supported player count divides 60 evenly, the full final round deals exactly 60 cards: in the **base game** that empties the deck (no card left → no trump in the last round); in the **extended game** the selected specials remain in the pile, so a trump card is still flipped. **Do not compute the round count from the combined deck size** — that would wrongly add rounds when specials are included. (When the table is short-handed after a departure, the same per-round card counts are dealt to fewer players, so there is always enough deck — see §7.6.)
2. **Trump determination.** Flip the top undealt card. Its suit is trump. Special cases by flipped card — see §7.3. **Retain the flipped trump-determining card for the whole round** (the Vampire copies it).
3. **Pre-bid mandatory step (Werewolf in hand).** If a player *holds* the **Werewolf**, before bidding they **must** swap it for the flipped trump card (taking that card into hand) and choose the new trump suit, or declare "no trump." Bidding cannot open until resolved. Enforce via `PendingDecision { kind: 'werewolfSwap' }`.
   - **Edge case (verify against rulebook):** if the flipped card was a Wizard/Dragon/etc. that would normally trigger a `chooseTrump` by the start-marker holder *and* a player holds the Werewolf, the Werewolf swap supersedes — resolve trump via the Werewolf holder's choice and do **not** separately prompt the start-marker holder. Implement it this way but flag it as an interpretation to confirm.
4. **Bidding.** Starting with the active player clockwise of the start marker, each names a bid (`0..n`). Bids need **not** sum to n. Record bids; they are public.
5. **Trick play.** The first bidder leads the first trick. Follow the led suit if able; otherwise play anything (trump or off-suit). Wizard/Jester/specials may always be played (this includes the Vampire — it is never forced to follow, even though it may copy a trump card). The led suit never changes within a trick. After each trick, the winner leads the next.
6. **Scoring & automatic advance.** Apply scoring (§7.4), enter the `roundEnd` phase, and emit `round:result`. The server then **auto-advances after `ROUND_SUMMARY_MS`** (a tunable constant): the *engine* exposes a pure `advanceRound` transition, the *server* schedules the delay and invokes it. Advancing rotates the start marker one **active** seat clockwise and begins the next round — or, after the final round, transitions to `gameOver`. **No player action is required to advance**; the scoreboard popup stays available during the summary. (If a player is disconnected when the timer fires, advance anyway; the new round pauses normally if it then needs that seat.)

### 7.2 Trick resolution — the fixed ordered pipeline (`trick.ts`)

After all seats have played to the trick, resolve in **exactly this order**. Implement as one centralized, well-tested function that drives the `CardBehavior` hooks. **This ordering is derived from the rulebook + AMIGO's official FAQ (including their five-card example); treat it as the spec but keep it isolated so it can be corrected against the rulebook if a test reveals a mismatch.** When more than one stage raises a pending decision, decisions are resolved in this same step order.

1. **Determine the winner by rank.** First Wizard played wins. The **Dragon** beats Wizards. **Exception:** if both Dragon and Fairy are in the trick, the **Fairy** wins. With no Wizard/Dragon: highest trump, else highest card of the led suit. Bottom ranking: **Witch < Fairy < Jester** (all below any number card). Shapeshifter ranks as the Wizard or Jester it was declared. Juggler ranks at 7½, Cloud at 9¾, each in its announced suit.
2. **Bomb.** If any Bomb is in the trick, **no one wins** it — set it aside; it counts toward **no** player's bid. The player who *would* have won (from step 1) leads the next trick.
3. **Juggler.** If a Juggler is in the trick **and it is not the last trick of the round**, every player with cards must pass one **of their own choosing** clockwise. Raise a **collective** `PendingDecision { kind: 'jugglerPass' }` for each participating seat; once all have submitted their card-id, execute the simultaneous pass, then everyone picks up. (Last trick of the round → no pass. A Bomb in the trick does **not** cancel the pass.)
4. **Cloud.** If a Cloud is in the trick, the trick's **winner** adjusts **their own bid** by +1 or −1 (their choice) — *unless* a Bomb is also present, in which case **no change**. If the winner's bid is 0, they may only +1. Raise `PendingDecision { kind: 'cloudAdjust' }`.
5. **Witch.** If a Witch is in the trick, after the winner is settled, the Witch's player puts one of their hand cards into the trick and takes any non-Witch card from the trick into hand (may be a special). The card placed in has no effect. Raise `PendingDecision { kind: 'witchSwap' }`. (Consequence: a card can be replayed later in the round — handle ids accordingly.)

The pipeline must be **resumable**: it pauses while any decision is outstanding, the owning player(s) resolve via `game:resolve`, then resolution continues from where it paused. The next trick does not start until the entire pipeline (including a Witch swap) has completed.

### 7.3 Trump-on-flip mapping (§7.1 step 2)

When the flipped trump-determining card is:
- **Wizard, Dragon, Shapeshifter, Juggler, Cloud, Werewolf, Vampire** → the start-marker holder **chooses** the trump suit → `PendingDecision { kind: 'chooseTrump' }`.
- **Jester, Fairy, Bomb, Witch** → **no trump** this round.
- A **number card** → its suit is trump.

(The Werewolf-in-*hand* case is the pre-bid swap of §7.1.3, distinct from the Werewolf being the *flipped* card here — see the edge case in §7.1.3.)

### 7.4 Scoring (`scoring.ts`)

- **Correct bid:** `20 + 10 × bid` points. (Bid 0, won 0 → 20. Bid 3, won 3 → 50.)
- **Wrong bid:** `−10 × |tricksWon − bid|`.
- Tricks set aside by a Bomb count toward **no** bid.
- Scores are integers; display as plain numbers (no chip simulation).

### 7.5 Special-card detail (cross-check against rulebook §"The special cards")

Implement each as a `CardBehavior`. Summary of the non-obvious bits:
- **Dragon** — highest; led like a Wizard; flipped → chooseTrump.
- **Fairy** — lowest, except beats Dragon when both present; led like a Jester; flipped → noTrump.
- **Bomb** — voids the trick (no winner, counts for nobody); would-be winner leads next; led like a Jester; flipped → noTrump.
- **Werewolf** — **in hand:** mandatory pre-bid swap + choose trump (see §7.1.3 edge case); **flipped:** chooseTrump.
- **Juggler** — 7½ announced suit; after the trick, **each player chooses a card to pass clockwise** (collective `jugglerPass` decision; not on the last trick); led → announced suit must be followed; flipped → chooseTrump.
- **Cloud** — 9¾ announced suit; winner adjusts own bid ±1 (none if Bomb present; +1 only if at 0); if Cloud + Juggler in same trick, **Juggler passes first, then Cloud adjusts**; led → announced suit followed; flipped → chooseTrump.
- **Witch** — below Fairy and Jester; resolves after the winner is settled; swap one hand card for any non-Witch trick card; led like a Jester; flipped → noTrump.
- **Vampire** — at play, copies the round's flipped trump-determining card and all its effects; if that card was the Werewolf, playing the Vampire flips a fresh trump card that applies from that trick to round end; if a Wizard-equivalent is revealed, the player chooses trump; never forced to follow suit even when copying a trump; led → follow rules of the copied card; flipped → chooseTrump.
- **Shapeshifter** — declared as Wizard or Jester on play, then behaves as that; flipped → chooseTrump.

### 7.6 Player departures mid-game (leave or host-removal)

A player can leave (`room:leave`) or be removed by the host (`host:removePlayer`) at any time. Handle both identically:

- **In the lobby:** the seat is simply freed; remaining players re-seat as normal.
- **Mid-game, leaving 3+ active players → the game continues short-handed:**
  - If a **round is in progress** (any phase from `dealing` through `scoring` for the current round), that round is **voided** — discard its bids, tricks, won counts, trump card, and any pending decisions — and the **same round number is re-dealt** to the remaining active players (full reshuffle), then play resumes. **No scores are recorded for the voided round.**
  - The **original total round count is preserved** (a 4-player game stays a 15-round game even after dropping to 3). The same per-round card counts are dealt to fewer players, so there are always enough cards (the per-round deal only shrinks).
  - **Seat indices stay stable**; turn order, bidding order, and start-marker rotation **skip departed (`inPlay:false`) seats**. If the start marker or current lead sat on the departed seat, it moves to the next active seat clockwise.
  - Already-scored earlier rounds are untouched. The departed player stays in the **scoreboard history** marked `inPlay:false`, but is excluded from further play and cannot win.
  - Emit `peer:left`; the authoritative change is reflected in `state:update`.
- **Mid-game, leaving fewer than 3 active players → the game ends:** emit `game:over` with the standings so far (Wizard isn't playable below 3).

A departed player's session token is invalidated; if they reconnect they get the session-gone error and return to Landing (mid-game joins are rejected). They can rejoin only after a Play Again returns the room to the lobby.

*(Design note: voiding + re-dealing the current round is chosen over trying to finish a round with a player gone mid-trick, which would leave partial hands and uneven tricks. It is the clean, bug-resistant option.)*

---

## 8. Phased build plan

Each phase lists its **goal**, **deliverables**, and a **runnable acceptance gate**. Do not proceed past a failing gate. Write tests in the same phase as the code.

### Phase 0 — Scaffold & contracts
**Goal:** working monorepo, all shared contracts compiling, tooling green.
**Deliverables:** root workspace config + scripts (`dev`, `build`, `test`, `lint`); `@wizarden/shared` with §6.1–6.4 types and §1/§7.1 constants (incl. the fixed rounds-per-player-count table and `ROUND_SUMMARY_MS`) fully written; stub `@wizarden/server` (health route) and `@wizarden/client` (renders "Wizarden") that both import a type from `shared`; strict TS; Vitest configured in server and client.
**Gate (runnable):** `pnpm build` and `pnpm test` exit 0 from a clean install; a trivial Vitest test in `shared`/`server`/`client` passes; a test asserts `shared` types are importable from both server and client stub.

### Phase 1 — Deck (engine)
**Goal:** correct deck construction, deterministic shuffle/deal, reshuffle-per-round.
**Deliverables:** `engine/rng.ts` (seedable), `engine/deck.ts` (build 60-card base deck; add the selected specials; **enforce Dragon⇔Fairy paired**; **reshuffle the full deck at the start of each round** via injected RNG; deal n per active player + form pile + flip trump card).
**Gate:** Vitest — base deck is exactly 60 with correct composition; selecting `['dragon','fairy','bomb']` yields 63 and including only one of Dragon/Fairy throws; a fixed seed reproduces identical hands + flipped card across runs; dealing round *n* gives every player n cards and the pile holds the rest; **for each player count the full final round deals exactly 60 cards** (base → pile empty / no trump; with specials → pile holds the specials / trump flipped); dealing the same round number to fewer players still succeeds with a larger leftover pile.

### Phase 2 — Base-game engine (no specials)
**Goal:** a full game playable end-to-end in the engine with **only** number/Wizard/Jester cards.
**Deliverables:** `engine/round.ts`, `engine/trick.ts` (base path), `engine/scoring.ts`, `engine/game.ts` aggregate (lobby→rounds→gameOver, **round count from the fixed table set at game start**, start-marker rotation that **skips inactive seats**, a pure **`advanceRound` transition** — the engine has no timer; the server schedules the auto-advance). Legal-move validation (follow suit; Wizard/Jester anytime). Trick winner (first Wizard / highest trump / highest led suit; only-Jesters → first Jester wins). Bidding order from clockwise of start marker.
**Gate:** Vitest — scripted round with hand-authored cards produces the exact expected trick winners and exact scores (correct = 20+10×bid, wrong = −10×off); illegal play (not following suit when able) is rejected; a complete seeded multi-round game runs to `gameOver` via the `advanceRound` transition with the **correct number of rounds per player count** and correct final standings; Wizard-led and Jester-led lead rules verified; **final-round-no-trump (base game)** verified; start-marker rotation skips a seat marked inactive.

### Phase 3 — Special cards + interaction pipeline
**Goal:** all 9 specials implemented as `CardBehavior` plug-ins; the ordered resolver (§7.2); mandatory/auto timing (Werewolf pre-bid, Vampire identity, Cloud adjust, Juggler collective pass, Witch swap); the full pending-decision flow (single-owner + collective).
**Deliverables:** `cards/types.ts`, `cards/registry.ts`, the nine `cards/*.ts`; resolver upgraded to drive behaviors in the fixed order and to be **resumable** across `cloudAdjust`/`witchSwap`/`jugglerPass`; `round.ts` pre-bid Werewolf step (incl. the §7.1.3 edge case); trump-on-flip mapping (§7.3); retention of the round's trump-determining card; extended-game last-round-has-trump.
**Gate (must include these exact interaction tests):**
- Dragon beats a Wizard; Fairy beats Dragon when both present; Fairy otherwise lowest.
- **AMIGO five-card example:** a trick containing Fairy + Dragon + Juggler + Bomb + Witch resolves correctly — Fairy is would-be winner, Bomb voids the trick, would-be winner leads next, every player passes a chosen card left (Juggler collective decision), then the Witch swap occurs.
- **Juggler collective pass:** a `jugglerPass` decision is raised for every seat with cards; the pass executes only after all submit; no pass on the last trick of a round.
- Cloud + Bomb → no bid change; Cloud + Juggler → pass happens before the ±1; Cloud winner at bid 0 can only +1.
- Werewolf in hand → bidding is blocked until the mandatory swap + trump choice resolves; Werewolf as flipped card → chooseTrump; Wizard flipped + Werewolf in hand → Werewolf choice supersedes (§7.1.3).
- Vampire copies a flipped number card's trump; Vampire copies a flipped special's effects; Vampire when the flipped card was the Werewolf flips a fresh trump for the rest of the round.
- Each special as the flipped trump card maps to chooseTrump/noTrump per §7.3.
- A full seeded game with **all** specials enabled runs to `gameOver` without error, with a trump card in the final round.
- Resolver order is pinned by tests so any change is caught.

### Phase 4 — Server: rooms, sessions, protocol (no reconnect/bots yet)
**Goal:** play a full game over Socket.IO with multiple independent rooms and per-player redaction, including the auto-advance.
**Deliverables:** `index.ts` (Express + Socket.IO + CORS from `CLIENT_ORIGIN` + health route); `rooms/roomManager.ts` (create/find; **generate unique short room codes — 4–6 uppercase alphanumerics, excluding ambiguous chars like O/0/I/1, regenerate on collision**; reap empty rooms), `rooms/room.ts` (wraps a `Game`; **schedules the `ROUND_SUMMARY_MS` auto-advance** by invoking the engine's `advanceRound`), `rooms/sessions.ts` (token↔seat); `net/handlers.ts` (all §6.4 C→S events → engine actions, with seat/turn/legality validation server-side; `room:join` rejected once a game is in progress); `net/broadcast.ts` (redact `GameState`→`ClientGameState` per seat — never leak other hands).
**Gate:** Vitest integration with in-process `socket.io-client` — create a room, three clients join, configure specials, start, and play a full scripted game to `game:over` purely via events, with rounds **auto-advancing** after the delay, asserting each client's redacted `state:update` (own hand present, others' hidden); out-of-turn, illegal, and mid-game-join intents are rejected with `error`; two rooms run simultaneously without cross-talk.

### Phase 5 — Disconnect / reconnect / host migration / departures
**Goal:** robust to mobile drops and to players leaving for good.
**Deliverables:** `net/reconnect.ts` — on disconnect, keep the seat (`connected:false`), broadcast `peer:disconnected`; **set `paused` + emit `game:paused` if the game is waiting on that seat** (its turn, or it owes any outstanding decision incl. a collective `jugglerPass`); off-turn disconnects do not pause. On `room:rejoin` with a valid token, restore the seat, push full `state:update` (and re-emit any owned `decision:prompt`), `game:resumed`. On invalid/expired/removed token → distinct `error` so the client clears it and returns to Landing. Host auto-migration when the host disconnects (next connected active seat by order). **Departures per §7.6:** `room:leave` and `host:removePlayer` both → if 3+ active remain, void any in-progress round and re-deal the same round number to the remaining active players and continue (start marker/lead/turn skip departed seats; total rounds preserved; `inPlay:false`; token invalidated; emit `peer:left`); if fewer than 3 active remain, end the game with `game:over`. No fixed kick timeout — host decides.
**Gate:** Vitest integration — a client disconnects mid-trick **on its turn** → `paused` true → reconnects via token → state restored, owned pending decision re-prompted, game continues; disconnect **off-turn** → no pause, game proceeds, reconnect catches up; a client owing a `jugglerPass` disconnects → pause until it returns and submits; host disconnect → host migrates; **mid-game leave/removal with 4→3 active voids the current round, re-deals the same round number to the 3 remaining, and the game continues to its original total rounds**; a leave/removal that drops to 2 active ends the game with standings; the start marker moves off a departed seat; a departed player's token is rejected on rejoin.

### Phase 6 — Bots (debug only)
**Goal:** testability without humans.
**Deliverables:** `bots/randomBot.ts` — fills a seat when `ENABLE_DEBUG` is set; makes legal bids (random 0..n) and legal plays, and resolves all `PendingDecision` kinds with random valid choices (Shapeshifter mode, announced suit, ±1 adjust, witch take/give, **juggler card to pass**, trump choice). Wire `lobby:addBot`/`removeBot` behind the debug guard.
**Gate:** a test/script runs a full game with **all-bot** seats to `game:over` over the real server with all specials enabled (rounds auto-advance; the Juggler collective pass completes with bots); and a one-human + bots game completes. No bot makes an illegal move across the run.

### Phase 7 — Client: connection & lobby
**Goal:** create/join, lobby, special-card config, reconnect UX.
**Deliverables:** `net/socket.ts` (connect using `VITE_SERVER_URL`, persist token in localStorage, auto-`room:rejoin` on load/reconnect, **on rejoin-failure clear the token and route to Landing**, expose connection status); `store/gameStore.ts` (Zustand, mirrors `ClientGameState`); `screens/Landing` (name + create/join by code or link), `screens/Lobby` (live player list, host controls, `components/SpecialCardPicker` enforcing Dragon⇔Fairy paired, Start enabled at 3–6 seats — 2 only when `VITE_ENABLE_DEBUG`), `components/ConnectionBanner` (reconnecting/paused/returned-to-landing states). Shareable link that pre-fills the room code.
**Gate:** manual + component test — open two browser contexts, create in one and join in the other by link, see the lobby update live, configure specials (picker blocks unpaired Dragon/Fairy and Start below 3), start the game; refreshing a lobby tab rejoins the same seat; a stale token routes cleanly back to Landing.

### Phase 8 — Client: gameplay UI (portrait mobile)
**Goal:** play a full game on a phone-sized screen, all interactions covered.
**Deliverables:** `screens/Game` portrait layout — `components/Hand` (fanned, bottom; illegal cards visibly disabled; sensible suit/value sort), `components/TrickArea` (centre, cards slide in), `components/OpponentSeat` (top/edges: name, bid, tricks-won, connection dot, "left" state, turn highlight, "still to decide" marker from `awaitingDecisionSeats`), `components/TrumpIndicator` (always visible), `components/BidInput` (tap 0..n), `components/DecisionPrompt` (renders every `PendingDecision` kind: choose trump suit, werewolf swap+trump, cloud ±1, witch take/give, **juggler pick-a-card-to-pass**; plus play-time Shapeshifter declare and Juggler/Cloud announce-suit), `components/Scoreboard` (always-available popup/overlay button; per-round + totals; shows left players), **round-end summary that auto-advances after `ROUND_SUMMARY_MS`** (no manual control), `screens/GameOver` (standings + host **Play Again** → lobby, scores reset), `sound/placeCard.ts` (plays on each card placement; no other audio).
**Gate:** manual end-to-end on a mobile viewport — a full game (ideally human + bots) played entirely through the UI with all specials enabled: bids, legal-move gating, every decision prompt (including the collective Juggler pass), scoreboard popup, **auto-advancing** round summaries, game over, Play Again; a mid-game refresh restores the player into the live game; removing a player mid-game keeps the remaining 3+ playing.

### Phase 9 — End-to-end verification & deploy readiness
**Goal:** prove the whole thing and prepare Netlify/Render.
**Deliverables:** a documented full-playthrough script; confirm `VITE_SERVER_URL` / `VITE_ENABLE_DEBUG` / `CLIENT_ORIGIN` / `PORT` / `ENABLE_DEBUG` wiring; client production build for Netlify and server build for Render; cross-origin Socket.IO verified against env-configured URLs; health route reachable; README run/deploy notes; note the Render free-tier cold-start implication (in-memory state is lost if the service sleeps; stale tokens then route clients back to Landing) and that an in-progress game survives only while the service stays warm.
**Gate:** the documented end-to-end run passes locally with prod builds; client builds clean for Netlify and server for Render; a cross-origin connection succeeds using the env URLs (can be validated with a local prod-mode run pointing the client at the server origin).

---

## 9. Reconnect & robustness (consolidated requirements)

- **Identity:** server-issued session token, persisted client-side; `room:rejoin` restores the exact seat. Never identify a returning player by name alone.
- **Rejoin failure:** if the token/room is unknown (server restarted and lost in-memory state, or the seat was removed), return a distinct `error` code; the client clears the token and returns to Landing. Do not leave the client hanging on a dead session.
- **Seat retention on disconnect:** a disconnect never frees the seat automatically. The host alone acts on a disconnected player (`host:removePlayer`); no timeout.
- **Departures (leave / host-removal) — see §7.6:** in the **lobby**, the seat is freed. **Mid-game with 3+ active remaining**, the game continues short-handed: the in-progress round is voided and the same round number re-dealt to the remaining players; total rounds preserved; turn order and start marker skip departed seats; the departed player is marked `inPlay:false`, kept in scoreboard history, and cannot win. **Mid-game dropping below 3 active**, the game ends with standings.
- **Pause semantics:** pause **only** when the game is waiting on a disconnected seat — its turn, or it owes any outstanding decision (single-owner or a collective `jugglerPass`). Off-turn disconnects do not pause play.
- **State catch-up:** on rejoin, push the full current `ClientGameState` (and re-emit the owned `decision:prompt` if any). The client renders authoritative state; it does not replay missed deltas.
- **Host migration:** if the host disconnects, the next connected active seat stands in, and the room's owner is host again on return. With nobody connected the role waits for the owner; leaving for good passes it on (§27). Surface who the host is in the lobby/game.
- **Mid-game joins:** new players cannot join a game in progress (`room:join` rejected once past lobby); only `room:rejoin` for an existing seat works mid-game.
- **Socket.IO reconnection** handles transport-level drops; the app-level `room:rejoin` handles seat restoration on top of it. Both must work together (e.g. a phone backgrounded for a minute, then resumed).

---

## 10. Out of scope / do NOT do (v1)

- **No database / no persistence.** In-memory only; a server restart/sleep loses in-progress games. Do not add Postgres/SQLite/Redis.
- **No optional rule variants** (Plus/Minus One, Hidden Tip, Secret Prediction, Clairvoyance, Single Colour, Wizard Maximus). Standard rules only.
- **No accounts / auth / passwords.** Name + room code only.
- **No 2-human play mode in production.** Normal games are 3–6; the game ends if active players drop below 3. Two seats are allowed only behind the debug flag (for testing alongside bots).
- **No polished bot AI.** Bots are random-but-legal, debug-only.
- **No spectators, no in-game chat, no emotes.**
- **No audio other than the place-card sound.**
- **No turn timers** (the only timed behaviour is the fixed `ROUND_SUMMARY_MS` round-summary delay before auto-advance).
- **No use of AMIGO's actual card artwork or any copyrighted assets.** Build original visuals (see §11).
- **No client-side authority.** The client must not compute trick winners, legality, or scores; it only renders server state and sends intents.
- **No keep-alive/ping hack required** for v1 (may be noted as a future option, not built).

---

## 11. Conventions

- **TypeScript strict** across all packages; no `any` in cross-boundary contracts.
- **Single source of truth:** all shared shapes live in `@wizarden/shared`; do not duplicate types in client or server.
- **Engine purity:** `server/src/engine/**` imports only `@wizarden/shared` (no IO/transport/timers). Enforced in review.
- **Cards are additive:** new/changed special cards are isolated `CardBehavior` files + a registry entry; never branch on card identity in the resolver or round code.
- **Tests:** Vitest; engine logic covered by deterministic unit tests; server covered by `socket.io-client` integration tests; tests written within the phase they cover.
- **Visuals:** number cards flat/minimal (clean coloured cards — suits red/blue/green/yellow — with large readable 1–13); the special cards may be visually distinctive/decorative. All original.
- **Mobile-first portrait** layout is the primary target.
- **Debug gating:** anything debug-only (bots, 2-seat start) is gated behind `ENABLE_DEBUG` (server) / `VITE_ENABLE_DEBUG` (client) and is fully inert in production builds.
- **Versioning & delivery:** bump the project version on every change and name any delivered build artifact/zip after its internal version number (e.g. `wizarden-1.0.0.zip`), per standing convention.
- **Hub-and-spoke `CLAUDE.md`:** keep the repo-root `CLAUDE.md` lean (stack, build/run commands, conventions, standing preferences). This spec is the feature reference; do not duplicate it into `CLAUDE.md`.
- **Surface assumptions:** if you must assume anything not nailed down here, state it in code comments and in your build summary rather than deciding silently.

---

## 12. Definition of done (v1)

3–6 players on phones can create/join a room by code or link, the host can choose which special cards are in play (with Dragon and Fairy paired), and the group can play a complete, fully rules-enforced game of Wizard (30-Year Edition) — the correct fixed number of rounds for the initial player count, all 9 special cards and their interactions working per §7 — with correct scoring, an always-available scoreboard, **round summaries that advance automatically**, and a Play Again that resets to the lobby. Players who drop keep their seats and rejoin into the live game; **if a player leaves or is removed mid-game the game continues short-handed (re-dealing the current round) as long as 3+ players remain, otherwise it ends with standings**; the host role migrates if the host drops; stale sessions route cleanly back to Landing. The engine is pure and unit-tested; the server is integration-tested over real sockets; the special-card resolution order is centralized and pinned by tests. The client deploys to Netlify and the server to Render via env-configured URLs.

---

## 13. Menus & navigation

**Navigation model.** Which screen is shown is derived from connection state plus `ClientGameState.phase`: **Landing** (no room joined), **Lobby** (`phase === 'lobby'`), **Game** (in an active round), **GameOver** (`phase === 'gameOver'`). Do not build a heavyweight router; a small screen selector driven by store state is enough. Menus and overlays are client-local UI state (kept in the Zustand store or local component state), layered on top of the current screen. They never alter authoritative game state and never block incoming `state:update` events. The only menu action that sends a server intent is **Leave**.

**Components to add (named):**
- **`AppMenuButton` + `AppMenu`:** a menu button fixed in the top bar (gear or hamburger, thumb-reachable). Opening it shows a slide-in panel or bottom sheet containing: How to Play, Sound on/off, Leave game, and Close. Available on every screen (Landing, Lobby, Game, GameOver). It overlays the current screen and is dismissible by tapping outside or pressing Close.
- **`SettingsPanel`** (can live inside `AppMenu`): sound on/off, and an optional animations on/off toggle. Persist both to localStorage and read them on load. Keep it minimal per scope.
- **`HowToPlay`:** a scrollable rules reference reachable from `AppMenu` on every screen and from a "How to play" link on Landing. Content is an original summary of the game flow, scoring (20 + 10 × bid trick when correct, −10 per trick off when wrong), and a per-special-card reference for all 9 cards. This matters because the game has a lot of special-card interactions and players will want a lookup mid-game. Source the content from `wizard-30-year-edition-rules.md`. Do not reproduce AMIGO text verbatim; write it in your own words.
- **`ConfirmDialog`:** a reusable modal for destructive or irreversible actions. Used by Leave game ("Leave this game? You cannot rejoin once removed.") and by host Play Again if a game is mid-progress.
- **Landing additions:** primary actions Create room and Join room (already specified), plus secondary entries How to Play and a sound toggle.
- **Lobby:** keep the existing host controls and special-card picker; surface the `AppMenuButton` and an "Invite" affordance that copies the shareable room link.
- **GameOver additions:** host Play Again (returns the room to lobby, scores reset), and a Leave entry for everyone that returns them to Landing.

**Behaviour rules:**
- Opening any menu or overlay mid-turn forfeits nothing and pauses nothing for other players. Closing returns to the live view, which reflects the latest authoritative state.
- Leave routes through the departure flow in §7.6: in lobby it frees the seat, mid-game it continues the game for the others if 3+ remain, otherwise it ends the game. After leaving, the client clears its session token and returns to Landing.
- The scoreboard stays its own always-available popup (per §6.2 and Phase 8); it is **not** buried inside `AppMenu`.
- All overlays respect mobile safe-area insets and trap focus while open for accessibility.

**Acceptance gate** (add to **Phase 7** for menus, **Phase 8** for in-game menu polish): from any screen the user can open `AppMenu`, toggle sound (persists across reload), open How to Play and scroll the full special-card reference, and Leave with a confirm step that returns them to Landing and triggers the §7.6 flow for the others. Opening a menu during the player's own turn does not time out or forfeit anything.

---

## 14. Visual design & polish

**Intent.** A clean, modern mobile card-game feel with a light mystical accent that fits "Wizard," not a generic admin-panel look and not a cheesy fantasy one. **Dark theme as the default** (cards and suit colours pop against it, and it suits fast night-time play with friends). Everything must be legible at a glance on a phone held at arm's length.

**Build the token foundation first.** Before building screen components, create `styles/theme.css` with CSS variables and extend the Tailwind config to map to them, so every screen, card, and menu pulls from one source. Then build a small set of styled primitives used everywhere: `Button`, `IconButton`, `Card`, `Sheet` (bottom sheet), `Modal`, `Badge` (for bids and tricks-won), `Banner` (paused or reconnecting). Consistency comes from these primitives, not from per-screen styling.

**Colour palette (starting values, tune freely):**
- Background `#14121C`. Surface (panels, cards area) `#1F1B2B`. Elevated surface (cards, sheets) `#2A2540`. Border/divider `rgba(244,242,250,0.08)`.
- Primary accent (wizard violet, used for primary buttons, turn highlight, focus): `#7C5CFF`.
- Premium accent (gold, used sparingly for the wordmark and special-card emblem ring): `#D9A441`.
- Suit colours, tuned for vibrancy and mutual contrast on dark: red `#E5484D`, blue `#3B82F6`, green `#2FB87A`, yellow `#FFD23F`. Keep the gold accent deeper/more amber than suit yellow so the two never read as the same colour.
- Text primary `#F4F2FA`, text secondary `#A8A2BC`. Positive score `#2FB87A`, negative score `#E5484D`.

**Typography (two families, for performance):**
- Wordmark and major screen titles: **Cinzel** (an engraved fantasy serif) for the Wizarden logo and headings only.
- UI, body, and card numerals: **Outfit** (a friendly geometric sans with clean numerals) with a system-font fallback. Use it for everything else, including the big numbers on cards, where legibility matters most.

**Card design.** Aspect ratio ~5:7, corner radius ~12px, soft low-spread shadow on the dark background.
- **Number cards:** flat and minimal. A large central numeral in Outfit bold, the suit shown as the card's colour fill or a strong colour band, plus small corner indices (numeral + suit marker) top-left and bottom-right. Because the classic Wizard suits are colours only, pair each suit with a small distinct shape/glyph (and a letter) so the game is playable for colour-blind users. **Do not rely on colour alone.**
- **Special cards:** visibly richer than number cards. Each of the 9 gets a unique emblem, a subtle gradient/texture, a violet or gold border ring that signals "special," and the card name in small caps along the bottom. Suggested emblems using `lucide-react` where available, custom simple SVG otherwise, all at one consistent stroke weight: Wizard sparkles/star, Jester a mask, Dragon flame, Fairy small wings/sparkles, Bomb a bomb, Werewolf a moon, Juggler interlocking circles, Cloud a cloud, Witch a hat, Vampire a bat, Shapeshifter transform arrows.
- A simple, consistent **card back** for face-down piles and the trump pile.

**Layout (portrait, mobile first).** Honour safe-area insets with `env(safe-area-inset-*)`. Top bar: room code, `AppMenuButton`, scoreboard button, and the always-visible trump indicator. Below it, opponents in a row showing name, bid, tricks-won, a connection dot, and a "left" state. Centre: the current trick. Bottom: the player's hand fanned, with their own bid and tricks-won status. Action prompts (bid input, decision prompt) appear as a bottom sheet above the hand so the controls sit under the thumb. Illegal cards in hand are visibly dimmed and non-tappable.

**Motion.** Cards slide and slightly scale into the trick area, ~150–250ms ease-out. A brief sweep/highlight when a trick is won. Score changes float up as `+50` (green) or `−20` (red) for ~1s. The active player's seat and the player's turn get a subtle violet highlight, not a flashing one. Honour `prefers-reduced-motion` by disabling non-essential motion. Keep all of it snappy, never slow enough to delay play.

**Feedback and states to style explicitly.** Whose turn it is (clear highlight), the seats still owed a decision (a small marker driven by `awaitingDecisionSeats`), the paused/reconnecting banner, legal vs illegal cards, the won-trick moment, and the score deltas. Provide tactile press states on every tappable element and a visible `focus-visible` ring for accessibility. Button variants: primary filled violet, secondary outline, ghost, destructive red.

**Constraints.** Original assets only. No AMIGO artwork. Only open-licensed fonts and icons. Everything must stay smooth on a mid-range phone.

**Acceptance gate** (add to **Phase 8**). A quick visual review on a phone-sized viewport confirms: all colours, spacing, radii, and fonts come from the shared tokens; number cards are readable at arm's length; suits are distinguishable without relying on colour; special cards are clearly distinct from number cards and from each other; the slide-to-trick animation is smooth and `prefers-reduced-motion` is respected; safe areas are honoured; and every menu and overlay uses the same styled primitives as the rest of the app.

---

## 15. Error handling & user-facing error states

**Error-code contract.** Define a single `ErrorCode` enum in `@wizarden/shared` so client and server agree, and the client can map each to a friendly message (never show raw codes or stack traces to players). At minimum: `ROOM_NOT_FOUND`, `ROOM_IN_PROGRESS` (join after start), `ROOM_FULL`, `NAME_INVALID`, `NAME_TAKEN` (if names must be unique), `NOT_HOST`, `NOT_YOUR_TURN`, `ILLEGAL_MOVE`, `INVALID_DECISION` (wrong decision kind/owner/payload), `SESSION_INVALID` (rejoin with dead/removed token), `MALFORMED_PAYLOAD`, `RATE_LIMITED`, `SERVER_ERROR`. Every `error` event (§6.4) carries one of these plus a human-readable message.

**Server side.** Wrap every handler so a thrown error becomes a clean `error` event to the offending socket, never a crash. Validate the payload shape and the actor (right seat, right phase, owns the decision) before touching the engine. Engine-rejected actions return a typed result, not an exception, mapped to the matching code. An unexpected exception logs server-side and returns `SERVER_ERROR` without leaking internals; the game state must remain consistent (a failed action is a no-op, never a partial mutation).

**Client side.** A small `errorToast` system maps `ErrorCode` to a friendly line ("That room doesn't exist", "The game has already started", "It's not your turn yet"). Transient action errors (not your turn, illegal move) show a brief toast and the UI stays put. Fatal/session errors (`SESSION_INVALID`, `ROOM_NOT_FOUND` on rejoin) clear the token and route to Landing with an explanatory banner. Never leave the user on a frozen screen with no feedback.

**Loading & empty states to style explicitly.** Connecting to server, waking server (§17), waiting for players in lobby, waiting for another player's turn/decision, paused for a disconnected player, reconnecting. Each is a defined visual state, not a blank screen.

**Gate** (Phase 4 server mapping, Phase 7 client UX): every `ErrorCode` is reachable in a test; malformed payloads and out-of-turn/illegal/wrong-owner actions return the correct code and leave game state unchanged; the client shows the mapped friendly message and routes session-fatal errors back to Landing.

---

## 16. Input validation, names & abuse hardening

Because the room URL can be shared and the server is public, treat all client input as untrusted.

- **Payload validation.** Validate every inbound event's shape/types at the server boundary (a lightweight schema/guard per event). Reject malformed input with `MALFORMED_PAYLOAD`. Cap string lengths and array sizes; ignore unknown fields.
- **Display names.** Trim; collapse whitespace; strip control characters; enforce length (1–20 visible chars); reject empty-after-trim. Unique within a room, ignoring case (`NAME_TAKEN`, since v0.4.2). Provide a default like "Player" if needed. Profanity filter out of scope unless trivial.
- **Rate limiting.** Per-socket limits on room creation and action spam (token-bucket on `room:create` and on `play`/`bid`/`resolve`) returning `RATE_LIMITED`. Wrong room codes are limited per network address (10, then one per 6 s; `WrongCodeLimiter`), because a new connection is free; right codes never count. Cap concurrent rooms server-wide and players per room (6) to bound memory.
- **Authority checks.** Server is the only authority: re-verify host-only actions (`game:start`, `configureSpecials`, `removePlayer`, `playAgain`, bot add/remove), turn ownership, and decision ownership on every action regardless of what the client UI allows.
- **Room codes.** Treat the code as the only access control (fine for friends). Codes are unguessable-enough (4–6 chars, unambiguous alphabet, §4 Phase 4) and rooms are reaped when empty: a lobby whose players have **all disconnected** is kept for a **10-minute grace period** (the host often leaves the browser to share the link), a lobby everyone has **left** closes at once, and reaping only ever considers the room that changed (never other rooms). Started games keep their seats for rejoin: an unfinished game for 12 hours after the last player disconnected, a finished one for 30 minutes (`EMPTY_GRACE_MS`). A room nobody can return to closes at once. None of this affects keep-awake (§24.1).

**Gate** (Phase 4): oversized/malformed payloads, blank/over-long names, host-only actions from non-hosts, and rapid action spam are all rejected with the right codes; player and room caps hold.

---

## 17. Connection lifecycle & cold-start UX

- **Socket.IO config.** Enable client reconnection with exponential backoff (a few-second cap) and a sensible attempt ceiling; configure server `pingInterval`/`pingTimeout` so a backgrounded mobile tab is detected within a reasonable window but brief blips don't drop seats. App-level `room:rejoin` (§9) sits on top of transport reconnection. **As built (v0.2.0):** server `pingInterval` 10s / `pingTimeout` 8s (dead connection detected in ≤ ~18s). The client force-reconnects when it returns to the foreground with no server ping for >15s (a "zombie" socket after sleep/network switch) and on the browser `online` event (Wi-Fi ↔ mobile data); in-room intents are **not queued while offline** (a "you're offline" toast instead), so nothing replays before `room:rejoin`. A failed rejoin says why: `SERVER_RESTARTED` (unknown token — memory wiped by sleep/redeploy), `ROOM_CLOSED`, or `REMOVED_FROM_GAME`.
- **Render free-tier cold start.** Render's free tier spins down after inactivity; the first connection afterward can take tens of seconds. The client must show a distinct **"Waking up the server…"** state (not a generic spinner) with automatic retry and a manual retry button. Document in the README; note the warm-up implication for in-memory state (§9, §10).
- **Connection banner states.** Connecting, waking server, connected, reconnecting, paused-for-player, session-ended. Driven from the socket wrapper, rendered via `ConnectionBanner` / `Banner`.
- **Multi-tab / duplicate session.** Recommend **last-connection-wins** (newest socket owns the seat; the older sees a "this session was opened elsewhere" notice).

**Gate** (Phase 5/7): a simulated transport drop reconnects cleanly via backoff then `room:rejoin`; a slow first connection shows the waking-server state and recovers; a second tab on the same token results in the defined single-owner behaviour.

---

## 18. Client persistence (localStorage)

One small typed persistence module owns all browser storage (no scattered `localStorage` calls; SSR-safe access with try/catch). Keys:

- `wizarden.session` — `{ token, roomCode }` for auto-rejoin; cleared on session-fatal errors, Leave, and game-over return to Landing.
- `wizarden.name` — last display name, prefilled on Landing.
- `wizarden.settings` — `{ sound: boolean, animations: boolean }`, read on load, written on toggle.

No game state is persisted (server is authoritative). Storage failures degrade gracefully.

**Gate** (Phase 7): reload restores name and settings; a valid session auto-rejoins; clearing on Leave/fatal works.

---

## 19. Accessibility & responsive/device support

- **Targets & contrast.** Tap targets ≥ ~44px; sensible contrast on dark; never colour-only (suits carry a shape/glyph + letter, §14).
- **Screen-reader & keyboard.** Cards/bids/actions have accessible labels ("Red 7", "Wizard", "Bid 3", "Play Dragon"); modals/sheets trap focus and restore on close; visible `focus-visible` ring; an `aria-live` region announces turn changes, your pending decision, pause/resume, and round results.
- **Reduced motion.** Honour `prefers-reduced-motion` (§14).
- **Responsive range.** Portrait primary; minimum supported width ~320px; verify small→large phones. On landscape, show a lightweight "rotate to portrait" hint rather than a full landscape layout for v1. Tablets get the portrait layout centred with max-width.

**Gate** (Phase 8): keyboard-only and screen-reader pass of a full turn; reduced-motion verified; layout checked at 320px and a large phone; landscape shows the rotate hint.

---

## 20. Testing strategy: invariants & fuzz harness

Beyond the per-phase gates, add two engine-level safety nets (special-card interactions are the highest-risk area).

- **Engine invariants (dev assertions).** After every engine action assert, in dev/test builds: total cards across all hands + pile + current trick + completed tricks + set-aside (bombed) equals the full deck size; no duplicate card id in two places; each player's `tricksWon`/`bid` within `0..n`; recorded tricks consistent with bombs voided; exactly the expected pending decisions outstanding for the phase. A violated invariant fails loudly with the current seed.
- **Fuzz / property harness (`engine/__fuzz__`).** A runner that plays many thousands of complete games (configurable) with random player counts (3–6), all specials, and a random-but-legal policy for every action/decision (Juggler pass, Cloud adjust, Witch swap, Werewolf swap, Vampire). Asserts: no crash; every game reaches `gameOver`; all invariants hold after every step; scores match §7.4; the resolver never deadlocks on pending decisions. On failure prints the seed + action log for deterministic replay.
- **Deterministic replay.** A helper that, given a seed + action list, reconstructs a game state for debugging a fuzz failure.

**Gate** (own checkpoint after Phase 3, re-run after Phase 5): a fuzz batch of ≥ several thousand all-specials games passes with zero invariant violations and zero unresolved-decision deadlocks; a deliberately corrupted action is caught by an invariant.

---

## 21. Tooling, config & CI

- **Lint/format.** ESLint (TypeScript, strict) + Prettier at the root, applied to all packages; `pnpm lint` and `pnpm typecheck` scripts. No `any` in cross-boundary contracts.
- **Typed env config.** One config module per runtime package that reads and validates env vars at startup and fails fast with a clear message if a required one is missing/malformed (`VITE_SERVER_URL`, `VITE_ENABLE_DEBUG`; `CLIENT_ORIGIN`, `PORT`, `ENABLE_DEBUG`). Ship `.env.example` files.
- **CI.** A GitHub Actions workflow on push/PR that runs install, typecheck, lint, build, and the test suite (incl. a small fuzz batch) across the workspace, so a broken build is caught before Netlify/Render auto-deploy. Keep it green as a merge gate.
- **Scripts.** Root `dev` runs client + server together; `build`/`test`/`lint`/`typecheck` fan out across workspaces.

**Gate** (Phase 0, extended in Phase 9): CI runs green on a clean checkout; a missing required env var fails startup with a readable error; `.env.example` files exist and match the config modules.

---

## 22. PWA, metadata & assets

Make Wizarden installable (stays online-only; no offline gameplay).

- **Web app manifest** — name "Wizarden", short name, theme/background colours matching §14 (`#14121C` / `#7C5CFF`), `display: standalone`, portrait orientation, full icon set (maskable + standard, 192/512).
- **Document metadata** — title, description, `theme-color`, favicon, Open Graph tags so a shared room link shows a clean preview.
- **Service worker (minimal)** — app-shell caching only for fast loads; do NOT cache game traffic or attempt offline play. Keep it simple (or skip the SW for v1 and ship only the manifest if a SW risks staleness; flag the choice).
- **Asset licensing** — all fonts, icons, the place-card sound, and card emblems must be original or open-licensed; no AMIGO artwork. Keep an `ASSETS.md` noting each asset's source/licence.

**Gate** (Phase 9): the app passes an installability check (valid manifest + icons), launches standalone in portrait, a shared link renders an OG preview, and `ASSETS.md` accounts for every third-party asset's licence.

---

## 23. Additional features (settings, full rules, game modes, persistent leaderboard)

### 23.1 Full rules popup
In addition to the `HowToPlay` quick reference (§13), a **Rules** button (available from `AppMenu` and Landing) opens a large scrollable popup containing the **complete rulebook** — the full content of `wizard-30-year-edition-rules.md` rendered in-app (our own paraphrased text; no AMIGO artwork/verbatim). Reuse the `Modal`/`Sheet` primitive; trap focus; scrollable; dismissible.

### 23.2 Settings: theme + language
Extend `SettingsPanel` (§13) and the persisted `wizarden.settings`:
- **Theme:** light / dark toggle. **Dark is the default** (§14). Add a light palette to `styles/theme.css` via a `:root[data-theme="light"]` override (same token names, light values); the app sets `data-theme` on `<html>` from the setting. All components already pull from tokens, so no per-component changes are needed.
- **Language:** **English (default) / Dutch / German.** Add a small i18n layer (`lib/i18n.ts`) with a typed message catalogue per locale and a `t(key)` helper + a `useLocale` hook reading the setting. All user-facing strings route through `t()`. The full-rules popup and `HowToPlay` may stay English-only in v1 if translating them is out of scope (flag it), but UI chrome (buttons, menus, banners, errors) is translated.

`wizarden.settings` becomes `{ sound, animations, theme: 'light'|'dark', language: 'en'|'nl'|'de' }`. Read on load; written on change; defaults `dark` + `en`.

### 23.3 Game modes (full / half)
Add a **game mode** chosen by the host before start, threaded through the contracts:
- `GameMode = 'full' | 'half'` in `@wizarden/shared`.
- **Full game:** the standard fixed round count (60 ÷ players, §7.1).
- **Half game:** half the rounds for a quicker session — `ceil(fullRounds / 2)` (3p→10, 4p→8, 5p→6, 6p→5). The engine takes the mode at `createGame` and sets `totalRounds` accordingly; everything else (dealing, final-round trump) is unchanged.
- A **Game-mode select** UI appears in the pre-game flow (a popup/step before/inside the Lobby) where the host picks Full or Half; the choice is shown to all players and included in `lobby`-phase `ClientGameState` (add `gameMode` to the state).
- `game:start` (or a new `lobby:configureMode`) carries the mode; server validates host-only.

### 23.4 Persistent leaderboard (cross-game, server-side)
A persistent **leaderboard** of game wins, surfaced as a popup from the pre-lobby / game-mode select screen:
- **Scoring:** each winner of a **full** game gets **1 point**; each winner of a **half** game gets **0.5 points**. Ties → all tied winners score. **Debug/test games do not count** (games where `ENABLE_DEBUG` was used, any bot was present, or a 2-seat game) — only real human games.
- **Storage:** keyed by display **name** (case-insensitive, trimmed). The store keeps **all** winners ever, but the popup shows the **top 5** by points (ties broken by most recent, then name).
- **Server-authoritative + persisted.** On `game:over`, if the game counts, the server increments each winner's tally and persists it. The client fetches the leaderboard (a `leaderboard:get` → `leaderboard:data` event, or an HTTP `GET /leaderboard`) to render the popup.
- **Persistence choice (MANUAL SETUP — see §10 tension).** §10 says "no database, in-memory only" for *game* state; the leaderboard is the one piece of *cross-game* data that must outlive a process restart. Options, recommended order:
  1. **A small JSON file on a Render persistent disk** (simplest; Render free tier has **no** persistent disk, so this needs a paid disk or survives only while warm).
  2. **A free hosted KV/DB** (e.g. Upstash Redis, Supabase, or Neon Postgres free tier) read/written by the server via an env-configured URL — survives restarts on free tier. **Recommended.**
  3. **In-memory only** (leaderboard resets when the server sleeps/redeploys) — acceptable fallback for v1 if no external store is wanted; flag clearly in the UI/README.
  The server abstracts this behind a `LeaderboardStore` interface with an in-memory implementation by default and a pluggable persistent backend, so swapping in (2) later is additive. **Name-based scoring is spoofable** (no accounts) — acknowledge it's fine for friends.

**Gate** (new client work in Phase 7/8, server in Phase 4/9): the Rules popup shows the full rulebook and scrolls; theme + language toggles persist across reload and re-render the UI; the host can pick Full/Half and all players see the mode and the resulting round count; finishing a real (non-debug) game updates the leaderboard, a half-game win scores 0.5, debug/bot games are excluded, and the popup shows the top 5.

---

## 24. Future upgrades

Originally deferred; status as of v0.2.0. None block v1.

### 24.1 Stay awake while playing (Render free-tier sleep) — ✅ built (v0.2.0)
Render's free tier sleeps after ~15 min without inbound traffic, and a sleep/restart wipes every in-memory game. Requirement: the server **may sleep until someone opens the site**, but **must not sleep while a game is being played**.
- Built as `server/src/keepAwake.ts`: every 10 min, if `RoomManager.anyNeedsServer()` (any room with a connected human, or an unfinished game whose last human dropped < 30 min ago), the server requests its own **public** URL (`RENDER_EXTERNAL_URL`, overridable by `KEEP_AWAKE_URL`) `/health`, which arrives through Render's edge as inbound traffic. Otherwise it does nothing and Render spins the service down. Disabled when no URL is configured (local dev).
- **Not** a scheduled external pinger (GitHub Actions / UptimeRobot): rejected — it keeps the server up when nobody is playing.
- **Verify on Render:** the service's Events tab should show no spin-down during a game, and one ~15 min after everyone has left.
- **Still deferred:** snapshotting live `GameState` to Redis so an in-progress game survives a restart/redeploy.

### 24.2 PWA raster icons + social preview image — ✅ built (v0.2.0)
`packages/client/scripts/gen-icons.mjs` (`pnpm --filter @wizarden/client gen:icons`) rasterises the original `icon.svg` with Playwright's Chromium (no native image dependency) into: PNG `icon-192` / `icon-512` (`any`), `icon-maskable-512` (art inside the 80% safe zone), `apple-touch-icon` (180), `favicon-32`, and a 1200×630 `og-image.png`. The manifest lists the SVG + PNGs; `index.html` links the apple-touch icon and uses the PNG OG image with `twitter:card = summary_large_image`. Outputs are committed; all art original (§22 / `ASSETS.md`).
- **Still deferred:** an optional minimal app-shell **service worker** for faster repeat loads (do not cache game traffic).

## 25. Interface v0.3.0 (from the phone/PC review)

Built after the v0.2.0 interface review; supersedes the bottom-sheet decision UI and the single phone-width game layout of §13/§14.

- **Trick hold.** `finalizeTrick` records `RoundState.lastTrick { seq, plays, winnerSeat|null }`. The server `Room` detects a new `seq`, sets `holdingTrick` for `TRICK_HOLD_MS` (2s, shared constant; `trickHoldMs` option, 0 in tests), rejects plays/bids and pauses bots meanwhile, and adds the hold to the round-end delay. `ClientGameState.lastTrick` is non-null only while held. Clients render it with the winner highlighted and a caption.
- **Decisions inline.** All decisions and play-time announcements render in an inline panel above the hand (`components/game/ActionPanel.tsx`) — never an overlay — so the hand stays visible. Juggler pass / Witch give use the hand as the picker.
- **Phone game layout.** The game screen fits the viewport (`.app-frame.fit-screen`); the hand is fanned into ≤2 rows (`layoutHand`), cards carry a corner index; touch uses tap-to-lift then tap-to-play; bids use a stepper beyond 11 options and show bids-so-far vs cards.
- **PC game layout (≥1024px).** `WideTable`: seats on an ellipse in play order (you at the bottom), played cards in front of seats, trump in the centre, round summary in the centre at round end; scoreboard side panel; keyboard play. Landing/lobby/game over keep the centred column.
- **i18n.** Every game-screen string, suit/card name, decision prompt and error message is translated (en/nl/de); only the long rules texts stay English.

## 26. Look v0.4.0 (Bookplate + Rune stone)

Supersedes the visual style of §13/§14 (fonts, card faces, colours, centred PC column). Decisions, pictures and rules for new screens: [`docs/design/README.md`](./docs/design/README.md).

- **Two looks × two brightness levels.** `data-look` (`bookplate` | `runestone`) and `data-theme` (`dark` | `light`) on `:root`; the player's own choice (`ThemeLook` in shared, stored on the device). Never sent to the server.
- **Witch.** Step 1: tap a card in the trick on the table; step 2: tap a card in the hand. Same `witchSwap` intent as before.
- **PC.** Start, lobby and game over use two pages / panels instead of a centred phone column.

## 27. Fixes v0.4.1 and v0.4.2

- **Host = owner or stand-in.** `RoomPlayer.isOwner` marks who made the room. `Room.migrateHost()` runs on every join, drop, return and departure: the owner is host whenever connected, otherwise the current host, otherwise the first connected active human. Exactly one active player is host at any time. When the owner leaves or is removed, the next host becomes the owner.
- **One seat per socket.** `room:create`, `room:join` and `room:rejoin` first release the seat the socket already holds (lobby: freed; running game: reserved, as with a lost connection). A repeated create while alone in an unstarted room, or a repeated join of the same room, returns the existing seat. Actions are refused when the socket no longer holds its seat. The client queues only the last create/join made while offline, and sends it instead of the `room:rejoin` of an old session.
- **Vampire.** Delegates `identity`, `leadConstraint`, `playChoice` and the resolve stages to the behavior of the round's trump card. If a fresh flip (copying the Werewolf) needs a declaration, the trick pauses for `chooseTrump` and then `copyChoice`, resolved with `{ suit }` or `{ as }`.
- **Playable cards.** `ClientGameState.playable: { cardId, choice }[]` lists what you may play now and what to declare with it; empty when it isn't your turn. The client has no legality rules of its own.
- **Trick counted early (v0.4.2).** `tricksWon` goes up right after the Bomb stage (`VOIDING_STAGE`), so Juggler, Cloud and Witch decisions are made with the right count.
- **Finished trick.** `CompletedTrick.plays` is the trick as played, before a Witch swap; `swap: { seat, taken, given } | null` tells what changed. The phone table keeps room free for that extra line.
- **Declarations are visible.** A played card carries a small label with its announced colour (sign, plus name when there is room) or Wizard / Jester.
