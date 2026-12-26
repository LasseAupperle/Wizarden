import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn.js';

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** 'center' = Modal, 'bottom' = Sheet. */
  placement?: 'center' | 'bottom';
  labelledBy?: string;
  /** wider on PC (score table) */
  roomy?: boolean;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';

/** Accessible overlay base: focus trap, Escape + backdrop close, focus restore. */
export function Overlay({
  open,
  onClose,
  children,
  placement = 'center',
  labelledBy,
  roomy,
}: OverlayProps) {
  const ref = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const firstEl = items[0]!;
      const lastEl = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      restoreRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  // Portal to <body> so the overlay escapes any ancestor that would pin
  // `position: fixed` to itself instead of the viewport.
  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center bg-[var(--scrim)]',
        'pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))]',
        placement === 'center' ? 'items-center' : 'items-end wide:items-center',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cn(
          'plaque animate-pop flex max-h-full w-full flex-col overflow-hidden text-ink outline-none',
          roomy ? 'max-w-lg wide:max-w-2xl' : 'max-w-md wide:max-w-lg',
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
