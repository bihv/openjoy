import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '../shared/constants';
import { t } from '../shared/i18n';
import {
  formatAIContentAsNote,
  formatInsightsAsNote,
  parseTranslateComplete,
} from '../shared/insights';
import { buildVocabInput, requestFastLookup, requestWordExtras } from '../shared/lookupClient';
import {
  deleteVocabItem,
  getSettings,
  getVocab,
  isAIConfigured,
  saveSettings,
  subscribeSettings,
  upsertVocabItem,
} from '../shared/storage';
import { useResolvedTheme } from '../shared/theme';
import { speakText } from '../shared/tts';
import { useAIStream } from '../shared/useAIStream';
import type {
  AIActionType,
  FastLookupResult,
  InsightKeyLearningItem,
  InsightsData,
  SlangEntry,
  SynonymGroup,
  TargetLanguage,
  UserSettings,
  VocabItem,
  WordFamilyTree,
} from '../shared/types';
import { AIInsightTab } from './AIInsightTab';
import { DefinitionTab } from './DefinitionTab';
import { InsightsWindow } from './InsightsWindow';
import { PopoverHeader } from './PopoverHeader';
import { PopoverTabBar, type PopoverTabId } from './PopoverTabBar';
import { QuickLookupTab } from './QuickLookupTab';
import { SelectionTrigger, type QuickMenuActionId } from './SelectionTrigger';
import { ExamplesTab, FamilyTab, SlangTab, SynonymsTab } from './WordExtrasTabs';
import {
  captureSelection,
  computePopoverLayout,
  isEditableEvent,
  normalizeSelectedText,
  type AnchorRect,
} from './selection';
import {
  notifyPopoverOverlayState,
  onVideoInsights,
  onVideoLookup,
} from './video/bridge';

type OverlayMode = 'hidden' | 'pill' | 'popover' | 'insights';

interface LookupPayload {
  text: string;
  context?: string;
  rect: AnchorRect;
  sourceUrl?: string;
  sourceTitle?: string;
  preferAbove?: boolean;
}

const POPOVER_WIDTH = 392;
const POPOVER_WIDE_WIDTH = 460;
const POPOVER_EST_HEIGHT = 340;
const POPOVER_MAX_HEIGHT = 580;
const INSIGHTS_WIDTH = 620;
const INSIGHTS_MAX_HEIGHT = 680;
const VIEWPORT_PAD = 12;
const DRAG_THRESHOLD_PX = 4;

function analyzeLookupInput(text: string) {
  const trimmed = text.trim();
  const hasNewline = trimmed.includes('\n');
  const words = trimmed.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const isShortTerm = !hasNewline && trimmed.length >= 2 && trimmed.length <= 45 && wordCount <= 3;
  const isAsciiLatinShort = isShortTerm && /^[a-z][a-z\s'-]*$/i.test(trimmed);
  const isEnglishSingleWord = !hasNewline && wordCount === 1 && /^[a-z]{3,35}$/i.test(trimmed);
  return { trimmed, hasNewline, wordCount, isShortTerm, isAsciiLatinShort, isEnglishSingleWord };
}

export function PopoverApp() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [mode, setMode] = useState<OverlayMode>('hidden');
  const [payload, setPayload] = useState<LookupPayload | null>(null);
  const [activeTab, setActiveTab] = useState<PopoverTabId>('quick');

  // Fast lookup state
  const [fastLoading, setFastLoading] = useState(false);
  const [fastResult, setFastResult] = useState<FastLookupResult | null>(null);

  // Prefetched word-extra tab states (populated in background to show only non-empty tabs)
  const [slangState, setSlangState] = useState<{
    loaded: boolean;
    loading: boolean;
    entries: SlangEntry[];
  }>({ loaded: false, loading: false, entries: [] });
  const [familyState, setFamilyState] = useState<{
    loaded: boolean;
    loading: boolean;
    tree: WordFamilyTree | null;
  }>({ loaded: false, loading: false, tree: null });
  const [extraSynonymsState, setExtraSynonymsState] = useState<{
    loaded: boolean;
    loading: boolean;
    groups: SynonymGroup[];
  }>({ loaded: false, loading: false, groups: [] });

  // Saved word & feedback state
  const [savedItem, setSavedItem] = useState<VocabItem | null>(null);
  const [savedTerms, setSavedTerms] = useState<Set<string>>(() => new Set());
  const [insightsTargetLang, setInsightsTargetLang] = useState<TargetLanguage>(
    DEFAULT_SETTINGS.targetLang,
  );
  const [copiedTarget, setCopiedTarget] = useState<'fast' | 'ai' | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Viewport-aware sizing, drag, pin & scroll affordance state
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [measuredHeight, setMeasuredHeight] = useState<number>(POPOVER_EST_HEIGHT);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [manualPos, setManualPos] = useState<{ left: number; top: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const settingsRef = useRef<UserSettings>(settings);
  const modeRef = useRef<OverlayMode>(mode);
  const isPinnedRef = useRef(isPinned);
  const lookupReqIdRef = useRef(0);
  const lastInsightsKeyRef = useRef<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const insightsRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const scrollContentRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const selectionTimerRef = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  settingsRef.current = settings;
  modeRef.current = mode;
  isPinnedRef.current = isPinned;
  const isDark = useResolvedTheme(settings.theme, false);
  const lang = settings.uiLang;
  const aiExplain = useAIStream(lang);
  const aiTranslate = useAIStream(lang);
  const aiInsights = useAIStream(lang);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2000);
  }, []);

  const closeOverlay = useCallback(() => {
    lookupReqIdRef.current += 1;
    aiExplain.stop();
    aiTranslate.stop();
    aiInsights.stop();
    dragCleanupRef.current?.();
    setIsDragging(false);
    setIsPinned(false);
    setManualPos(null);
    setMode('hidden');
    setPayload(null);
  }, [aiExplain.stop, aiTranslate.stop, aiInsights.stop]);

  // Clean up timers and active drag listeners on unmount
  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      if (selectionTimerRef.current) window.clearTimeout(selectionTimerRef.current);
    };
  }, []);

  // Track viewport size and refresh live selection anchor on window resize
  // so the popover stays anchored to reflowed text and never overlaps it
  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      setPayload((prev) => {
        if (!prev) return prev;
        const live = captureSelection();
        if (live && live.text === prev.text) {
          return { ...prev, rect: live.rect };
        }
        return prev;
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const updateScrollHint = useCallback(() => {
    const el = scrollBodyRef.current;
    if (!el) {
      setHasMoreBelow(false);
      return;
    }
    setHasMoreBelow(el.scrollHeight - el.clientHeight - el.scrollTop > 6);
  }, []);

  // Reset scroll position when starting a new lookup or switching tabs
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [payload, activeTab]);

  // Dynamically measure rendered popover height so positioning never clips off-screen
  useLayoutEffect(() => {
    if (mode !== 'popover') {
      setMeasuredHeight(POPOVER_EST_HEIGHT);
      setHasMoreBelow(false);
      return;
    }

    const popoverEl = popoverRef.current;
    const scrollEl = scrollBodyRef.current;
    const contentEl = scrollContentRef.current;

    const syncMetrics = () => {
      if (popoverEl) {
        const nextHeight = popoverEl.offsetHeight;
        if (nextHeight > 0) {
          setMeasuredHeight((prev) => (prev !== nextHeight ? nextHeight : prev));
        }
      }
      updateScrollHint();
    };

    syncMetrics();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncMetrics);
    if (popoverEl) ro.observe(popoverEl);
    if (scrollEl) ro.observe(scrollEl);
    if (contentEl) ro.observe(contentEl);

    return () => ro.disconnect();
  }, [
    mode,
    payload,
    activeTab,
    fastLoading,
    fastResult,
    slangState,
    familyState,
    extraSynonymsState,
    aiExplain.content,
    aiTranslate.content,
    toastMsg,
    viewport,
    updateScrollHint,
  ]);

  // Load settings & subscribe to live updates
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const s = await getSettings();
        if (mounted) setSettings(s);
      } catch {
        // Extension context may be invalidated after reload
      }
    })();
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeSettings((s) => {
        if (mounted) setSettings(s);
      });
    } catch {
      // ignore
    }
    return () => {
      mounted = false;
      try {
        unsubscribe();
      } catch {
        // ignore
      }
    };
  }, []);

  const runAIExplain = useCallback(
    (target: LookupPayload, action: AIActionType = 'explain') => {
      aiExplain.start({
        text: target.text,
        context: target.context,
        action,
        settings: settingsRef.current,
      });
    },
    [aiExplain.start],
  );

  const runAITranslate = useCallback(
    (targetOverride?: LookupPayload) => {
      const target = targetOverride ?? payload;
      if (!target) return;
      aiTranslate.start({
        text: target.text,
        context: target.context,
        action: 'translate',
        targetLang: settingsRef.current.targetLang,
        settings: settingsRef.current,
      });
    },
    [aiTranslate.start, payload],
  );

  const runInsightsStream = useCallback(
    (target: LookupPayload, targetLangOverride?: TargetLanguage) => {
      const resolvedTargetLang = targetLangOverride ?? settingsRef.current.targetLang;
      setInsightsTargetLang(resolvedTargetLang);
      lastInsightsKeyRef.current = `${target.text.trim()}::${resolvedTargetLang}`;
      aiInsights.start({
        text: target.text,
        context: target.context,
        action: 'insights',
        targetLang: resolvedTargetLang,
        settings: settingsRef.current,
      });
    },
    [aiInsights.start],
  );

  const openInsightsFor = useCallback(
    async (target: LookupPayload, options?: { targetLang?: TargetLanguage; force?: boolean }) => {
      const reqId = ++lookupReqIdRef.current;
      const resolvedTargetLang = options?.targetLang ?? settingsRef.current.targetLang;
      const cacheKey = `${target.text.trim()}::${resolvedTargetLang}`;
      const canReuse =
        !options?.force &&
        lastInsightsKeyRef.current === cacheKey &&
        (Boolean(aiInsights.content) || aiInsights.loading);

      aiExplain.stop();
      aiTranslate.stop();
      if (!isPinnedRef.current) {
        setManualPos(null);
      }
      setPayload(target);
      setMode('insights');
      setInsightsTargetLang(resolvedTargetLang);

      if (!canReuse) {
        runInsightsStream(target, resolvedTargetLang);
      }

      // Sync saved vocabulary status for both the main selection and extracted key terms
      try {
        const list = await getVocab();
        if (reqId !== lookupReqIdRef.current) return;
        const normalizedMain = target.text.trim().toLowerCase();
        setSavedItem(
          list.find((item) => item.text.trim().toLowerCase() === normalizedMain) ?? null,
        );
        setSavedTerms(new Set(list.map((item) => item.text.trim().toLowerCase())));
      } catch {
        // ignore if extension context invalidated
      }
    },
    [aiExplain.stop, aiTranslate.stop, aiInsights.content, aiInsights.loading, runInsightsStream],
  );

  const openPopoverFor = useCallback(
    async (
      target: LookupPayload,
      options?: {
        initialTab?: PopoverTabId;
        initialAIAction?: AIActionType;
        autoAITranslate?: boolean;
      },
    ) => {
      const reqId = ++lookupReqIdRef.current;
      const targetLang = settingsRef.current.targetLang;
      const shape = analyzeLookupInput(target.text);

      aiExplain.reset();
      aiTranslate.reset();
      aiInsights.stop();
      setCopiedTarget(null);
      if (!isPinnedRef.current) {
        setManualPos(null);
      }
      setPayload(target);
      setMode('popover');
      setActiveTab(options?.initialTab ?? 'quick');
      setFastResult(null);
      setFastLoading(true);
      setSavedItem(null);
      setSlangState({ loaded: !shape.isAsciiLatinShort, loading: shape.isAsciiLatinShort, entries: [] });
      setFamilyState({ loaded: false, loading: shape.isEnglishSingleWord, tree: null });
      setExtraSynonymsState({ loaded: false, loading: false, groups: [] });

      if (options?.initialAIAction) {
        runAIExplain(target, options.initialAIAction);
      }
      if (options?.autoAITranslate) {
        runAITranslate(target);
      }

      // Prefetch English slang (via JoyDict R2 cache -> UD fallback) in parallel
      if (shape.isAsciiLatinShort) {
        void requestWordExtras('slang', target.text, targetLang).then((entries) => {
          if (reqId !== lookupReqIdRef.current) return;
          setSlangState((prev) => {
            const seen = new Set(prev.entries.map((e) => e.definition.toLowerCase()));
            const merged = [...prev.entries];
            for (const item of entries) {
              const k = item.definition.toLowerCase();
              if (!seen.has(k)) {
                seen.add(k);
                merged.push(item);
              }
            }
            return { loaded: true, loading: false, entries: merged };
          });
        });
      }

      // Check if word is already in notebook + perform parallel fast lookup (Google + JoyDict Dict API)
      const vocabPromise = getVocab()
        .then((list) =>
          list.find((item) => item.text.trim().toLowerCase() === target.text.trim().toLowerCase()) ??
          null,
        )
        .catch(() => null);

      const lookupPromise = requestFastLookup(target.text, targetLang);

      const [existing, lookupRes] = await Promise.all([vocabPromise, lookupPromise]);

      // Drop stale response if user triggered another lookup or closed popover
      if (reqId !== lookupReqIdRef.current) return;

      setSavedItem(existing);
      setFastResult(lookupRes);
      setFastLoading(false);

      // Hydrate Wiktionary slang bundled by JoyDict Dictionary API (works for all 8 languages)
      if (lookupRes.slang && lookupRes.slang.length > 0) {
        setSlangState((prev) => {
          const seen = new Set(prev.entries.map((e) => e.definition.toLowerCase()));
          const merged = [...prev.entries];
          for (const item of lookupRes.slang!) {
            const k = item.definition.toLowerCase();
            if (!seen.has(k)) {
              seen.add(k);
              merged.unshift(item);
            }
          }
          return { ...prev, entries: merged };
        });
      }

      // Hydrate Word Family directly from JoyDict Dictionary API when available;
      // fall back to Datamuse only for English single words when API didn't bundle one.
      if (lookupRes.wordFamily && lookupRes.wordFamily.children.length > 0) {
        setFamilyState({ loaded: true, loading: false, tree: lookupRes.wordFamily });
      } else if (shape.isEnglishSingleWord) {
        void requestWordExtras('family', target.text, targetLang).then((tree) => {
          if (reqId !== lookupReqIdRef.current) return;
          setFamilyState({ loaded: true, loading: false, tree });
        });
      } else {
        setFamilyState({ loaded: true, loading: false, tree: null });
      }

      // Prefetch fallback Datamuse synonyms only when English short term has no provider/API synonyms
      const detectedBaseLang = (lookupRes.detectedLang || 'auto').toLowerCase().split('-')[0];
      const isEnglishDetected =
        detectedBaseLang === 'en' || detectedBaseLang === 'auto' || !detectedBaseLang;
      const hasBundledSynonyms = Boolean(lookupRes.synonyms && lookupRes.synonyms.length > 0);

      if (shape.isAsciiLatinShort && isEnglishDetected && !hasBundledSynonyms) {
        setExtraSynonymsState({ loaded: false, loading: true, groups: [] });
        void requestWordExtras('synonyms', target.text, targetLang).then((groups) => {
          if (reqId !== lookupReqIdRef.current) return;
          setExtraSynonymsState({ loaded: true, loading: false, groups });
        });
      } else {
        setExtraSynonymsState({ loaded: true, loading: false, groups: [] });
      }

      // Optionally auto-trigger AI if enabled and configured (skip if another AI action was explicitly started)
      if (
        !options?.initialAIAction &&
        settingsRef.current.ai.autoExplain &&
        isAIConfigured(settingsRef.current)
      ) {
        runAIExplain(target, 'explain');
      }
    },
    [aiExplain.reset, aiTranslate.reset, aiInsights.stop, runAIExplain, runAITranslate],
  );

  // Notify video controller whenever Popover/Insights overlay opens or closes
  useEffect(() => {
    notifyPopoverOverlayState(mode !== 'hidden');
    return () => notifyPopoverOverlayState(false);
  }, [mode]);

  // Listen to direct lookup & AI insights triggers from video subtitles / transcript
  useEffect(() => {
    const unsubLookup = onVideoLookup((req) => {
      void openPopoverFor({
        text: req.text,
        context: req.context,
        rect: req.rect,
        sourceUrl: req.sourceUrl,
        sourceTitle: req.sourceTitle,
        preferAbove: req.preferAbove,
      });
    });
    const unsubInsights = onVideoInsights((req) => {
      void openInsightsFor(
        {
          text: req.text,
          context: req.context,
          rect: req.rect,
          sourceUrl: req.sourceUrl,
          sourceTitle: req.sourceTitle,
        },
        { force: false },
      );
    });
    return () => {
      unsubLookup();
      unsubInsights();
    };
  }, [openPopoverFor, openInsightsFor]);

  // Page selection, double-click, outside-click, Escape, and context menu listeners
  useEffect(() => {
    const isInsideOwnUI = (e: Event): boolean => {
      const path = e.composedPath();
      return path.some((node) => {
        if (
          node instanceof HTMLElement &&
          (node.id === 'joydict-extension-root' || node.id === 'joydict-video-sidebar-root')
        ) {
          return true;
        }
        return (
          node === popoverRef.current ||
          node === insightsRef.current ||
          node === triggerRef.current
        );
      });
    };

    const scheduleSelectionCheck = (fn: () => void) => {
      if (selectionTimerRef.current) window.clearTimeout(selectionTimerRef.current);
      selectionTimerRef.current = window.setTimeout(fn, 20);
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (isInsideOwnUI(e)) return;
      if (!settingsRef.current.enabled) return;
      if (isEditableEvent(e)) return;
      // Let handleDoubleClick handle double-click events to avoid duplicate lookups
      if (e.detail >= 2 && settingsRef.current.doubleClickWord) return;

      scheduleSelectionCheck(() => {
        const snap = captureSelection();
        if (!snap) return;

        const { triggerMode } = settingsRef.current;
        if (triggerMode === 'alt' && !e.altKey) return;

        if (modeRef.current === 'insights' && isPinnedRef.current) {
          void openInsightsFor(snap);
        } else if (
          (modeRef.current === 'popover' && isPinnedRef.current) ||
          triggerMode === 'instant' ||
          (triggerMode === 'alt' && e.altKey)
        ) {
          void openPopoverFor(snap);
        } else {
          setPayload(snap);
          setMode('pill');
        }
      });
    };

    const handleDoubleClick = (e: MouseEvent) => {
      if (isInsideOwnUI(e)) return;
      if (!settingsRef.current.enabled || !settingsRef.current.doubleClickWord) return;
      if (isEditableEvent(e)) return;

      scheduleSelectionCheck(() => {
        const snap = captureSelection();
        if (!snap) return;
        if (snap.text.split(/\s+/).length <= 2) {
          void openPopoverFor(snap);
        }
      });
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (isInsideOwnUI(e)) return;
      if (
        (modeRef.current === 'popover' || modeRef.current === 'insights') &&
        isPinnedRef.current
      ) {
        return;
      }
      if (modeRef.current !== 'hidden') {
        lookupReqIdRef.current += 1;
        aiExplain.stop();
        aiTranslate.stop();
        aiInsights.stop();
        setManualPos(null);
        setMode('hidden');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const pinnedWindow =
        (modeRef.current === 'popover' || modeRef.current === 'insights') && isPinnedRef.current;
      if (e.key === 'Escape' && !pinnedWindow) {
        closeOverlay();
      }
    };

    const handleRuntimeMessage = (message: { type?: string; text?: string }) => {
      if (message?.type === 'JOYDICT_CONTEXT_LOOKUP' && message.text) {
        const snap = captureSelection();
        const rect: AnchorRect = snap?.rect ?? {
          left: window.innerWidth / 2 - 40,
          top: 90,
          right: window.innerWidth / 2 + 40,
          bottom: 114,
          width: 80,
          height: 24,
        };
        const flattenedMsg = message.text.replace(/\s+/g, ' ').trim();
        const text =
          snap && snap.text.replace(/\s+/g, ' ').trim() === flattenedMsg
            ? snap.text
            : normalizeSelectedText(message.text);
        if (!text) return;
        void openPopoverFor({
          text,
          context: snap?.context,
          rect,
        });
      }
    };

    document.addEventListener('mouseup', handleMouseUp, true);
    document.addEventListener('dblclick', handleDoubleClick, true);
    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    chrome.runtime.onMessage.addListener(handleRuntimeMessage);

    return () => {
      document.removeEventListener('mouseup', handleMouseUp, true);
      document.removeEventListener('dblclick', handleDoubleClick, true);
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      try {
        chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      } catch {
        // ignore if context invalidated
      }
    };
  }, [aiExplain.stop, aiTranslate.stop, aiInsights.stop, closeOverlay, openPopoverFor, openInsightsFor]);

  const handleSelectTab = (tab: PopoverTabId) => {
    setActiveTab(tab);
    if (!payload) return;

    if (tab === 'ai') {
      if (!aiExplain.content && !aiExplain.loading && !aiExplain.error) {
        runAIExplain(payload, 'explain');
      }
    }
  };

  const handleLookupRelatedWord = (word: string) => {
    if (!payload) return;
    void openPopoverFor({
      text: word,
      rect: payload.rect,
    });
  };

  const handleToggleSave = async () => {
    if (!payload) return;
    try {
      if (savedItem) {
        await deleteVocabItem(savedItem.id);
        setSavedItem(null);
        showToast(t(lang, 'removedFromNotebook'));
        return;
      }

      const created = await upsertVocabItem(
        buildVocabInput({
          text: payload.text,
          fastResult,
          translationOverride:
            parseTranslateComplete(aiTranslate.content)?.translation ??
            (aiTranslate.content.trim().startsWith('{') ? '' : aiTranslate.content),
          context: payload.context,
          sourceUrl: payload.sourceUrl ?? window.location.href,
          sourceTitle: payload.sourceTitle ?? document.title,
          aiNote: formatAIContentAsNote(aiExplain.action, aiExplain.content),
        }),
      );
      setSavedItem(created);
      showToast(t(lang, 'savedInNotebook'));
    } catch {
      // ignore if extension context invalidated
    }
  };

  const handleSaveAINote = async () => {
    if (!payload || !aiExplain.content) return;
    try {
      const updated = await upsertVocabItem(
        buildVocabInput({
          id: savedItem?.id,
          text: payload.text,
          fastResult,
          translationOverride:
            parseTranslateComplete(aiTranslate.content)?.translation ??
            (aiTranslate.content.trim().startsWith('{') ? '' : aiTranslate.content),
          context: payload.context,
          sourceUrl: payload.sourceUrl ?? window.location.href,
          sourceTitle: payload.sourceTitle ?? document.title,
          aiNote: formatAIContentAsNote(aiExplain.action, aiExplain.content),
        }),
      );
      setSavedItem(updated);
      showToast(t(lang, 'aiNoteSaved'));
    } catch {
      // ignore if extension context invalidated
    }
  };

  const handleCopy = async (textToCopy: string, target: 'fast' | 'ai') => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedTarget(target);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedTarget(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenSettings = () => {
    try {
      void chrome.runtime.sendMessage({ type: 'JOYDICT_OPEN_SETTINGS' });
    } catch {
      // ignore if extension context invalidated
    }
  };

  const handleToggleTheme = () => {
    void saveSettings({ theme: isDark ? 'light' : 'dark' }).catch(() => {});
  };

  const handleTogglePin = () => {
    const next = !isPinned;
    const activeEl = mode === 'insights' ? insightsRef.current : popoverRef.current;
    if (next && !manualPos && activeEl) {
      const rect = activeEl.getBoundingClientRect();
      setManualPos({ left: rect.left, top: rect.top });
    }
    setIsPinned(next);
  };

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, [role="tab"]')) return;

    const activeEl = mode === 'insights' ? insightsRef.current : popoverRef.current;
    if (!activeEl) return;

    e.preventDefault();
    dragCleanupRef.current?.();

    const startRect = activeEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (!moved) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        moved = true;
        setIsDragging(true);
        setIsPinned(true);
      }

      const elWidth = activeEl.offsetWidth || startRect.width;
      const elHeight = activeEl.offsetHeight || startRect.height;
      const maxLeft = Math.max(VIEWPORT_PAD, window.innerWidth - elWidth - VIEWPORT_PAD);
      const maxTop = Math.max(VIEWPORT_PAD, window.innerHeight - elHeight - VIEWPORT_PAD);

      setManualPos({
        left: Math.min(Math.max(startRect.left + dx, VIEWPORT_PAD), maxLeft),
        top: Math.min(Math.max(startRect.top + dy, VIEWPORT_PAD), maxTop),
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerup', cleanup, true);
      window.removeEventListener('pointercancel', cleanup, true);
      dragCleanupRef.current = null;
      setIsDragging(false);
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', cleanup, true);
    window.addEventListener('pointercancel', cleanup, true);
  };

  const visibleTabs = useMemo<PopoverTabId[]>(() => {
    const tabs: PopoverTabId[] = ['quick'];
    if (!fastResult) {
      tabs.push('ai');
      return tabs;
    }

    const detectedBaseLang = (fastResult.detectedLang || 'auto').toLowerCase().split('-')[0];
    const isEnglishSource =
      detectedBaseLang === 'en' || detectedBaseLang === 'auto' || !detectedBaseLang;

    if (
      (fastResult.definitions && fastResult.definitions.meanings.length > 0) ||
      (fastResult.nativeDefinitions && fastResult.nativeDefinitions.meanings.length > 0)
    ) {
      tabs.push('definition');
    }
    if (slangState.entries.length > 0) {
      tabs.push('slang');
    }
    if (fastResult.examples && fastResult.examples.length > 0) {
      tabs.push('examples');
    }
    if (
      (fastResult.synonyms && fastResult.synonyms.length > 0) ||
      (fastResult.antonyms && fastResult.antonyms.length > 0) ||
      (isEnglishSource && extraSynonymsState.groups.length > 0)
    ) {
      tabs.push('synonyms');
    }
    if (familyState.tree && familyState.tree.children.length > 0) {
      tabs.push('family');
    }

    tabs.push('ai');
    return tabs;
  }, [fastResult, slangState.entries, extraSynonymsState.groups, familyState.tree]);

  // Keep activeTab valid if visible tabs change
  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) {
      setActiveTab('quick');
    }
  }, [visibleTabs, activeTab]);

  const handleQuickMenuAction = (action: QuickMenuActionId) => {
    if (!payload) return;
    if (action === 'insights') {
      void openInsightsFor(payload);
      return;
    }
    if (action === 'translate') {
      void openPopoverFor(payload, { initialTab: 'quick', autoAITranslate: true });
      return;
    }
    if (action === 'audio') {
      void speakText(payload.text);
      return;
    }
    void openPopoverFor(payload, { initialTab: 'ai', initialAIAction: action });
  };

  const handleToggleSaveFromInsights = async (parsed: InsightsData | null) => {
    if (!payload) return;
    try {
      if (savedItem) {
        await deleteVocabItem(savedItem.id);
        setSavedItem(null);
        setSavedTerms((prev) => {
          const next = new Set(prev);
          next.delete(payload.text.trim().toLowerCase());
          return next;
        });
        showToast(t(lang, 'removedFromNotebook'));
        return;
      }

      const aiNote = parsed ? formatInsightsAsNote(parsed) : aiInsights.content || undefined;
      const created = await upsertVocabItem(
        buildVocabInput({
          text: payload.text,
          fastResult,
          translationOverride:
            parsed?.translation || parseTranslateComplete(aiTranslate.content)?.translation,
          context: payload.context,
          sourceUrl: payload.sourceUrl ?? window.location.href,
          sourceTitle: payload.sourceTitle ?? document.title,
          aiNote,
        }),
      );
      setSavedItem(created);
      setSavedTerms((prev) => new Set(prev).add(payload.text.trim().toLowerCase()));
      showToast(t(lang, 'savedInNotebook'));
    } catch {
      // ignore if extension context invalidated
    }
  };

  const handleSaveKeyTerm = async (item: InsightKeyLearningItem) => {
    if (!payload) return;
    const key = item.term.trim().toLowerCase();
    try {
      if (savedTerms.has(key)) {
        const list = await getVocab();
        const existing = list.find((v) => v.text.trim().toLowerCase() === key);
        if (existing) {
          await deleteVocabItem(existing.id);
        }
        setSavedTerms((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
        if (payload.text.trim().toLowerCase() === key) {
          setSavedItem(null);
        }
        showToast(t(lang, 'removedFromNotebook'));
        return;
      }

      await upsertVocabItem({
        text: item.term.trim(),
        phonetic: item.phonetic,
        partOfSpeech: item.partOfSpeech,
        translation: item.meaning,
        context: payload.text,
        sourceUrl: payload.sourceUrl ?? window.location.href,
        sourceTitle: payload.sourceTitle ?? document.title,
      });
      setSavedTerms((prev) => new Set(prev).add(key));
      showToast(t(lang, 'savedInNotebook'));
    } catch {
      // ignore if extension context invalidated
    }
  };

  if (mode === 'hidden' || !payload) return null;

  // Render split-button trigger + Quick AI dropdown
  if (mode === 'pill') {
    return (
      <div className={`joydict-root ${isDark ? 'dark' : ''}`}>
        <SelectionTrigger
          anchor={payload.rect}
          lang={lang}
          containerRef={triggerRef}
          onOpenPopover={() => void openPopoverFor(payload)}
          onSelectAction={handleQuickMenuAction}
          onOpenSettings={handleOpenSettings}
        />
      </div>
    );
  }

  // Render expanded JoyDict Insights floating window
  if (mode === 'insights') {
    const insightsWidth = Math.max(
      320,
      Math.min(INSIGHTS_WIDTH, viewport.width - VIEWPORT_PAD * 2),
    );
    const maxInsightsHeight = Math.max(
      300,
      Math.min(
        Math.round(viewport.height * 0.84),
        INSIGHTS_MAX_HEIGHT,
        viewport.height - VIEWPORT_PAD * 2,
      ),
    );
    const insightsPos = manualPos
      ? {
          left: Math.min(
            Math.max(manualPos.left, VIEWPORT_PAD),
            Math.max(VIEWPORT_PAD, viewport.width - insightsWidth - VIEWPORT_PAD),
          ),
          top: Math.min(
            Math.max(manualPos.top, VIEWPORT_PAD),
            Math.max(VIEWPORT_PAD, viewport.height - maxInsightsHeight - VIEWPORT_PAD),
          ),
        }
      : {
          left: Math.round(Math.max(VIEWPORT_PAD, (viewport.width - insightsWidth) / 2)),
          top: Math.round(Math.max(VIEWPORT_PAD, (viewport.height - maxInsightsHeight) / 2)),
        };

    return (
      <div className={`joydict-root ${isDark ? 'dark' : ''}`}>
        <InsightsWindow
          text={payload.text}
          targetLang={insightsTargetLang}
          lang={lang}
          loading={aiInsights.loading}
          rawContent={aiInsights.content}
          error={aiInsights.error}
          noKey={aiInsights.noKey}
          isDark={isDark}
          isPinned={isPinned}
          isDragging={isDragging}
          isSaved={Boolean(savedItem)}
          savedTerms={savedTerms}
          toastMsg={toastMsg}
          windowRef={insightsRef}
          style={{
            left: `${insightsPos.left}px`,
            top: `${insightsPos.top}px`,
            width: `${insightsWidth}px`,
            maxHeight: `${maxInsightsHeight}px`,
          }}
          onDragStart={handleDragStart}
          onRegenerate={(nextLang) =>
            void openInsightsFor(payload, {
              targetLang: nextLang ?? insightsTargetLang,
              force: true,
            })
          }
          onTogglePin={handleTogglePin}
          onToggleTheme={handleToggleTheme}
          onClose={closeOverlay}
          onOpenSettings={handleOpenSettings}
          onToggleSaveMain={(parsed) => void handleToggleSaveFromInsights(parsed)}
          onSaveKeyTerm={(item) => void handleSaveKeyTerm(item)}
          onLookupTerm={(term) =>
            void openPopoverFor({
              text: term,
              context: payload.text,
              rect: payload.rect,
            })
          }
        />
      </div>
    );
  }

  const isLongText = payload.text.length > 160 || payload.text.includes('\n');
  const resolvedSynonyms =
    fastResult?.synonyms && fastResult.synonyms.length > 0
      ? fastResult.synonyms
      : extraSynonymsState.groups;
  const popoverWidth = Math.max(
    280,
    Math.min(isLongText ? POPOVER_WIDE_WIDTH : POPOVER_WIDTH, viewport.width - VIEWPORT_PAD * 2),
  );
  const baseMaxPopoverHeight = Math.max(
    220,
    Math.min(
      Math.round(viewport.height * 0.8),
      POPOVER_MAX_HEIGHT,
      viewport.height - VIEWPORT_PAD * 2,
    ),
  );
  const autoLayout = manualPos
    ? null
    : computePopoverLayout(
        payload.rect,
        popoverWidth,
        measuredHeight,
        baseMaxPopoverHeight,
        10,
        Boolean(payload.preferAbove),
        VIEWPORT_PAD,
      );
  const maxPopoverHeight = autoLayout ? autoLayout.maxHeight : baseMaxPopoverHeight;
  const effectiveHeight = Math.min(measuredHeight, maxPopoverHeight);
  const posStyle: React.CSSProperties = manualPos
    ? {
        left: `${Math.min(
          Math.max(manualPos.left, VIEWPORT_PAD),
          Math.max(VIEWPORT_PAD, viewport.width - popoverWidth - VIEWPORT_PAD),
        )}px`,
        top: `${Math.min(
          Math.max(manualPos.top, VIEWPORT_PAD),
          Math.max(VIEWPORT_PAD, viewport.height - effectiveHeight - VIEWPORT_PAD),
        )}px`,
        width: `${popoverWidth}px`,
        maxHeight: `${maxPopoverHeight}px`,
      }
    : {
        left: `${autoLayout!.left}px`,
        ...(autoLayout!.bottom !== undefined
          ? { bottom: `${autoLayout!.bottom}px` }
          : { top: `${autoLayout!.top ?? VIEWPORT_PAD}px` }),
        width: `${popoverWidth}px`,
        maxHeight: `${maxPopoverHeight}px`,
      };

  return (
    <div className={`joydict-root ${isDark ? 'dark' : ''}`}>
      <div
        ref={popoverRef}
        style={posStyle}
        className={`fixed z-50 pointer-events-auto flex flex-col rounded-2xl joydict-glass text-[#1d1d1f] dark:text-[#f5f5f7] border border-white/50 dark:border-white/15 animate-apple-pop overflow-hidden ${
          isDragging ? 'select-none' : ''
        }`}
      >
        {/* Top Tab & Window Bar */}
        <PopoverTabBar
          activeTab={activeTab}
          visibleTabs={visibleTabs}
          isDark={isDark}
          isPinned={isPinned}
          isDragging={isDragging}
          lang={lang}
          onSelectTab={handleSelectTab}
          onTogglePin={handleTogglePin}
          onToggleTheme={handleToggleTheme}
          onClose={closeOverlay}
          onDragStart={handleDragStart}
        />

        <PopoverHeader
          text={payload.text}
          fastResult={fastResult}
          isSaved={Boolean(savedItem)}
          lang={lang}
          onToggleSave={() => void handleToggleSave()}
        />

        {/* Scrollable Body */}
        <div
          role="tabpanel"
          aria-labelledby={`joydict-tab-${activeTab}`}
          className="relative flex-auto min-h-0 flex flex-col"
        >
          <div
            ref={scrollBodyRef}
            onScroll={updateScrollHint}
            className="joydict-scroll flex-auto min-h-0 overflow-y-auto overscroll-contain px-4 py-3"
          >
            <div ref={scrollContentRef} className="space-y-3">
              {activeTab === 'quick' ? (
                <QuickLookupTab
                  loading={fastLoading}
                  result={fastResult}
                  copiedTarget={copiedTarget}
                  onCopy={(text, target) => void handleCopy(text, target)}
                  aiTranslate={{
                    loading: aiTranslate.loading,
                    content: aiTranslate.content,
                    error: aiTranslate.error,
                    noKey: aiTranslate.noKey,
                  }}
                  onTranslateWithAI={() => runAITranslate()}
                  onOpenSettings={handleOpenSettings}
                  lang={lang}
                />
              ) : activeTab === 'definition' ? (
                <DefinitionTab
                  loading={fastLoading}
                  definitions={fastResult?.definitions}
                  nativeDefinitions={fastResult?.nativeDefinitions}
                  expressions={fastResult?.expressions}
                  etymology={fastResult?.etymology}
                  usageNotes={fastResult?.usageNotes}
                  query={payload.text}
                  detectedLang={fastResult?.detectedLang ?? 'auto'}
                  targetLang={settings.targetLang}
                  lang={lang}
                  onSelectWord={handleLookupRelatedWord}
                />
              ) : activeTab === 'slang' ? (
                <SlangTab
                  loading={slangState.loading}
                  entries={slangState.entries}
                  query={payload.text}
                  detectedLang={fastResult?.detectedLang ?? 'auto'}
                  lang={lang}
                />
              ) : activeTab === 'examples' ? (
                <ExamplesTab
                  loading={fastLoading}
                  examples={fastResult?.examples ?? []}
                  query={payload.text}
                  detectedLang={fastResult?.detectedLang ?? 'auto'}
                  targetLang={settings.targetLang}
                  lang={lang}
                />
              ) : activeTab === 'synonyms' ? (
                <SynonymsTab
                  loading={fastLoading || extraSynonymsState.loading}
                  groups={resolvedSynonyms}
                  antonyms={fastResult?.antonyms ?? []}
                  query={payload.text}
                  detectedLang={fastResult?.detectedLang ?? 'auto'}
                  lang={lang}
                  onSelectWord={handleLookupRelatedWord}
                />
              ) : activeTab === 'family' ? (
                <FamilyTab
                  loading={familyState.loading}
                  tree={familyState.tree}
                  query={payload.text}
                  detectedLang={fastResult?.detectedLang ?? 'auto'}
                  lang={lang}
                  onSelectWord={handleLookupRelatedWord}
                />
              ) : (
                <AIInsightTab
                  key={payload.text}
                  context={payload.context}
                  loading={aiExplain.loading}
                  content={aiExplain.content}
                  error={aiExplain.error}
                  noKey={aiExplain.noKey}
                  action={aiExplain.action}
                  lang={lang}
                  onRunAction={(act) => runAIExplain(payload, act)}
                  onSaveNote={() => void handleSaveAINote()}
                  onOpenSettings={handleOpenSettings}
                />
              )}
            </div>
          </div>

          {hasMoreBelow && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-white/60 dark:from-[#16161a]/60 to-transparent"
            />
          )}
        </div>

        {/* Inline Toast Banner */}
        {toastMsg && (
          <div className="shrink-0 px-4 py-2 bg-[#1d1d1f]/90 dark:bg-white/90 text-white dark:text-[#1d1d1f] text-[12px] font-medium text-center">
            {toastMsg}
          </div>
        )}
      </div>
    </div>
  );
}
