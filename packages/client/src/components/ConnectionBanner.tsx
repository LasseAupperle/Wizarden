import type { ReactNode } from 'react';
import { Coffee, Pause, WifiOff } from 'lucide-react';
import { useGameStore } from '../store/gameStore.js';
import { useT } from '../lib/i18n.js';
import { getSocket } from '../net/socket.js';

/** One ribbon for every "please wait" message: paused, reconnecting, waking up
 *  the server (§15/§17). Renders nothing while all is well. */
export function ConnectionBanner() {
  const t = useT();
  const connection = useGameStore((s) => s.connection);
  const game = useGameStore((s) => s.game);

  let icon: ReactNode;
  let text: string;
  if (game?.paused) {
    icon = <Pause size={18} className="shrink-0" aria-hidden />;
    text = `${t('pausedFor')} ${game.pausedForName ?? '…'}`;
  } else if (connection === 'connected') {
    return null;
  } else if (connection === 'waking') {
    icon = <Coffee size={18} className="shrink-0" aria-hidden />;
    text = t('wakingServer');
  } else {
    icon = <WifiOff size={18} className="shrink-0" aria-hidden />;
    text = connection === 'reconnecting' ? t('reconnecting') : t('connecting');
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-11 w-full max-w-md shrink-0 items-center justify-center gap-2.5 rounded-ui border-[1.5px] border-gold-line bg-panel px-3 py-1.5 text-center text-lg font-bold leading-tight text-gold"
    >
      {icon}
      <span>{text}</span>
      {connection === 'waking' && !game?.paused && (
        <button
          type="button"
          className="min-h-9 shrink-0 px-1 underline underline-offset-4"
          onClick={() => getSocket().connect()}
        >
          {t('retry')}
        </button>
      )}
    </div>
  );
}
