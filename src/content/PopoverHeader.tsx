import { Bookmark, BookmarkCheck, Volume2 } from 'lucide-react';
import { t } from '../shared/i18n';
import { speakText } from '../shared/tts';
import type { FastLookupResult, UILanguage } from '../shared/types';

interface PopoverHeaderProps {
  text: string;
  fastResult: FastLookupResult | null;
  isSaved: boolean;
  lang: UILanguage;
  onToggleSave: () => void;
}

export function PopoverHeader({
  text,
  fastResult,
  isSaved,
  lang,
  onToggleSave,
}: PopoverHeaderProps) {
  const saveLabel = isSaved ? t(lang, 'savedInNotebook') : t(lang, 'saveToNotebook');
  const trimmed = text.trim();
  const isSentence =
    trimmed.length > 42 || trimmed.includes('\n') || trimmed.split(/\s+/).length > 4;
  const phonetic = fastResult?.dictionary?.phonetic ?? fastResult?.phonetic;
  const phonetics = fastResult?.phonetics?.slice(0, 3);
  const level = fastResult?.level;
  const lemma = fastResult?.lemma;

  return (
    <div className="shrink-0 flex items-start justify-between gap-3 px-4 pt-3 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.07]">
      <div className="min-w-0 flex-1">
        <div className="flex items-center flex-wrap gap-1.5">
          <h3
            className={
              isSentence
                ? 'text-[13px] font-normal text-[#515154] dark:text-[#a1a1a6] leading-relaxed line-clamp-2 break-words'
                : 'text-[16px] font-semibold tracking-[-0.015em] text-[#1d1d1f] dark:text-[#f5f5f7] leading-snug line-clamp-2 break-words'
            }
          >
            {text}
          </h3>
          {lemma && (
            <span className="text-[11.5px] font-medium text-[#6e6e73] dark:text-[#8e8e93]">
              → {lemma}
            </span>
          )}
          {level && (
            <span className="inline-flex items-center rounded-md border border-[#007aff]/25 dark:border-[#409cff]/30 bg-[#007aff]/10 dark:bg-[#0a84ff]/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#0066d6] dark:text-[#66b0ff] leading-none">
              {level.system} {level.value}
            </span>
          )}
        </div>

        {phonetics && phonetics.length > 0 ? (
          <div className="mt-1 flex items-center flex-wrap gap-x-2.5 gap-y-1 max-h-[44px] overflow-hidden">
            {phonetics.map((p, idx) => (
              <span
                key={`${p.accent ?? ''}-${p.text}-${idx}`}
                className="inline-flex items-center gap-1 font-mono text-[11.5px] text-[#6e6e73] dark:text-[#8e8e93] max-w-full min-w-0"
              >
                {p.accent && (
                  <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[#86868b] shrink-0">
                    {p.accent}
                  </span>
                )}
                <span className="truncate">{p.text}</span>
                {p.audioUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      void speakText(lemma ?? text, {
                        audioUrl: p.audioUrl,
                        lang: fastResult?.detectedLang,
                      })
                    }
                    title={t(lang, 'listen')}
                    aria-label={`${t(lang, 'listen')} ${p.accent ?? ''}`.trim()}
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[#6e6e73] dark:text-[#98989f] hover:text-[#007aff] dark:hover:text-[#409cff] transition-colors cursor-pointer"
                  >
                    <Volume2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        ) : (
          phonetic && (
            <span
              className={`mt-0.5 font-mono text-[12px] text-[#6e6e73] dark:text-[#8e8e93] break-words ${
                isSentence ? 'line-clamp-1' : 'line-clamp-2'
              }`}
            >
              {phonetic}
            </span>
          )
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0 -mt-0.5">
        <button
          type="button"
          onClick={() =>
            void speakText(text, {
              audioUrl: fastResult?.dictionary?.audioUrl,
              lang: fastResult?.detectedLang,
            })
          }
          title={t(lang, 'listen')}
          aria-label={t(lang, 'listen')}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7] transition-colors cursor-pointer"
        >
          <Volume2 className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleSave}
          title={saveLabel}
          aria-label={saveLabel}
          className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
            isSaved
              ? 'bg-[#007aff]/12 dark:bg-[#0a84ff]/18 text-[#007aff] dark:text-[#409cff]'
              : 'text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
          }`}
        >
          {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
