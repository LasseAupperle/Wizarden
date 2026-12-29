# Changelog

All packages (`wizarden`, `@wizarden/shared`, `@wizarden/server`, `@wizarden/client`)
share one version, bumped on every delivered build.

## 0.4.2 — 2026-12-29

The four smaller problems from the same review, each with a test.

- **Names are unique in a room.** Joining with a name someone there already has
  (capitals make no difference) asks you to choose another one.
- **Guessing room codes is limited:** after 10 wrong codes from one address, one more
  try every 6 seconds. Right codes never count, so a group on one Wi-Fi can all join.
- **Cloud:** the trick you just won counts before you are asked to change your bid,
  and the question shows your tricks and your bid. The same goes for the Juggler
  and the Witch.
- **Empty rooms are cleaned up:** a finished game 30 minutes after the last player
  is gone, a game that was never finished after 12 hours, and any room at once when
  everybody left on purpose. Lobbies still stay for 10 minutes. This does not
  change when the server may sleep.

## 0.4.1 — 2026-12-29

Bug fixes from the quality review of 0.4.0, each with a test.

- **The host stays the host.** Losing the connection (locking the phone, or
  switching apps to share the link) no longer costs you the role: someone else
  stands in while you are away and you get it back on return. A room can no longer
  end up without a host. Leaving on purpose does pass the role on.
- **Vampire copies every effect** of the flipped card, as in the rulebook: the
  Bomb's explosion, the Juggler's pass, the Cloud's bid change, the Witch's swap,
  and the choice of a colour or of Wizard / Jester.
- **Witch:** the finished trick shows the cards as they were played, so the winning
  card is really the winner. A line below says what the Witch took and gave.
- **Play again** leaves out players who left the game. They can join again with
  the room code.
- **One seat per phone.** Tapping "Create room" or "Join" twice no longer makes a
  second room or seat (which also kept the server awake for nothing).
- **Create room while the server wakes up:** an old saved game can no longer throw
  you out of the new room.
- A removed player's phone can no longer act for whoever takes that seat next.
- **Playable cards come from the server,** so the hand is right after a special card
  is led (Dragon, Juggler, Cloud, Shapeshifter, Vampire).
- The table shows the announced colour, or Wizard / Jester, on the played card.

## 0.4.0 — 2026-12-26

New look for the whole game: an old-world wizard style in two themes. The rules
and the server are unchanged.

- **Two themes, each dark and light:** _Bookplate_ (engraved cards in an open
  spellbook) and _Rune stone_ (carved cards in a stone circle). Every player picks
  their own in Settings, next to brightness; the choice stays on their device.
- **New card art:** drawn portraits for the Wizard, the Jester and all nine
  special cards, in both themes. Suits keep red, blue, green and yellow, each with
  a sign: planets in Bookplate, runes in Rune stone.
- **Every screen redrawn** for phone and PC: start, lobby, table, choices, round
  summary, scoreboard, game over, menus and rules. On PC the start, lobby and game
  over screens now use the full width.
- **Witch:** tap the card on the table to take it, then tap one of your own to
  give back. You can change your mind before giving.
- **Small phones:** the trick shrinks to stay clear of the choice panel, player
  boxes and panels get shorter, and nothing overlaps with six players.
- Long scoreboards open at the newest round, with the names repeated above the totals.
- Players with the same score now share a place in the rankings.
- Design notes and pictures are in `docs/design/`.

## 0.3.0 — 2026-11-08

Interface overhaul from the phone/PC interface review.

- **Finished tricks stay on the table.** When the last card lands, the server
  holds the trick for 2s (`TRICK_HOLD_MS`) with the winning card highlighted and
  "Bob wins the trick" (or "No one wins" for the Bomb); the next lead waits, and
  the round summary follows the last trick. Engine records `lastTrick`; the room
  schedules the hold (engine stays pure).
- **Decisions no longer hide your hand.** Choose trump, Werewolf, Cloud, Juggler,
  Witch, Shapeshifter and Juggler/Cloud colour choices are an inline panel above
  your hand (no blurring overlay, no dead close button). Juggler pass and Witch
  give use the hand itself.
- **Phone table:** fits one screen (no scrolling while playing); the hand fans
  into at most 2 rows, with a corner index (value + suit) that stays readable;
  on touch the first tap lifts a card and the second plays it; big rounds use a
  − n + bid stepper; "Bids: 7 of 20"; trick cards shrink for 5–6 players.
- **PC table (≥1024px):** players sit around an oval in play order with the card
  each played in front of them, trump in the middle, larger cards, your hand in
  one row, an always-visible scoreboard panel, and keyboard play (← → Enter;
  type a number + Enter to bid). Special cards show their rule on hover.
- **Round summary** shows bid, won, points and new total, ranked. The scoreboard
  shows won/bid per round.
- **Fully translated game** (en/nl/de): round labels, stats, prompts, suit and
  card names, round summary and error messages.
- **Look:** labelled stats (bid · won · pts), one trump indicator (on the table),
  first-to-bid marker, unplayable cards dim without losing their numbers,
  light-theme special cards fixed, brighter Witch emblem, line icons instead of
  emoji, no focus outline around the app, "Join" no longer wraps, tap the room
  code in the lobby to copy it.

## 0.2.0 — 2026-11-08

- **PWA:** PNG icons (192/512, maskable 512, 180 apple-touch, 32 favicon) and a
  1200×630 Open Graph image, generated from `icon.svg` via `gen:icons`; manifest
  and `index.html` updated (`summary_large_image` link previews).
- **Ops:** the server keeps itself awake only while a game is in use (self-ping of
  its public URL every 10 min while any player is connected, or for 30 min after
  everyone drops from an unfinished game); otherwise Render may sleep it as usual.
- **Reconnection (mobile):**
  - An empty lobby (everyone disconnected, e.g. host switched to WhatsApp to share
    the link) is kept for 10 min instead of being deleted instantly; a lobby
    everyone *left* still closes at once.
  - Fixed: any lobby emptying used to sweep *every* empty room, which could delete
    a running game whose players were all briefly offline. Reaping is now per room.
  - Dead connections are detected in ≤ ~18s (was ≤ 45s); returning to the app
    with a stale connection, or switching Wi-Fi ↔ mobile data, reconnects at once.
  - Taps made while offline are no longer queued and replayed before the seat is
    restored (which caused "Something went wrong" toasts); a "you're offline" toast
    shows instead.
  - A failed rejoin now says why: server restarted (game lost), room closed, or
    removed from the game.
- **CI:** Playwright E2E smoke test now runs in CI (and actually passes — its
  lobby selectors were fixed); optional `PW_CHROMIUM_PATH` for pre-installed browsers.
- **Server:** `/health` reports the real package version instead of a hardcoded string.
- **Docs:** `ASSETS.md` corrected (self-hosted fonts, icon set, unverified sound
  licence); README + spec §24 updated.

## 0.1.0 — 2026-06-25

- v1 feature-complete: Phases 0–9 of the build spec (engine, all 9 special cards,
  server rooms/reconnect/host migration/departures, debug bots, mobile client,
  full/half modes, Redis-backed leaderboard, i18n en/nl/de, light/dark themes,
  hardening, CI, Render/Netlify deploy).
