import { ExternalLink, Pencil, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { t } from '../shared/i18n';
import { SimpleMarkdown } from '../shared/markdown';
import { isDue, isMastered } from '../shared/srs';
import { sanitizeHttpUrl } from '../shared/storage';
import { speakText } from '../shared/tts';
import type { UILanguage, VocabItem } from '../shared/types';

interface VocabCardProps {
  item: VocabItem;
  lang: UILanguage;
  expanded: boolean;
  onToggleExpand: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function VocabCard({
  item,
  lang,
  expanded,
  onToggleExpand,
  onEdit,
  onDelete,
}: VocabCardProps) {
  const due = isDue(item);
  const mastered = isMastered(item);
  const safeSourceUrl = sanitizeHttpUrl(item.sourceUrl);
  const daysLeft = Math.max(
    1,
    Math.ceil((item.srs.dueAt - Date.now()) / (24 * 60 * 60 * 1000)),
  );

  return (
    <article className="apple-card p-3.5 space-y-2 transition-all">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4 className="text-[14.5px] font-semibold leading-snug break-words">
              {item.text}
            </h4>
            {item.partOfSpeech && (
              <span className="rounded-md bg-black/[0.05] dark:bg-white/[0.1] px-1.5 py-0.5 text-[10.5px] font-medium text-[#6e6e73] dark:text-[#d1d1d6]">
                {item.partOfSpeech}
              </span>
            )}
            {mastered ? (
              <span className="rounded-full bg-[#34c759]/15 px-2 py-0.5 text-[10.5px] font-medium text-[#248a3d] dark:text-[#30d158]">
                {t(lang, 'masteredBadge')}
              </span>
            ) : due ? (
              <span className="rounded-full bg-apple-blue/15 px-2 py-0.5 text-[10.5px] font-medium text-apple-blue dark:text-[#409cff]">
                {t(lang, 'dueNow')}
              </span>
            ) : (
              <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2 py-0.5 text-[10.5px] font-medium text-[#86868b]">
                {t(lang, 'dueInDays', { days: daysLeft })}
              </span>
            )}
          </div>
          {item.phonetic && (
            <p className="font-mono text-[11.5px] text-[#86868b] mt-0.5">{item.phonetic}</p>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              void speakText(item.text, { audioUrl: item.audioUrl, lang: item.detectedLang })
            }
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#6e6e73] dark:text-[#a1a1a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
            title={t(lang, 'listen')}
            aria-label={t(lang, 'listen')}
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#6e6e73] dark:text-[#a1a1a6] hover:bg-black/[0.06] dark:hover:bg-white/[0.1]"
            title={t(lang, 'edit')}
            aria-label={t(lang, 'edit')}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#6e6e73] dark:text-[#a1a1a6] hover:bg-red-500/10 hover:text-red-500"
            title={t(lang, 'delete')}
            aria-label={t(lang, 'delete')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Translation */}
      <p className="text-[13.5px] text-[#1d1d1f] dark:text-[#e5e5ea] leading-snug whitespace-pre-wrap break-words">
        {item.translation}
      </p>

      {/* Context sentence */}
      {item.context && (
        <p className="text-[12px] text-[#6e6e73] dark:text-[#a1a1a6] italic border-l-2 border-black/[0.1] dark:border-white/[0.15] pl-2.5 leading-relaxed">
          “{item.context}”
        </p>
      )}

      {/* AI Note & Source footer */}
      {(item.aiNote || safeSourceUrl) && (
        <div className="pt-1 flex items-center justify-between gap-2">
          {item.aiNote ? (
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-apple-blue dark:text-apple-blue-dark hover:underline"
            >
              <Sparkles className="h-3 w-3" />
              {t(lang, 'fieldAINote')}
            </button>
          ) : (
            <span />
          )}

          {safeSourceUrl && (
            <a
              href={safeSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white truncate max-w-[180px]"
            >
              <span className="truncate">{item.sourceTitle || safeSourceUrl}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          )}
        </div>
      )}

      {expanded && item.aiNote && (
        <div className="mt-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] p-3">
          <SimpleMarkdown content={item.aiNote} />
        </div>
      )}
    </article>
  );
}
