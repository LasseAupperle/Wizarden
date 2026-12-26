import type { Suit } from '@wizarden/shared';
import { useLook } from '../lib/art.js';

/** Rune per suit (Rune stone), on a 20×28 grid. */
export const RUNE: Record<Suit, string> = {
  red: 'M15 3 L5 14 L15 25',
  blue: 'M7 26 V2 L15 10',
  green: 'M6 2 V26 M6 2 L15 8 L6 14 L15 20 L6 26',
  yellow: 'M14 2 L6 11 L14 16 L6 26',
};

/** Old planet signs per suit (Bookplate): Mars, Moon, Venus, Sun. */
const PLANET: Record<Suit, React.ReactNode> = {
  red: (
    <>
      <circle cx="9.5" cy="14.5" r="5.5" />
      <path d="M13.5 10.5 L20 4 M14.5 4 H20 V9.5" />
    </>
  ),
  blue: <path d="M15.5 3.5 A8.8 8.8 0 1 0 15.5 20.5 A10.5 10.5 0 0 1 15.5 3.5 Z" />,
  green: (
    <>
      <circle cx="12" cy="8.5" r="5.5" />
      <path d="M12 14 V22 M8 18 H16" />
    </>
  ),
  yellow: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </>
  ),
};

/** A suit's sign in the current look, drawn in the text colour. Decorative:
 *  callers always give the suit name as text or an accessible label too. */
export function SuitSign({
  suit,
  stone,
  size,
  className,
}: {
  suit: Suit;
  /** Force a look (card previews); defaults to the player's look. */
  stone?: boolean;
  size?: number;
  className?: string;
}) {
  const own = useLook().stone;
  const rune = stone ?? own;
  const box = size ? { width: rune ? size * 0.72 : size, height: size } : undefined;
  return (
    <svg
      viewBox={rune ? '0 0 20 28' : '0 0 24 24'}
      fill="none"
      stroke="currentColor"
      strokeWidth={rune ? 4 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`suit-sign shrink-0 ${className ?? ''}`}
      style={box}
      aria-hidden
    >
      {rune ? <path d={RUNE[suit]} /> : PLANET[suit]}
    </svg>
  );
}
