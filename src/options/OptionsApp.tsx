import { useCallback, useEffect, useRef, useState } from 'react';
import { Blocks, Globe, SlidersHorizontal, Sparkles, Subtitles } from 'lucide-react';
import { countEnabledVideoSites, DEFAULT_SETTINGS } from '../shared/constants';
import { t, type I18nKey } from '../shared/i18n';
import { getSettings, isAIConfigured, subscribeSettings } from '../shared/storage';
import { useResolvedTheme } from '../shared/theme';
import type { UserSettings } from '../shared/types';
import { AIProviderTab, type AIProviderTabHandle } from './AIProviderTab';
import { GeneralTab } from './GeneralTab';
import { IntegrationsTab } from './IntegrationsTab';
import { LookupTab } from './LookupTab';
import { SubtitlesTab } from './SubtitlesTab';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

type SettingsTabId = 'general' | 'lookup' | 'ai' | 'integrations' | 'subtitles';

interface SettingsTabDef {
  id: SettingsTabId;
  labelKey: I18nKey;
  descKey: I18nKey;
  icon: typeof SlidersHorizontal;
  badgeColor: string;
}

const SETTINGS_TABS: SettingsTabDef[] = [
  {
    id: 'general',
    labelKey: 'settingsTabGeneral',
    descKey: 'settingsTabGeneralDesc',
    icon: SlidersHorizontal,
    badgeColor: 'bg-[#8e8e93]',
  },
  {
    id: 'lookup',
    labelKey: 'settingsTabLookup',
    descKey: 'settingsTabLookupDesc',
    icon: Globe,
    badgeColor: 'bg-apple-blue',
  },
  {
    id: 'ai',
    labelKey: 'settingsTabAI',
    descKey: 'settingsTabAIDesc',
    icon: Sparkles,
    badgeColor: 'bg-apple-indigo',
  },
  {
    id: 'integrations',
    labelKey: 'settingsTabIntegrations',
    descKey: 'settingsTabIntegrationsDesc',
    icon: Blocks,
    badgeColor: 'bg-[#34c759]',
  },
  {
    id: 'subtitles',
    labelKey: 'settingsTabSubtitles',
    descKey: 'settingsTabSubtitlesDesc',
    icon: Subtitles,
    badgeColor: 'bg-apple-orange',
  },
];

function parseTabFromHash(hash: string): SettingsTabId | null {
  const cleaned = hash.replace(/^#/, '').trim().toLowerCase();
  if (
    cleaned === 'general' ||
    cleaned === 'lookup' ||
    cleaned === 'ai' ||
    cleaned === 'integrations' ||
    cleaned === 'subtitles'
  ) {
    return cleaned;
  }
  return null;
}

export function OptionsApp() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(
    () => parseTabFromHash(window.location.hash) ?? 'general',
  );
  const [aiDirty, setAiDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<SettingsTabId | null>(null);
  const [modalSaving, setModalSaving] = useState(false);

  const aiTabRef = useRef<AIProviderTabHandle>(null);

  useResolvedTheme(settings.theme, true);
  const lang = settings.uiLang;
  const aiReady = isAIConfigured(settings);
  const enabledVideoSitesCount = countEnabledVideoSites(settings);
  const integrationsActive = settings.enabled && enabledVideoSitesCount > 0;
  const integrationsPaused = !settings.enabled && enabledVideoSitesCount > 0;

  const commitTab = useCallback((nextTab: SettingsTabId) => {
    setActiveTab(nextTab);
    if (window.location.hash !== `#${nextTab}`) {
      window.history.replaceState(null, '', `#${nextTab}`);
    }
  }, []);

  const requestTabChange = useCallback(
    (nextTab: SettingsTabId) => {
      if (nextTab === activeTab) return;
      if (activeTab === 'ai' && aiDirty) {
        setPendingTab(nextTab);
        return;
      }
      commitTab(nextTab);
    },
    [activeTab, aiDirty, commitTab],
  );

  // Ensure initial URL hash is normalized
  useEffect(() => {
    if (!parseTabFromHash(window.location.hash)) {
      window.history.replaceState(null, '', `#${activeTab}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load & subscribe settings
  useEffect(() => {
    let mounted = true;
    (async () => {
      const s = await getSettings();
      if (mounted) setSettings(s);
    })();
    const unsub = subscribeSettings(setSettings);
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // Update document title to match active UI language
  useEffect(() => {
    document.title = `${t(lang, 'settingsPageTitle')} — ${t(lang, 'appName')}`;
  }, [lang]);

  // Listen to manual hash changes (guarding unsaved AI changes)
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseTabFromHash(window.location.hash);
      if (!parsed || parsed === activeTab) return;
      if (activeTab === 'ai' && aiDirty) {
        window.history.replaceState(null, '', `#${activeTab}`);
        setPendingTab(parsed);
        return;
      }
      setActiveTab(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [activeTab, aiDirty]);

  // Warn before closing or reloading tab while AI changes are unsaved
  useEffect(() => {
    if (!(activeTab === 'ai' && aiDirty)) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [activeTab, aiDirty]);

  const handleSaveAndSwitch = async () => {
    if (!pendingTab || !aiTabRef.current) return;
    setModalSaving(true);
    try {
      const ok = await aiTabRef.current.save();
      const target = pendingTab;
      setPendingTab(null);
      if (ok) {
        commitTab(target);
      }
    } finally {
      setModalSaving(false);
    }
  };

  const handleDiscardAndSwitch = () => {
    if (!pendingTab) return;
    aiTabRef.current?.discard();
    const target = pendingTab;
    setPendingTab(null);
    commitTab(target);
  };

  const handleStay = () => {
    setPendingTab(null);
  };

  const activeDef = SETTINGS_TABS.find((item) => item.id === activeTab) ?? SETTINGS_TABS[0];

  return (
    <div className="min-h-screen text-[#1d1d1f] dark:text-[#f5f5f7]">
      {/* Narrow viewport sticky header + horizontal tabs */}
      <header className="md:hidden sticky top-0 z-20 bg-[#f5f5f7]/85 dark:bg-[#141416]/85 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-4 pt-3.5 pb-3 space-y-3">
        <div className="flex items-center gap-2.5">
          <img
            src="icons/icon-48.png"
            alt="JoyDict"
            className="h-8 w-8 rounded-[9px] shadow-sm"
          />
          <div>
            <h1 className="text-[15.5px] font-semibold tracking-[-0.02em] leading-tight">
              {t(lang, 'appName')}
            </h1>
            <p className="text-[11.5px] text-[#86868b] leading-tight">
              {t(lang, 'settingsPageTitle')}
            </p>
          </div>
        </div>

        <nav
          aria-label={t(lang, 'settingsPageTitle')}
          className="flex gap-1 overflow-x-auto rounded-xl bg-black/[0.06] dark:bg-black/35 border border-black/[0.04] dark:border-white/[0.06] p-0.5"
        >
          {SETTINGS_TABS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => requestTabChange(item.id)}
                className={`flex-1 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap transition-all ${
                  active
                    ? 'bg-white dark:bg-[#48484a] text-[#1d1d1f] dark:text-white shadow-sm dark:ring-1 dark:ring-white/10'
                    : 'text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t(lang, item.labelKey)}</span>
                {item.id === 'ai' && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      aiDirty ? 'bg-amber-500' : aiReady ? 'bg-[#34c759]' : 'bg-[#8e8e93]'
                    }`}
                  />
                )}
                {item.id === 'integrations' && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      integrationsActive
                        ? 'bg-[#34c759]'
                        : integrationsPaused
                          ? 'bg-amber-500'
                          : 'bg-[#8e8e93]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main desktop macOS System Settings layout */}
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10 md:flex md:items-start md:gap-8">
        {/* Desktop Sidebar */}
        <aside className="hidden md:block w-60 shrink-0 sticky top-10 space-y-6">
          <div className="flex items-center gap-3 px-2">
            <img
              src="icons/icon-48.png"
              alt="JoyDict"
              className="h-10 w-10 rounded-[11px] shadow-sm"
            />
            <div className="min-w-0">
              <h1 className="text-[17px] font-semibold tracking-[-0.02em] leading-tight">
                {t(lang, 'appName')}
              </h1>
              <p className="text-[12px] text-[#86868b] truncate">
                {t(lang, 'settingsPageTitle')}
              </p>
            </div>
          </div>

          <nav aria-label={t(lang, 'settingsPageTitle')} className="space-y-1">
            {SETTINGS_TABS.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => requestTabChange(item.id)}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] font-medium transition-all ${
                    active
                      ? 'bg-apple-blue/[0.12] dark:bg-apple-blue-dark/20 text-apple-blue dark:text-[#409cff]'
                      : 'text-[#3a3a3c] dark:text-[#d1d1d6] hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm ${item.badgeColor}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex-1 truncate">{t(lang, item.labelKey)}</span>
                  {item.id === 'ai' && (
                    <span
                      title={
                        aiDirty
                          ? t(lang, 'unsavedBadge')
                          : aiReady
                            ? t(lang, 'aiStatusConnected')
                            : t(lang, 'aiStatusNotSet')
                      }
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        aiDirty ? 'bg-amber-500' : aiReady ? 'bg-[#34c759]' : 'bg-[#8e8e93]/70'
                      }`}
                    />
                  )}
                  {item.id === 'integrations' && (
                    <span
                      title={
                        integrationsActive
                          ? t(lang, 'integrationsSidebarActive', {
                              count: String(enabledVideoSitesCount),
                            })
                          : integrationsPaused
                            ? t(lang, 'integrationsSidebarPaused')
                            : t(lang, 'integrationsSidebarAllOff')
                      }
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        integrationsActive
                          ? 'bg-[#34c759]'
                          : integrationsPaused
                            ? 'bg-amber-500'
                            : 'bg-[#8e8e93]/70'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Tab Content */}
        <main className="flex-1 min-w-0 max-w-2xl pb-12">
          <div className="mb-6">
            <h2 className="text-[22px] font-semibold tracking-[-0.025em] leading-tight">
              {t(lang, activeDef.labelKey)}
            </h2>
            <p className="mt-1 text-[13.5px] text-[#86868b]">{t(lang, activeDef.descKey)}</p>
          </div>

          {activeTab === 'general' && <GeneralTab settings={settings} />}
          {activeTab === 'lookup' && <LookupTab settings={settings} />}
          {activeTab === 'ai' && (
            <AIProviderTab
              ref={aiTabRef}
              aiConfig={settings.ai}
              aiReady={aiReady}
              lang={lang}
              onDirtyChange={setAiDirty}
            />
          )}
          {activeTab === 'integrations' && <IntegrationsTab settings={settings} />}
          {activeTab === 'subtitles' && (
            <SubtitlesTab
              subtitle={settings.subtitle}
              targetLang={settings.targetLang}
              lang={lang}
            />
          )}
        </main>
      </div>

      <UnsavedChangesDialog
        open={pendingTab !== null}
        saving={modalSaving}
        lang={lang}
        onSaveAndSwitch={() => void handleSaveAndSwitch()}
        onDiscard={handleDiscardAndSwitch}
        onStay={handleStay}
      />
    </div>
  );
}
