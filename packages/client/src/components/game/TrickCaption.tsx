import type { ClientGameState } from '@wizarden/shared';
import { Crown } from 'lucide-react';
import { useT } from '../../lib/i18n.js';
import { cardName } from '../../lib/cardNames.js';
import { nameOf } from './helpers.js';

/** "Bob wins the trick" under a held (finished) trick, and what the Witch swapped. */
export function TrickCaption({ game }: { game: ClientGameState }) {
  const t = useT();
  const lt = game.lastTrick;
  if (!lt) return null;
  const text =
    lt.winnerSeat == null
      ? t('noOneWins')
      : lt.winnerSeat === game.yourSeat
        ? t('youWinTrick')
        : t('winsTrick', { name: nameOf(game, lt.winnerSeat) });
  const swap = lt.swap && {
    name: nameOf(game, lt.swap.seat),
    taken: cardName(t, lt.swap.taken),
    given: cardName(t, lt.swap.given),
  };
  return (
    <div className="flex max-w-full flex-col items-center gap-1.5" role="status">
      <p className="caption animate-pop mx-auto my-0 flex w-fit max-w-full items-center justify-center gap-2 px-4 py-1.5 text-center text-lg leading-tight min-[380px]:text-xl">
        {lt.winnerSeat != null && <Crown size={20} className="shrink-0" aria-hidden />}
        {text}
      </p>
      {lt.swap && swap && (
        <p className="panel m-0 px-3 py-1 text-center text-[17px] font-semibold leading-tight">
          {t(lt.swap.seat === game.yourSeat ? 'youSwapped' : 'playerSwapped', swap)}
        </p>
      )}
    </div>
  );
}
