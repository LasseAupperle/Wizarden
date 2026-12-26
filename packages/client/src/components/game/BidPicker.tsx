import { Minus, Plus } from 'lucide-react';
import { Button } from '../ui/Button.js';
import { useT } from '../../lib/i18n.js';

/** Up to this many options are shown as a grid of buttons; beyond, a stepper. */
const GRID_MAX = 11;
const GRID_MAX_COMPACT = 6; // one row

interface Props {
  cards: number; // cards this round (bids 0..cards)
  bidsSoFar: number;
  value: number;
  onChange: (n: number) => void;
  onBid: (n: number) => void;
  /** short on room: use the stepper sooner */
  compact?: boolean;
}

const NUMBER =
  'lift display flex h-[50px] w-11 items-center justify-center rounded-ui text-ink shadow-md transition [--fs:28px] active:scale-95 disabled:opacity-40 wide:w-[50px]';

/** Inline bid picker above your hand: a button per number for small rounds, a
 *  compact − n + stepper for big ones (so 21 options never cover the table). */
export function BidPicker({ cards, bidsSoFar, value, onChange, onBid, compact }: Props) {
  const t = useT();
  const clamp = (n: number) => Math.max(0, Math.min(cards, n));
  return (
    <section
      aria-label={t('yourBid')}
      className="choice-panel animate-pop p-3 wide:flex wide:items-center wide:gap-5 wide:px-5"
    >
      <div className="mb-2 flex items-baseline justify-between gap-2 wide:mb-0 wide:block">
        <h2 className="head whitespace-nowrap text-[22px] wide:text-[26px]">{t('yourBid')}</h2>
        <span className="whitespace-nowrap text-[17px] font-semibold wide:text-lg">
          {t('bidsTotal', { bids: bidsSoFar, cards })}
        </span>
      </div>
      {cards + 1 <= (compact ? GRID_MAX_COMPACT : GRID_MAX) ? (
        <div className="flex flex-wrap justify-center gap-[5px] stone:gap-2">
          {Array.from({ length: cards + 1 }, (_, n) => (
            <button key={n} type="button" className={NUMBER} onClick={() => onBid(n)}>
              {n}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            className={`${NUMBER} shrink-0`}
            aria-label="−1"
            disabled={value <= 0}
            onClick={() => onChange(clamp(value - 1))}
          >
            <Minus size={22} aria-hidden />
          </button>
          <output className="display w-12 text-center [--fs:44px]" aria-live="polite">
            {value}
          </output>
          <button
            type="button"
            className={`${NUMBER} shrink-0`}
            aria-label="+1"
            disabled={value >= cards}
            onClick={() => onChange(clamp(value + 1))}
          >
            <Plus size={22} aria-hidden />
          </button>
          <Button
            className="min-w-0 flex-1 whitespace-nowrap !px-2 wide:min-w-[130px]"
            onClick={() => onBid(value)}
          >
            {t('bidN', { n: value })}
          </Button>
        </div>
      )}
    </section>
  );
}
