import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkCheck,
  BookMarked,
  BookOpen,
  Check,
  Copy,
  Languages,
  Loader2,
  Moon,
  Pin,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { TARGET_LANGUAGES } from '../shared/constants';
import { t } from '../shared/i18n';
import { localizeBadgeText, parseInsightsProgressive } from '../shared/insights';
import { SimpleMarkdown } from '../shared/markdown';
import { speakText } from '../shared/tts';
import { JoyDictAppIcon } from '../shared/ui';
import type {
  InsightAlternativeLevel,
  InsightKeyLearningItem,
  InsightsData,
  TargetLanguage,
  UILanguage,
} from '../shared/types';

interface InsightsWindowProps {
  text: string;
  targetLang: TargetLanguage;
  lang: UILanguage;
  loading: boolean;
  rawContent: string;
  error: string | null;
  noKey: boolean;
  isDark: boolean;
  isPinned: boolean;
  isDragging: boolean;
  isSaved: boolean;
  savedTerms: Set<string>;
  toastMsg: string | null;
  windowRef: React.RefObject<HTMLDivElement>;
  style: React.CSSProperties;
  onDragStart: (e: React.PointerEvent<HTMLDivElement>) => void;
  onRegenerate: (nextTargetLang?: TargetLanguage) => void;
  onTogglePin: () => void;
  onToggleTheme: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onToggleSaveMain: (parsed: InsightsData | null) => void;
  onSaveKeyTerm: (item: InsightKeyLearningItem) => void;
  onLookupTerm: (term: string) => void;
}

const LEVEL_STYLES: Record<
  InsightAlternativeLevel,
  { badgeClass: string; labelKey: 'insightsLevelSimpler' | 'insightsLevelSame' | 'insightsLevelAdvanced' }
> = {
  simpler: {
    badgeClass: 'bg-emerald-500 dark:bg-emerald-500/90 text-white',
    labelKey: 'insightsLevelSimpler',
  },
  same: {
    badgeClass: 'bg-[#007aff] dark:bg-[#0a84ff] text-white',
    labelKey: 'insightsLevelSame',
  },
  advanced: {
    badgeClass: 'bg-violet-500 dark:bg-violet-500/90 text-white',
    labelKey: 'insightsLevelAdvanced',
  },
};

function renderHighlightedSentence(sentence: string, highlight?: string): React.ReactNode {
  if (!highlight) return sentence;
  const idx = sentence.toLowerCase().indexOf(highlight.toLowerCase());
  if (idx < 0) return sentence;
  const before = sentence.slice(0, idx);
  const match = sentence.slice(idx, idx + highlight.length);
  const after = sentence.slice(idx + highlight.length);
  return (
    <>
      {before}
      <strong className="font-semibold text-[#1d1d1f] dark:text-white">{match}</strong>
      {after}
    </>
  );
}

export function InsightsWindow({
  text,
  targetLang,
  lang,
  loading,
  rawContent,
  error,
  noKey,
  isDark,
  isPinned,
  isDragging,
  isSaved,
  savedTerms,
  toastMsg,
  windowRef,
  style,
  onDragStart,
  onRegenerate,
  onTogglePin,
  onToggleTheme,
  onClose,
  onOpenSettings,
  onToggleSaveMain,
  onSaveKeyTerm,
  onLookupTerm,
}: InsightsWindowProps) {
  const [activeSection, setActiveSection] = useState<'keyLearning' | 'alternatives'>('keyLearning');
  const [isTabsDocked, setIsTabsDocked] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [copiedAltIndex, setCopiedAltIndex] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const tabsSentinelRef = useRef<HTMLDivElement | null>(null);
  const keyLearningRef = useRef<HTMLElement | null>(null);
  const alternativesRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setActiveSection('keyLearning');
    setIsTabsDocked(false);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [text, targetLang]);

  const parsed = useMemo(() => parseInsightsProgressive(rawContent), [rawContent]);
  const showRawFallback = !loading && Boolean(rawContent.trim()) && !parsed;

  const pinLabel = isPinned ? t(lang, 'unpinPopover') : t(lang, 'pinPopover');
  const themeLabel = isDark ? t(lang, 'themeLight') : t(lang, 'themeDark');

  const scrollToSection = (section: 'keyLearning' | 'alternatives') => {
    setActiveSection(section);
    const targetEl = section === 'keyLearning' ? keyLearningRef.current : alternativesRef.current;
    if (targetEl && scrollRef.current) {
      const containerTop = scrollRef.current.getBoundingClientRect().top;
      const elTop = targetEl.getBoundingClientRect().top;
      const nextScrollTop = scrollRef.current.scrollTop + (elTop - containerTop) - 64;
      scrollRef.current.scrollTo({ top: Math.max(0, nextScrollTop), behavior: 'smooth' });
    }
  };

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const containerRect = scrollRef.current.getBoundingClientRect();

    if (tabsSentinelRef.current) {
      const sentinelTop = tabsSentinelRef.current.getBoundingClientRect().top;
      const docked = sentinelTop <= containerRect.top + 1;
      if (docked !== isTabsDocked) {
        setIsTabsDocked(docked);
      }
    }

    if (alternativesRef.current) {
      const altRect = alternativesRef.current.getBoundingClientRect();
      if (altRect.top - containerRect.top <= 115) {
        if (activeSection !== 'alternatives') setActiveSection('alternatives');
      } else if (activeSection !== 'keyLearning') {
        setActiveSection('keyLearning');
      }
    }
  };

  const handleCopyAlternative = async (sentence: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(sentence);
      setCopiedAltIndex(idx);
      window.setTimeout(() => {
        setCopiedAltIndex((cur) => (cur === idx ? null : cur));
      }, 1400);
    } catch {
      // ignore clipboard failure
    }
  };

  return (
    <div
      ref={windowRef}
      style={style}
      className={`fixed z-50 pointer-events-auto flex flex-col rounded-2xl joydict-glass text-[#1d1d1f] dark:text-[#f5f5f7] border border-white/50 dark:border-white/15 animate-apple-pop overflow-hidden ${
        isDragging ? 'select-none' : ''
      }`}
    >
      {/* Top Draggable Window Header */}
      <div
        onPointerDown={onDragStart}
        className={`shrink-0 flex items-center justify-between gap-2 px-4 h-[44px] bg-white/30 dark:bg-white/[0.02] border-b border-black/[0.06] dark:border-white/[0.08] select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-2">
            <JoyDictAppIcon className="h-[20px] w-[20px] shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.16)]" />
            <span className="text-[14px] font-semibold tracking-[-0.015em] text-[#1d1d1f] dark:text-[#f5f5f7]">
              {t(lang, 'insightsTitle')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onRegenerate()}
            disabled={loading}
            title={t(lang, 'insightsRegenerate')}
            aria-label={t(lang, 'insightsRegenerate')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onTogglePin}
            title={pinLabel}
            aria-label={pinLabel}
            aria-pressed={isPinned}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              isPinned
                ? 'bg-[#007aff]/14 dark:bg-[#0a84ff]/22 text-[#007aff] dark:text-[#409cff]'
                : 'text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] hover:text-[#1d1d1f] dark:hover:text-white'
            }`}
          >
            <Pin className={`h-3.5 w-3.5 ${isPinned ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={themeLabel}
            aria-label={themeLabel}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            title={t(lang, 'close')}
            aria-label={t(lang, 'close')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="joydict-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain"
      >
        {/* Source Quote + Context Translation Hero */}
        <div className="px-5 pt-4 pb-3 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="flex-1 min-w-0 rounded-xl border border-black/[0.06] dark:border-white/[0.07] border-l-[3px] border-l-[#007aff] dark:border-l-[#0a84ff] bg-white/70 dark:bg-white/[0.045] px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <p className="text-[14px] italic text-[#1d1d1f] dark:text-[#f5f5f7] leading-relaxed break-words">
                {text}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0 pt-0.5 relative">
              <button
                type="button"
                onClick={() => void speakText(text)}
                title={t(lang, 'listen')}
                aria-label={t(lang, 'listen')}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white/75 dark:bg-white/[0.08] text-[#515154] dark:text-[#d1d1d6] hover:text-[#007aff] dark:hover:text-[#409cff] hover:border-[#007aff]/40 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                title={t(lang, 'insightsTargetLang')}
                aria-label={t(lang, 'insightsTargetLang')}
                aria-expanded={langMenuOpen}
                className={`flex h-8 w-8 items-center justify-center rounded-full border shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer ${
                  langMenuOpen
                    ? 'border-[#007aff] bg-[#007aff]/12 text-[#007aff] dark:text-[#409cff]'
                    : 'border-black/[0.08] dark:border-white/[0.12] bg-white/75 dark:bg-white/[0.08] text-[#007aff] dark:text-[#409cff] hover:border-[#007aff]/40'
                }`}
              >
                <Languages className="h-4 w-4" />
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-9 z-20 w-40 rounded-xl joydict-glass-menu border border-white/50 dark:border-white/15 py-1"
                >
                  {TARGET_LANGUAGES.map((opt) => {
                    const selected = opt.code === targetLang;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLangMenuOpen(false);
                          if (opt.code !== targetLang) {
                            onRegenerate(opt.code);
                          }
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 text-[12.5px] transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#007aff]/10 text-[#007aff] dark:text-[#409cff] font-semibold'
                            : 'text-[#2c2c2e] dark:text-[#e5e5ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <span>{lang === 'vi' ? opt.labelVi : opt.labelEn}</span>
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* No AI Key State */}
          {noKey ? (
            <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.055] border border-black/[0.06] dark:border-white/[0.08] p-6 text-center space-y-3 my-2">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#007aff]/15 text-[#0066d6] dark:text-[#409cff]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="text-[14.5px] font-semibold text-[#1d1d1f] dark:text-white">
                  {t(lang, 'aiNoKeyTitle')}
                </p>
                <p className="text-[12.5px] text-[#515154] dark:text-[#b4b4ba] leading-relaxed">
                  {t(lang, 'insightsNoKeyDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#007aff] dark:bg-[#0a84ff] px-4 py-2 text-[13px] font-medium text-white hover:brightness-105 transition-all cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                {t(lang, 'openSettingsBtn')}
              </button>
            </div>
          ) : error ? (
            <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3 text-[13px] text-red-600 dark:text-red-400 space-y-2">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => onRegenerate()}
                className="text-[12.5px] font-semibold underline cursor-pointer"
              >
                {t(lang, 'retry')}
              </button>
            </div>
          ) : (
            <>
              {/* Contextual Translation */}
              {parsed?.translation ? (
                <p className="text-[15.5px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] leading-snug">
                  {parsed.translation}
                </p>
              ) : loading ? (
                <div className="h-5 w-2/3 rounded-md bg-black/[0.06] dark:bg-white/[0.08] animate-pulse" />
              ) : null}

              {/* Tone & Register Pills */}
              {parsed && parsed.tones.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {parsed.tones.map((tone, idx) => (
                    <span
                      key={`${tone}-${idx}`}
                      className="inline-flex items-center rounded-full bg-white/75 dark:bg-white/[0.09] border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-0.5 text-[11.5px] font-medium text-[#515154] dark:text-[#d1d1d6]"
                    >
                      {localizeBadgeText(tone, lang)}
                    </span>
                  ))}
                </div>
              )}

              {/* Contextual Grammar/Usage Explanation */}
              {parsed?.explanation ? (
                <p className="text-[13px] italic text-[#515154] dark:text-[#b4b4ba] leading-relaxed">
                  {parsed.explanation}
                </p>
              ) : loading ? (
                <div className="space-y-1.5 pt-0.5">
                  <div className="h-3.5 w-full rounded bg-black/[0.05] dark:bg-white/[0.07] animate-pulse" />
                  <div className="h-3.5 w-4/5 rounded bg-black/[0.05] dark:bg-white/[0.07] animate-pulse" />
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Scroll sentinel right above the sticky segmented control */}
        {!noKey && !error && !showRawFallback && (
          <>
            <div ref={tabsSentinelRef} aria-hidden="true" className="h-px w-full" />
            <div
              className={`sticky top-0 z-20 px-5 transition-all duration-200 border-b ${
                isTabsDocked
                  ? 'joydict-tabs-docked py-2 border-black/[0.07] dark:border-white/[0.09]'
                  : 'bg-transparent py-1 border-transparent'
              }`}
            >
              <div
                role="tablist"
                aria-label={t(lang, 'insightsTitle')}
                className="relative grid grid-cols-2 rounded-full p-[3px] joydict-segmented-track select-none"
              >
                <div
                  aria-hidden="true"
                  style={{
                    transform:
                      activeSection === 'keyLearning' ? 'translateX(0%)' : 'translateX(100%)',
                  }}
                  className="joydict-segmented-thumb pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] w-[calc(50%-3px)] rounded-full"
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'keyLearning'}
                  onClick={() => scrollToSection('keyLearning')}
                  className={`relative z-10 py-[6px] px-3 rounded-full text-[12.5px] tracking-[-0.01em] transition-colors cursor-pointer ${
                    activeSection === 'keyLearning'
                      ? 'font-semibold text-[#1d1d1f] dark:text-white'
                      : 'font-medium text-[#515154] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                  }`}
                >
                  {t(lang, 'insightsTabKeyLearning')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'alternatives'}
                  onClick={() => scrollToSection('alternatives')}
                  className={`relative z-10 py-[6px] px-3 rounded-full text-[12.5px] tracking-[-0.01em] transition-colors cursor-pointer ${
                    activeSection === 'alternatives'
                      ? 'font-semibold text-[#1d1d1f] dark:text-white'
                      : 'font-medium text-[#515154] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
                  }`}
                >
                  {t(lang, 'insightsTabAlternatives')}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Structured Insights Body */}
        {!noKey && !error && (
          <div className="px-5 py-4 space-y-5">
            {showRawFallback ? (
              <div className="rounded-xl bg-black/[0.025] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-4">
                <SimpleMarkdown content={rawContent} />
              </div>
            ) : (
              <>
                {/* Section 1: KEY LEARNING */}
                <section ref={keyLearningRef} className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73] dark:text-[#98989f]">
                    <BookOpen className="h-3.5 w-3.5 text-[#007aff] dark:text-[#409cff]" />
                    <span>{t(lang, 'insightsSectionKeyLearning')}</span>
                  </div>

                  {parsed && parsed.keyLearning.length > 0 ? (
                    <div className="space-y-2">
                      {parsed.keyLearning.map((item, idx) => {
                        const termKey = item.term.trim().toLowerCase();
                        const termSaved = savedTerms.has(termKey);
                        return (
                          <div
                            key={`${item.term}-${idx}`}
                            className="group rounded-xl joydict-glass-card border-l-[3px] border-l-[#007aff] dark:border-l-[#0a84ff] px-3.5 py-2.5 transition-colors hover:bg-white/90 dark:hover:bg-white/[0.07]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onLookupTerm(item.term)}
                                  title={t(lang, 'insightsLookupTerm')}
                                  className="text-[14.5px] font-semibold text-[#1d1d1f] dark:text-white hover:text-[#007aff] dark:hover:text-[#409cff] transition-colors cursor-pointer text-left"
                                >
                                  {item.term}
                                </button>
                                {item.phonetic && (
                                  <span className="font-mono text-[12px] text-[#6e6e73] dark:text-[#98989f]">
                                    {item.phonetic}
                                  </span>
                                )}
                                {item.partOfSpeech && (
                                  <span className="inline-flex items-center rounded-md bg-[#007aff]/10 dark:bg-[#0a84ff]/18 px-1.5 py-0.5 text-[11px] font-medium text-[#0066d6] dark:text-[#409cff]">
                                    {localizeBadgeText(item.partOfSpeech, lang)}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => void speakText(item.term)}
                                  title={t(lang, 'listen')}
                                  aria-label={t(lang, 'listen')}
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onLookupTerm(item.term)}
                                  title={t(lang, 'insightsLookupTerm')}
                                  aria-label={t(lang, 'insightsLookupTerm')}
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  <Search className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSaveKeyTerm(item)}
                                  title={termSaved ? t(lang, 'saved') : t(lang, 'insightsSaveTerm')}
                                  aria-label={termSaved ? t(lang, 'saved') : t(lang, 'insightsSaveTerm')}
                                  className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer ${
                                    termSaved
                                      ? 'text-[#007aff] dark:text-[#409cff] bg-[#007aff]/10 dark:bg-[#0a84ff]/20'
                                      : 'text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white'
                                  }`}
                                >
                                  {termSaved ? (
                                    <BookmarkCheck className="h-3.5 w-3.5" />
                                  ) : (
                                    <Bookmark className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <p className="mt-1 text-[13px] text-[#3a3a3c] dark:text-[#d1d1d6] leading-relaxed">
                              {item.meaning}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : loading ? (
                    <div className="space-y-2">
                      {[0, 1].map((i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] border-l-[3px] border-l-[#007aff]/40 bg-black/[0.015] dark:bg-white/[0.025] p-3.5 space-y-2 animate-pulse"
                        >
                          <div className="h-4 w-36 rounded bg-black/[0.07] dark:bg-white/[0.09]" />
                          <div className="h-3.5 w-3/4 rounded bg-black/[0.05] dark:bg-white/[0.06]" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-[#86868b]">
                      {t(lang, 'insightsEmptyKeyLearning')}
                    </p>
                  )}
                </section>

                {/* Section 2: SENTENCE ALTERNATIVES */}
                <section ref={alternativesRef} className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73] dark:text-[#98989f]">
                    <ArrowLeftRight className="h-3.5 w-3.5 text-[#007aff] dark:text-[#409cff]" />
                    <span>{t(lang, 'insightsSectionAlternatives')}</span>
                  </div>

                  {parsed && parsed.alternatives.length > 0 ? (
                    <div className="space-y-2.5">
                      {parsed.alternatives.map((alt, idx) => {
                        const styleMeta = LEVEL_STYLES[alt.level];
                        return (
                          <div
                            key={`${alt.level}-${idx}`}
                            className="group rounded-xl joydict-glass-card px-4 py-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.01em] ${styleMeta.badgeClass}`}
                              >
                                {t(lang, styleMeta.labelKey)}
                              </span>

                              <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => void speakText(alt.sentence)}
                                  title={t(lang, 'listen')}
                                  aria-label={t(lang, 'listen')}
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyAlternative(alt.sentence, idx)}
                                  title={t(lang, 'copy')}
                                  aria-label={t(lang, 'copy')}
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#6e6e73] dark:text-[#98989f] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  {copiedAltIndex === idx ? (
                                    <Check className="h-3.5 w-3.5 text-[#34c759]" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <p className="text-[14.5px] text-[#1d1d1f] dark:text-[#f5f5f7] leading-snug">
                              {renderHighlightedSentence(alt.sentence, alt.highlight)}
                            </p>

                            {alt.translation && (
                              <p className="text-[13px] text-[#3a3a3c] dark:text-[#d1d1d6] leading-snug">
                                {alt.translation}
                              </p>
                            )}

                            {alt.mapping && (
                              <p className="text-[12px] italic text-[#6e6e73] dark:text-[#98989f]">
                                {alt.mapping}
                              </p>
                            )}

                            {alt.note && (
                              <p className="text-[12.5px] text-[#515154] dark:text-[#b4b4ba] leading-relaxed">
                                {alt.note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : loading ? (
                    <div className="space-y-2.5">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-black/[0.015] dark:bg-white/[0.025] p-3.5 space-y-2 animate-pulse"
                        >
                          <div className="h-4 w-20 rounded-full bg-black/[0.07] dark:bg-white/[0.09]" />
                          <div className="h-4 w-5/6 rounded bg-black/[0.06] dark:bg-white/[0.08]" />
                          <div className="h-3.5 w-2/3 rounded bg-black/[0.05] dark:bg-white/[0.06]" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-[#86868b]">
                      {t(lang, 'insightsEmptyAlternatives')}
                    </p>
                  )}
                </section>

                {/* Subtle bottom streaming status while generating */}
                {loading && (
                  <div className="flex items-center justify-center gap-2 pt-1 pb-2 text-[12px] text-[#6e6e73] dark:text-[#98989f]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007aff] dark:text-[#409cff]" />
                    <span>{t(lang, 'insightsAnalyzing')}</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Inline Toast Banner */}
      {toastMsg && (
        <div className="shrink-0 px-4 py-1.5 bg-[#1d1d1f]/90 dark:bg-white/90 text-white dark:text-[#1d1d1f] text-[12px] font-medium text-center">
          {toastMsg}
        </div>
      )}

      {/* Sticky Footer Bar (Save to Notebook + Save Word button) */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 bg-white/30 dark:bg-white/[0.02] border-t border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12px] text-[#6e6e73] dark:text-[#98989f] shrink-0">
            {t(lang, 'insightsSaveTo')}
          </span>
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/75 dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-1 text-[12.5px] font-medium text-[#2c2c2e] dark:text-[#e5e5ea] truncate">
            <BookMarked className="h-3.5 w-3.5 text-[#6e6e73] dark:text-[#98989f] shrink-0" />
            <span className="truncate">{t(lang, 'insightsDefaultNotebook')}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleSaveMain(parsed)}
          className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
            isSaved
              ? 'bg-[#007aff]/14 dark:bg-[#0a84ff]/22 text-[#0066d6] dark:text-[#409cff] hover:bg-[#007aff]/20'
              : 'bg-[#007aff] dark:bg-[#0a84ff] text-white hover:brightness-110 active:scale-[0.98] shadow-sm'
          }`}
        >
          {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          <span>{isSaved ? t(lang, 'insightsSavedWord') : t(lang, 'insightsSaveWord')}</span>
        </button>
      </div>
    </div>
  );
}
