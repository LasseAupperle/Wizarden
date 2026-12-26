import type { ClientGameState } from '@wizarden/shared';
import { CardView, cardHeight } from '../CardView.js';
import { suitName } from '../../lib/cardNames.js';
import { useT } from '../../lib/i18n.js';

/** The flipped trump card + the resulting trump colour (or "No trump"). The one
 *  and only trump indicator — always on the table during a round. */
export function TrumpWidget({ game, cardW }: { game: ClientGameState; cardW: number }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="on-scene font-head text-base leading-none stone:px-1.5 stone:py-0.5 wide:stone:border-0 wide:stone:bg-transparent">
        {t('trump')}
      </span>
      {game.trumpCard ? (
        <CardView card={game.trumpCard} size={cardW} />
      ) : (
        <span
          className="flex items-center justify-center rounded-md border-[1.5px] border-dashed border-line text-muted"
          style={{ width: cardW, height: cardHeight(cardW) }}
          aria-hidden
        >
          –
        </span>
      )}
      <span
        className="on-scene whitespace-nowrap text-[17px] font-bold leading-none stone:px-2 stone:py-0.5 wide:stone:border-0 wide:stone:bg-transparent"
        style={game.trumpSuit ? { color: `var(--suit-${game.trumpSuit})` } : undefined}
      >
        {game.trumpSuit
          ? suitName(t, game.trumpSuit)
          : game.phase === 'trumpDecision'
            ? '?'
            : t('noTrump')}
      </span>
    </div>
  );
}
