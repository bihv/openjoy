import { PauseCircle } from 'lucide-react';
import {
  isSupportedVideoSiteId,
  VIDEO_SITE_INTEGRATIONS,
} from '../shared/constants';
import { t, type I18nKey } from '../shared/i18n';
import { saveSettings } from '../shared/storage';
import type {
  UserSettings,
  VideoSiteFeatureKey,
  VideoSiteId,
  VideoSiteIntegrationDef,
} from '../shared/types';
import { ToggleSwitch } from '../shared/ui';

interface IntegrationsTabProps {
  settings: UserSettings;
}

const SITE_DESC_KEYS: Record<VideoSiteId, I18nKey> = {
  youtube: 'integrationDescYoutube',
  netflix: 'integrationDescNetflix',
  udemy: 'integrationDescUdemy',
  coursera: 'integrationDescCoursera',
  vimeo: 'integrationDescVimeo',
  ted: 'integrationDescTed',
};

const FEATURE_LABEL_KEYS: Record<VideoSiteFeatureKey, I18nKey> = {
  dualSubtitles: 'integrationFeatureDualSubtitles',
  transcript: 'integrationFeatureTranscript',
  shadowing: 'integrationFeatureShadowing',
  quiz: 'integrationFeatureQuiz',
};

function SiteBrandBadge({
  site,
  muted = false,
}: {
  site: VideoSiteIntegrationDef;
  muted?: boolean;
}) {
  const tileStyleBySite: Record<VideoSiteId, string> = {
    youtube: 'bg-white',
    netflix: 'bg-[#141414]',
    udemy: 'bg-white',
    coursera: 'bg-white',
    vimeo: 'bg-[#1AB7EA]',
    ted: 'bg-[#141414]',
  };

  const renderBrandSvg = () => {
    switch (site.id) {
      case 'youtube':
        return (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-[22px] w-[22px] text-[#FF0000] fill-current"
          >
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
        );
      case 'netflix':
        return (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-[20px] w-[20px] text-[#E50914] fill-current"
          >
            <path d="m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z" />
          </svg>
        );
      case 'udemy':
        return (
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[20px] w-[20px]">
            <path
              fill="#A435F0"
              d="M12 0L5.81 3.573v3.574l6.189-3.574 6.191 3.574V3.573z"
            />
            <path
              fill="#1C1D1F"
              d="M5.81 10.148v8.144c0 1.85.589 3.243 1.741 4.234S10.177 24 11.973 24s3.269-.482 4.448-1.474c1.179-.991 1.768-2.439 1.768-4.314v-8.064h-3.242v7.85c0 2.036-1.509 3.055-2.948 3.055-1.428 0-2.947-.991-2.947-3.027v-7.878z"
            />
          </svg>
        );
      case 'coursera':
        return (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-[21px] w-[21px] text-[#0056D2] fill-current"
          >
            <path d="M11.374 23.977c-4.183-.21-8.006-2.626-9.959-6.347-2.097-3.858-1.871-8.864.732-12.454C4.748 1.338 9.497-.698 14.281.23c4.583.857 8.351 4.494 9.358 8.911 1.122 4.344-.423 9.173-3.925 12.04-2.289 1.953-5.295 2.956-8.34 2.797zm7.705-8.05a588.737 588.737 0 0 0-3.171-1.887c-.903 1.483-2.885 2.248-4.57 1.665-2.024-.639-3.394-2.987-2.488-5.134.801-2.009 2.79-2.707 4.357-2.464a4.19 4.19 0 0 1 2.623 1.669c1.077-.631 2.128-1.218 3.173-1.855-2.03-3.118-6.151-4.294-9.656-2.754-3.13 1.423-4.89 4.68-4.388 7.919.54 3.598 3.73 6.486 7.716 6.404a7.664 7.664 0 0 0 6.404-3.563z" />
          </svg>
        );
      case 'vimeo':
        return (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-[19px] w-[19px] text-white fill-current"
          >
            <path d="M23.9765 6.4168c-.105 2.338-1.739 5.5429-4.894 9.6088-3.2679 4.247-6.0258 6.3699-8.2898 6.3699-1.409 0-2.578-1.294-3.553-3.881l-1.9179-7.1138c-.719-2.584-1.488-3.878-2.312-3.878-.179 0-.806.378-1.8809 1.132l-1.129-1.457a315.06 315.06 0 003.501-3.1279c1.579-1.368 2.765-2.085 3.5539-2.159 1.867-.18 3.016 1.1 3.447 3.838.465 2.953.789 4.789.971 5.5069.5389 2.45 1.1309 3.674 1.7759 3.674.502 0 1.256-.796 2.265-2.385 1.004-1.589 1.54-2.797 1.612-3.628.144-1.371-.395-2.061-1.614-2.061-.574 0-1.167.121-1.777.391 1.186-3.8679 3.434-5.7568 6.7619-5.6368 2.4729.06 3.6279 1.664 3.4929 4.7969z" />
          </svg>
        );
      case 'ted':
        return (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-[24px] w-[24px] text-[#E62B1E] fill-current"
          >
            <path d="M0 7.664v2.223h2.43v6.449H5.1v-6.45h2.43V7.665zm7.945 0v8.672h7.31v-2.223h-4.638v-1.08h4.637v-2.066h-4.637v-1.08h4.637V7.664zm7.759 0v8.672h3.863c3.024 0 4.433-1.688 4.433-4.349 0-2.185-1.021-4.323-3.912-4.323zm2.672 2.223h.85c1.931 0 2.102 1.518 2.102 2.063 0 .815-.243 2.163-1.907 2.163h-1.045z" />
          </svg>
        );
    }
  };

  return (
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-black/[0.08] dark:ring-white/[0.12] shadow-sm select-none ${
        tileStyleBySite[site.id]
      } ${muted ? 'opacity-80' : ''}`}
    >
      {renderBrandSvg()}
    </div>
  );
}

export function IntegrationsTab({ settings }: IntegrationsTabProps) {
  const lang = settings.uiLang;
  const globalEnabled = settings.enabled;

  const supportedSites = VIDEO_SITE_INTEGRATIONS.filter((s) => s.status === 'supported');
  const upcomingSites = VIDEO_SITE_INTEGRATIONS.filter((s) => s.status === 'coming_soon');

  return (
    <div className="space-y-6">
      {/* Global Paused Banner */}
      {!globalEnabled && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.09] dark:bg-amber-400/[0.11] px-4 py-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <PauseCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-amber-900 dark:text-amber-200 leading-snug">
                {t(lang, 'integrationsPausedTitle')}
              </p>
              <p className="text-[12px] text-amber-800/85 dark:text-amber-200/80 mt-0.5 leading-snug">
                {t(lang, 'integrationsPausedDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void saveSettings({ enabled: true })}
            className="shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 px-3 py-1.5 text-[12px] font-semibold text-white dark:text-[#1c1c1e] transition-colors"
          >
            {t(lang, 'integrationsResumeBtn')}
          </button>
        </div>
      )}

      {/* Group 1: Supported Video Sites */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'integrationsSupportedGroup')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {supportedSites.map((site) => {
            const siteId = isSupportedVideoSiteId(site.id) ? site.id : null;
            const isSiteEnabled = siteId ? Boolean(settings.videoSites[siteId]) : false;

            const statusKind: 'active' | 'paused' | 'off' = !isSiteEnabled
              ? 'off'
              : globalEnabled
                ? 'active'
                : 'paused';

            const statusBadgeClass =
              statusKind === 'active'
                ? 'bg-[#34c759]/15 text-[#248a3d] dark:text-[#30d158]'
                : statusKind === 'paused'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-black/[0.06] dark:bg-white/[0.1] text-[#6e6e73] dark:text-[#a1a1a6]';

            const statusDotClass =
              statusKind === 'active'
                ? 'bg-[#34c759]'
                : statusKind === 'paused'
                  ? 'bg-amber-500'
                  : 'bg-[#8e8e93]';

            const statusLabel =
              statusKind === 'active'
                ? t(lang, 'integrationsStatusActive')
                : statusKind === 'paused'
                  ? t(lang, 'integrationsStatusPaused')
                  : t(lang, 'integrationsStatusOff');

            return (
              <div
                key={site.id}
                className="flex items-start justify-between gap-4 px-4 py-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <SiteBrandBadge site={site} muted={!isSiteEnabled} />
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold tracking-[-0.01em] leading-tight">
                        {site.name}
                      </span>
                      <span className="text-[11.5px] font-mono text-[#86868b]">
                        {site.domain}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
                        {statusLabel}
                      </span>
                    </div>

                    <p className="text-[12px] text-[#6e6e73] dark:text-[#a1a1a6] leading-relaxed">
                      {t(lang, SITE_DESC_KEYS[site.id])}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {site.features.map((feat) => (
                        <span
                          key={feat}
                          className="rounded-md bg-black/[0.045] dark:bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-[#515154] dark:text-[#c7c7cc]"
                        >
                          {t(lang, FEATURE_LABEL_KEYS[feat])}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-0.5 shrink-0">
                  <ToggleSwitch
                    size="md"
                    checked={isSiteEnabled}
                    ariaLabel={site.name}
                    onChange={() => {
                      if (!siteId) return;
                      void saveSettings({
                        videoSites: { [siteId]: !isSiteEnabled },
                      });
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Group 2: Upcoming Platforms */}
      <section className="space-y-2">
        <h2 className="px-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
          {t(lang, 'integrationsUpcomingGroup')}
        </h2>
        <div className="apple-card divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {upcomingSites.map((site) => (
            <div
              key={site.id}
              aria-disabled="true"
              className="flex items-start justify-between gap-4 px-4 py-3.5 opacity-70 select-none"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <SiteBrandBadge site={site} muted />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold tracking-[-0.01em] leading-tight">
                      {site.name}
                    </span>
                    <span className="text-[11.5px] font-mono text-[#86868b]">
                      {site.domain}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#6e6e73] dark:text-[#a1a1a6] leading-relaxed">
                    {t(lang, SITE_DESC_KEYS[site.id])}
                  </p>
                </div>
              </div>

              <span className="mt-1 shrink-0 rounded-full bg-black/[0.05] dark:bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                {t(lang, 'integrationsStatusComingSoon')}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
