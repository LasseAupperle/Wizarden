import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.js';

type Variant = 'primary' | 'secondary' | 'plain' | 'link' | 'destructive';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  fullWidth?: boolean;
}

const VARIANTS: Record<Variant, string> = {
  // the one main action on a screen
  primary:
    'btn-primary display min-h-[52px] rounded-ui px-4 py-2 text-center [--fs:25px] hover:brightness-110',
  secondary: 'lift min-h-12 rounded-ui px-4 py-1.5 text-[19px] font-bold leading-tight text-ink',
  // same shape without the raised look (top bar)
  plain: 'panel min-h-11 rounded-ui px-3 text-[17px] font-bold text-ink',
  link: 'min-h-11 px-3 text-lg font-semibold underline underline-offset-4',
  destructive:
    'min-h-12 rounded-ui border-[1.5px] border-[var(--danger-line)] bg-[var(--danger)] px-4 py-1.5 text-[19px] font-bold leading-tight text-[#fff6e8] hover:brightness-110',
};

export function Button({ variant = 'primary', fullWidth, className, ...rest }: Props) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex select-none items-center justify-center gap-2.5 transition active:scale-[0.98]',
        'touch-manipulation disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    />
  );
}
