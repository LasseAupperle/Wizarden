# Assets & licences

Every third-party asset used by Wizarden, with its source and licence. No AMIGO
artwork or copyrighted Wizard assets are used — all visuals are original.

| Asset | Used for | Source | Licence |
|-------|----------|--------|---------|
| **Grenze Gotisch** (font) | Bookplate: titles, buttons, scores | `@fontsource/grenze-gotisch` (npm), self-hosted in the bundle | SIL Open Font License 1.1 |
| **IM Fell English SC** (font) | Bookplate: section headings, names, card labels | `@fontsource/im-fell-english-sc` (npm), self-hosted in the bundle | SIL Open Font License 1.1 |
| **EB Garamond** (font) | Bookplate: reading text | `@fontsource/eb-garamond` (npm), self-hosted in the bundle | SIL Open Font License 1.1 |
| **Cinzel** (font) | Rune stone: titles, buttons, scores; the images made by `gen-icons.mjs` | `@fontsource/cinzel` (npm), self-hosted in the bundle | SIL Open Font License 1.1 |
| **Almendra SC** (font) | Rune stone: section headings, names, card labels | `@fontsource/almendra-sc` (npm), self-hosted in the bundle | SIL Open Font License 1.1 |
| **Cormorant Garamond** (font) | Rune stone: reading text | `@fontsource/cormorant-garamond` (npm), self-hosted in the bundle | SIL Open Font License 1.1 |
| **Outfit** (font) | Only for the images made by `gen-icons.mjs` (dev dependency, not in the app) | `@fontsource/outfit` (npm) | SIL Open Font License 1.1 |
| **Card portraits + frames** (`packages/client/src/assets/cards/`) | Wizard, Jester and the nine special cards, engraved and carved; number-card frames | Original artwork | Original — project-owned |
| **Scenes** (`packages/client/src/assets/scene/`) | Book corners and clasp, magic circle, stone slab, hills, winner's cup | Original artwork | Original — project-owned |
| **Suit signs** (`components/SuitSign.tsx`) | Planet signs (Bookplate) and runes (Rune stone) | Original drawings of historic, public-domain symbols | Original — project-owned |
| **lucide-react** (icons) | Menu, status and button icons | lucide.dev (npm `lucide-react`) | ISC |
| **App icon** (`public/icon.svg`) | Favicon, PWA icon, OG image | Original (wizard hat + stars) | Original — project-owned |
| **Raster icons + OG image** (`public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon-32.png`, `og-image.png`) | PWA install, iOS home screen, link previews | Generated from `icon.svg` by `packages/client/scripts/gen-icons.mjs` (uses Cinzel and Outfit) | Original — project-owned |
| **`card-place.wav`** | Place-card sound effect | Copied from the sibling **LiarsGame** project (`frontend/public/assets/sounds/card-place.wav`) | ⚠️ **Unverified.** Fine for private play among friends; confirm the original sound's licence (or replace it with a CC0 sound) before any public/commercial release |

## Notes
- Suit colours always come with a sign, so the game never relies on colour alone
  (colour-blind support, §14/§19).
- Fonts are self-hosted via `@fontsource` (imported in `src/main.tsx`) — no
  Google Fonts CDN request at runtime.
- How the two looks are put together: [`docs/design/README.md`](./docs/design/README.md).
- The web manifest ships the SVG icon plus PNG 192/512 (`any`) and a 512
  `maskable` variant (art kept inside the 80% safe zone). Regenerate all rasters
  with `pnpm --filter @wizarden/client gen:icons` after changing `icon.svg`.
