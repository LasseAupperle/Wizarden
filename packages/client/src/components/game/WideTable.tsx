import { useState, type ReactNode } from 'react';
import type { ClientGameState } from '@wizarden/shared';
import { sceneUrl, useLook } from '../../lib/art.js';
import { PlayerChip } from './PlayerChip.js';
import { PlayedCard, type TablePick } from './PlayedCard.js';
import { RoundSummary } from './RoundSummary.js';
import { TrickCaption } from './TrickCaption.js';
import { TrumpWidget } from './TrumpWidget.js';
import { playOrderFromYou } from './helpers.js';
import { useElementSize } from './useMedia.js';

/** Where the opponents sit, in play order (clockwise from your left): offsets
 *  from the middle of the table, -1 … 1 across and down. */
const SEATS: Record<number, [number, number][]> = {
  1: [[0, -1]],
  2: [
    [-1, 0],
    [1, 0],
  ],
  3: [
    [-1, 0],
    [0, -1],
    [1, 0],
  ],
  4: [
    [-1, 0.5],
    [-1, -0.5],
    [1, -0.5],
    [1, 0.5],
  ],
  5: [
    [-1, 0.5],
    [-1, -0.5],
    [0, -1],
    [1, -0.5],
    [1, 0.5],
  ],
};

const place = ([x, y]: [number, number], rx: number, ry: number) => ({
  left: `${50 + x * rx}%`,
  top: `${50 + y * ry}%`,
});

/**
 * PC game table: players sit around an oval in play order (you at the bottom,
 * the next player to your left, clockwise), each card played lands in front of
 * its player, and the trump card sits in the middle. A finished trick stays
 * with the winner highlighted; the round summary appears in the centre.
 */
export function WideTable({
  game,
  showSummary,
  countdown,
  panel,
  pick,
}: {
  game: ClientGameState;
  showSummary: boolean;
  countdown: number;
  panel: ((compact: boolean) => ReactNode) | null;
  pick: TablePick | null;
}) {
  const { stone, theme } = useLook();
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const { h } = useElementSize(el);
  // cards grow with the table: ~82px on a big screen, never below 48px
  const cardW = Math.round(Math.min(88, Math.max(48, (h || 600) * 0.134)));
  const trumpW = Math.round(cardW * 0.8);

  const order = playOrderFromYou(game);
  const seats = SEATS[order.length - 1] ?? SEATS[5]!;
  const held = game.lastTrick;
  const plays = held ? held.plays : game.currentTrick;
  const playBySeat = new Map(plays.map((p) => [p.seat, p]));

  return (
    <div ref={setEl} className="relative min-h-0 flex-1">
      <img
        src={sceneUrl(stone ? 'slab-wide' : 'circle', theme)}
        alt=""
        className="table-circle"
        // the slab drawing has a margin for its glow around the 72% x 70% table
        style={stone ? { width: '92%', height: '90%' } : { width: '70%', height: '74%' }}
      />

      {order.map((p, i) => {
        const isYou = p.seat === game.yourSeat;
        const spot: [number, number] = isYou ? [0, 1] : seats[i - 1]!;
        const play = playBySeat.get(p.seat);
        return (
          <div key={p.seat}>
            {!isYou && (
              <div
                className="absolute w-[clamp(118px,15.4%,170px)] -translate-x-1/2 -translate-y-1/2"
                style={place(spot, 42.3, 41)}
              >
                <PlayerChip game={game} player={p} large dense={!!h && h < 440} />
              </div>
            )}
            {play && !showSummary && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={place(spot, 23.5, 23.5)}
              >
                <div className="animate-card-in">
                  <PlayedCard play={play} game={game} pick={pick} size={cardW} />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* centre: the trump card, or the round summary at round end */}
      {showSummary ? (
        <div className="absolute left-1/2 top-1/2 z-10 w-[27rem] max-w-[62%] -translate-x-1/2 -translate-y-1/2">
          <RoundSummary game={game} countdown={countdown} />
        </div>
      ) : (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <TrumpWidget game={game} cardW={trumpW} />
        </div>
      )}

      {/* who won the trick, or your choice — below the table */}
      <div className="pointer-events-none absolute inset-x-0 bottom-1 z-20 flex flex-col items-center gap-2 [&>*]:pointer-events-auto">
        <TrickCaption game={game} />
        {panel?.(false)}
      </div>
    </div>
  );
}
