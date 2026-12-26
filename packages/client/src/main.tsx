import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Self-hosted fonts (no Google CDN request) — only the weights we use.
// The browser downloads only the fonts of the look that is on screen.
// Bookplate:
import '@fontsource/grenze-gotisch/600.css';
import '@fontsource/im-fell-english-sc/400.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/600.css';
import '@fontsource/eb-garamond/700.css';
// Rune stone:
import '@fontsource/cinzel/700.css';
import '@fontsource/almendra-sc/400.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import App from './App.js';
import { storage } from './lib/storage.js';
import { applyAnimations, applyLanguage, applyTheme } from './lib/theme.js';
import { initSentry } from './lib/sentry.js';
import './styles/index.css';

// Apply persisted look/language/animations before first paint (avoid a flash).
const settings = storage.getSettings();
applyTheme(settings.theme, settings.look);
applyLanguage(settings.language);
applyAnimations(settings.animations);

// Optional error tracking (no-op unless VITE_SENTRY_DSN is configured).
void initSentry();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element #root not found');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
