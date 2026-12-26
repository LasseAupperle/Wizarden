import type { ClientGameState } from '@wizarden/shared';
import { Crown } from 'lucide-react';
import { useT } from '../../lib/i18n.js';
import { nameOf } from './helpers.js';

/** "Bob wins the trick" under a held (finished) trick. */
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
  return (
    <p
      className="caption animate-pop mx-auto my-0 flex w-fit max-w-full items-center justify-center gap-2 px-4 py-1.5 text-center text-lg leading-tight min-[380px]:text-xl"
      role="status"
    >
      {lt.winnerSeat != null && <Crown size={20} className="shrink-0" aria-hidden />}
      {text}
    </p>
  );
}
