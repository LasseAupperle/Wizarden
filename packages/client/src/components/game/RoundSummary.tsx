import type { ClientGameState } from '@wizarden/shared';
import { Check } from 'lucide-react';
import { useT } from '../../lib/i18n.js';
import { cn } from '../../lib/cn.js';
import { placeOf } from '../Standings.js';
import { nameOf, signed } from './helpers.js';

/** Round-end summary: bid → won → points → new total, ranked by total. A check
 *  marks an exact bid. */
export function RoundSummary({ game, countdown }: { game: ClientGameState; countdown: number }) {
  const t = useT();
  const rows = [...(game.lastRoundResult ?? [])].sort((a, b) => b.total - a.total);
  const last = game.roundNumber >= game.totalRounds;
  const cell = 'py-0 pl-2 text-right';
  return (
    <section className="plaque animate-pop px-[18px] pb-3 pt-[18px] wide:px-6">
      <h2 className="display modal-title m-0 pb-1.5 text-center [--fs:32px]">
        {t('roundN', { n: game.roundNumber })}
      </h2>
      <table className="w-full border-collapse text-lg leading-tight">
        <thead>
          <tr className="text-[15px] text-muted [&>th]:font-semibold">
            <th className="w-5 pb-1.5" />
            <th className="pb-1.5" />
            <th className={cell}>{t('colBid')}</th>
            <th className={cell}>{t('colWon')}</th>
            <th className={cell}>{t('colPoints')}</th>
            <th className={cell}>{t('colTotal')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.seat} className="h-[clamp(32px,5.2svh,44px)] border-t border-hair">
              <td className="pr-1.5">{placeOf(rows, i, (x) => x.total)}</td>
              <td
                className={cn(
                  'max-w-[6.5rem] truncate font-bold',
                  r.seat === game.yourSeat && 'text-gold',
                )}
              >
                {nameOf(game, r.seat)}
              </td>
              <td className={cell}>{r.bid}</td>
              <td className={cell}>{r.tricksWon}</td>
              <td
                className={cn(
                  cell,
                  'whitespace-nowrap font-bold',
                  r.delta >= 0 ? 'text-positive' : 'text-negative',
                )}
              >
                {r.bid === r.tricksWon && (
                  <Check size={15} strokeWidth={2.5} className="mr-0.5 inline" aria-hidden />
                )}
                <span>{signed(r.delta)}</span>
              </td>
              <td className={cn(cell, 'display [--fs:23px]')}>{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mb-0 mt-2.5 text-center text-base font-semibold text-muted">
        {last ? t('finalScores') : t('nextRoundIn', { n: countdown })}
      </p>
    </section>
  );
}
