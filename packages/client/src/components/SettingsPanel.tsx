import type { ReactNode } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { LOCALES, type Card, type Locale, type ThemeLook, type ThemeMode } from '@wizarden/shared';
import { useGameStore } from '../store/gameStore.js';
import { useT, type MessageKey } from '../lib/i18n.js';
import { applyAnimations, applyLanguage, applyTheme } from '../lib/theme.js';
import { CardView } from './CardView.js';
import { Segmented } from './ui/Segmented.js';
import { cn } from '../lib/cn.js';

const LANG_LABELS: Record<Locale, string> = { en: 'EN', nl: 'NL', de: 'DE' };
const LOOKS: { value: ThemeLook; label: MessageKey }[] = [
  { value: 'bookplate', label: 'lookBookplate' },
  { value: 'runestone', label: 'lookRunestone' },
];
const PREVIEW: Card[] = [
  { kind: 'wizard', id: 'preview-wizard' },
  { kind: 'number', id: 'preview-blue-9', suit: 'blue', value: 9 },
];

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="head mb-1.5 mt-3.5 text-xl first:mt-0">{children}</h3>;
}

function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between border-t border-hair text-[19px] font-semibold">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className="flex h-11 w-[60px] items-center justify-end"
      >
        <span
          className={cn(
            'flex h-[30px] w-[54px] items-center rounded-full border-[1.5px] px-[3px] transition-colors',
            on ? 'justify-end border-accent bg-accent' : 'justify-start border-line bg-well',
          )}
        >
          <span
            className={cn('h-[22px] w-[22px] rounded-full', on ? 'bg-accent-ink' : 'bg-muted')}
          />
        </span>
      </button>
    </div>
  );
}

export function SettingsPanel() {
  const t = useT();
  const settings = useGameStore((s) => s.settings);
  const setSetting = useGameStore((s) => s.setSetting);

  return (
    <div>
      <Heading>{t('theme')}</Heading>
      <div role="radiogroup" aria-label={t('theme')} className="flex gap-2.5">
        {LOOKS.map(({ value, label }) => {
          const on = settings.look === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setSetting('look', value);
                applyTheme(settings.theme, value);
              }}
              className={cn(
                'relative flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-ui px-1 pb-1.5 pt-2.5 text-lg font-bold',
                on
                  ? 'border-[3px] border-gold-line bg-well stone:border-accent'
                  : 'border-[1.5px] border-line',
              )}
            >
              <span className="flex gap-1.5">
                {PREVIEW.map((c) => (
                  <CardView key={c.id} card={c} size="sm" look={value} decorative />
                ))}
              </span>
              {t(label)}
              {on && (
                <span className="absolute -right-1.5 -top-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-accent text-accent-ink">
                  <Check size={16} strokeWidth={3} aria-hidden />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <Heading>{t('brightness')}</Heading>
      <Segmented<ThemeMode>
        label={t('brightness')}
        value={settings.theme}
        onChange={(v) => {
          setSetting('theme', v);
          applyTheme(v, settings.look);
        }}
        options={[
          { value: 'dark', label: t('dark'), icon: <Moon size={18} aria-hidden /> },
          { value: 'light', label: t('light'), icon: <Sun size={18} aria-hidden /> },
        ]}
      />

      <Heading>{t('language')}</Heading>
      <Segmented<Locale>
        label={t('language')}
        value={settings.language}
        onChange={(v) => {
          setSetting('language', v);
          applyLanguage(v);
        }}
        options={LOCALES.map((l) => ({ value: l, label: LANG_LABELS[l] }))}
      />

      <div className="mt-3.5">
        <Toggle on={settings.sound} onChange={(v) => setSetting('sound', v)} label={t('sound')} />
        <Toggle
          on={settings.animations}
          onChange={(v) => {
            setSetting('animations', v);
            applyAnimations(v);
          }}
          label={t('animations')}
        />
      </div>
    </div>
  );
}
