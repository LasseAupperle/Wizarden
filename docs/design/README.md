# Design

The approved look of Wizarden (v0.4.0). Old-world wizard style, two themes that every
player chooses for themselves in Settings. Each theme has a dark and a light version.

| | Bookplate | Rune stone |
|---|---|---|
| Idea | an open spellbook with brass corners | a stone circle on the hills, at night or by day |
| Cards | engraved portraits on paper | portraits carved in stone |
| Suit signs | Mars, Moon, Venus, Sun | Kenaz, Laguz, Berkano, Sowilo |
| Titles, scores | Grenze Gotisch | Cinzel |
| Headings, names | IM Fell English SC | Almendra SC |
| Reading text | EB Garamond | Cormorant Garamond |

## Decisions

- Suits stay red, blue, green and yellow, always together with their sign.
- Rich frame, calm play area: decoration sits around the table, not under the text.
- The start screen shows a fan of cards.
- The hand never moves. A choice panel slides over the lower part of the table, and
  the trick moves up next to the trump card.
- Witch: tap the card on the table to take it, then tap one of your own to give back.
- PC (from 1024px): two pages or panels; during the game the scoreboard is always visible.

## Pictures

The approved drawings (the built game follows them; details can differ):

- [Phone, during a round](./1-phone-during-a-round.webp)
- [Phone, scores](./2-phone-scores.webp)
- [Phone, menus](./3-phone-menus.webp)
- [PC](./4-pc.webp)

## Where it lives (`packages/client/src`)

- `styles/theme.css` — colours, fonts and shapes per theme, as CSS variables
- `styles/cards.css`, `styles/scene.css` — cards, book, stone circle
- `components/CardView.tsx`, `SuitSign.tsx`, `Scene.tsx` — card, suit sign, background
- `assets/cards`, `assets/scene` — the artwork (these SVG files are the originals)
- `lib/art.ts` — `useLook()` and the picture for a card or scene in the current theme

## Rules for a new screen

1. Colours only through the variables (`text-gold`, `bg-panel`, …), so all four versions work.
2. Large text gets the class `display` and its size as `[--fs:NNpx]`; Rune stone scales it itself.
3. `stone:` is for differences in Rune stone, `wide:` for the PC layout.
4. Check all four versions on 360×640, 390×844, 1024×768 and 1440×900, in German too
   (the longest texts).
