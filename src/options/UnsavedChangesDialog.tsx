import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { t } from '../shared/i18n';
import type { UILanguage } from '../shared/types';

interface UnsavedChangesDialogProps {
  open: boolean;
  saving: boolean;
  lang: UILanguage;
  onSaveAndSwitch: () => void;
  onDiscard: () => void;
  onStay: () => void;
}

export function UnsavedChangesDialog({
  open,
  saving,
  lang,
  onSaveAndSwitch,
  onDiscard,
  onStay,
}: UnsavedChangesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onStay();
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
      }}
      className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-2xl bg-white dark:bg-[#242428] p-0 text-[#1d1d1f] dark:text-[#f5f5f7] border border-black/[0.08] dark:border-white/15 shadow-apple-lg dark:shadow-apple-dark"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <h1 id={titleId} className="text-[15.5px] font-semibold tracking-[-0.015em]">
              {t(lang, 'unsavedChangesTitle')}
            </h1>
            <p id={descId} className="text-[13px] text-[#6e6e73] dark:text-[#a1a1a6] leading-relaxed">
              {t(lang, 'unsavedChangesDesc')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="inline-flex items-center justify-center rounded-xl px-3 py-2 text-[13px] font-medium text-apple-red dark:text-apple-red-dark hover:bg-apple-red/10 disabled:opacity-45 transition-colors"
          >
            {t(lang, 'discardChanges')}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              autoFocus
              disabled={saving}
              onClick={onStay}
              className="apple-btn-secondary px-3.5 py-2"
            >
              {t(lang, 'stayHere')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSaveAndSwitch}
              className="apple-btn-primary px-4 py-2"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t(lang, 'saveAndSwitch')}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
