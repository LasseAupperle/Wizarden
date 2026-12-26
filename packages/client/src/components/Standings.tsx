import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export interface Standing {
  key: string | number;
  name: string;
  /** decides the place */
  score: number;
  /** shown instead of the bare score */
  label?: ReactNode;
  /** extra label after the name ("You", "left") */
  note?: ReactNode;
}

/** Place in a sorted list; equal scores share a place (1, 1, 3). */
export function placeOf<T>(rows: readonly T[], i: number, score: (row: T) => unknown): number {
  return rows.findIndex((r) => score(r) === score(rows[i]!)) + 1;
}

/** Ranked list with gold, silver and bronze (game over + leaderboard). */
export function Standings({
  rows,
  solid,
  large,
  dense,
}: {
  rows: Standing[];
  /** on the scene itself: needs its own background */
  solid?: boolean;
  large?: boolean;
  /** lower rows, for a long list on a phone */
  dense?: boolean;
}) {
  return (
    <ol className={cn('m-0 flex list-none flex-col p-0', dense ? 'gap-1.5' : 'gap-2')}>
      {rows.map((r, i) => {
        const place = placeOf(rows, i, (x) => x.score);
        return (
          <li
            key={r.key}
            className={cn(
              'flex items-center gap-3 rounded-ui px-3.5 py-1.5',
              large ? 'min-h-[60px] text-[23px]' : 'text-xl',
              !large && (dense ? 'min-h-[42px] !py-0.5' : 'min-h-[50px]'),
              solid ? 'bg-panel' : 'bg-well',
              place === 1 ? 'border-2 border-gold-line' : 'border border-hair',
            )}
          >
            <span className="medal display [--fs:21px]" data-place={place}>
              {place}
            </span>
            <span className="min-w-0 flex-1 truncate font-bold">{r.name}</span>
            {r.note}
            <span className="display shrink-0 text-gold [--fs:25px]">{r.label ?? r.score}</span>
          </li>
        );
      })}
    </ol>
  );
}
