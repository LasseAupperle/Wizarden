import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Overlay } from './Overlay.js';
import { IconButton } from './IconButton.js';
import { useT } from '../../lib/i18n.js';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** bottom sheet instead of centered modal */
  sheet?: boolean;
  /** a question: centred title, no close button (its own buttons answer it) */
  question?: boolean;
  /** room for a wide table on PC */
  roomy?: boolean;
}

/** Modal (centered) or Sheet (bottom) — both share the accessible Overlay base. */
export function Modal({ open, onClose, title, children, sheet, question, roomy }: Props) {
  const t = useT();
  const titleId = useId();
  return (
    <Overlay
      open={open}
      onClose={onClose}
      placement={sheet ? 'bottom' : 'center'}
      labelledBy={titleId}
      roomy={roomy}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 px-[18px] pb-2 pt-4">
        <h2
          id={titleId}
          className={
            question
              ? 'display modal-title flex-1 text-center [--fs:32px]'
              : 'display modal-title min-w-0 [--fs:32px]'
          }
        >
          {title}
        </h2>
        {!question && (
          <IconButton bare label={t('close')} onClick={onClose} className="-my-1.5 -mr-2">
            <X size={22} aria-hidden />
          </IconButton>
        )}
      </header>
      <div className="scroll-y min-h-0 flex-1 px-[18px] pb-[18px] pt-1">{children}</div>
    </Overlay>
  );
}

export function Sheet(props: Omit<Props, 'sheet'>) {
  return <Modal {...props} sheet />;
}
