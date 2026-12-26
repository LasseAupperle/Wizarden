import type { Card, SpecialType } from '@wizarden/shared';
import { ALL_SPECIALS, SPECIAL_META } from '../lib/specials.js';
import { specialName } from '../lib/cardNames.js';
import { useT } from '../lib/i18n.js';
import { CardView } from './CardView.js';

const specialCard = (special: SpecialType): Card => ({
  kind: 'special',
  id: `list-${special}`,
  special,
});

/** The nine special cards with their picture and rule (how to play + rulebook). */
export function SpecialList() {
  const t = useT();
  return (
    <ul className="m-0 list-none p-0">
      {ALL_SPECIALS.map((type) => (
        <li key={type} className="flex items-center gap-3 border-t border-hair py-2">
          <CardView card={specialCard(type)} size="sm" decorative />
          <p className="m-0 text-base leading-snug">
            <b className="text-lg">{specialName(t, type)}</b>
            <br />
            {SPECIAL_META[type].rule}
          </p>
        </li>
      ))}
    </ul>
  );
}
