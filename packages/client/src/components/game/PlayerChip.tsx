import type { ClientGameState, PlayerPublic } from '@wizarden/shared';
import { Crown, Flag, Hourglass } from 'lucide-react';
import { useT } from '../../lib/i18n.js';
import { cn } from '../../lib/cn.js';
import { Badge } from '../ui/Badge.js';

/** One player's name plate: name, bid · won, total points, plus turn, deciding,
 *  first-to-bid, trick-winner, disconnected and left markers. */
export function PlayerChip({
  game,
  player: p,
  large,
  dense,
}: {
  game: ClientGameState;
  player: PlayerPublic;
  large?: boolean;
  /** two lines: the points move up next to the name */
  dense?: boolean;
}) {
  const t = useT();
  const turn = game.currentTurnSeat === p.seat && !game.lastTrick;
  const deciding = game.awaitingDecisionSeats.includes(p.seat);
  const starts = game.startMarkerSeat === p.seat && game.phase === 'bidding';
  const won = game.lastTrick?.winnerSeat === p.seat;
  const offline = p.inPlay && !p.connected;
  const icon = large ? 17 : 14;
  // On the shortest boxes the signs sit on the corner, so the name keeps its room.
  const badge = dense && !large;
  const icons = (won || starts || deciding || offline) && (
    <>
      {won && <Crown size={icon} className="shrink-0" aria-hidden />}
      {starts && <Flag size={icon} className="shrink-0" aria-label={t('starts')} />}
      {(deciding || offline) && (
        <Hourglass size={icon} className="shrink-0" aria-label={deciding ? t('deciding') : ''} />
      )}
    </>
  );
  return (
    <div
      className={cn(
        'relative min-w-0 border bg-panel px-1 text-center leading-tight',
        large ? 'rounded-ui py-2 text-[17px]' : 'rounded-md py-1 text-[15px]',
        won
          ? 'border-gold-line shadow-[0_0_0_1px_var(--gold-line),0_0_14px_var(--win-glow)]'
          : offline
            ? 'border-dashed border-line'
            : turn
              ? 'animate-turn border-accent'
              : 'border-line',
        !p.inPlay && 'opacity-60',
      )}
    >
      {badge && icons && (
        <span className="absolute -right-1.5 -top-2.5 z-10 flex gap-0.5 rounded-full border border-line bg-panel p-[3px] text-accent-text">
          {icons}
        </span>
      )}
      <div
        className={cn(
          'flex items-center justify-center gap-1.5 font-head',
          large ? 'text-[21px]' : 'text-lg',
          won ? 'text-gold' : 'text-accent-text',
        )}
      >
        <span className="truncate">{p.name}</span>
        {dense && p.inPlay && (
          <span className="shrink-0 font-ui text-[15px] font-bold text-gold">{p.totalScore}</span>
        )}
        {!badge && icons}
      </div>
      {!p.inPlay ? (
        <div>({t('left')})</div>
      ) : (
        <>
          {offline ? (
            <div className="font-bold">{t('offline')}</div>
          ) : (
            <div className="whitespace-nowrap">
              {t('chipBid')} <b>{p.bid ?? '–'}</b> · {t('chipWon')} <b>{p.tricksWon}</b>
            </div>
          )}
          {!dense && (
            <div className="whitespace-nowrap font-bold text-gold">
              {p.totalScore} {t('points')}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Your own status line above the hand. */
export function YourStatus({
  game,
  hint,
  keys,
}: {
  game: ClientGameState;
  /** replaces "Your turn" ("Tap again to play") */
  hint?: string | null;
  /** keyboard help (PC) */
  keys?: string | null;
}) {
  const t = useT();
  const you = game.players.find((p) => p.seat === game.yourSeat);
  const yourTurn =
    !game.lastTrick &&
    game.currentTurnSeat === game.yourSeat &&
    (game.phase === 'trick' || game.phase === 'bidding');
  const label = hint ?? (yourTurn ? t('yourTurn') : null);
  return (
    <div className="flex justify-center">
      <div className="on-scene flex min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap text-[17px] leading-tight stone:py-1 stone:pl-3 stone:pr-1.5 wide:gap-2 wide:text-[19px] stone:wide:px-3">
        <b className="truncate">{you?.name}</b>
        <span>
          {t('chipBid')} <b>{you?.bid ?? '–'}</b> · {t('chipWon')} <b>{you?.tricksWon ?? 0}</b> ·
        </span>
        <span className="font-bold text-gold">
          {you?.totalScore ?? 0} {t('points')}
        </span>
        {label && <Badge>{label}</Badge>}
        {keys && <span className="ml-1.5 text-[17px] font-semibold text-muted">{keys}</span>}
      </div>
    </div>
  );
}
