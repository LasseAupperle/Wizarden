import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.js';

/** A row of choices of which exactly one is on. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex gap-1 rounded-ui border-[1.5px] border-line bg-well p-[3px]"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-[calc(var(--radius-ui)-3px)] text-lg font-bold transition',
            value === o.value ? 'bg-accent text-accent-ink' : 'text-ink',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
