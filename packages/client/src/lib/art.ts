// The drawn artwork (original SVGs), resolved per look + light/dark. Files live
// in src/assets so Vite hashes them; components only ever ask for a name.

import type { ThemeLook, ThemeMode } from '@wizarden/shared';
import { useGameStore } from '../store/gameStore.js';

const urls = (files: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([path, url]) => [
      path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
      url as string,
    ]),
  );

const CARDS = urls(
  import.meta.glob('../assets/cards/*.svg', { eager: true, query: '?url', import: 'default' }),
);
const SCENES = urls(
  import.meta.glob('../assets/scene/*.svg', { eager: true, query: '?url', import: 'default' }),
);

/** Portrait of a Wizard / Jester / special card. */
export const portraitUrl = (kind: string, look: ThemeLook, theme: ThemeMode): string =>
  (look === 'runestone' ? CARDS[`stone-${kind}-${theme}`] : CARDS[`book-${kind}`]) ?? '';

/** Printed frame of a Bookplate number card. */
export const frameUrl = (suit: string): string => CARDS[`book-frame-${suit}`] ?? '';

/** A scene part (corner, circle, slab, hills, …). */
export const sceneUrl = (name: string, theme: ThemeMode): string =>
  SCENES[`${name}-${theme}`] ?? '';

export interface LookInfo {
  look: ThemeLook;
  theme: ThemeMode;
  stone: boolean;
}

/** The look + theme this player chose. */
export function useLook(): LookInfo {
  const look = useGameStore((s) => s.settings.look);
  const theme = useGameStore((s) => s.settings.theme);
  return { look, theme, stone: look === 'runestone' };
}
