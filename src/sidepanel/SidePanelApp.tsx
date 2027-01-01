import { useEffect, useState } from 'react';
import { BookOpen, Layers, Settings } from 'lucide-react';
import { DEFAULT_SETTINGS } from '../shared/constants';
import { t } from '../shared/i18n';
import { isDue } from '../shared/srs';
import {
  getSettings,
  getVocab,
  subscribeSettings,
  subscribeVocab,
} from '../shared/storage';
import { useResolvedTheme } from '../shared/theme';
import type { UserSettings, VocabItem } from '../shared/types';
import { NotebookView } from './NotebookView';
import { ReviewView } from './ReviewView';

type PanelTab = 'notebook' | 'review';

export function SidePanelApp() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [vocab, setVocab] = useState<VocabItem[]>([]);
  const [tab, setTab] = useState<PanelTab>('notebook');

  useResolvedTheme(settings.theme, true);
  const lang = settings.uiLang;
  const dueCount = vocab.filter((item) => isDue(item)).length;

  useEffect(() => {
    (async () => {
      const [s, v] = await Promise.all([getSettings(), getVocab()]);
      setSettings(s);
      setVocab(v);
    })();

    // Check hash or session hint to open directly into a specific tab
    if (window.location.hash === '#review') {
      setTab('review');
    }

    const checkSessionTab = async () => {
      try {
        const res = await chrome.storage.session.get('joydict_initial_tab');
        const target = res.joydict_initial_tab as PanelTab | undefined;
        if (target === 'notebook' || target === 'review') {
          setTab(target);
          await chrome.storage.session.remove('joydict_initial_tab');
        }
      } catch {
        // ignore
      }
    };
    void checkSessionTab();

    const onSessionChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'session' && changes.joydict_initial_tab?.newValue) {
        const target = changes.joydict_initial_tab.newValue as PanelTab;
        if (target === 'notebook' || target === 'review') {
          setTab(target);
          void chrome.storage.session.remove('joydict_initial_tab');
        }
      }
    };

    const unsubS = subscribeSettings(setSettings);
    const unsubV = subscribeVocab(setVocab);
    chrome.storage.onChanged.addListener(onSessionChange);
    return () => {
      unsubS();
      unsubV();
      chrome.storage.onChanged.removeListener(onSessionChange);
    };
  }, []);

  const handleOpenSettings = async () => {
    try {
      await chrome.runtime.openOptionsPage();
    } catch {
      await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[#1d1d1f] dark:text-[#f5f5f7]">
      {/* Sticky Apple Frosted Header */}
      <header className="sticky top-0 z-20 bg-[#f5f5f7]/85 dark:bg-[#161618]/85 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-4 pt-3.5 pb-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="icons/icon-48.png" alt="JoyDict" className="h-7 w-7 rounded-[8px] shadow-sm shrink-0" />
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="text-[16px] font-semibold tracking-[-0.02em]">{t(lang, 'appName')}</h1>
              <span className="text-[11.5px] text-[#86868b] truncate">
                {t(lang, 'wordCount', { count: vocab.length })}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleOpenSettings()}
            title={t(lang, 'navSettings')}
            aria-label={t(lang, 'navSettings')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.1] active:scale-95 transition-all"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>

        {/* Apple Segmented Navigation */}
        <nav className="grid grid-cols-2 rounded-xl bg-black/[0.06] dark:bg-black/35 border border-black/[0.04] dark:border-white/[0.06] p-0.5">
          <button
            type="button"
            onClick={() => setTab('notebook')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] py-1.5 text-[12.5px] font-medium transition-all ${
              tab === 'notebook'
                ? 'bg-white dark:bg-[#48484a] text-[#1d1d1f] dark:text-white shadow-sm dark:ring-1 dark:ring-white/10'
                : 'text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t(lang, 'navNotebook')}
          </button>

          <button
            type="button"
            onClick={() => setTab('review')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] py-1.5 text-[12.5px] font-medium transition-all ${
              tab === 'review'
                ? 'bg-white dark:bg-[#48484a] text-[#1d1d1f] dark:text-white shadow-sm dark:ring-1 dark:ring-white/10'
                : 'text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t(lang, 'navReview')}</span>
            {dueCount > 0 && (
              <span className="rounded-full bg-apple-blue dark:bg-apple-blue-dark px-1.5 py-0.5 text-[10px] leading-none font-semibold text-white">
                {dueCount}
              </span>
            )}
          </button>
        </nav>
      </header>

      {/* Active View */}
      <main className="flex-1 p-4">
        {tab === 'notebook' && <NotebookView items={vocab} lang={lang} />}
        {tab === 'review' && <ReviewView items={vocab} lang={lang} />}
      </main>
    </div>
  );
}
