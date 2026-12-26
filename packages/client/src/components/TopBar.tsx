import { useState, type ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import { AppMenu } from './AppMenu.js';
import { IconButton } from './ui/IconButton.js';
import { LeaderboardPopup } from './LeaderboardPopup.js';
import { useT } from '../lib/i18n.js';
import { cn } from '../lib/cn.js';

/** Leaderboard button + its popup. */
export function LeaderboardButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label={t('leaderboard')} onClick={() => setOpen(true)}>
        <Trophy size={20} aria-hidden />
      </IconButton>
      <LeaderboardPopup open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Title in the top bar ("Round 5 of 15"). */
export function BarTitle({ children }: { children: ReactNode }) {
  return (
    <span className="display on-scene block truncate px-1 [--fs:25px] stone:px-4 stone:py-2 wide:[--fs:30px]">
      {children}
    </span>
  );
}

interface Props {
  center?: ReactNode;
  /** Right-hand button; the leaderboard by default. */
  right?: ReactNode;
  className?: string;
}

/** Top row of every phone screen (and the PC menus): menu, middle, right. */
export function TopBar({ center, right = <LeaderboardButton />, className }: Props) {
  return (
    <header
      className={cn('relative z-10 flex shrink-0 items-center justify-between gap-1.5', className)}
    >
      <AppMenu />
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">{center}</div>
      {right}
    </header>
  );
}
