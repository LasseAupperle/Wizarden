import type { GameMode } from '@wizarden/shared';
import { useT } from '../lib/i18n.js';
import { cn } from '../lib/cn.js';

interface Props {
  mode: GameMode;
  fullRounds: number; // rounds for the current player count (full)
  onChange: (mode: GameMode) => void;
  disabled?: boolean;
}

/** Host picks Full or Half. Half = ceil(full / 2) rounds for a quicker game. */
export function GameModePicker({ mode, fullRounds, onChange, disabled }: Props) {
  const t = useT();
  const rounds: Record<GameMode, number> = { full: fullRounds, half: Math.ceil(fullRounds / 2) };
  return (
    <div className="flex gap-2">
      {(['full', 'half'] as GameMode[]).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          disabled={disabled}
          onClick={() => onChange(m)}
          className={cn(
            'min-h-11 min-w-0 flex-1 rounded-ui border-[1.5px] px-2 text-lg leading-tight transition wide:min-h-[50px] wide:text-[19px]',
            mode === m
              ? 'border-accent bg-accent text-accent-ink'
              : 'border-line bg-panel text-ink',
            disabled && mode !== m && 'opacity-60',
          )}
        >
          <b>{t(m)}</b> {rounds[m]} {t('rounds')}
        </button>
      ))}
    </div>
  );
}
