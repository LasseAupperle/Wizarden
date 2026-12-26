import { Check, Link2 } from 'lucide-react';
import type { SpecialType } from '@wizarden/shared';
import { ALL_SPECIALS, SPECIAL_META } from '../lib/specials.js';
import { specialName } from '../lib/cardNames.js';
import { useT } from '../lib/i18n.js';
import { useIsWide } from './game/useMedia.js';
import { CardView } from './CardView.js';
import { cn } from '../lib/cn.js';

interface Props {
  selected: readonly SpecialType[];
  onToggle: (type: SpecialType) => void;
  disabled?: boolean;
}

/** Host picks which specials are in play. Dragon & Fairy (marked with a chain)
 *  are kept paired by the parent's toggle handler, so an invalid (unpaired)
 *  selection is impossible. */
export function SpecialCardPicker({ selected, onToggle, disabled }: Props) {
  const t = useT();
  const wide = useIsWide();
  return (
    <div className="grid grid-cols-3 gap-1.5 wide:grid-cols-5 wide:gap-2.5">
      {ALL_SPECIALS.map((type) => {
        const on = selected.includes(type);
        const paired = type === 'dragon' || type === 'fairy';
        return (
          <button
            key={type}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onToggle(type)}
            title={SPECIAL_META[type].rule}
            className={cn(
              'relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-ui px-0.5 pb-0.5 pt-1 transition wide:gap-1.5 wide:pt-2',
              on
                ? 'border-2 border-gold bg-[color-mix(in_srgb,var(--gold-line)_16%,transparent)] stone:border-accent stone:bg-[color-mix(in_srgb,var(--accent)_13%,transparent)]'
                : 'border-[1.5px] border-dashed border-line',
            )}
          >
            <span className={cn(!on && 'opacity-40 grayscale')}>
              <CardView
                card={{ kind: 'special', id: `pick-${type}`, special: type }}
                size={wide ? 58 : 36}
                decorative
              />
            </span>
            <span
              className={cn(
                'max-w-full truncate font-bold leading-tight',
                specialName(t, type).length >= 12 ? 'text-[13px]' : 'text-[15px] wide:text-base',
                !on && 'text-muted',
              )}
            >
              {specialName(t, type)}
            </span>
            {on && (
              <Check
                size={16}
                strokeWidth={2.5}
                className="absolute right-1 top-1 text-gold stone:text-accent"
                aria-hidden
              />
            )}
            {paired && (
              <span className="absolute left-1 top-1">
                <Link2 size={15} aria-hidden />
                <span className="sr-only">({t('paired')})</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
