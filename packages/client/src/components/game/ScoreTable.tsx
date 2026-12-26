import { useEffect, useRef } from 'react';
import type { ClientGameState } from '@wizarden/shared';
import { useT } from '../../lib/i18n.js';
import { cn } from '../../lib/cn.js';
import { signed } from './helpers.js';

/** Per-round points with won/bid (round × player) + totals. Used by the
 *  scoreboard popup (phone) and the always-visible right page (PC). */
export function ScoreTable({ game, compact }: { game: ClientGameState; compact?: boolean }) {
  const t = useT();
  const players = game.players;
  const dense = players.length > 4;
  const rounds = game.scoreboard.length;

  // Long games: keep the newest round and the totals in view.
  const totals = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    totals.current?.scrollIntoView?.({ block: 'end' });
  }, [rounds]);

  const names = players.map((p) => (
    <th
      key={p.seat}
      className={cn('truncate px-0.5 pb-1.5 font-bold', p.seat === game.yourSeat && 'text-gold')}
      title={p.name}
    >
      {p.name}
    </th>
  ));

  return (
    <div className={cn('flex min-h-0 flex-col', dense ? 'text-[15px]' : 'text-[17px]')}>
      <div className={cn(compact && 'scroll-y min-h-0')}>
        <table className="w-full table-fixed border-collapse text-center leading-tight">
          <thead>
            <tr>
              <th className="w-6" />
              {names}
            </tr>
          </thead>
          <tbody>
            {game.scoreboard.map((round, i) => (
              <tr key={i} className="border-t border-hair">
                <td className="text-left text-[15px] font-semibold text-muted">{i + 1}</td>
                {players.map((p) => {
                  const r = round.find((x) => x.seat === p.seat);
                  return (
                    <td key={p.seat} className="py-[5px]">
                      {r ? (
                        <>
                          <span
                            className={cn(
                              'block font-bold',
                              dense ? 'text-[17px]' : 'text-[19px]',
                              r.delta >= 0 ? 'text-positive' : 'text-negative',
                            )}
                          >
                            {signed(r.delta)}
                          </span>
                          <span className="block text-[15px] font-semibold text-muted">
                            {r.tricksWon}/{r.bid}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted">·</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            {/* long table: the names again, right above the totals */}
            {rounds > 9 && (
              <tr className="border-t-2 border-line [&>th]:pb-0 [&>th]:pt-1.5" aria-hidden>
                <td />
                {names}
              </tr>
            )}
            <tr ref={totals} className={cn(rounds <= 9 && 'border-t-2 border-line')}>
              <td className="pt-2 text-left font-bold">Σ</td>
              {players.map((p) => (
                <td
                  key={p.seat}
                  className={cn(
                    'display pt-2',
                    dense ? '[--fs:22px]' : '[--fs:25px]',
                    p.seat === game.yourSeat && 'text-gold',
                  )}
                >
                  {p.totalScore}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mb-0 mt-3 text-center text-base font-semibold text-muted">{t('scoreNote')}</p>
    </div>
  );
}
