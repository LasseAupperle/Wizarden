import { useState, type FormEvent } from 'react';
import { AppMenu } from '../components/AppMenu.js';
import { CardFan } from '../components/CardFan.js';
import { ConnectionBanner } from '../components/ConnectionBanner.js';
import { HowToPlay } from '../components/HowToPlay.js';
import { Scene } from '../components/Scene.js';
import { LeaderboardButton, TopBar } from '../components/TopBar.js';
import { Button } from '../components/ui/Button.js';
import { Modal } from '../components/ui/Modal.js';
import { useIsWide } from '../components/game/useMedia.js';
import { useLook } from '../lib/art.js';
import { useT } from '../lib/i18n.js';
import { storage } from '../lib/storage.js';
import { intents } from '../net/socket.js';
import { useGameStore } from '../store/gameStore.js';

function initialCode(): string {
  if (typeof window === 'undefined') return '';
  return (new URLSearchParams(window.location.search).get('room') ?? '').toUpperCase();
}

function Title({ size, sub }: { size: string; sub: string }) {
  const t = useT();
  return (
    <div className="shrink-0 text-center">
      <h1 className={`display big-title m-0 ${size}`}>Wizarden</h1>
      <p className={`head mt-1 !text-[color:var(--tagline)] stone:mt-2 ${sub}`}>{t('tagline')}</p>
    </div>
  );
}

function StartForm() {
  const t = useT();
  const banner = useGameStore((s) => s.banner);
  const [name, setName] = useState(storage.getName());
  const [code, setCode] = useState(initialCode);
  const [howto, setHowto] = useState(false);

  const cleanName = () => name.trim().slice(0, 20) || t('defaultName');
  const create = () => {
    storage.setName(name.trim());
    intents.createRoom(cleanName());
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    storage.setName(name.trim());
    intents.joinRoom(cleanName(), code.trim().toUpperCase());
  };

  return (
    <div className="flex shrink-0 flex-col gap-3 wide:gap-5">
      {banner && (
        <p role="alert" className="panel px-3 py-2 text-center text-lg font-semibold leading-snug">
          {banner}
        </p>
      )}
      <label className="block">
        <span className="mb-1 block text-[17px] font-semibold leading-tight wide:text-xl">
          {t('yourName')}
        </span>
        <input
          className="input wide:h-[54px] wide:text-[21px]"
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('defaultName')}
          aria-label={t('yourName')}
          autoComplete="nickname"
        />
      </label>

      <Button fullWidth onClick={create}>
        {t('createRoom')}
      </Button>

      <div className="flex items-center gap-2.5 text-base font-semibold wide:text-lg">
        <span className="h-px flex-1 bg-current opacity-45" />
        {t('orJoinCode')}
        <span className="h-px flex-1 bg-current opacity-45" />
      </div>

      <form className="flex gap-2" onSubmit={join}>
        <input
          className="input flex-1 text-center uppercase tracking-[0.25em] wide:h-[54px] wide:text-[21px]"
          value={code}
          maxLength={6}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABCD"
          aria-label={t('roomCode')}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
        />
        <Button type="submit" variant="secondary" className="shrink-0 px-5" disabled={!code.trim()}>
          {t('joinRoom')}
        </Button>
      </form>

      <Button variant="link" className="-my-1.5 self-center" onClick={() => setHowto(true)}>
        {t('howToPlay')}
      </Button>

      <Modal open={howto} onClose={() => setHowto(false)} title={t('howToPlay')}>
        <HowToPlay />
      </Modal>
    </div>
  );
}

export function Landing() {
  const wide = useIsWide();
  const { stone } = useLook();

  if (wide) {
    return (
      <>
        <Scene rightPage={stone ? '40%' : '50%'} monolith shifted />
        <div className="screen">
          <TopBar className="justify-between" />
          <main className="flex min-h-0 flex-1">
            <div className="flex min-h-0 flex-1 flex-col gap-3 pb-2 pr-6">
              <Title size="[--fs:clamp(72px,13svh,118px)]" sub="text-[26px]" />
              <CardFan />
            </div>
            <div
              className="scroll-y flex min-h-0 flex-col items-center px-6"
              style={{ width: stone ? '40%' : '50%' }}
            >
              <div className="my-auto w-full max-w-[29rem] space-y-4 stone:max-w-[25rem]">
                <ConnectionBanner />
                <StartForm />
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
        <header className="relative z-10 flex shrink-0 justify-between">
          <AppMenu />
          <LeaderboardButton />
        </header>
        <main className="scroll-y -mx-2 -mt-3 flex min-h-0 flex-1 flex-col gap-2 px-2 pb-1.5 stone:mt-0">
          <Title size="[--fs:clamp(50px,8svh,68px)]" sub="text-[17px]" />
          <ConnectionBanner />
          <div className="flex min-h-[110px] flex-1 flex-col">
            <CardFan />
          </div>
          <StartForm />
        </main>
      </div>
    </>
  );
}
