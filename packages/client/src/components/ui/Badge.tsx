import type { ReactNode } from 'react';

/** Small accent label ("You", "Your turn"). */
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block shrink-0 whitespace-nowrap rounded-pill bg-accent px-2.5 py-[3px] font-head text-base font-normal leading-tight text-accent-ink">
      {children}
    </span>
  );
}
