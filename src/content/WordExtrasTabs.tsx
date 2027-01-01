import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Files,
  Languages,
  ListTree,
  Loader2,
  MessageSquareText,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { TARGET_LANGUAGES } from '../shared/constants';
import { t } from '../shared/i18n';
import { requestTextBatchTranslation } from '../shared/lookupClient';
import { speakText } from '../shared/tts';
import { FormattedText } from '../shared/ui';
import type {
  SlangEntry,
  SynonymGroup,
  TargetLanguage,
  UILanguage,
  WordExample,
  WordFamilyTree,
} from '../shared/types';
import { ExternalDictLinksBar } from './DefinitionTab';

function LoadingState({ lang }: { lang: UILanguage }) {
  return (
    <div className="flex items-center gap-2 py-6 justify-center text-[13px] text-[#6e6e73] dark:text-[#a1a1a6]">
      <Loader2 className="h-4 w-4 animate-spin text-[#007aff] dark:text-[#409cff]" />
      <span>{t(lang, 'loading')}</span>
    </div>
  );
}

function EmptyState({
  icon,
  message,
  query,
  detectedLang,
  lang,
}: {
  icon: React.ReactNode;
  message: string;
  query: string;
  detectedLang: string;
  lang: UILanguage;
}) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-4 py-5 text-center space-y-1.5">
        <div className="mx-auto flex justify-center text-[#86868b]">{icon}</div>
        <p className="text-[12.5px] text-[#6e6e73] dark:text-[#a1a1a6]">{message}</p>
      </div>
      <ExternalDictLinksBar query={query} detectedLang={detectedLang} lang={lang} />
    </div>
  );
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedSentence({ text, highlight }: { text: string; highlight?: string }) {
  const term = highlight?.trim();
  if (!term || term.length < 2) {
    return <>{text}</>;
  }

  const regex = new RegExp(`(\\b${escapeRegExp(term)}\\w*\\b)`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) {
    return <>{text}</>;
  }

  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <strong key={idx} className="font-semibold text-[#0066d6] dark:text-[#409cff]">
            {part}
          </strong>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

interface SlangTabProps {
  loading: boolean;
  entries: SlangEntry[];
  query: string;
  detectedLang: string;
  lang: UILanguage;
}

export function SlangTab({ loading, entries, query, detectedLang, lang }: SlangTabProps) {
  if (loading) return <LoadingState lang={lang} />;

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] border-[1.5px] border-current text-[11px] font-bold">
            S
          </span>
        }
        message={t(lang, 'noSlangFound')}
        query={query}
        detectedLang={detectedLang}
        lang={lang}
      />
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#a1a1a6]">
          {t(lang, 'tabSlang')}
        </span>
        <span className="text-[10.5px] font-medium text-[#86868b]">
          {t(lang, 'slangSourceLabel')}
        </span>
      </div>

      {entries.map((entry, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#1d1d1f] dark:text-white">
              {entry.word}
            </span>
            {entry.source === 'wiktionary' && entry.thumbsUp === 0 ? (
              <span className="text-[10.5px] font-medium text-[#86868b]">
                {t(lang, 'slangSourceWiktionary')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#6e6e73] dark:text-[#a1a1a6]">
                <ThumbsUp className="h-3 w-3" />
                {entry.thumbsUp}
              </span>
            )}
          </div>
          <FormattedText
            text={entry.definition}
            className="text-[13px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-snug"
            multiLineClassName="text-[12.5px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed"
          />
          {entry.example && (
            <div className="border-l-2 border-[#007aff]/35 dark:border-[#0a84ff]/45 pl-2.5 pt-0.5">
              <FormattedText
                text={entry.example}
                className="text-[12px] italic text-[#515154] dark:text-[#b4b4ba] leading-snug"
                multiLineClassName="text-[12px] italic text-[#515154] dark:text-[#b4b4ba] leading-relaxed"
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

interface ExamplesTabProps {
  loading: boolean;
  examples: WordExample[];
  query: string;
  detectedLang: string;
  targetLang: TargetLanguage;
  lang: UILanguage;
}

export function ExamplesTab({
  loading,
  examples,
  query,
  detectedLang,
  targetLang,
  lang,
}: ExamplesTabProps) {
  const [showTranslated, setShowTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const reqIdRef = useRef(0);

  useEffect(() => {
    reqIdRef.current += 1;
    setShowTranslated(false);
    setTranslating(false);
    setTranslatedMap({});
  }, [query, targetLang]);

  if (loading) return <LoadingState lang={lang} />;

  if (examples.length === 0) {
    return (
      <EmptyState
        icon={<MessageSquareText className="h-5 w-5" />}
        message={t(lang, 'noExamplesFound')}
        query={query}
        detectedLang={detectedLang}
        lang={lang}
      />
    );
  }

  const baseDetected = detectedLang.toLowerCase().split('-')[0];
  const canTranslate =
    baseDetected !== targetLang &&
    (targetLang !== 'en' || examples.some((ex) => !ex.translation));
  const targetLangMeta = TARGET_LANGUAGES.find((item) => item.code === targetLang);
  const targetLangLabel = targetLangMeta
    ? lang === 'vi'
      ? targetLangMeta.labelVi
      : targetLangMeta.labelEn
    : targetLang.toUpperCase();

  const handleToggleTranslate = async () => {
    if (translating) return;
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    const texts = examples.map((ex) => ex.text.trim()).filter(Boolean);
    const missing = texts.filter((txt) => !translatedMap[txt]);
    if (missing.length === 0) {
      setShowTranslated(true);
      return;
    }
    const reqId = ++reqIdRef.current;
    setTranslating(true);
    try {
      const sourceLang = baseDetected && baseDetected !== 'auto' ? baseDetected : 'auto';
      const next = await requestTextBatchTranslation(texts, targetLang, sourceLang);
      if (reqId !== reqIdRef.current) return;
      setTranslatedMap((prev) => ({ ...prev, ...next }));
      setShowTranslated(true);
    } finally {
      if (reqId === reqIdRef.current) {
        setTranslating(false);
      }
    }
  };

  return (
    <div className="space-y-2.5">
      {canTranslate && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void handleToggleTranslate()}
            disabled={translating}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60 ${
              showTranslated
                ? 'bg-[#007aff]/12 dark:bg-[#0a84ff]/20 text-[#0066d6] dark:text-[#409cff]'
                : 'bg-black/[0.045] dark:bg-white/[0.07] text-[#515154] dark:text-[#c7c7cc] hover:bg-[#007aff]/10 dark:hover:bg-[#0a84ff]/18 hover:text-[#0066d6] dark:hover:text-[#409cff]'
            }`}
          >
            {translating ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Languages className="h-3 w-3" />
            )}
            <span>
              {translating
                ? t(lang, 'translatingToTarget')
                : showTranslated
                  ? t(lang, 'showOriginal')
                  : t(lang, 'translateToTarget', { lang: targetLangLabel })}
            </span>
          </button>
        </div>
      )}

      <ul className="space-y-2">
        {examples.map((ex, idx) => {
          const renderedTranslation = showTranslated
            ? translatedMap[ex.text.trim()] || ex.translation
            : ex.translation;
          return (
            <li
              key={idx}
              className="group flex items-start justify-between gap-2 rounded-xl bg-black/[0.035] dark:bg-white/[0.05] px-3 py-2 text-[13px] leading-relaxed text-[#1d1d1f] dark:text-[#f5f5f7]"
            >
              <div className="min-w-0 flex-1 break-words space-y-0.5">
                <p>
                  <HighlightedSentence text={ex.text} highlight={ex.highlight ?? query} />
                </p>
                {renderedTranslation && (
                  <p className="text-[12px] text-[#6e6e73] dark:text-[#98989f] leading-snug">
                    {renderedTranslation}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void speakText(ex.text, { lang: detectedLang })}
                title={t(lang, 'listen')}
                aria-label={t(lang, 'listen')}
                className="shrink-0 mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[#6e6e73] dark:text-[#a1a1a6] opacity-70 hover:opacity-100 hover:bg-black/[0.07] dark:hover:bg-white/10 hover:text-[#007aff] dark:hover:text-[#409cff] transition-all cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>

      <ExternalDictLinksBar query={query} detectedLang={detectedLang} lang={lang} />
    </div>
  );
}

interface SynonymsTabProps {
  loading: boolean;
  groups: SynonymGroup[];
  antonyms?: SynonymGroup[];
  query: string;
  detectedLang: string;
  lang: UILanguage;
  onSelectWord: (word: string) => void;
}

export function SynonymsTab({
  loading,
  groups,
  antonyms = [],
  query,
  detectedLang,
  lang,
  onSelectWord,
}: SynonymsTabProps) {
  if (loading) return <LoadingState lang={lang} />;

  if (groups.length === 0 && antonyms.length === 0) {
    return (
      <EmptyState
        icon={<Files className="h-5 w-5" />}
        message={t(lang, 'noSynonymsFound')}
        query={query}
        detectedLang={detectedLang}
        lang={lang}
      />
    );
  }

  return (
    <div className="space-y-3.5">
      <p className="text-[11px] text-[#86868b]">{t(lang, 'familyHint')}</p>

      {groups.map((group, gIdx) => (
        <div key={`syn-${gIdx}`} className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d97706] dark:text-[#ffb340] shrink-0">
              {group.localizedPartOfSpeech ?? group.partOfSpeech}
            </span>
            {group.register && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-700 dark:text-amber-300 shrink-0">
                {group.register}
              </span>
            )}
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.09]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {group.words.map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => onSelectWord(word)}
                className="rounded-full border border-black/[0.08] dark:border-white/[0.11] bg-black/[0.03] dark:bg-white/[0.06] hover:border-[#007aff]/45 dark:hover:border-[#409cff]/50 hover:bg-[#007aff]/10 dark:hover:bg-[#0a84ff]/20 px-2.5 py-1 text-[12.5px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] hover:text-[#0066d6] dark:hover:text-[#409cff] transition-colors cursor-pointer"
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      ))}

      {antonyms.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#a1a1a6]">
            {t(lang, 'antonymsLabel')}
          </span>
          {antonyms.map((group, gIdx) => (
            <div key={`ant-${gIdx}`} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400 shrink-0">
                  {group.localizedPartOfSpeech ?? group.partOfSpeech}
                </span>
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-black/[0.08] dark:bg-white/[0.09]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {group.words.map((word) => (
                  <button
                    key={word}
                    type="button"
                    onClick={() => onSelectWord(word)}
                    className="rounded-full border border-rose-500/20 dark:border-rose-400/25 bg-rose-500/[0.05] dark:bg-rose-400/[0.08] hover:border-rose-500/50 hover:bg-rose-500/12 px-2.5 py-1 text-[12.5px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] transition-colors cursor-pointer"
                  >
                    {word}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface FamilyTabProps {
  loading: boolean;
  tree: WordFamilyTree | null;
  query: string;
  detectedLang: string;
  lang: UILanguage;
  onSelectWord: (word: string) => void;
}

const SHORT_POS: Record<string, string> = {
  noun: 'n',
  verb: 'v',
  adjective: 'adj',
  adverb: 'adv',
};

export function FamilyTab({
  loading,
  tree,
  query,
  detectedLang,
  lang,
  onSelectWord,
}: FamilyTabProps) {
  if (loading) return <LoadingState lang={lang} />;

  if (!tree) {
    return (
      <EmptyState
        icon={<BookOpen className="h-5 w-5" />}
        message={t(lang, 'noFamilyFound')}
        query={query}
        detectedLang={detectedLang}
        lang={lang}
      />
    );
  }

  const currentLower = query.trim().toLowerCase();
  const rootIsCurrent = tree.root.word.toLowerCase() === currentLower;

  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-[#86868b]">{t(lang, 'familyHint')}</p>

      <div className="pt-0.5">
        {/* Root Node */}
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#007aff]/12 dark:bg-[#0a84ff]/20 text-[#007aff] dark:text-[#409cff]"
          >
            <ListTree className="h-4 w-4" />
          </span>

          <button
            type="button"
            onClick={() => {
              if (!rootIsCurrent) onSelectWord(tree.root.word);
            }}
            className={`group flex flex-1 min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
              rootIsCurrent
                ? 'bg-[#34c759]/12 dark:bg-[#30d158]/16 text-[#1e7e34] dark:text-[#4ade80] cursor-default'
                : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[#1d1d1f] dark:text-white cursor-pointer'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="text-[14px] font-semibold tracking-[-0.01em] truncate">
                {tree.root.word}
              </span>
              {rootIsCurrent && (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#007aff] dark:text-[#409cff]" />
              )}
            </span>

            <span className="flex items-center gap-1 shrink-0">
              <span className="rounded-md bg-black/[0.06] dark:bg-white/10 px-1.5 py-0.5 text-[10.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                {SHORT_POS[tree.root.partOfSpeech] ?? tree.root.partOfSpeech}
              </span>
              {!rootIsCurrent && (
                <ArrowUpRight className="h-3.5 w-3.5 text-[#86868b] opacity-0 group-hover:opacity-100 transition-opacity" />
              )}
            </span>
          </button>
        </div>

        {/* Tree Branches */}
        {tree.children.length > 0 && (
          <ul className="mt-0.5">
            {tree.children.map((node, idx) => {
              const isLast = idx === tree.children.length - 1;
              const isCurrent = node.word.toLowerCase() === currentLower;

              return (
                <li key={node.word} className="relative pl-9 py-[2px]">
                  {/* Vertical trunk */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-[13.5px] top-0 w-[1.5px] bg-black/[0.15] dark:bg-white/[0.18] ${
                      isLast ? 'h-[10px]' : 'bottom-0'
                    }`}
                  />
                  {/* Smooth curved branch elbow */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[13.5px] top-[8px] h-[11px] w-[18px] rounded-bl-[8px] border-l-[1.5px] border-b-[1.5px] border-black/[0.15] dark:border-white/[0.18]"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      if (!isCurrent) onSelectWord(node.word);
                    }}
                    className={`group flex w-full min-w-0 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                      isCurrent
                        ? 'bg-[#34c759]/12 dark:bg-[#30d158]/16 text-[#1e7e34] dark:text-[#4ade80] cursor-default'
                        : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-[#1d1d1f] dark:text-[#e5e5ea] cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[13.5px] truncate ${
                          isCurrent ? 'font-semibold' : 'font-normal'
                        }`}
                      >
                        {node.word}
                      </span>
                      {isCurrent && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#007aff] dark:text-[#409cff]" />
                      )}
                    </span>

                    <span className="flex items-center gap-1 shrink-0">
                      <span className="rounded-md bg-black/[0.05] dark:bg-white/[0.08] px-1.5 py-0.5 text-[10.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                        {SHORT_POS[node.partOfSpeech] ?? node.partOfSpeech}
                      </span>
                      {!isCurrent && (
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#86868b] opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
