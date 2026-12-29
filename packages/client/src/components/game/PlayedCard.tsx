import type { ClientGameState, PlayDecision } from '@wizarden/shared';
import { CardView } from '../CardView.js';
import { SuitSign } from '../SuitSign.js';
import { suitName } from '../../lib/cardNames.js';
import { useT } from '../../lib/i18n.js';
import { cn } from '../../lib/cn.js';

type Play = ClientGameState['currentTrick'][number];

/** The Witch picks a card straight from the table. */
export interface TablePick {
  /** cards that may be taken */
  ids: readonly string[];
  /** the one taken (waiting for a card in return) */
  taken: string | null;
  onTake: (cardId: string) => void;
}

/** From this card width on, an announced colour is written out next to its sign. */
const TAG_NAME_MIN_W = 60;

/** What the player declared with the card: its colour, or Wizard / Jester. Lies on
 *  the picture, so the corner value and the card's name stay readable. */
function DeclaredTag({ decision, size }: { decision: PlayDecision; size: number }) {
  const t = useT();
  if (decision.type === 'none') return null;
  return (
    <span className="pointer-events-none absolute bottom-[18%] left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-line bg-panel px-1.5 py-0.5 text-[15px] font-bold leading-tight">
      {decision.type === 'announceSuit' ? (
        <>
          <span style={{ color: `var(--suit-${decision.suit})` }}>
            <SuitSign suit={decision.suit} size={15} />
          </span>
          <span className={cn(size < TAG_NAME_MIN_W && 'sr-only')}>
            {suitName(t, decision.suit)}
          </span>
        </>
      ) : (
        t(decision.as === 'wizard' ? 'card_wizard' : 'card_jester')
      )}
    </span>
  );
}

/** One card on the table: played, winning/losing a finished trick, or pickable. */
export function PlayedCard({
  play,
  game,
  pick,
  size,
}: {
  play: Play;
  game: ClientGameState;
  pick: TablePick | null;
  size: number;
}) {
  const held = game.lastTrick;
  const won = held?.winnerSeat === play.seat;
  const canTake = !!pick && pick.ids.includes(play.card.id);
  const taken = pick?.taken === play.card.id;
  return (
    <div className={cn('relative w-fit', won && '-translate-y-2.5')}>
      <CardView
        card={play.card}
        size={size}
        winner={won}
        loser={(!!held && !won) || (!!pick && (pick.taken ? !taken : !canTake))}
        pickable={canTake && (!pick?.taken || taken)}
        onClick={canTake ? () => pick?.onTake(play.card.id) : undefined}
      />
      <DeclaredTag decision={play.decision} size={size} />
    </div>
  );
}
