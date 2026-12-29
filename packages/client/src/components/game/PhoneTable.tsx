import { useState, type ReactNode } from 'react';
import type { ClientGameState } from '@wizarden/shared';
import { sceneUrl, useLook } from '../../lib/art.js';
import { useT } from '../../lib/i18n.js';
import { cn } from '../../lib/cn.js';
import { cardHeight } from '../CardView.js';
import { nameOf } from './helpers.js';
import { PlayedCard, type TablePick } from './PlayedCard.js';
import { RoundSummary } from './RoundSummary.js';
import { TrickCaption } from './TrickCaption.js';
import { TrumpWidget } from './TrumpWidget.js';
import { useElementSize } from './useMedia.js';

const TRUMP_W = 66; // column at the top left
const TRUMP_H = 118;
const NAME_H = 28; // name under a played card
const GAP = 9;

/**
 * Phone table: the trump card top left, the trick in the middle of the circle.
 * A choice panel slides over the lower part of the table (the hand never moves);
 * the trick then goes up next to the trump card so it stays in view.
 */
export function PhoneTable({
  game,
  showSummary,
  countdown,
  panel,
  pick,
}: {
  game: ClientGameState;
  showSummary: boolean;
  countdown: number;
  /** the choice panel; `compact` asks for its shortest form */
  panel: ((compact: boolean) => ReactNode) | null;
  pick: TablePick | null;
}) {
  const t = useT();
  const { stone, theme } = useLook();
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(el);
  const [bottomEl, setBottomEl] = useState<HTMLDivElement | null>(null);
  const bottomSize = useElementSize(bottomEl);
  const w = size.w || 316;
  const h = size.h || 400;

  const held = game.lastTrick;
  const plays = held ? held.plays : game.currentTrick;
  const seats = Math.max(plays.length, game.players.filter((p) => p.inPlay).length, 1);
  // Little room (a small phone, a full table): shorter panels, and the trick
  // always sits next to the trump card instead of below it.
  const compact = h < 290;
  // What lies over the lower edge of the table; the trick shrinks to stay clear of it.
  const captionBelow = held !== null && (compact || held.swap !== null); // a swap adds a line
  const bottom = panel ? panel(compact) : captionBelow ? <TrickCaption game={game} /> : null;
  const covered = bottom ? bottomSize.h + 4 : 0;
  const beside = panel !== null || compact;
  const free = h - covered - (beside ? 0 : TRUMP_H);
  const rows = beside && seats > 4 ? 2 : 1;
  const room = beside ? w - TRUMP_W - 10 : w;
  const perRow = Math.ceil(seats / rows);
  // Very little room: the names go (they are above, in the same order), not the cards.
  const names = free / rows - NAME_H > 48;
  const maxH = free / rows - (names ? NAME_H : 0) - 6;
  const cardW = Math.floor(
    Math.max(34, Math.min(66, (room - (perRow - 1) * GAP) / perRow, (maxH * 96) / 134)),
  );
  // centred on the circle, but clear of the bottom edge's text and the trump card
  const trickH = cardHeight(cardW) + NAME_H;
  const trickTop = Math.max(TRUMP_H, Math.min((h - trickH) / 2, h - covered - trickH - 6));
  const circle = Math.min(w * 1.02, h * 0.94);

  return (
    <div ref={setEl} className="relative min-h-0 flex-1">
      <img
        src={sceneUrl(stone ? 'slab' : 'circle', theme)}
        alt=""
        className="table-circle"
        style={stone ? { width: circle * 1.28 } : { width: circle, height: circle }}
      />

      {showSummary ? (
        <div className="scroll-y absolute -inset-x-[37px] -bottom-3 top-0 flex px-[27px]">
          <div className="m-auto w-full max-w-sm py-1">
            <RoundSummary game={game} countdown={countdown} />
          </div>
        </div>
      ) : (
        <>
          <div className="absolute left-0 top-0" style={{ width: TRUMP_W }}>
            <TrumpWidget game={game} cardW={46} />
          </div>

          <div
            className="absolute right-0 flex flex-col items-center gap-3"
            style={beside ? { left: TRUMP_W + 10, top: 6 } : { left: 0, top: trickTop }}
          >
            <div
              className="flex flex-wrap items-start justify-center gap-y-1"
              style={{ columnGap: GAP, maxWidth: perRow * (cardW + GAP) }}
            >
              {plays.map((p) => {
                const won = held?.winnerSeat === p.seat;
                return (
                  <div
                    key={p.card.id}
                    className="animate-card-in flex flex-col items-center gap-1"
                    style={{ width: cardW }}
                  >
                    <PlayedCard play={p} game={game} pick={pick} size={cardW} />
                    <span
                      className={cn(
                        !names && 'sr-only',
                        'on-scene max-w-[calc(100%+8px)] truncate px-1 text-base font-bold leading-tight',
                        won && 'text-gold',
                      )}
                    >
                      {p.seat === game.yourSeat ? t('you') : nameOf(game, p.seat)}
                    </span>
                  </div>
                );
              })}
            </div>
            {!captionBelow && <TrickCaption game={game} />}
          </div>
        </>
      )}

      {bottom && !showSummary && (
        <div ref={setBottomEl} className="absolute inset-x-0 bottom-0 z-10">
          {bottom}
        </div>
      )}
    </div>
  );
}
