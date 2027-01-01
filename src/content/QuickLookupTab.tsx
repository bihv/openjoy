import { useMemo } from 'react';
import { Check, Copy, Loader2, Settings } from 'lucide-react';
import { getTranslationProviderLabel } from '../shared/constants';
import { t } from '../shared/i18n';
import { parseTranslateProgressive } from '../shared/insights';
import { FormattedText } from '../shared/ui';
import type { FastLookupResult, UILanguage } from '../shared/types';
import { ExternalDictLinksBar } from './DefinitionTab';

interface AITranslateState {
  loading: boolean;
  content: string;
  error: string | null;
  noKey: boolean;
}

interface QuickLookupTabProps {
  loading: boolean;
  result: FastLookupResult | null;
  copiedTarget: 'fast' | 'ai' | null;
  onCopy: (text: string, target: 'fast' | 'ai') => void;
  aiTranslate: AITranslateState;
  onTranslateWithAI: () => void;
  onOpenSettings: () => void;
  lang: UILanguage;
}

export function QuickLookupTab({
  loading,
  result,
  copiedTarget,
  onCopy,
  aiTranslate,
  onTranslateWithAI,
  onOpenSettings,
  lang,
}: QuickLookupTabProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 justify-center text-[13px] text-[#6e6e73] dark:text-[#a1a1a6]">
        <Loader2 className="h-4 w-4 animate-spin text-[#6e6e73] dark:text-[#a1a1a6]" />
        <span>{t(lang, 'loading')}</span>
      </div>
    );
  }

  const dict = result?.dictionary;
  const providerLabel = getTranslationProviderLabel(dict?.provider ?? result?.provider);
  const aiTranslateActive =
    aiTranslate.loading ||
    Boolean(aiTranslate.content) ||
    Boolean(aiTranslate.error) ||
    aiTranslate.noKey;
  const parsedAITranslate = useMemo(
    () => parseTranslateProgressive(aiTranslate.content),
    [aiTranslate.content],
  );
  const aiTranslationText = parsedAITranslate
    ? parsedAITranslate.translation.trim()
    : !aiTranslate.loading && aiTranslate.content.trim() && !aiTranslate.content.trim().startsWith('{')
      ? aiTranslate.content.trim()
      : '';
  const aiTranslationNote = parsedAITranslate?.note;

  return (
    <>
      {/* Fast Translation Error */}
      {result?.error && !result.translation && (
        <div className="rounded-xl bg-red-500/10 px-3 py-2.5 text-[12.5px] text-red-600 dark:text-red-400">
          {result.error}
        </div>
      )}

      {/* Primary Fast Translation */}
      {result?.translation && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium tracking-[0.02em] text-[#6e6e73] dark:text-[#8e8e93]">
              {result.detectedLang.toUpperCase()} → {result.targetLang.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => onCopy(result.translation, 'fast')}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mr-1.5 text-[11px] font-medium text-[#6e6e73] dark:text-[#8e8e93] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              {copiedTarget === 'fast' ? (
                <>
                  <Check className="h-3 w-3 text-[#34c759]" />
                  <span>{t(lang, 'copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>{t(lang, 'copy')}</span>
                </>
              )}
            </button>
          </div>
          <FormattedText
            text={result.translation}
            className="text-[15px] font-normal text-[#1d1d1f] dark:text-[#f5f5f7] leading-[1.55] tracking-[-0.005em]"
            multiLineClassName="text-[14.5px] font-normal text-[#1d1d1f] dark:text-[#f5f5f7] leading-[1.6]"
          />
          {result.alternatives && result.alternatives.length > 0 && (
            <p className="pt-0.5 text-[12px] text-[#6e6e73] dark:text-[#98989f] leading-snug">
              <span className="font-medium text-[#86868b] mr-1">
                {t(lang, 'otherMeaningsLabel')}:
              </span>
              {result.alternatives.join(', ')}
            </p>
          )}
        </section>
      )}

      {/* Inline AI Translation CTA / Result */}
      {!aiTranslateActive ? (
        <button
          type="button"
          onClick={onTranslateWithAI}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-black/[0.07] dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.045] hover:bg-white/90 dark:hover:bg-white/[0.08] px-3 py-2 text-[12.5px] font-medium text-[#3a3a3c] dark:text-[#d1d1d6] hover:text-[#1d1d1f] dark:hover:text-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors cursor-pointer"
        >
          <span>{t(lang, 'aiTranslateBtn')}</span>
        </button>
      ) : aiTranslate.noKey ? (
        <div className="rounded-xl bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.07] px-3.5 py-3 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]">
              {t(lang, 'aiNoKeyTitle')}
            </p>
            <p className="text-[11.5px] text-[#6e6e73] dark:text-[#98989f] leading-snug mt-0.5">
              {t(lang, 'aiNoKeyDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#1d1d1f] dark:bg-[#f5f5f7] px-2.5 py-1.5 text-[11.5px] font-medium text-white dark:text-[#1d1d1f] hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Settings className="h-3 w-3" />
            <span>{t(lang, 'navSettings')}</span>
          </button>
        </div>
      ) : (
        <section className="rounded-xl joydict-glass-card px-3.5 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-[#6e6e73] dark:text-[#98989f]">
              {t(lang, 'aiTranslationLabel')}
            </span>
            {!aiTranslate.loading && aiTranslationText && (
              <button
                type="button"
                onClick={() => onCopy(aiTranslationText, 'ai')}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mr-1.5 text-[11px] font-medium text-[#6e6e73] dark:text-[#8e8e93] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
              >
                {copiedTarget === 'ai' ? (
                  <>
                    <Check className="h-3 w-3 text-[#34c759]" />
                    <span>{t(lang, 'copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>{t(lang, 'copy')}</span>
                  </>
                )}
              </button>
            )}
          </div>

          {aiTranslate.error ? (
            <div className="space-y-1.5 text-[12.5px] text-red-600 dark:text-red-400">
              <p>{aiTranslate.error}</p>
              <button
                type="button"
                onClick={onTranslateWithAI}
                className="text-[12px] font-semibold underline cursor-pointer"
              >
                {t(lang, 'retry')}
              </button>
            </div>
          ) : aiTranslate.loading && !aiTranslationText ? (
            <div className="flex items-center gap-2 py-0.5 text-[12.5px] text-[#6e6e73] dark:text-[#98989f]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6e6e73] dark:text-[#98989f]" />
              <span>{t(lang, 'aiTranslating')}</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <FormattedText
                text={aiTranslationText}
                className="text-[15px] font-normal text-[#1d1d1f] dark:text-[#f5f5f7] leading-[1.55] tracking-[-0.005em]"
                multiLineClassName="text-[14.5px] font-normal text-[#1d1d1f] dark:text-[#f5f5f7] leading-[1.6]"
                trailing={
                  aiTranslate.loading ? (
                    <span className="inline-block align-middle ml-1 h-3.5 w-1.5 rounded-full bg-[#8e8e93] animate-pulse" />
                  ) : null
                }
              />
              {aiTranslationNote && (
                <p className="text-[12px] italic text-[#515154] dark:text-[#b4b4ba] leading-relaxed">
                  {aiTranslationNote}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Bilingual Dictionary directly from the active translation provider */}
      {dict && dict.meanings.length > 0 && (
        <div className="space-y-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#a1a1a6]">
              {t(lang, 'dictionaryLabel')}
            </span>
            <span className="text-[10.5px] font-medium text-[#86868b]">
              {providerLabel}
            </span>
          </div>

          {dict.meanings.map((meaning, mIdx) => (
            <div key={mIdx} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d97706] dark:text-[#ffb340] shrink-0">
                  {meaning.localizedPartOfSpeech ?? meaning.partOfSpeech}
                </span>
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-black/[0.07] dark:bg-white/[0.08]"
                />
              </div>

              <div className="space-y-1.5 pl-0.5">
                {meaning.definitions.map((def, dIdx) => (
                  <div key={dIdx} className="leading-snug">
                    <p className="text-[13px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">
                      {def.definition}
                    </p>
                    {def.reverseTranslations && def.reverseTranslations.length > 0 && (
                      <p className="text-[11.5px] text-[#6e6e73] dark:text-[#98989f]">
                        {def.reverseTranslations.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* External Deep-Lookup Links */}
      {result && !result.error && (
        <ExternalDictLinksBar
          query={result.query}
          detectedLang={result.detectedLang}
          lang={lang}
        />
      )}
    </>
  );
}
