import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DEFAULT_SUBTITLE_SETTINGS,
  SUBTITLE_COLOR_PRESETS,
  TARGET_LANGUAGES,
} from '../shared/constants';
import { t } from '../shared/i18n';
import { saveSettings } from '../shared/storage';
import type { SubtitleSettings, TargetLanguage, UILanguage } from '../shared/types';
import { ToggleSwitch } from '../shared/ui';

interface SubtitlesTabProps {
  subtitle: SubtitleSettings;
  targetLang: TargetLanguage;
  lang: UILanguage;
}

const PREVIEW_PRIMARY = 'Every great journey begins with a single step.';

const PREVIEW_SECONDARY_BY_LANG: Record<TargetLanguage, string> = {
  vi: 'Mọi hành trình vĩ đại đều bắt đầu từ một bước chân nhỏ.',
  en: 'Every great journey begins with a single step.',
  ja: 'どんな偉大な旅も、たった一歩から始まる。',
  ko: '모든 위대한 여정은 단 한 걸음에서 시작된다.',
  zh: '千里之行，始于足下。',
  fr: 'Chaque grand voyage commence par un premier pas.',
  de: 'Jede große Reise beginnt mit einem einzigen Schritt.',
  es: 'Todo gran viaje comienza con un solo paso.',
};

interface SubtitleColorPickerProps {
  id: string;
  label: string;
  value: string;
  customLabel: string;
  onChange: (color: string) => void;
}

function SubtitleColorPicker({
  id,
  label,
  value,
  customLabel,
  onChange,
}: SubtitleColorPickerProps) {
  const normalized = value.toLowerCase();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
      <label htmlFor={id} className="text-[13.5px] font-medium">
        {label}
      </label>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          {SUBTITLE_COLOR_PRESETS.map((preset) => {
            const active = normalized === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChange(preset)}
                title={preset.toUpperCase()}
                aria-label={`${label} ${preset}`}
                aria-pressed={active}
                style={{ backgroundColor: preset }}
                className={`h-6 w-6 rounded-full border border-black/20 dark:border-white/25 transition-transform ${
                  active
                    ? 'ring-2 ring-apple-blue dark:ring-apple-blue-dark ring-offset-2 ring-offset-white dark:ring-offset-[#242428] scale-105'
                    : 'hover:scale-110'
                }`}
              />
            );
          })}
        </div>

        <label
          title={customLabel}
          className="relative inline-flex items-center gap-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-2 py-1 cursor-pointer hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors"
        >
          <span
            style={{ backgroundColor: value }}
            className="h-4 w-4 rounded-full border border-black/20 dark:border-white/30 shrink-0"
          />
          <span className="font-mono text-[11.5px] uppercase text-[#6e6e73] dark:text-[#a1a1a6]">
            {value}
          </span>
          <input
            id={id}
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${label} — ${customLabel}`}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}

export function SubtitlesTab({ subtitle, targetLang, lang }: SubtitlesTabProps) {
  const [secondaryHovered, setSecondaryHovered] = useState(false);

  const patch = (next: Partial<SubtitleSettings>) => {
    void saveSettings({ subtitle: next });
  };

  const targetEntry = TARGET_LANGUAGES.find((item) => item.code === targetLang);
  const followLabel = t(lang, 'videoFollowTargetLang', {
    lang: targetEntry ? (lang === 'vi' ? targetEntry.labelVi : targetEntry.labelEn) : targetLang,
  });

  const effectiveSecondaryLang: TargetLanguage =
    subtitle.secondaryLang === 'auto' ? targetLang : subtitle.secondaryLang;
  const previewSecondary =
    PREVIEW_SECONDARY_BY_LANG[effectiveSecondaryLang] ?? PREVIEW_SECONDARY_BY_LANG.vi;

  const hasVisibleLines = subtitle.showPrimary || subtitle.showSecondary;
  const isBlurred = subtitle.blurSecondary && !secondaryHovered;

  const hasCustomStyle =
    subtitle.primaryColor.toLowerCase() !== DEFAULT_SUBTITLE_SETTINGS.primaryColor.toLowerCase() ||
    subtitle.secondaryColor.toLowerCase() !==
      DEFAULT_SUBTITLE_SETTINGS.secondaryColor.toLowerCase() ||
    subtitle.primaryFontSize !== DEFAULT_SUBTITLE_SETTINGS.primaryFontSize ||
    subtitle.secondaryFontSize !== DEFAULT_SUBTITLE_SETTINGS.secondaryFontSize ||
    subtitle.backgroundOpacity !== DEFAULT_SUBTITLE_SETTINGS.backgroundOpacity;

  return (
    <div className="space-y-6">
      {/* Group 1: Overview & Language */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'videoGroupOverview')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoShowLearningPanel')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">
                {t(lang, 'videoShowLearningPanelDesc')}
              </p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.showLearningPanel}
              ariaLabel={t(lang, 'videoShowLearningPanel')}
              onChange={() => patch({ showLearningPanel: !subtitle.showLearningPanel })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <label htmlFor="joydict-sub-secondary-lang" className="text-[13.5px] font-medium">
              {t(lang, 'videoSecondaryLang')}
            </label>
            <select
              id="joydict-sub-secondary-lang"
              value={subtitle.secondaryLang}
              onChange={(e) => patch({ secondaryLang: e.target.value as 'auto' | TargetLanguage })}
              className="rounded-lg bg-black/[0.05] dark:bg-white/[0.08] px-3 py-1.5 text-[12.5px] font-medium focus:outline-none focus:ring-2 focus:ring-apple-blue/30"
            >
              <option value="auto" className="bg-white dark:bg-[#232326]">
                {followLabel}
              </option>
              {TARGET_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code} className="bg-white dark:bg-[#232326]">
                  {lang === 'vi' ? item.labelVi : item.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Group 2: Playback & Shadowing */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'videoGroupPlayback')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoHoverPause')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">{t(lang, 'videoHoverPauseDesc')}</p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.hoverPause}
              ariaLabel={t(lang, 'videoHoverPause')}
              onChange={() => patch({ hoverPause: !subtitle.hoverPause })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoAutoPauseCue')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">
                {t(lang, 'videoAutoPauseCueDesc')}
              </p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.autoPauseCue}
              ariaLabel={t(lang, 'videoAutoPauseCue')}
              onChange={() => patch({ autoPauseCue: !subtitle.autoPauseCue })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoHideNative')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">{t(lang, 'videoHideNativeDesc')}</p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.hideNativeCaptions}
              ariaLabel={t(lang, 'videoHideNative')}
              onChange={() => patch({ hideNativeCaptions: !subtitle.hideNativeCaptions })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoShortcuts')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">{t(lang, 'videoShortcutsDesc')}</p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.shortcutsEnabled}
              ariaLabel={t(lang, 'videoShortcuts')}
              onChange={() => patch({ shortcutsEnabled: !subtitle.shortcutsEnabled })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoAutoRecordShadowing')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">
                {t(lang, 'videoAutoRecordShadowingDesc')}
              </p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.autoRecordShadowing}
              ariaLabel={t(lang, 'videoAutoRecordShadowing')}
              onChange={() => patch({ autoRecordShadowing: !subtitle.autoRecordShadowing })}
            />
          </div>
        </div>
      </section>

      {/* Group 3: Appearance & Sizing + Live Preview */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'videoGroupAppearance')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {/* Live Video Subtitle Preview (mirrors SubtitleOverlay.tsx) */}
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#6e6e73] dark:text-[#a1a1a6]">
                {t(lang, 'videoPreviewLabel')}
              </span>
              {subtitle.showSecondary && subtitle.blurSecondary && (
                <span className="text-[11px] text-[#86868b]">
                  {t(lang, 'videoPreviewHoverHint')}
                </span>
              )}
            </div>

            <div className="relative overflow-hidden rounded-xl bg-gradient-to-b from-[#1e2433] via-[#141822] to-[#0b0d12] px-4 pt-8 pb-3.5 border border-black/15 dark:border-white/10">
              {/* Ambient scene highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 h-28 w-72 rounded-full bg-apple-blue/20 blur-2xl"
              />

              <div className="relative flex justify-center min-h-[76px] items-center">
                {!hasVisibleLines ? (
                  <span className="rounded-full bg-white/10 px-3.5 py-1.5 text-[12px] text-white/65 border border-white/10">
                    {t(lang, 'videoPreviewHiddenLines')}
                  </span>
                ) : (
                  <div
                    style={{
                      backgroundColor: `rgba(12, 12, 16, ${subtitle.backgroundOpacity})`,
                      backdropFilter:
                        subtitle.backgroundOpacity > 0.05 ? 'blur(12px) saturate(150%)' : 'none',
                      WebkitBackdropFilter:
                        subtitle.backgroundOpacity > 0.05 ? 'blur(12px) saturate(150%)' : 'none',
                    }}
                    className={`max-w-full rounded-xl px-4 py-2 text-center space-y-1 transition-all duration-150 ${
                      subtitle.backgroundOpacity > 0
                        ? 'border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.45)]'
                        : ''
                    }`}
                  >
                    {subtitle.showPrimary && (
                      <p
                        style={{
                          fontSize: `${subtitle.primaryFontSize}px`,
                          lineHeight: 1.38,
                          color: subtitle.primaryColor,
                        }}
                        className="font-semibold tracking-[-0.01em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                      >
                        {PREVIEW_PRIMARY}
                      </p>
                    )}
                    {subtitle.showSecondary && (
                      <p
                        onMouseEnter={() => setSecondaryHovered(true)}
                        onMouseLeave={() => setSecondaryHovered(false)}
                        style={{
                          fontSize: `${subtitle.secondaryFontSize}px`,
                          lineHeight: 1.38,
                          color: subtitle.secondaryColor,
                          filter: isBlurred ? 'blur(6px)' : 'none',
                        }}
                        className={`font-normal drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] transition-[filter,opacity] duration-150 ${
                          isBlurred ? 'cursor-pointer opacity-80 select-none' : ''
                        }`}
                      >
                        {previewSecondary}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Subtle mock video scrubber */}
              <div aria-hidden="true" className="relative mt-5 flex items-center gap-2.5">
                <div className="h-1 flex-1 rounded-full bg-white/15 overflow-hidden">
                  <div className="h-full w-[38%] rounded-full bg-[#ff3b30]" />
                </div>
                <span className="font-mono text-[10px] text-white/50">02:14 / 05:50</span>
              </div>
            </div>
          </div>

          {/* Primary / Secondary Line Visibility Toggles */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="text-[13.5px] font-medium">{t(lang, 'videoShowPrimary')}</span>
            <ToggleSwitch
              size="md"
              checked={subtitle.showPrimary}
              ariaLabel={t(lang, 'videoShowPrimary')}
              onChange={() => patch({ showPrimary: !subtitle.showPrimary })}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <span className="text-[13.5px] font-medium">{t(lang, 'videoShowSecondary')}</span>
            <ToggleSwitch
              size="md"
              checked={subtitle.showSecondary}
              ariaLabel={t(lang, 'videoShowSecondary')}
              onChange={() => patch({ showSecondary: !subtitle.showSecondary })}
            />
          </div>

          {/* Blur Secondary Toggle */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'videoBlurSecondary')}</p>
              <p className="text-[12px] text-[#86868b] mt-0.5">{t(lang, 'videoBlurDesc')}</p>
            </div>
            <ToggleSwitch
              size="md"
              checked={subtitle.blurSecondary}
              ariaLabel={t(lang, 'videoBlurSecondary')}
              onChange={() => patch({ blurSecondary: !subtitle.blurSecondary })}
            />
          </div>

          {/* Text Color Pickers */}
          <SubtitleColorPicker
            id="joydict-sub-primary-color"
            label={t(lang, 'videoPrimaryColor')}
            value={subtitle.primaryColor}
            customLabel={t(lang, 'videoCustomColor')}
            onChange={(primaryColor) => patch({ primaryColor })}
          />

          <SubtitleColorPicker
            id="joydict-sub-secondary-color"
            label={t(lang, 'videoSecondaryColor')}
            value={subtitle.secondaryColor}
            customLabel={t(lang, 'videoCustomColor')}
            onChange={(secondaryColor) => patch({ secondaryColor })}
          />

          {/* Font size & background sliders */}
          <div className="px-4 py-4 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="joydict-sub-primary-size" className="font-medium">
                  {t(lang, 'videoPrimarySize')}
                </label>
                <span className="font-mono text-[12px] text-[#86868b]">
                  {subtitle.primaryFontSize}px
                </span>
              </div>
              <input
                id="joydict-sub-primary-size"
                type="range"
                min={14}
                max={36}
                step={1}
                value={subtitle.primaryFontSize}
                onChange={(e) => patch({ primaryFontSize: Number(e.target.value) })}
                className="w-full h-1.5 accent-[#007AFF] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="joydict-sub-secondary-size" className="font-medium">
                  {t(lang, 'videoSecondarySize')}
                </label>
                <span className="font-mono text-[12px] text-[#86868b]">
                  {subtitle.secondaryFontSize}px
                </span>
              </div>
              <input
                id="joydict-sub-secondary-size"
                type="range"
                min={12}
                max={30}
                step={1}
                value={subtitle.secondaryFontSize}
                onChange={(e) => patch({ secondaryFontSize: Number(e.target.value) })}
                className="w-full h-1.5 accent-[#007AFF] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="joydict-sub-bg-opacity" className="font-medium">
                  {t(lang, 'videoBgOpacity')}
                </label>
                <span className="font-mono text-[12px] text-[#86868b]">
                  {Math.round(subtitle.backgroundOpacity * 100)}%
                </span>
              </div>
              <input
                id="joydict-sub-bg-opacity"
                type="range"
                min={0}
                max={95}
                step={5}
                value={Math.round(subtitle.backgroundOpacity * 100)}
                onChange={(e) =>
                  patch({ backgroundOpacity: Number((Number(e.target.value) / 100).toFixed(2)) })
                }
                className="w-full h-1.5 accent-[#007AFF] cursor-pointer"
              />
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-end gap-4">
              {hasCustomStyle && (
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      primaryColor: DEFAULT_SUBTITLE_SETTINGS.primaryColor,
                      secondaryColor: DEFAULT_SUBTITLE_SETTINGS.secondaryColor,
                      primaryFontSize: DEFAULT_SUBTITLE_SETTINGS.primaryFontSize,
                      secondaryFontSize: DEFAULT_SUBTITLE_SETTINGS.secondaryFontSize,
                      backgroundOpacity: DEFAULT_SUBTITLE_SETTINGS.backgroundOpacity,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t(lang, 'videoResetStyle')}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  patch({
                    positionX: DEFAULT_SUBTITLE_SETTINGS.positionX,
                    positionY: DEFAULT_SUBTITLE_SETTINGS.positionY,
                  })
                }
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-apple-blue dark:text-apple-blue-dark hover:underline"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t(lang, 'videoResetPosition')}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
