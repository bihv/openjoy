import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Loader2, Volume2 } from 'lucide-react';
import { t } from './i18n';
import {
  localizeBadgeText,
  parseDeepDiveProgressive,
  parseDetectedPhrasesProgressive,
  parseExamplesProgressive,
  parseExplainProgressive,
  parseGrammarProgressive,
  parseReplyProgressive,
  parseRewriteProgressive,
  parseSimplerProgressive,
  parseSummariseProgressive,
} from './insights';
import { SimpleMarkdown } from './markdown';
import { speakText } from './tts';
import type { AIActionType, AIExampleItem, UILanguage } from './types';

interface StructuredAIViewProps {
  action: AIActionType;
  content: string;
  loading: boolean;
  lang: UILanguage;
  hideGrammarStatus?: boolean;
}

const OPTION_BADGE_STYLES = [
  'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-[#007aff]/12 text-[#0066d6] dark:bg-[#0a84ff]/22 dark:text-[#64b5ff]',
  'bg-violet-500/14 text-violet-700 dark:bg-violet-500/22 dark:text-violet-300',
];

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#007aff] dark:text-[#409cff]">
      {children}
    </div>
  );
}

function ExampleCard({
  item,
  lang,
  copyId,
  copiedKey,
  onCopy,
}: {
  item: AIExampleItem;
  lang: UILanguage;
  copyId: string;
  copiedKey: string | null;
  onCopy: (text: string, id: string) => void;
}) {
  return (
    <div className="group rounded-xl joydict-glass-card px-3 py-2 space-y-1">
      {item.context && (
        <span className="inline-flex items-center rounded-full bg-black/[0.05] dark:bg-white/[0.09] px-2 py-0.5 text-[10.5px] font-medium text-[#515154] dark:text-[#d1d1d6]">
          {localizeBadgeText(item.context, lang)}
        </span>
      )}
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed">
          {item.sentence}
        </p>
        <div className="flex items-center gap-0.5 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => void speakText(item.sentence)}
            title={t(lang, 'listen')}
            aria-label={t(lang, 'listen')}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onCopy(item.sentence, copyId)}
            title={t(lang, 'copy')}
            aria-label={t(lang, 'copy')}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
          >
            {copiedKey === copyId ? (
              <Check className="h-3.5 w-3.5 text-[#34c759]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
      {item.translation && (
        <p className="text-[12px] text-[#515154] dark:text-[#b4b4ba] leading-snug">
          {item.translation}
        </p>
      )}
    </div>
  );
}

/**
 * Unified renderer for all structured JSON AI actions (`explain`, `simpler`, `examples`,
 * `rewrite`, `reply`, `grammar`, `summarise`, `detect_phrase`, `deep_dive`).
 * Streams progressively and falls back gracefully to Markdown if a model returns plain text.
 */
export function StructuredAIView({
  action,
  content,
  loading,
  lang,
  hideGrammarStatus = false,
}: StructuredAIViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (textToCopy: string, key: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const parsedExplain = useMemo(
    () => (action === 'explain' ? parseExplainProgressive(content) : null),
    [action, content],
  );
  const parsedSimpler = useMemo(
    () => (action === 'simpler' ? parseSimplerProgressive(content) : null),
    [action, content],
  );
  const parsedExamples = useMemo(
    () => (action === 'examples' ? parseExamplesProgressive(content) : null),
    [action, content],
  );
  const parsedRewrite = useMemo(
    () => (action === 'rewrite' ? parseRewriteProgressive(content) : null),
    [action, content],
  );
  const parsedReply = useMemo(
    () => (action === 'reply' ? parseReplyProgressive(content) : null),
    [action, content],
  );
  const parsedGrammar = useMemo(
    () => (action === 'grammar' ? parseGrammarProgressive(content) : null),
    [action, content],
  );
  const parsedSummarise = useMemo(
    () => (action === 'summarise' ? parseSummariseProgressive(content) : null),
    [action, content],
  );
  const parsedPhrases = useMemo(
    () => (action === 'detect_phrase' ? parseDetectedPhrasesProgressive(content) : null),
    [action, content],
  );
  const parsedDeepDive = useMemo(
    () => (action === 'deep_dive' ? parseDeepDiveProgressive(content) : null),
    [action, content],
  );

  const streamingIndicator = loading ? (
    <div className="flex items-center gap-1.5 pt-1 text-[11.5px] text-[#6e6e73] dark:text-[#98989f]">
      <Loader2 className="h-3 w-3 animate-spin text-[#007aff] dark:text-[#409cff]" />
      <span>{t(lang, 'aiThinking')}</span>
    </div>
  ) : null;

  const loadingPlaceholder = (
    <div className="flex items-center gap-2 py-5 justify-center text-[13px] text-[#6e6e73] dark:text-[#a1a1a6]">
      <Loader2 className="h-4 w-4 animate-spin text-[#007aff] dark:text-[#409cff]" />
      <span>{t(lang, 'aiThinking')}</span>
    </div>
  );

  // 1. EXPLAIN
  if (action === 'explain') {
    if (parsedExplain) {
      return (
        <div className="space-y-3">
          {parsedExplain.meaning && (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiSecMeaning')}</SectionHeading>
              <div className="rounded-xl joydict-glass-card px-3 py-2.5 space-y-1">
                {parsedExplain.partOfSpeech && (
                  <span className="inline-flex items-center rounded-md bg-[#007aff]/10 dark:bg-[#0a84ff]/18 px-1.5 py-0.5 text-[10.5px] font-medium text-[#0066d6] dark:text-[#409cff]">
                    {localizeBadgeText(parsedExplain.partOfSpeech, lang)}
                  </span>
                )}
                <p className="text-[13.5px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed">
                  {parsedExplain.meaning}
                </p>
              </div>
            </section>
          )}

          {parsedExplain.grammarNotes.length > 0 && (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiSecGrammar')}</SectionHeading>
              <ul className="space-y-1 pl-4 list-disc marker:text-[#86868b] text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea]">
                {parsedExplain.grammarNotes.map((note, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {parsedExplain.examples.length > 0 && (
            <section className="space-y-1.5">
              <SectionHeading>{t(lang, 'aiSecExamples')}</SectionHeading>
              <div className="space-y-1.5">
                {parsedExplain.examples.map((ex, idx) => (
                  <ExampleCard
                    key={idx}
                    item={ex}
                    lang={lang}
                    copyId={`exp-${idx}`}
                    copiedKey={copiedKey}
                    onCopy={(txt, id) => void handleCopy(txt, id)}
                  />
                ))}
              </div>
            </section>
          )}

          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 2. SIMPLER
  if (action === 'simpler') {
    if (parsedSimpler) {
      return (
        <div className="space-y-2.5">
          {parsedSimpler.summary && (
            <p className="text-[13.5px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed">
              {parsedSimpler.summary}
            </p>
          )}

          {parsedSimpler.points.length > 0 && (
            <ul className="space-y-1 pl-4 list-disc marker:text-[#86868b] text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea]">
              {parsedSimpler.points.map((pt, idx) => (
                <li key={idx} className="leading-relaxed">
                  {pt}
                </li>
              ))}
            </ul>
          )}

          {parsedSimpler.example && (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiExampleLabel')}</SectionHeading>
              <ExampleCard
                item={parsedSimpler.example}
                lang={lang}
                copyId="simpler-ex"
                copiedKey={copiedKey}
                onCopy={(txt, id) => void handleCopy(txt, id)}
              />
            </section>
          )}

          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 3. EXAMPLES
  if (action === 'examples') {
    if (parsedExamples) {
      return (
        <div className="space-y-2">
          {parsedExamples.examples.map((ex, idx) => (
            <ExampleCard
              key={idx}
              item={ex}
              lang={lang}
              copyId={`ex-${idx}`}
              copiedKey={copiedKey}
              onCopy={(txt, id) => void handleCopy(txt, id)}
            />
          ))}
          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 4. REWRITE
  if (action === 'rewrite') {
    if (parsedRewrite && parsedRewrite.options.length > 0) {
      return (
        <div className="space-y-2">
          {parsedRewrite.options.map((opt, idx) => {
            const badgeStyle = OPTION_BADGE_STYLES[idx % OPTION_BADGE_STYLES.length];
            const copyId = `rw-${idx}`;
            return (
              <div
                key={`${opt.style}-${idx}`}
                className="group rounded-xl joydict-glass-card px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  {opt.style ? (
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                    >
                      {localizeBadgeText(opt.style, lang)}
                    </span>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-0.5 opacity-65 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void speakText(opt.text)}
                      title={t(lang, 'listen')}
                      aria-label={t(lang, 'listen')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(opt.text, copyId)}
                      title={t(lang, 'copy')}
                      aria-label={t(lang, 'copy')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedKey === copyId ? (
                        <Check className="h-3.5 w-3.5 text-[#34c759]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-[14px] font-medium text-[#1d1d1f] dark:text-white leading-snug">
                  {opt.text}
                </p>

                {opt.note && (
                  <p className="text-[12.5px] text-[#515154] dark:text-[#b4b4ba] leading-relaxed">
                    {opt.note}
                  </p>
                )}
              </div>
            );
          })}

          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 5. REPLY
  if (action === 'reply') {
    if (parsedReply && parsedReply.replies.length > 0) {
      return (
        <div className="space-y-2">
          {parsedReply.replies.map((item, idx) => {
            const badgeStyle = OPTION_BADGE_STYLES[idx % OPTION_BADGE_STYLES.length];
            const copyId = `rep-${idx}`;
            return (
              <div
                key={`${item.tone}-${idx}`}
                className="group rounded-xl joydict-glass-card px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  {item.tone ? (
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                    >
                      {localizeBadgeText(item.tone, lang)}
                    </span>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-0.5 opacity-65 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void speakText(item.text)}
                      title={t(lang, 'listen')}
                      aria-label={t(lang, 'listen')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.text, copyId)}
                      title={t(lang, 'copy')}
                      aria-label={t(lang, 'copy')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedKey === copyId ? (
                        <Check className="h-3.5 w-3.5 text-[#34c759]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-[13.5px] font-medium text-[#1d1d1f] dark:text-white leading-relaxed">
                  {item.text}
                </p>

                {item.intent && (
                  <p className="text-[12px] text-[#515154] dark:text-[#b4b4ba] leading-snug">
                    {item.intent}
                  </p>
                )}
              </div>
            );
          })}
          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 6. GRAMMAR (Verdict-First: Fix/Status -> Structure -> Notes -> Takeaways)
  if (action === 'grammar') {
    if (parsedGrammar) {
      return (
        <div className="space-y-3">
          {parsedGrammar.corrected ? (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiSecSuggestedFix')}</SectionHeading>
              <div className="group rounded-xl joydict-glass-card border-l-[3px] border-l-emerald-500 px-3 py-2 flex items-start justify-between gap-2">
                <p className="text-[13.5px] font-medium text-[#1d1d1f] dark:text-white leading-relaxed">
                  {parsedGrammar.corrected}
                </p>
                <div className="flex items-center gap-0.5 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => void speakText(parsedGrammar.corrected!)}
                    title={t(lang, 'listen')}
                    aria-label={t(lang, 'listen')}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(parsedGrammar.corrected!, 'gram-fix')}
                    title={t(lang, 'copy')}
                    aria-label={t(lang, 'copy')}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedKey === 'gram-fix' ? (
                      <Check className="h-3.5 w-3.5 text-[#34c759]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </section>
          ) : parsedGrammar.isNatural && !hideGrammarStatus ? (
            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{t(lang, 'aiSecNatural')}</span>
            </div>
          ) : null}

          {parsedGrammar.structure && (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiSecStructure')}</SectionHeading>
              <p className="text-[13px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed">
                {parsedGrammar.structure}
              </p>
            </section>
          )}

          {parsedGrammar.notes.length > 0 && (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiSecNotes')}</SectionHeading>
              <ul className="space-y-1 pl-4 list-disc marker:text-[#86868b] text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea]">
                {parsedGrammar.notes.map((n, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {n}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {parsedGrammar.takeaways.length > 0 && (
            <section className="space-y-1">
              <SectionHeading>{t(lang, 'aiSecTakeaways')}</SectionHeading>
              <div className="rounded-xl bg-[#007aff]/[0.07] dark:bg-[#0a84ff]/[0.12] border border-[#007aff]/15 dark:border-[#0a84ff]/20 px-3 py-2">
                <ul className="space-y-1 pl-4 list-disc marker:text-[#007aff] dark:marker:text-[#409cff] text-[12.5px] text-[#2c2c2e] dark:text-[#e5e5ea]">
                  {parsedGrammar.takeaways.map((tk, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {tk}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 7. SUMMARISE
  if (action === 'summarise') {
    if (parsedSummarise) {
      return (
        <div className="space-y-3">
          {parsedSummarise.summary && (
            <p className="text-[13.5px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed">
              {parsedSummarise.summary}
            </p>
          )}

          {parsedSummarise.keyPoints.length > 0 && (
            <section className="space-y-1.5">
              <SectionHeading>{t(lang, 'aiSecKeyPoints')}</SectionHeading>
              <ul className="space-y-1.5 pl-4 list-disc marker:text-[#86868b] text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea]">
                {parsedSummarise.keyPoints.map((kp, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {kp.title ? (
                      <>
                        <strong className="font-semibold text-[#1d1d1f] dark:text-white">
                          {kp.title}:
                        </strong>{' '}
                        {kp.detail}
                      </>
                    ) : (
                      kp.detail
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 8. DETECT PHRASE
  if (action === 'detect_phrase') {
    if (parsedPhrases && parsedPhrases.phrases.length > 0) {
      return (
        <div className="space-y-2">
          {parsedPhrases.phrases.map((item, idx) => {
            const copyId = `ph-${idx}`;
            return (
              <div
                key={`${item.phrase}-${idx}`}
                className="group rounded-xl joydict-glass-card border-l-[3px] border-l-[#007aff] dark:border-l-[#0a84ff] px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
                    <span className="text-[14px] font-semibold text-[#1d1d1f] dark:text-white">
                      {item.phrase}
                    </span>
                    {item.phonetic && (
                      <span className="font-mono text-[11.5px] text-[#6e6e73] dark:text-[#98989f]">
                        {item.phonetic}
                      </span>
                    )}
                    {item.category && (
                      <span className="inline-flex items-center rounded-md bg-[#007aff]/10 dark:bg-[#0a84ff]/18 px-1.5 py-0.5 text-[10.5px] font-medium text-[#0066d6] dark:text-[#409cff]">
                        {localizeBadgeText(item.category, lang)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void speakText(item.phrase)}
                      title={t(lang, 'listen')}
                      aria-label={t(lang, 'listen')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.phrase, copyId)}
                      title={t(lang, 'copy')}
                      aria-label={t(lang, 'copy')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedKey === copyId ? (
                        <Check className="h-3.5 w-3.5 text-[#34c759]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <p className="text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea] leading-relaxed">
                  {item.meaning}
                </p>

                {item.example && (
                  <div className="rounded-lg bg-black/[0.03] dark:bg-white/[0.045] px-2.5 py-1.5 space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12px] leading-relaxed text-[#3a3a3c] dark:text-[#d1d1d6]">
                        <span className="font-semibold text-[#6e6e73] dark:text-[#98989f] mr-1">
                          {t(lang, 'aiExampleLabel')}:
                        </span>
                        <em className="italic">{item.example}</em>
                      </p>
                      <button
                        type="button"
                        onClick={() => void speakText(item.example!)}
                        title={t(lang, 'listen')}
                        aria-label={t(lang, 'listen')}
                        className="shrink-0 mt-0.5 flex h-5 w-5 items-center justify-center rounded text-[#6e6e73] dark:text-[#98989f] hover:text-[#007aff] dark:hover:text-[#409cff] transition-colors cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3" />
                      </button>
                    </div>
                    {item.exampleTranslation && (
                      <p className="text-[11.5px] text-[#6e6e73] dark:text-[#98989f] leading-snug">
                        {item.exampleTranslation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // 9. DEEP DIVE (with native HTML comparison table)
  if (action === 'deep_dive') {
    if (parsedDeepDive) {
      return (
        <div className="space-y-3.5">
          {parsedDeepDive.nuances.length > 0 && (
            <section className="space-y-1.5">
              <SectionHeading>{t(lang, 'aiSecNuance')}</SectionHeading>
              <ul className="space-y-1.5 pl-4 list-disc marker:text-[#86868b] text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea]">
                {parsedDeepDive.nuances.map((n, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {n.item ? (
                      <>
                        <strong className="font-semibold text-[#1d1d1f] dark:text-white">
                          {n.item}:
                        </strong>{' '}
                        {n.detail}
                      </>
                    ) : (
                      n.detail
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {parsedDeepDive.patterns.length > 0 && (
            <section className="space-y-1.5">
              <SectionHeading>{t(lang, 'aiSecPatterns')}</SectionHeading>
              <div className="space-y-1.5">
                {parsedDeepDive.patterns.map((p, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl joydict-glass-card px-3 py-2 space-y-0.5"
                  >
                    <p className="font-mono text-[12.5px] font-semibold text-[#1d1d1f] dark:text-white">
                      {p.pattern}
                    </p>
                    {p.note && (
                      <p className="text-[12px] text-[#515154] dark:text-[#b4b4ba] leading-snug">
                        {p.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {parsedDeepDive.comparisons.length > 0 && (
            <section className="space-y-1.5">
              <SectionHeading>{t(lang, 'aiSecCompare')}</SectionHeading>
              <div className="overflow-x-auto rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/55 dark:bg-white/[0.03]">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-black/[0.08] dark:border-white/[0.1] bg-black/[0.035] dark:bg-white/[0.06]">
                      <th className="px-2.5 py-2 font-semibold text-[#1d1d1f] dark:text-white">
                        {t(lang, 'aiSecComparePair')}
                      </th>
                      <th className="px-2.5 py-2 font-semibold text-[#1d1d1f] dark:text-white">
                        {t(lang, 'aiSecCompareDiff')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                    {parsedDeepDive.comparisons.map((cmp, idx) => (
                      <tr
                        key={idx}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="px-2.5 py-2 align-top font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">
                          {cmp.pair}
                        </td>
                        <td className="px-2.5 py-2 align-top text-[#3a3a3c] dark:text-[#d1d1d6] leading-relaxed">
                          {cmp.difference}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {parsedDeepDive.pitfalls.length > 0 && (
            <section className="space-y-1.5">
              <SectionHeading>{t(lang, 'aiSecPitfalls')}</SectionHeading>
              <ul className="space-y-1 pl-4 list-disc marker:text-[#86868b] text-[13px] text-[#2c2c2e] dark:text-[#e5e5ea]">
                {parsedDeepDive.pitfalls.map((pf, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {pf}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {streamingIndicator}
        </div>
      );
    }
    if (loading) return loadingPlaceholder;
  }

  // Fallback for non-JSON responses (e.g. quirky custom/local models)
  if (!content.trim()) {
    return loading ? loadingPlaceholder : null;
  }

  return (
    <div className="space-y-2">
      <SimpleMarkdown content={content} />
      {loading && (
        <span className="inline-block h-3.5 w-1.5 rounded-full bg-[#007aff] dark:bg-[#409cff] animate-pulse" />
      )}
    </div>
  );
}
