import { useEffect, useRef } from 'react';
import { RotateCcw, Settings2, X } from 'lucide-react';
import {
  DEFAULT_SUBTITLE_SETTINGS,
  SUBTITLE_COLOR_PRESETS,
  TARGET_LANGUAGES,
} from '../../shared/constants';
import { t } from '../../shared/i18n';
import type { SubtitleSettings, TargetLanguage, UILanguage } from '../../shared/types';
import { ToggleSwitch } from '../../shared/ui';
import type { AnchorRect } from '../selection';
import type { CaptionTrack } from './types';

interface QuickSettingsPopoverProps {
  anchor: AnchorRect | null;
  settings: SubtitleSettings;
  targetLang: TargetLanguage;
  lang: UILanguage;
  tracks: CaptionTrack[];
  selectedTrackId: string | null;
  onSelectTrack: (trackId: string) => void;
  onPatchSubtitle: (patch: Partial<SubtitleSettings>) => void;
  onOpenFullSettings: () => void;
  onClose: () => void;
}

const POPOVER_W = 340;
const POPOVER_MAX_H = 520;
const PAD = 12;

export function QuickSettingsPopover({
  anchor,
  settings,
  targetLang,
  lang,
  tracks,
  selectedTrackId,
  onSelectTrack,
  onPatchSubtitle,
  onOpenFullSettings,
  onClose,
}: QuickSettingsPopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const path = e.composedPath();
      if (ref.current && path.includes(ref.current)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const width = Math.min(POPOVER_W, window.innerWidth - PAD * 2);
  const maxHeight = Math.min(POPOVER_MAX_H, window.innerHeight - PAD * 2);

  let left = window.innerWidth - width - PAD;
  let top = window.innerHeight - maxHeight - 64;
  if (anchor) {
    left = Math.min(
      Math.max(PAD, anchor.right - width),
      Math.max(PAD, window.innerWidth - width - PAD),
    );
    const preferredTop = anchor.top - maxHeight - 12;
    top =
      preferredTop >= PAD
        ? preferredTop
        : Math.min(anchor.bottom + 10, Math.max(PAD, window.innerHeight - maxHeight - PAD));
  }

  const targetLangEntry = TARGET_LANGUAGES.find((item) => item.code === targetLang);
  const followLabel = t(lang, 'videoFollowTargetLang', {
    lang: targetLangEntry
      ? lang === 'vi'
        ? targetLangEntry.labelVi
        : targetLangEntry.labelEn
      : targetLang,
  });

  const hasVisibleLines = settings.showPrimary || settings.showSecondary;

  return (
    <div
      ref={ref}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        maxHeight: `${maxHeight}px`,
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed pointer-events-auto z-40 flex flex-col rounded-2xl joydict-glass text-[#1d1d1f] dark:text-[#f5f5f7] border border-white/50 dark:border-white/15 animate-apple-pop overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white text-[10px] font-bold tracking-tight transition-colors ${
              hasVisibleLines ? 'bg-[#007AFF]' : 'bg-[#86868b]'
            }`}
          >
            JD
          </span>
          <span className="text-[13px] font-semibold tracking-tight truncate">
            {t(lang, 'videoQuickSettings')}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t(lang, 'close')}
          className="p-1 rounded-lg text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable grouped controls */}
      <div className="joydict-scroll flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5 text-[12.5px]">
        {/* Group 1: Subtitle Lines (Integrated Track/Language + Toggle) */}
        <div className="space-y-2">
          <p className="px-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#86868b]">
            {t(lang, 'videoSectionSubtitles')}
          </p>

          <div className="rounded-xl p-2.5 joydict-glass-card space-y-2.5">
            {/* Primary line */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">
                  {t(lang, 'videoPrimaryLine')}
                </span>
                <ToggleSwitch
                  checked={settings.showPrimary}
                  ariaLabel={t(lang, 'videoShowPrimary')}
                  onChange={() => onPatchSubtitle({ showPrimary: !settings.showPrimary })}
                />
              </div>
              <select
                value={selectedTrackId ?? ''}
                disabled={tracks.length === 0 || !settings.showPrimary}
                onChange={(e) => onSelectTrack(e.target.value)}
                className="w-full truncate rounded-lg bg-black/[0.06] dark:bg-white/[0.09] px-2.5 py-1.5 text-[12px] font-medium focus:outline-none disabled:opacity-45"
              >
                {tracks.length === 0 ? (
                  <option value="">{t(lang, 'videoNoCaptions')}</option>
                ) : (
                  tracks.map((tr) => (
                    <option key={tr.id} value={tr.id} className="bg-white dark:bg-[#232326]">
                      {tr.name}
                      {tr.isAutoGenerated ? ` (${t(lang, 'videoAutoGenerated')})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="border-t border-black/[0.06] dark:border-white/[0.08]" />

            {/* Secondary translation line */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7]">
                  {t(lang, 'videoSecondaryLine')}
                </span>
                <ToggleSwitch
                  checked={settings.showSecondary}
                  ariaLabel={t(lang, 'videoShowSecondary')}
                  onChange={() => onPatchSubtitle({ showSecondary: !settings.showSecondary })}
                />
              </div>
              <select
                value={settings.secondaryLang}
                disabled={!settings.showSecondary}
                onChange={(e) =>
                  onPatchSubtitle({ secondaryLang: e.target.value as 'auto' | TargetLanguage })
                }
                className="w-full truncate rounded-lg bg-black/[0.06] dark:bg-white/[0.09] px-2.5 py-1.5 text-[12px] font-medium focus:outline-none disabled:opacity-45"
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

              {settings.showSecondary && (
                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#6e6e73] dark:text-[#a1a1a6] leading-snug">
                    {t(lang, 'videoBlurSecondary')}
                  </span>
                  <ToggleSwitch
                    checked={settings.blurSecondary}
                    ariaLabel={t(lang, 'videoBlurSecondary')}
                    onChange={() => onPatchSubtitle({ blurSecondary: !settings.blurSecondary })}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Group 2: Playback & Interaction Controls */}
        <div className="space-y-2">
          <p className="px-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#86868b]">
            {t(lang, 'videoSectionControls')}
          </p>
          <div className="rounded-xl p-2.5 joydict-glass-card space-y-2">
            <SettingToggleRow
              label={t(lang, 'videoShowLearningPanel')}
              checked={settings.showLearningPanel}
              onToggle={() =>
                onPatchSubtitle({ showLearningPanel: !settings.showLearningPanel })
              }
            />
            <SettingToggleRow
              label={t(lang, 'videoHoverPause')}
              checked={settings.hoverPause}
              onToggle={() => onPatchSubtitle({ hoverPause: !settings.hoverPause })}
            />
            <SettingToggleRow
              label={t(lang, 'videoAutoPauseCue')}
              checked={settings.autoPauseCue}
              onToggle={() => onPatchSubtitle({ autoPauseCue: !settings.autoPauseCue })}
            />
            <SettingToggleRow
              label={t(lang, 'videoHideNative')}
              checked={settings.hideNativeCaptions}
              onToggle={() => onPatchSubtitle({ hideNativeCaptions: !settings.hideNativeCaptions })}
            />
            <SettingToggleRow
              label={t(lang, 'videoShortcuts')}
              checked={settings.shortcutsEnabled}
              onToggle={() => onPatchSubtitle({ shortcutsEnabled: !settings.shortcutsEnabled })}
            />
          </div>
        </div>

        {/* Group 3: Display Sliders */}
        <div className="space-y-2">
          <p className="px-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#86868b]">
            {t(lang, 'videoSectionDisplay')}
          </p>
          <div className="rounded-xl p-2.5 joydict-glass-card space-y-2.5">
            <SliderRow
              label={t(lang, 'videoPrimarySize')}
              valueLabel={`${settings.primaryFontSize}px`}
              min={14}
              max={36}
              step={1}
              value={settings.primaryFontSize}
              onChange={(v) => onPatchSubtitle({ primaryFontSize: v })}
            />
            <SliderRow
              label={t(lang, 'videoSecondarySize')}
              valueLabel={`${settings.secondaryFontSize}px`}
              min={12}
              max={30}
              step={1}
              value={settings.secondaryFontSize}
              onChange={(v) => onPatchSubtitle({ secondaryFontSize: v })}
            />
            <SliderRow
              label={t(lang, 'videoBgOpacity')}
              valueLabel={`${Math.round(settings.backgroundOpacity * 100)}%`}
              min={0}
              max={95}
              step={5}
              value={Math.round(settings.backgroundOpacity * 100)}
              onChange={(v) =>
                onPatchSubtitle({ backgroundOpacity: Number((v / 100).toFixed(2)) })
              }
            />
            <div className="border-t border-black/[0.06] dark:border-white/[0.08] pt-2 space-y-2">
              <ColorRow
                label={t(lang, 'videoPrimaryColor')}
                value={settings.primaryColor}
                customLabel={t(lang, 'videoCustomColor')}
                onChange={(color) => onPatchSubtitle({ primaryColor: color })}
              />
              <ColorRow
                label={t(lang, 'videoSecondaryColor')}
                value={settings.secondaryColor}
                customLabel={t(lang, 'videoCustomColor')}
                onChange={(color) => onPatchSubtitle({ secondaryColor: color })}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="shrink-0 flex items-center justify-between px-4 py-2 border-t border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02]">
        <button
          type="button"
          onClick={() =>
            onPatchSubtitle({
              positionX: DEFAULT_SUBTITLE_SETTINGS.positionX,
              positionY: DEFAULT_SUBTITLE_SETTINGS.positionY,
            })
          }
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{t(lang, 'videoResetPosition')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenFullSettings();
          }}
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#007AFF] hover:underline"
        >
          <Settings2 className="w-3 h-3" />
          <span>{t(lang, 'videoFullSettings')}</span>
        </button>
      </div>
    </div>
  );
}

function SettingToggleRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[12px] text-[#1d1d1f] dark:text-[#e5e5ea] leading-snug">{label}</span>
      <ToggleSwitch checked={checked} ariaLabel={label} onChange={onToggle} />
    </div>
  );
}

function SliderRow({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="text-[#6e6e73] dark:text-[#a1a1a6]">{label}</span>
        <span className="font-mono text-[#1d1d1f] dark:text-[#e5e5ea]">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 accent-[#007AFF] cursor-pointer"
      />
    </div>
  );
}

function ColorRow({
  label,
  value,
  customLabel,
  onChange,
}: {
  label: string;
  value: string;
  customLabel: string;
  onChange: (color: string) => void;
}) {
  const normalized = value.toLowerCase();
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11.5px] text-[#6e6e73] dark:text-[#a1a1a6] truncate">{label}</span>
      <div className="flex items-center gap-1 shrink-0">
        {SUBTITLE_COLOR_PRESETS.map((preset) => {
          const active = normalized === preset.toLowerCase();
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              aria-label={`${label} ${preset}`}
              style={{ backgroundColor: preset }}
              className={`h-4 w-4 rounded-full border border-black/25 dark:border-white/30 transition-transform ${
                active ? 'ring-2 ring-[#007AFF] ring-offset-1 ring-offset-white dark:ring-offset-[#232326] scale-110' : 'hover:scale-110'
              }`}
            />
          );
        })}
        <label
          title={customLabel}
          className="relative h-5 w-5 rounded-full overflow-hidden border border-black/20 dark:border-white/25 cursor-pointer ml-0.5 flex items-center justify-center"
          style={{
            background:
              'conic-gradient(from 0deg, #ff3b30, #ff9500, #ffcc00, #34c759, #007aff, #af52de, #ff3b30)',
          }}
        >
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${label} — ${customLabel}`}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
          <span
            style={{ backgroundColor: value }}
            className="h-2.5 w-2.5 rounded-full border border-white/80 pointer-events-none"
          />
        </label>
      </div>
    </div>
  );
}
