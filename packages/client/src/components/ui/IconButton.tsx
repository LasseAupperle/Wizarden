import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn.js';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string; // accessible label (icon-only button)
  /** No frame around the icon (close / remove). */
  bare?: boolean;
  children: ReactNode;
}

export function IconButton({ label, bare, className, children, ...rest }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-icon text-ink transition active:scale-95',
        !bare && 'border-[1.5px] border-line bg-panel hover:border-accent-text',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
