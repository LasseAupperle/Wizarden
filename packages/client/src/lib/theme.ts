// Applies look, theme + language settings to the document root. Components read
// tokens, so flipping data-look / data-theme restyles the whole app.

import type { Locale, ThemeLook, ThemeMode } from '@wizarden/shared';

/** Browser chrome (address bar / status bar) colour per look + theme. */
const CHROME: Record<ThemeLook, Record<ThemeMode, string>> = {
  bookplate: { dark: '#25130a', light: '#5a2f18' },
  runestone: { dark: '#0b1220', light: '#9fb6bd' },
};

export function applyTheme(theme: ThemeMode, look: ThemeLook): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.look = look;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', CHROME[look]?.[theme] ?? CHROME.bookplate.dark);
}

export function applyLanguage(language: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
}

export function applyAnimations(on: boolean): void {
  if (typeof document === 'undefined') return;
  if (on) delete document.documentElement.dataset.animations;
  else document.documentElement.dataset.animations = 'off';
}
