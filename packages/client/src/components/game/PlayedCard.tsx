import type { ClientGameState } from '@wizarden/shared';
import { CardView } from '../CardView.js';

type Play = ClientGameState['currentTrick'][number];

/** The Witch picks a card straight from the table. */
export interface TablePick {
  /** cards that may be taken */
  ids: readonly string[];
  /** the one taken (waiting for a card in return) */
  taken: string | null;
  onTake: (cardId: string) => void;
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
    <CardView
      card={play.card}
      size={size}
      winner={won}
      loser={(!!held && !won) || (!!pick && (pick.taken ? !taken : !canTake))}
      pickable={canTake && (!pick?.taken || taken)}
      onClick={canTake ? () => pick?.onTake(play.card.id) : undefined}
      className={won ? '-translate-y-2.5' : undefined}
    />
  );
}
