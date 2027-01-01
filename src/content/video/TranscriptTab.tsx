import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownCircle, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { t } from '../../shared/i18n';
import type { UILanguage } from '../../shared/types';
import type { AnchorRect } from '../selection';
import { formatTimestamp, tokenizeSubtitleLine } from './subtitleParser';
import type { SubtitleCue } from './types';

interface TranscriptTabProps {
  cues: SubtitleCue[];
  activeCueIndex: number;
  loading: boolean;
  showSecondary: boolean;
  blurSecondary: boolean;
  lang: UILanguage;
  onSeekToCue: (cue: SubtitleCue) => void;
  onWordLookup: (word: string, cue: SubtitleCue, rect: AnchorRect) => void;
  onExplainCue: (cue: SubtitleCue, rect: AnchorRect) => void;
}

export function TranscriptTab({
  cues,
  activeCueIndex,
  loading,
  showSecondary,
  blurSecondary,
  lang,
  onSeekToCue,
  onWordLookup,
  onExplainCue,
}: TranscriptTabProps) {
  const [query, setQuery] = useState('');
  const [userScrolling, setUserScrolling] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const programmaticScrollRef = useRef(false);
  const scrollIdleTimerRef = useRef<number | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredCues = useMemo(() => {
    if (!normalizedQuery) return cues;
    return cues.filter(
      (cue) =>
        cue.text.toLowerCase().includes(normalizedQuery) ||
        (cue.translation && cue.translation.toLowerCase().includes(normalizedQuery)),
    );
  }, [cues, normalizedQuery]);

  // Auto-scroll active cue smoothly when user isn't manually browsing or searching
  useEffect(() => {
    if (normalizedQuery || userScrolling || activeCueIndex < 0) return;
    const rowEl = rowRefs.current.get(activeCueIndex);
    const container = listRef.current;
    if (!rowEl || !container) return;

    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const targetTop =
      container.scrollTop +
      (rowRect.top - containerRect.top) -
      container.clientHeight * 0.32;

    programmaticScrollRef.current = true;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    window.setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 350);
  }, [activeCueIndex, normalizedQuery, userScrolling]);

  useEffect(() => {
    return () => {
      if (scrollIdleTimerRef.current) window.clearTimeout(scrollIdleTimerRef.current);
    };
  }, []);

  const handleScroll = () => {
    if (programmaticScrollRef.current) return;
    setUserScrolling(true);
    if (scrollIdleTimerRef.current) window.clearTimeout(scrollIdleTimerRef.current);
    scrollIdleTimerRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 8000);
  };

  const handleJumpToCurrent = () => {
    setQuery('');
    setUserScrolling(false);
    const rowEl = rowRefs.current.get(activeCueIndex);
    const container = listRef.current;
    if (!rowEl || !container) return;
    const containerRect = container.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const targetTop =
      container.scrollTop + (rowRect.top - containerRect.top) - container.clientHeight * 0.3;
    programmaticScrollRef.current = true;
    container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    window.setTimeout(() => {
      programmaticScrollRef.current = false;
    }, 350);
  };

  if (loading) {
    return (
      <div className="p-4 space-y-2.5">
        <p className="text-[12px] text-[#86868b]">{t(lang, 'videoLoadingCaptions')}</p>
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-xl p-3 bg-black/[0.04] dark:bg-white/[0.05] animate-pulse space-y-2"
          >
            <div className="h-3 w-12 rounded bg-black/[0.08] dark:bg-white/[0.1]" />
            <div className="h-3.5 w-5/6 rounded bg-black/[0.08] dark:bg-white/[0.1]" />
            <div className="h-3 w-2/3 rounded bg-black/[0.06] dark:bg-white/[0.07]" />
          </div>
        ))}
      </div>
    );
  }

  if (cues.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 py-10 text-center text-[#86868b]">
        <p className="text-[13px] font-medium">{t(lang, 'videoNoCaptions')}</p>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col h-full min-h-0">
      {/* Search bar */}
      <div className="shrink-0 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#86868b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'videoSearchTranscript')}
            className="w-full rounded-lg bg-black/[0.05] dark:bg-white/[0.08] pl-8 pr-7 py-1.5 text-[12.5px] text-[#1d1d1f] dark:text-[#f5f5f7] placeholder:text-[#86868b] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/40"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t(lang, 'close')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <span className="text-[11px] font-medium text-[#86868b] shrink-0">
          {t(lang, 'videoCueCount', { count: filteredCues.length })}
        </span>
      </div>

      {/* Cue list */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="joydict-scroll flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-1.5"
      >
        {filteredCues.length === 0 ? (
          <div className="py-10 text-center text-[12.5px] text-[#86868b]">
            {t(lang, 'videoNoSearchMatches')}
          </div>
        ) : (
          filteredCues.map((cue) => {
            const isActive = cue.index === activeCueIndex;
            const tokens = tokenizeSubtitleLine(cue.text);

            return (
              <div
                key={cue.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(cue.index, el);
                  else rowRefs.current.delete(cue.index);
                }}
                className={`group rounded-xl px-2.5 py-2 transition-colors border ${
                  isActive
                    ? 'bg-[#007AFF]/[0.11] dark:bg-[#0A84FF]/[0.18] border-[#007AFF]/35 dark:border-[#0A84FF]/40'
                    : 'bg-transparent hover:bg-black/[0.035] dark:hover:bg-white/[0.045] border-transparent'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <button
                    type="button"
                    onClick={() => onSeekToCue(cue)}
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-md font-mono text-[10.5px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-black/[0.06] dark:bg-white/[0.09] text-[#6e6e73] dark:text-[#a1a1a6] hover:bg-[#007AFF]/15 hover:text-[#007AFF]'
                    }`}
                  >
                    {formatTimestamp(cue.start)}
                  </button>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => onSeekToCue(cue)}
                      title={t(lang, 'videoReplayCue')}
                      className="p-1 rounded-md text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#007AFF] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        onExplainCue(cue, {
                          left: r.left,
                          top: r.top,
                          right: r.right,
                          bottom: r.bottom,
                          width: r.width,
                          height: r.height,
                        });
                      }}
                      title={t(lang, 'videoAIExplainLine')}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-[#007AFF] bg-[#007AFF]/10 hover:bg-[#007AFF] hover:text-white transition-colors"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>AI</span>
                    </button>
                  </div>
                </div>

                {/* Primary clickable sentence */}
                <p className="text-[13px] leading-[1.45] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] select-text">
                  {tokens.map((tok, idx) =>
                    tok.isWord ? (
                      <span
                        key={idx}
                        onClick={(e) => {
                          e.stopPropagation();
                          const r = e.currentTarget.getBoundingClientRect();
                          onWordLookup(tok.text, cue, {
                            left: r.left,
                            top: r.top,
                            right: r.right,
                            bottom: r.bottom,
                            width: r.width,
                            height: r.height,
                          });
                        }}
                        className="inline rounded px-0.5 -mx-0.5 cursor-pointer hover:bg-[#007AFF]/20 hover:text-[#007AFF] dark:hover:text-[#64D2FF] transition-colors"
                      >
                        {tok.text}
                      </span>
                    ) : (
                      <span key={idx}>{tok.text}</span>
                    ),
                  )}
                </p>

                {/* Secondary translation */}
                {showSecondary && cue.translation && (
                  <p
                    className={`mt-1 text-[12px] leading-[1.4] text-[#6e6e73] dark:text-[#a1a1a6] transition-[filter] ${
                      blurSecondary ? 'blur-[4px] hover:blur-none cursor-pointer' : ''
                    }`}
                  >
                    {cue.translation}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Floating jump-to-current button */}
      {userScrolling && activeCueIndex >= 0 && !normalizedQuery && (
        <button
          type="button"
          onClick={handleJumpToCurrent}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#007AFF] text-white text-[11.5px] font-semibold shadow-lg hover:bg-[#0066D6] transition-colors"
        >
          <ArrowDownCircle className="w-3.5 h-3.5" />
          <span>{t(lang, 'videoJumpToCurrent')}</span>
        </button>
      )}
    </div>
  );
}
