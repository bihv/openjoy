import { TARGET_LANGUAGES, TRANSLATION_PROVIDERS } from '../shared/constants';
import { t } from '../shared/i18n';
import { saveSettings } from '../shared/storage';
import { SegmentedControl, ToggleSwitch } from '../shared/ui';
import type {
  TargetLanguage,
  TranslationProviderId,
  TriggerMode,
  UserSettings,
} from '../shared/types';

interface LookupTabProps {
  settings: UserSettings;
}

export function LookupTab({ settings }: LookupTabProps) {
  const lang = settings.uiLang;

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'settingsBehavior')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <label htmlFor="joydict-target-lang" className="text-[13.5px] font-medium">
              {t(lang, 'targetLangLabel')}
            </label>
            <select
              id="joydict-target-lang"
              value={settings.targetLang}
              onChange={(e) => void saveSettings({ targetLang: e.target.value as TargetLanguage })}
              className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-3 py-1.5 text-[12.5px] font-medium focus:outline-none focus:ring-2 focus:ring-apple-blue/30"
            >
              {TARGET_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code} className="bg-white dark:bg-[#232326]">
                  {lang === 'vi' ? item.labelVi : item.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <label htmlFor="joydict-translation-provider" className="text-[13.5px] font-medium">
              {t(lang, 'translationProviderLabel')}
            </label>
            <select
              id="joydict-translation-provider"
              value={settings.translationProvider}
              onChange={(e) =>
                void saveSettings({
                  translationProvider: e.target.value as TranslationProviderId,
                })
              }
              className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-3 py-1.5 text-[12.5px] font-medium focus:outline-none focus:ring-2 focus:ring-apple-blue/30"
            >
              {TRANSLATION_PROVIDERS.map((provider) => (
                <option
                  key={provider.id}
                  value={provider.id}
                  className="bg-white dark:bg-[#232326]"
                >
                  {provider.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3.5">
            <span className="text-[13.5px] font-medium">{t(lang, 'triggerLabel')}</span>
            <SegmentedControl<TriggerMode>
              size="md"
              value={settings.triggerMode}
              onChange={(modeVal) => void saveSettings({ triggerMode: modeVal })}
              options={[
                { value: 'pill', label: t(lang, 'triggerPill') },
                { value: 'instant', label: t(lang, 'triggerInstant') },
                { value: 'alt', label: t(lang, 'triggerAlt') },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'doubleClickLabel')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">{t(lang, 'doubleClickDesc')}</p>
            </div>
            <ToggleSwitch
              size="md"
              checked={settings.doubleClickWord}
              ariaLabel={t(lang, 'doubleClickLabel')}
              onChange={() => void saveSettings({ doubleClickWord: !settings.doubleClickWord })}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
