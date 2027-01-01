import { ExternalLink, Info, Keyboard } from 'lucide-react';
import { t } from '../shared/i18n';
import { saveSettings } from '../shared/storage';
import { SegmentedControl, ToggleSwitch } from '../shared/ui';
import type { ThemeMode, UILanguage, UserSettings } from '../shared/types';

interface GeneralTabProps {
  settings: UserSettings;
}

export function GeneralTab({ settings }: GeneralTabProps) {
  const lang = settings.uiLang;
  const version =
    typeof chrome !== 'undefined' && chrome.runtime?.getManifest
      ? chrome.runtime.getManifest().version
      : '1.0.0';

  const handleOpenShortcuts = async () => {
    try {
      await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    } catch (err) {
      console.error('Failed to open Chrome shortcuts page:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Extension Master Toggle */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'settingsExtensionSection')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'extensionEnabled')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">
                {t(lang, 'extensionEnabledDesc')}
              </p>
            </div>
            <ToggleSwitch
              size="md"
              checked={settings.enabled}
              ariaLabel={t(lang, 'extensionEnabled')}
              onChange={() => void saveSettings({ enabled: !settings.enabled })}
            />
          </div>
        </div>
      </section>

      {/* Appearance & Language */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'settingsAppearance')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="text-[13.5px] font-medium">{t(lang, 'languageLabel')}</span>
            <SegmentedControl<UILanguage>
              size="md"
              value={settings.uiLang}
              onChange={(code) => void saveSettings({ uiLang: code })}
              options={[
                { value: 'en', label: 'English' },
                { value: 'vi', label: 'Tiếng Việt' },
              ]}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3.5">
            <span className="text-[13.5px] font-medium">{t(lang, 'themeLabel')}</span>
            <SegmentedControl<ThemeMode>
              size="md"
              value={settings.theme}
              onChange={(themeVal) => void saveSettings({ theme: themeVal })}
              options={[
                { value: 'system', label: t(lang, 'themeSystem') },
                { value: 'light', label: t(lang, 'themeLight') },
                { value: 'dark', label: t(lang, 'themeDark') },
              ]}
            />
          </div>
        </div>
      </section>

      {/* Shortcuts & About */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'settingsShortcutsAbout')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.05] dark:bg-white/[0.08] text-[#6e6e73] dark:text-[#a1a1a6]">
                <Keyboard className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[13.5px] font-medium">{t(lang, 'shortcutsLabel')}</p>
                <p className="text-[12px] text-[#86868b] mt-0.5">{t(lang, 'shortcutsDesc')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleOpenShortcuts()}
              className="apple-btn-secondary shrink-0 px-3 py-1.5 text-[12.5px]"
            >
              <span>{t(lang, 'openShortcutsBtn')}</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-70" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.05] dark:bg-white/[0.08] text-[#6e6e73] dark:text-[#a1a1a6]">
                <Info className="h-4 w-4" />
              </div>
              <span className="text-[13.5px] font-medium">{t(lang, 'versionLabel')}</span>
            </div>
            <span className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-1 font-mono text-[12px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
              v{version}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
