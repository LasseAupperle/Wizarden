import { RotateCcw } from 'lucide-react';
import { useT } from '../lib/i18n.js';

/** Shown only in landscape on short screens — Wizarden is portrait-first (§19). */
export function RotateHint() {
  const t = useT();
  return (
    <div className="rotate-hint fixed inset-0 z-[80] flex-col items-center justify-center gap-3 bg-panel p-8 text-center text-ink">
      <RotateCcw size={48} aria-hidden />
      <p className="display [--fs:30px]">{t('rotateTitle')}</p>
      <p className="text-lg">{t('rotateBody')}</p>
    </div>
  );
}
