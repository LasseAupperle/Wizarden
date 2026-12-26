import { useState, type ReactNode } from 'react';
import { Bot, Check, Copy, Link2, X } from 'lucide-react';
import { roundsForPlayerCount, type ClientGameState } from '@wizarden/shared';
import { AppMenu } from '../components/AppMenu.js';
import { ConnectionBanner } from '../components/ConnectionBanner.js';
import { Scene } from '../components/Scene.js';
import { LeaderboardButton, TopBar } from '../components/TopBar.js';
import { useIsWide } from '../components/game/useMedia.js';
import { Button } from '../components/ui/Button.js';
import { Badge } from '../components/ui/Badge.js';
import { IconButton } from '../components/ui/IconButton.js';
import { SpecialCardPicker } from '../components/SpecialCardPicker.js';
import { GameModePicker } from '../components/GameModePicker.js';
import { useT } from '../lib/i18n.js';
import { cn } from '../lib/cn.js';
import { ALL_SPECIALS, toggleSpecial } from '../lib/specials.js';
import { intents, DEBUG_ENABLED } from '../net/socket.js';

function fullRoundsFor(count: number): number {
  if (count >= 3 && count <= 6) return roundsForPlayerCount(count);
  return Math.max(1, Math.round(60 / Math.max(count, 2)));
}

function SectionTitle({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2 wide:mb-2.5">
      <h2 className="head text-xl wide:text-[28px]">{children}</h2>
      {note && <span className="text-[15px] font-semibold wide:text-lg">{note}</span>}
    </div>
  );
}

export function Lobby({ game }: { game: ClientGameState }) {
  const t = useT();
  const wide = useIsWide();
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const you = game.players.find((p) => p.seat === game.yourSeat);
  const isHost = you?.isHost ?? false;
  const count = game.players.length;
  const min = DEBUG_ENABLED ? 2 : 3;
  const canStart = isHost && count >= min && count <= 6;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(game.roomCode);
    } catch {
      /* clipboard may be blocked; the code is visible to read out */
    }
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 1500);
  };

  const invite = async () => {
    const link = `${window.location.origin}?room=${game.roomCode}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      /* clipboard may be blocked */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const codeButton = (
    <Button
      variant="plain"
      className="min-w-0 flex-1 !gap-2 text-[19px] wide:flex-none wide:px-[18px]"
      onClick={copyCode}
      aria-label={t('roomCode')}
      title={codeCopied ? t('codeCopied') : t('copyCode')}
    >
      <span className="tracking-[0.14em]">{game.roomCode}</span>
      {codeCopied ? (
        <Check size={16} className="text-positive" aria-hidden />
      ) : (
        <Copy size={16} aria-hidden />
      )}
    </Button>
  );
  const inviteButton = (
    <Button variant="plain" className="shrink-0 !gap-1.5" onClick={invite}>
      {copied ? (
        <Check size={18} className="text-positive" aria-hidden />
      ) : (
        <Link2 size={18} aria-hidden />
      )}
      {t('invite')}
      {copied && <span className="sr-only">{t('linkCopied')}</span>}
    </Button>
  );

  const players = (
    <>
      <SectionTitle note={t('countOf', { n: count, max: 6 })}>{t('players')}</SectionTitle>
      <ul className="m-0 list-none p-0">
        {game.players.map((p) => {
          const tags = [
            p.seat === game.yourSeat && t('you'),
            p.isHost && t('host'),
            p.isBot && 'Bot',
          ].filter(Boolean);
          return (
            <li
              key={p.seat}
              className="flex min-h-11 items-center gap-2.5 border-t border-hair text-lg first:border-t-0 wide:min-h-[56px] wide:text-[22px] wide:first:border-t"
            >
              <span
                className={cn(
                  'h-2.5 w-2.5 shrink-0 rounded-full wide:h-3 wide:w-3',
                  p.connected ? 'bg-positive' : 'border-2 border-current opacity-70',
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
              {!p.connected && <span className="text-base font-semibold">{t('offline')}</span>}
              {tags.length > 0 && <Badge>{tags.join(' · ')}</Badge>}
              {isHost && p.seat !== game.yourSeat && (
                <IconButton
                  bare
                  className="-mr-2"
                  label={t('removePlayer', { name: p.name })}
                  onClick={() => intents.removePlayer(p.seat)}
                >
                  <X size={18} aria-hidden />
                </IconButton>
              )}
            </li>
          );
        })}
      </ul>
      {wide &&
        Array.from({ length: Math.max(0, 6 - count) }, (_, i) => (
          <div
            key={i}
            className="mt-2 flex h-[clamp(34px,5.4svh,50px)] items-center justify-center rounded-ui border-[1.5px] border-dashed border-line text-lg font-semibold text-muted"
          >
            {t('freeSeat')}
          </div>
        ))}
      {DEBUG_ENABLED && isHost && count < 6 && (
        <Button variant="secondary" fullWidth className="mt-2" onClick={() => intents.addBot()}>
          <Bot size={18} aria-hidden /> {t('addBot')}
        </Button>
      )}
    </>
  );

  const mode = (
    <>
      <SectionTitle>{t('gameMode')}</SectionTitle>
      <GameModePicker
        mode={game.gameMode}
        fullRounds={fullRoundsFor(count)}
        disabled={!isHost}
        onChange={(m) => intents.configureMode(m)}
      />
    </>
  );

  const specials = (
    <>
      <SectionTitle
        note={t('specialsCount', { n: game.selectedSpecials.length, max: ALL_SPECIALS.length })}
      >
        {t('specials')}
      </SectionTitle>
      <SpecialCardPicker
        selected={game.selectedSpecials}
        disabled={!isHost}
        onToggle={(type) => intents.configureSpecials(toggleSpecial(game.selectedSpecials, type))}
      />
    </>
  );

  const start = isHost ? (
    <Button
      fullWidth
      className={canStart ? undefined : '[--fs:21px]'}
      disabled={!canStart}
      onClick={() => intents.start()}
    >
      {canStart ? t('startGame') : t('needMorePlayers')}
    </Button>
  ) : (
    <p className="panel m-0 px-3 py-3 text-center text-lg font-semibold">{t('waitingForHost')}</p>
  );

  if (wide) {
    return (
      <>
        <Scene rightPage="50%" />
        <div className="screen">
          <header className="relative z-10 flex shrink-0 items-center gap-3.5">
            <AppMenu />
            {codeButton}
            {inviteButton}
            <div className="flex-1 px-4">
              <ConnectionBanner />
            </div>
            <LeaderboardButton />
          </header>
          <main className="mx-auto mt-[clamp(10px,3.5svh,44px)] grid min-h-0 w-full max-w-[90rem] flex-1 grid-cols-2 stone:grid-cols-[45fr_55fr]">
            <div className="scroll-y min-h-0 px-1 pr-[clamp(24px,5vw,90px)] stone:pr-6">
              <section className="page-group">{players}</section>
            </div>
            <div className="scroll-y min-h-0 pl-[clamp(24px,4.4vw,80px)] pr-1 stone:pl-6">
              <div className="page-group flex flex-col gap-[clamp(10px,2svh,20px)] pb-1">
                <section>{mode}</section>
                <section>{specials}</section>
                {start}
              </div>
            </div>
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <Scene />
      <div className="screen">
        <TopBar
          center={
            <>
              {codeButton}
              {inviteButton}
            </>
          }
        />
        <div className="mt-2 shrink-0 empty:hidden">
          <ConnectionBanner />
        </div>
        <main className="scroll-y -mx-1 mt-2 min-h-0 flex-1 space-y-2 px-1 pb-0.5">
          <section className="panel px-2.5 pb-0.5 pt-1.5">{players}</section>
          <section className="panel px-2.5 pb-2 pt-1.5">{mode}</section>
          <section className="panel px-2.5 pb-2 pt-1.5">{specials}</section>
        </main>
        <footer className="mt-2.5 shrink-0">{start}</footer>
      </div>
    </>
  );
}
