import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronRight,
  Loader2,
  Search,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { DEFAULT_SETTINGS, TARGET_LANGUAGES } from '../shared/constants';
import { t } from '../shared/i18n';
import { buildVocabInput, requestFastLookup } from '../shared/lookupClient';
import { formatAIContentAsNote } from '../shared/insights';
import { StructuredAIView } from '../shared/StructuredAIView';
import { isDue } from '../shared/srs';
import {
  deleteVocabItem,
  getSettings,
  getVocab,
  isAIConfigured,
  saveSettings,
  subscribeSettings,
  subscribeVocab,
  upsertVocabItem,
} from '../shared/storage';
import { useResolvedTheme } from '../shared/theme';
import { speakText } from '../shared/tts';
import { FormattedText, ToggleSwitch } from '../shared/ui';
import { useAIStream } from '../shared/useAIStream';
import type {
  FastLookupResult,
  TargetLanguage,
  TriggerMode,
  UserSettings,
  VocabItem,
} from '../shared/types';

export function PopupApp() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [vocab, setVocab] = useState<VocabItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FastLookupResult | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  const windowIdRef = useRef<number | undefined>(undefined);
  const lookupReqIdRef = useRef(0);

  useResolvedTheme(settings.theme, true);
  const lang = settings.uiLang;
  const aiReady = isAIConfigured(settings);
  const ai = useAIStream(lang);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [s, v, win] = await Promise.all([
        getSettings(),
        getVocab(),
        chrome.windows.getCurrent().catch(() => undefined),
      ]);
      if (!mounted) return;
      setSettings(s);
      setVocab(v);
      windowIdRef.current = win?.id;
    })();
    const unsubS = subscribeSettings(setSettings);
    const unsubV = subscribeVocab(setVocab);
    return () => {
      mounted = false;
      unsubS();
      unsubV();
    };
  }, []);

  const dueCount = useMemo(() => vocab.filter((item) => isDue(item)).length, [vocab]);

  const savedItem = useMemo(() => {
    if (!result?.query) return null;
    const key = result.query.trim().toLowerCase();
    return vocab.find((v) => v.text.trim().toLowerCase() === key) ?? null;
  }, [result?.query, vocab]);

  const openSidePanel = async (tab: 'notebook' | 'review' = 'notebook') => {
    // Write tab hint without awaiting so chrome.sidePanel.open keeps the active user gesture
    void chrome.storage.session.set({ joydict_initial_tab: tab });
    try {
      const windowId = windowIdRef.current ?? (await chrome.windows.getCurrent()).id;
      if (windowId !== undefined) {
        await chrome.sidePanel.open({ windowId });
        window.close();
      }
    } catch (err) {
      console.error('Failed to open side panel:', err);
    }
  };

  const openSettings = async () => {
    try {
      await chrome.runtime.openOptionsPage();
      window.close();
    } catch {
      await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
      window.close();
    }
  };

  const handleLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;

    const reqId = ++lookupReqIdRef.current;
    ai.reset();
    setAiOpen(false);
    setLoading(true);
    setResult(null);

    const lookupRes = await requestFastLookup(cleaned, settings.targetLang);
    if (reqId !== lookupReqIdRef.current) return;

    setResult(lookupRes);
    setLoading(false);
  };

  const handleAskAI = () => {
    if (!result?.query) return;
    if (!aiReady) {
      void openSettings();
      return;
    }

    setAiOpen(true);
    ai.start({
      text: result.query,
      action: 'explain',
      settings,
    });
  };

  const handleToggleSave = async () => {
    if (!result?.query) return;
    if (savedItem) {
      await deleteVocabItem(savedItem.id);
      return;
    }
    await upsertVocabItem(
      buildVocabInput({
        text: result.query,
        fastResult: result,
        aiNote: formatAIContentAsNote('explain', ai.content),
      }),
    );
  };

  return (
    <div className="w-[360px] p-4 space-y-3.5 text-[#1d1d1f] dark:text-[#f5f5f7]">
      {/* Header */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="icons/icon-48.png"
            alt="JoyDict"
            className="h-9 w-9 rounded-[10px] shadow-sm"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-[15px] font-semibold tracking-[-0.015em] leading-tight">
                {t(lang, 'appName')}
              </h1>
              <button
                type="button"
                onClick={() => void openSettings()}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-opacity hover:opacity-80 ${
                  aiReady
                    ? 'bg-[#34c759]/15 text-[#248a3d] dark:text-[#30d158]'
                    : 'bg-black/[0.06] dark:bg-white/[0.1] text-[#6e6e73] dark:text-[#a1a1a6]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    aiReady ? 'bg-[#34c759]' : 'bg-[#8e8e93]'
                  }`}
                />
                {aiReady ? t(lang, 'aiReady') : t(lang, 'fastModeOnly')}
              </button>
            </div>
            <p className="text-[11.5px] text-[#86868b]">{t(lang, 'tagline')}</p>
          </div>
        </div>

        <ToggleSwitch
          size="md"
          checked={settings.enabled}
          ariaLabel={t(lang, 'extensionEnabled')}
          onChange={() => void saveSettings({ enabled: !settings.enabled })}
        />
      </header>

      {/* Quick Lookup Search */}
      <form onSubmit={(e) => void handleLookup(e)} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868b]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, 'quickLookupPlaceholder')}
          className="apple-input pl-9 pr-16"
        />
        <button
          type="submit"
          disabled={!query.trim() || loading}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-apple-blue dark:bg-apple-blue-dark px-2.5 py-1 text-[11.5px] font-medium text-white disabled:opacity-40 hover:brightness-105 transition-all"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t(lang, 'quickLookupButton')}
        </button>
      </form>

      {/* Inline Quick Lookup Result */}
      {result && (
        <div className="apple-card p-3 space-y-2.5 animate-apple-pop">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold leading-snug break-words">{result.query}</p>
              {(result.dictionary?.phonetic ?? result.phonetic) && (
                <p className="font-mono text-[11.5px] text-[#86868b] line-clamp-2 break-words">
                  {result.dictionary?.phonetic ?? result.phonetic}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void speakText(result.query, {
                    audioUrl: result.dictionary?.audioUrl,
                    lang: result.detectedLang,
                  })
                }
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] text-[#6e6e73] dark:text-[#a1a1a6]"
                title={t(lang, 'listen')}
                aria-label={t(lang, 'listen')}
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleToggleSave()}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  savedItem
                    ? 'bg-apple-blue/15 text-apple-blue dark:text-[#409cff]'
                    : 'hover:bg-black/[0.06] dark:hover:bg-white/10 text-[#6e6e73] dark:text-[#a1a1a6]'
                }`}
                title={savedItem ? t(lang, 'savedInNotebook') : t(lang, 'saveToNotebook')}
                aria-label={savedItem ? t(lang, 'savedInNotebook') : t(lang, 'saveToNotebook')}
              >
                {savedItem ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {result.error && !result.translation ? (
            <p className="text-[12px] text-red-500">{result.error}</p>
          ) : (
            <div className="rounded-xl bg-apple-blue/[0.06] dark:bg-apple-blue-dark/[0.14] px-3 py-2 space-y-0.5 max-h-52 overflow-y-auto overscroll-contain">
              <FormattedText
                text={result.translation}
                className="text-[13.5px] font-medium"
                multiLineClassName="text-[13px] font-medium leading-relaxed"
              />
              {result.alternatives && result.alternatives.length > 0 && (
                <p className="text-[11.5px] text-[#515154] dark:text-[#b4b4ba]">
                  <span className="font-medium text-[#6e6e73] dark:text-[#8e8e93] mr-1">
                    {t(lang, 'otherMeaningsLabel')}:
                  </span>
                  {result.alternatives.join(', ')}
                </p>
              )}
            </div>
          )}

          {result.dictionary?.meanings?.[0] && (
            <div className="text-[12px] text-[#48484a] dark:text-[#d1d1d6] space-y-0.5">
              <span className="inline-block rounded bg-black/[0.05] dark:bg-white/[0.1] px-1.5 py-0.5 text-[10.5px] font-medium mr-1.5">
                {result.dictionary.meanings[0].localizedPartOfSpeech ??
                  result.dictionary.meanings[0].partOfSpeech}
              </span>
              <span>
                {result.dictionary.meanings[0].definitions
                  .slice(0, 3)
                  .map((d) => d.definition)
                  .join(', ')}
              </span>
            </div>
          )}

          {aiOpen ? (
            <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] max-h-56 overflow-y-auto">
              {ai.error ? (
                <p className="text-[12px] text-red-500">{ai.error}</p>
              ) : (
                <StructuredAIView
                  action="explain"
                  content={ai.content}
                  loading={ai.loading}
                  lang={lang}
                />
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAskAI}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] hover:bg-apple-blue/10 px-3 py-1.5 text-[12px] font-medium text-apple-blue dark:text-apple-blue-dark transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiReady ? t(lang, 'aiExplainBtn') : t(lang, 'openSettingsBtn')}
            </button>
          )}
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => void openSidePanel('notebook')}
          className="apple-card px-3.5 py-2.5 text-left hover:brightness-[0.98] dark:hover:brightness-110 transition-all"
        >
          <p className="text-[11px] font-medium text-[#86868b]">{t(lang, 'savedWords')}</p>
          <p className="mt-0.5 text-[20px] font-semibold tracking-tight">{vocab.length}</p>
        </button>
        <button
          type="button"
          onClick={() => void openSidePanel('review')}
          className="apple-card px-3.5 py-2.5 text-left hover:brightness-[0.98] dark:hover:brightness-110 transition-all"
        >
          <p className="text-[11px] font-medium text-[#86868b]">{t(lang, 'dueReview')}</p>
          <p
            className={`mt-0.5 text-[20px] font-semibold tracking-tight ${
              dueCount > 0 ? 'text-apple-blue dark:text-apple-blue-dark' : ''
            }`}
          >
            {dueCount}
          </p>
        </button>
      </div>

      {/* Quick Lookup Controls */}
      <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {/* Target Translation Language */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <span className="text-[12.5px] font-medium shrink-0">{t(lang, 'targetLangLabel')}</span>
          <select
            value={settings.targetLang}
            onChange={(e) => void saveSettings({ targetLang: e.target.value as TargetLanguage })}
            aria-label={t(lang, 'targetLangLabel')}
            className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-1 text-[12px] font-medium text-[#1d1d1f] dark:text-white focus:outline-none"
          >
            {TARGET_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code} className="bg-white dark:bg-[#232326]">
                {lang === 'vi' ? item.labelVi : item.labelEn}
              </option>
            ))}
          </select>
        </div>

        {/* Trigger Mode */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <span className="text-[12.5px] font-medium shrink-0">{t(lang, 'triggerLabel')}</span>
          <select
            value={settings.triggerMode}
            onChange={(e) => void saveSettings({ triggerMode: e.target.value as TriggerMode })}
            aria-label={t(lang, 'triggerLabel')}
            className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-1 text-[12px] font-medium text-[#1d1d1f] dark:text-white focus:outline-none"
          >
            <option value="pill" className="bg-white dark:bg-[#232326]">
              {t(lang, 'triggerPill')}
            </option>
            <option value="instant" className="bg-white dark:bg-[#232326]">
              {t(lang, 'triggerInstant')}
            </option>
            <option value="alt" className="bg-white dark:bg-[#232326]">
              {t(lang, 'triggerAlt')}
            </option>
          </select>
        </div>
      </div>

      {/* Primary Actions: Open Notebook & Settings */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void openSidePanel('notebook')}
          className="apple-btn-primary flex-1 justify-between px-4 py-2.5"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            {t(lang, 'openSidePanel')}
          </span>
          <ChevronRight className="h-4 w-4 opacity-80" />
        </button>
        <button
          type="button"
          onClick={() => void openSettings()}
          title={t(lang, 'navSettings')}
          aria-label={t(lang, 'navSettings')}
          className="apple-btn-secondary h-[40px] w-[40px] shrink-0 p-0"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
