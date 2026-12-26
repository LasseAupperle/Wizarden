import { useMemo, type CSSProperties } from 'react';
import type { ClientGameState } from '@wizarden/shared';
import { AppMenu } from '../components/AppMenu.js';
import { ConnectionBanner } from '../components/ConnectionBanner.js';
import { Scene } from '../components/Scene.js';
import { Standings } from '../components/Standings.js';
import { BarTitle, LeaderboardButton, TopBar } from '../components/TopBar.js';
import { useIsWide, useShortScreen } from '../components/game/useMedia.js';
import { Button } from '../components/ui/Button.js';
import { Badge } from '../components/ui/Badge.js';
import { sceneUrl, useLook } from '../lib/art.js';
import { cn } from '../lib/cn.js';
import { useT } from '../lib/i18n.js';
import { intents } from '../net/socket.js';

const CONFETTI_COLORS = [
  'var(--suit-red)',
  'var(--suit-blue)',
  'var(--suit-green)',
  'var(--suit-yellow)',
  'var(--gold-line)',
  'var(--gold)',
];

/** Dependency-free confetti burst on game over (honours reduced-motion via CSS). */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        left: Math.random() * 100,
        bg: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
        delay: Math.random() * 0.7,
        dur: 2.4 + Math.random() * 1.8,
      })),
    [],
  );
  return (
    <div aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={
            {
              left: `${p.left}%`,
              background: p.bg,
              '--delay': `${p.delay}s`,
              '--dur': `${p.dur}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function GameOver({ game }: { game: ClientGameState }) {
  const t = useT();
  const wide = useIsWide();
  const short = useShortScreen();
  const { stone, theme } = useLook();
  const standings = game.gameOver?.standings ?? [];
  const top = standings[0]?.totalScore ?? 0;
  const winners = standings.filter((p) => p.totalScore === top);
  const you = game.players.find((p) => p.seat === game.yourSeat);
  const isHost = you?.isHost ?? false;

  // a long list or a small phone: the cup goes next to the name
  const many = !wide && (short || standings.length > 4);
  const crown = (large: boolean) => (
    <div
      className={cn(
        'animate-pop flex shrink-0 items-center justify-center text-center',
        many ? 'gap-3' : 'flex-col',
      )}
    >
      <img
        src={sceneUrl(stone ? 'winner-stone' : 'winner-book', theme)}
        alt=""
        className={
          large
            ? 'h-[clamp(150px,36svh,338px)] w-auto'
            : many
              ? 'h-[clamp(76px,15svh,140px)] w-auto'
              : 'h-[clamp(96px,21svh,186px)] w-auto'
        }
      />
      <div className="on-scene mt-1 min-w-0 max-w-full stone:px-6 stone:pb-2.5 stone:pt-1.5">
        <p
          className={cn(
            'head !text-[color:var(--text-secondary)]',
            large ? 'text-[32px]' : 'text-[22px]',
          )}
        >
          {winners.length > 1 ? t('winners') : t('winner')}
        </p>
        <h1
          className={cn(
            'display big-title winner-name m-0 break-words',
            winners.length > 1 || (winners[0]?.name.length ?? 0) > 11
              ? large
                ? '[--fs:60px]'
                : '[--fs:36px]'
              : large
                ? '[--fs:clamp(64px,11svh,104px)]'
                : '[--fs:58px]',
          )}
        >
          {winners.map((w) => w.name).join(', ')}
        </h1>
      </div>
    </div>
  );

  const list = (
    <Standings
      solid={!wide || !stone}
      large={wide}
      dense={many}
      rows={standings.map((p) => ({
        key: p.seat,
        name: p.name,
        score: p.totalScore,
        note: (
          <>
            {!p.inPlay && <span className="text-base font-semibold">({t('left')})</span>}
            {p.seat === game.yourSeat && <Badge>{t('you')}</Badge>}
          </>
        ),
      }))}
    />
  );
  const again = isHost && (
    <Button fullWidth onClick={() => intents.playAgain()}>
      {t('playAgain')}
    </Button>
  );
  const back = (
    <Button variant="secondary" fullWidth={!wide} onClick={() => intents.leave()}>
      {t('backToStart')}
    </Button>
  );

  if (wide) {
    return (
      <>
        <Scene rightPage="50%" />
        <Confetti />
        <div className="screen">
          <header className="relative z-10 flex shrink-0 items-center gap-3.5">
            <AppMenu />
            <BarTitle>{t('gameOver')}</BarTitle>
            <div className="flex-1 px-4">
              <ConnectionBanner />
            </div>
            <LeaderboardButton />
          </header>
          <main className="mx-auto grid min-h-0 w-full max-w-[90rem] flex-1 grid-cols-2">
            <div className="flex min-h-0 flex-col justify-center pr-10">{crown(true)}</div>
            <div className="scroll-y flex min-h-0 flex-col pl-[clamp(24px,4.4vw,80px)] pr-1">
              <section className="page-group my-auto">
                <h2 className="head mb-2.5 text-[28px]">{t('finalTable')}</h2>
                {list}
                <div className="mt-5 flex gap-3">
                  {again && <div className="flex-1">{again}</div>}
                  {back}
                </div>
              </section>
            </div>
          </main>
        </div>
      </>
    );
  }

  return (
    <>
      <Scene />
      <Confetti />
      <div className="screen">
        <TopBar center={<BarTitle>{t('gameOver')}</BarTitle>} />
        <div className="mt-2 shrink-0 empty:hidden">
          <ConnectionBanner />
        </div>
        <main className="scroll-y -mx-1 mt-2 flex min-h-0 flex-1 flex-col justify-between gap-3 px-1">
          {crown(false)}
          {list}
        </main>
        <footer className="mt-3 flex shrink-0 flex-col gap-2.5">
          {again}
          {back}
        </footer>
      </div>
    </>
  );
}
