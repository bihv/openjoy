import React from 'react';
import { X } from 'lucide-react';
import { t } from '../shared/i18n';
import type { UILanguage, VocabItem } from '../shared/types';

interface EditVocabModalProps {
  item: VocabItem;
  lang: UILanguage;
  onChange: (next: VocabItem) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function EditVocabModal({
  item,
  lang,
  onChange,
  onCancel,
  onSubmit,
}: EditVocabModalProps) {
  return (
    <form onSubmit={onSubmit} className="apple-card p-4 space-y-3 animate-apple-pop">
      <div className="flex items-center justify-between">
        <h3 className="text-[13.5px] font-semibold">{t(lang, 'editWordTitle')}</h3>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t(lang, 'close')}
          className="rounded-full p-1 text-[#86868b] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2.5">
        <div>
          <label className="block text-[11.5px] font-medium text-[#86868b] mb-1">
            {t(lang, 'fieldWord')}
          </label>
          <input
            type="text"
            required
            value={item.text}
            onChange={(e) => onChange({ ...item, text: e.target.value })}
            className="apple-input"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11.5px] font-medium text-[#86868b] mb-1">
              {t(lang, 'fieldTranslation')}
            </label>
            <input
              type="text"
              value={item.translation}
              onChange={(e) => onChange({ ...item, translation: e.target.value })}
              className="apple-input"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#86868b] mb-1">
              {t(lang, 'fieldPhonetic')}
            </label>
            <input
              type="text"
              value={item.phonetic ?? ''}
              onChange={(e) => onChange({ ...item, phonetic: e.target.value })}
              className="apple-input font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11.5px] font-medium text-[#86868b] mb-1">
            {t(lang, 'fieldContext')}
          </label>
          <textarea
            rows={2}
            value={item.context ?? ''}
            onChange={(e) => onChange({ ...item, context: e.target.value })}
            className="apple-input resize-none"
          />
        </div>
        <div>
          <label className="block text-[11.5px] font-medium text-[#86868b] mb-1">
            {t(lang, 'fieldAINote')}
          </label>
          <textarea
            rows={3}
            value={item.aiNote ?? ''}
            onChange={(e) => onChange({ ...item, aiNote: e.target.value })}
            className="apple-input resize-none"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="apple-btn-secondary">
          {t(lang, 'cancel')}
        </button>
        <button type="submit" className="apple-btn-primary">
          {t(lang, 'save')}
        </button>
      </div>
    </form>
  );
}
