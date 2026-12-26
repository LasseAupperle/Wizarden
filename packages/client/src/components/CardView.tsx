import type { CSSProperties } from 'react';
import type { Card, ThemeLook } from '@wizarden/shared';
import { SPECIAL_META } from '../lib/specials.js';
import { frameUrl, portraitUrl, useLook } from '../lib/art.js';
import { cardName } from '../lib/cardNames.js';
import { useT } from '../lib/i18n.js';
import { cn } from '../lib/cn.js';
import { RUNE, SuitSign } from './SuitSign.js';

export type CardSize = 'sm' | 'md' | 'lg';

/** Named card widths in px. Any width works: the card scales as a whole. */
export const CARD_W: Record<CardSize, number> = { sm: 46, md: 66, lg: 96 };

/** Card height for a width (every card is 96 × 134 units). */
export const cardHeight = (w: number): number => (w * 134) / 96;

/** Below this width a special card's name would be unreadable, so it's left off
 *  (the portrait and the accessible label still identify it). */
const NAME_MIN_W = 56;

/** Printed value of the two "in-between" cards. */
const FRACTION: Record<string, [string, string]> = { juggler: ['7', '1/2'], cloud: ['9', '3/4'] };

function CardFace({
  card,
  w,
  label,
  disabled,
  look: forcedLook,
}: {
  card: Card;
  w: number;
  label: string;
  disabled?: boolean;
  look?: ThemeLook;
}) {
  const own = useLook();
  const look = forcedLook ?? own.look;
  const { theme } = own;
  const stone = look === 'runestone';
  const kind = card.kind === 'special' ? card.special : card.kind;
  const frac = FRACTION[kind];
  const style = {
    '--w': w,
    // long names (German) shrink to fit the card
    '--name-fit': Math.min(1, 11.5 / label.length),
  } as CSSProperties;

  if (card.kind === 'number') {
    const index = (
      <>
        <span>{card.value}</span>
        <SuitSign suit={card.suit} stone={stone} />
      </>
    );
    return (
      <div
        className="wz-card"
        data-look={look}
        data-theme={theme}
        data-suit={card.suit}
        style={style}
      >
        {!stone && <img src={frameUrl(card.suit)} alt="" draggable={false} />}
        {disabled && <span className="wz-card-dim" />}
        <span aria-hidden>
          <span className="wz-num wz-idx">{index}</span>
          <span className="wz-num wz-idx wz-idx-br">{index}</span>
          <span className="wz-num wz-big">{card.value}</span>
          {stone ? (
            <svg
              viewBox="0 0 20 28"
              className="wz-rune"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={RUNE[card.suit]} stroke="var(--rune-back)" strokeWidth="6.5" />
              <path d={RUNE[card.suit]} stroke="currentColor" strokeWidth="3.8" />
            </svg>
          ) : (
            <>
              <span className="wz-sign wz-sign-tr">
                <SuitSign suit={card.suit} stone={false} />
              </span>
              <span className="wz-sign wz-sign-bl">
                <SuitSign suit={card.suit} stone={false} />
              </span>
            </>
          )}
        </span>
      </div>
    );
  }

  return (
    <div className="wz-card" data-look={look} data-theme={theme} style={style}>
      <img src={portraitUrl(kind, look, theme)} alt="" draggable={false} />
      {disabled && <span className="wz-card-dim" />}
      <span aria-hidden>
        {frac && (
          <span className="wz-num wz-frac">
            {frac[0]}
            <span>{frac[1]}</span>
          </span>
        )}
        {w >= NAME_MIN_W && <span className="wz-name">{label}</span>}
      </span>
    </div>
  );
}

interface Props {
  card: Card;
  onClick?: () => void;
  /** Not playable right now: the face dims but the value stays readable. */
  disabled?: boolean;
  /** Lifted (tap-to-select / keyboard focus). */
  selected?: boolean;
  /** The winning card of a finished trick. */
  winner?: boolean;
  /** A losing card of a finished trick (steps back so the winner stands out). */
  loser?: boolean;
  /** Can be picked up from the table (Witch). */
  pickable?: boolean;
  /** Named size, or a width in px. */
  size?: CardSize | number;
  /** Show the card in another look than the player's own (settings preview). */
  look?: ThemeLook;
  /** Purely decorative card: hidden from screen readers. */
  decorative?: boolean;
  className?: string;
}

/** A single playing card. Suits carry a sign as well as a colour (§14 / §19), and
 *  the top-left corner index stays readable when cards overlap in a fanned hand. */
export function CardView({
  card,
  onClick,
  disabled,
  selected,
  winner,
  loser,
  pickable,
  size = 'md',
  look,
  decorative,
  className,
}: Props) {
  const t = useT();
  const w = typeof size === 'number' ? size : CARD_W[size];
  const own = useLook();
  const stone = (look ?? own.look) === 'runestone';
  const label = cardName(t, card);
  const face = <CardFace card={card} w={w} label={label} disabled={disabled} look={look} />;
  const tip = card.kind === 'special' ? `${label}: ${SPECIAL_META[card.special].rule}` : undefined;
  // the highlight ring follows the card's own corner radius
  const wrapStyle = { borderRadius: ((stone ? 9 : 5) * w) / 96 };
  const wrap = cn(
    'card-wrap relative block shrink-0 transition-transform duration-150',
    selected && '-translate-y-3',
    selected && !winner && 'card-ring',
    pickable && 'card-ring',
    winner && 'animate-win',
    loser && 'card-loser',
    className,
  );

  if (decorative) {
    return (
      <div className={wrap} style={wrapStyle} aria-hidden>
        {face}
      </div>
    );
  }
  if (!onClick) {
    return (
      <div className={wrap} style={wrapStyle} aria-label={label} title={tip} role="img">
        {face}
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected || undefined}
      title={tip}
      disabled={disabled}
      onClick={onClick}
      style={wrapStyle}
      className={cn(
        wrap,
        !disabled && 'cursor-pointer hover:-translate-y-1.5 active:scale-95',
        disabled && 'cursor-default',
      )}
    >
      {face}
    </button>
  );
}
