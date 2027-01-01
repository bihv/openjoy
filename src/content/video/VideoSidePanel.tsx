import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpenText,
  ChevronLeft,
  FileText,
  GraduationCap,
  Mic,
  X,
} from 'lucide-react';
import contentCss from '../../styles/content.css?inline';
import { t } from '../../shared/i18n';
import type { UILanguage } from '../../shared/types';
import type { VideoPlayerMode } from './types';

export type VideoPanelTab = 'transcript' | 'quiz' | 'shadowing';

interface VideoSidePanelProps {
  playerMode: VideoPlayerMode;
  sidebarHostContainer: HTMLElement | null;
  isOpen: boolean;
  activeTab: VideoPanelTab;
  isDark: boolean;
  lang: UILanguage;
  onSelectTab: (tab: VideoPanelTab) => void;
  onSetOpen: (open: boolean) => void;
  children: React.ReactNode;
}

export const THEATER_DRAWER_WIDTH = 392;

const SIDEBAR_HOST_ID = 'joydict-video-sidebar-root';

/**
 * Adaptive JoyDict video learning panel:
 * - Default mode: portals into a Shadow DOM card embedded at the top of YouTube's `#secondary` column.
 * - Theater mode: docked right split-pane pushing `ytd-watch-flexy` left so video and panel sit side-by-side.
 * - Fullscreen mode: collapses to a subtle right-edge tab; clicking opens a frosted overlay drawer on demand.
 */
export function VideoSidePanel({
  playerMode,
  sidebarHostContainer,
  isOpen,
  activeTab,
  isDark,
  lang,
  onSelectTab,
  onSetOpen,
  children,
}: VideoSidePanelProps) {
  const [sidebarMount, setSidebarMount] = useState<HTMLElement | null>(null);

  const shouldEmbedInSidebar = playerMode === 'default' && Boolean(sidebarHostContainer);

  useEffect(() => {
    if (!shouldEmbedInSidebar || !sidebarHostContainer) {
      setSidebarMount(null);
      return;
    }

    let host = document.getElementById(SIDEBAR_HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = SIDEBAR_HOST_ID;
      host.style.display = 'block';
      host.style.width = '100%';
      host.style.marginBottom = '16px';

      const shadow = host.attachShadow({ mode: 'open' });
      const styleEl = document.createElement('style');
      styleEl.textContent = contentCss;
      shadow.appendChild(styleEl);

      const mount = document.createElement('div');
      shadow.appendChild(mount);
    }

    if (host.parentElement !== sidebarHostContainer) {
      sidebarHostContainer.insertBefore(host, sidebarHostContainer.firstChild);
    }

    const mountNode = host.shadowRoot?.querySelector('div') ?? null;
    setSidebarMount(mountNode);

    return () => {
      if (host && host.parentElement) {
        host.remove();
      }
      setSidebarMount(null);
    };
  }, [shouldEmbedInSidebar, sidebarHostContainer]);

  const tabItems: Array<{ id: VideoPanelTab; label: string; icon: React.ReactNode }> = [
    { id: 'transcript', label: t(lang, 'videoTabTranscript'), icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'quiz', label: t(lang, 'videoTabQuiz'), icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { id: 'shadowing', label: t(lang, 'videoTabShadowing'), icon: <Mic className="w-3.5 h-3.5" /> },
  ];

  const panelBody = (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`flex flex-col overflow-hidden text-[#1d1d1f] dark:text-[#f5f5f7] ${
        shouldEmbedInSidebar
          ? 'h-[560px] w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/95 dark:bg-[#18181b]/95 shadow-sm'
          : playerMode === 'fullscreen'
            ? 'h-full w-full rounded-l-2xl joydict-glass border-l border-y border-white/25 dark:border-white/15'
            : 'h-full w-full bg-white dark:bg-[#141417] border-l border-black/[0.09] dark:border-white/[0.12] shadow-lg'
      }`}
    >
      {/* Panel Header & Mode Tabs */}
      <div className="shrink-0 px-3 pt-2.5 pb-2 border-b border-black/[0.06] dark:border-white/[0.08] space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#007AFF] text-white text-[10px] font-bold tracking-tight">
              JD
            </span>
            <span className="text-[13px] font-semibold tracking-tight">
              {t(lang, 'appName')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSetOpen(false)}
            title={t(lang, 'videoCollapsePanel')}
            aria-label={t(lang, 'videoCollapsePanel')}
            className="p-1 rounded-lg text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl joydict-segmented-track">
          {tabItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[9px] text-[12px] font-medium transition-all ${
                  active
                    ? 'joydict-segmented-thumb text-[#1d1d1f] dark:text-white'
                    : 'text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active tab content */}
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );

  // Embedded inside YouTube's `#secondary` column (Default view)
  if (shouldEmbedInSidebar && sidebarMount) {
    if (!isOpen) {
      return createPortal(
        <div className={`joydict-root ${isDark ? 'dark' : ''}`}>
          <button
            type="button"
            onClick={() => onSetOpen(true)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white/90 dark:bg-[#18181b]/95 hover:border-[#007AFF]/50 text-[#1d1d1f] dark:text-[#f5f5f7] shadow-sm transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#007AFF] text-white text-[10px] font-bold">
                JD
              </span>
              <span className="text-[13px] font-semibold">{t(lang, 'videoExpandPanel')}</span>
            </div>
            <BookOpenText className="w-4 h-4 text-[#007AFF]" />
          </button>
        </div>,
        sidebarMount,
      );
    }

    return createPortal(
      <div className={`joydict-root ${isDark ? 'dark' : ''}`}>{panelBody}</div>,
      sidebarMount,
    );
  }

  // Collapsed right-edge toggle tab in Theater & Fullscreen modes
  if ((playerMode === 'fullscreen' || playerMode === 'theater') && !isOpen) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSetOpen(true);
        }}
        title={t(lang, 'videoExpandPanel')}
        aria-label={t(lang, 'videoExpandPanel')}
        className="fixed right-0 top-1/2 -translate-y-1/2 pointer-events-auto z-30 flex flex-col items-center gap-1.5 py-3 px-2 rounded-l-2xl bg-black/65 hover:bg-[#007AFF]/90 text-white border-l border-y border-white/20 backdrop-blur-md shadow-xl transition-colors"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        <BookOpenText className="w-4 h-4" />
      </button>
    );
  }

  // Theater split-pane or Fullscreen translucent overlay drawer
  if (!isOpen) return null;

  return (
    <div
      style={{
        top: playerMode === 'fullscreen' ? '16px' : '56px',
        bottom: playerMode === 'fullscreen' ? '72px' : '0px',
        width:
          playerMode === 'theater'
            ? `${THEATER_DRAWER_WIDTH}px`
            : `min(${THEATER_DRAWER_WIDTH}px, calc(100vw - 24px))`,
      }}
      className="fixed right-0 pointer-events-auto z-30 flex flex-col"
    >
      {panelBody}
    </div>
  );
}
