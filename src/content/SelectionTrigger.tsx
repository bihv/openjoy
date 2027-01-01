import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FileText,
  Languages,
  Lightbulb,
  ListChecks,
  ListFilter,
  Mail,
  MessageCircleMore,
  PenLine,
  Settings,
  Volume2,
} from 'lucide-react';
import { t, type I18nKey } from '../shared/i18n';
import { JoyDictGlyph } from '../shared/ui';
import type { UILanguage } from '../shared/types';
import { computeFloatingPosition, type AnchorRect } from './selection';

export type QuickMenuActionId =
  | 'insights'
  | 'translate'
  | 'rewrite'
  | 'reply'
  | 'grammar'
  | 'explain'
  | 'summarise'
  | 'detect_phrase'
  | 'deep_dive'
  | 'audio';

interface QuickMenuItem {
  id: QuickMenuActionId;
  labelKey: I18nKey;
  renderIcon: () => React.ReactNode;
}

const QUICK_MENU_ITEMS: QuickMenuItem[] = [
  {
    id: 'insights',
    labelKey: 'quickActionInsights',
    renderIcon: () => <Lightbulb className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'translate',
    labelKey: 'quickActionTranslate',
    renderIcon: () => <Languages className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'rewrite',
    labelKey: 'quickActionRewrite',
    renderIcon: () => <PenLine className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'reply',
    labelKey: 'quickActionReply',
    renderIcon: () => <Mail className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'grammar',
    labelKey: 'quickActionGrammar',
    renderIcon: () => <ListChecks className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'explain',
    labelKey: 'quickActionExplain',
    renderIcon: () => <MessageCircleMore className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'summarise',
    labelKey: 'quickActionSummarise',
    renderIcon: () => <FileText className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'detect_phrase',
    labelKey: 'quickActionDetectPhrase',
    renderIcon: () => <ListFilter className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'deep_dive',
    labelKey: 'quickActionDeepDive',
    renderIcon: () => <BookOpen className="h-[15px] w-[15px] shrink-0" />,
  },
  {
    id: 'audio',
    labelKey: 'quickActionAudio',
    renderIcon: () => <Volume2 className="h-[15px] w-[15px] shrink-0" />,
  },
];

const TRIGGER_WIDTH = 58;
const TRIGGER_HEIGHT = 32;
const MENU_WIDTH = 220;
const MENU_EST_HEIGHT = 392;
const VIEWPORT_PAD = 12;

interface SelectionTriggerProps {
  anchor: AnchorRect;
  lang: UILanguage;
  containerRef: React.RefObject<HTMLDivElement>;
  onOpenPopover: () => void;
  onSelectAction: (action: QuickMenuActionId) => void;
  onOpenSettings: () => void;
}

export function SelectionTrigger({
  anchor,
  lang,
  containerRef,
  onOpenPopover,
  onSelectAction,
  onOpenSettings,
}: SelectionTriggerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPinned, setMenuPinned] = useState(false);
  const [menuHeight, setMenuHeight] = useState(MENU_EST_HEIGHT);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // Reset menu when selection anchor changes
  useEffect(() => {
    clearTimers();
    setMenuOpen(false);
    setMenuPinned(false);
  }, [anchor]);

  useLayoutEffect(() => {
    if (!menuOpen || !menuRef.current) return;
    const h = menuRef.current.offsetHeight;
    if (h > 0 && h !== menuHeight) {
      setMenuHeight(h);
    }
  }, [menuOpen, menuHeight]);

  const pos = computeFloatingPosition(anchor, TRIGGER_WIDTH, TRIGGER_HEIGHT, 8);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxMenuHeight = Math.max(220, vh - VIEWPORT_PAD * 2);
  const effectiveMenuHeight = Math.min(menuHeight, maxMenuHeight);

  // Align dropdown's right edge with the split button and clamp inside viewport
  const menuLeft = Math.max(
    VIEWPORT_PAD,
    Math.min(pos.left + TRIGGER_WIDTH - MENU_WIDTH, vw - MENU_WIDTH - VIEWPORT_PAD),
  );
  const belowTop = pos.top + TRIGGER_HEIGHT + 6;
  const aboveTop = pos.top - effectiveMenuHeight - 6;
  const menuTop =
    belowTop + effectiveMenuHeight <= vh - VIEWPORT_PAD
      ? belowTop
      : aboveTop >= VIEWPORT_PAD
        ? aboveTop
        : Math.max(VIEWPORT_PAD, vh - effectiveMenuHeight - VIEWPORT_PAD);

  const handleChevronMouseEnter = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (menuOpen) return;
    openTimerRef.current = window.setTimeout(() => {
      setMenuOpen(true);
    }, 100);
  };

  const handleAreaMouseLeave = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (menuPinned) return;
    closeTimerRef.current = window.setTimeout(() => {
      setMenuOpen(false);
    }, 180);
  };

  const handleMenuMouseEnter = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  return (
    <div ref={containerRef} onMouseLeave={handleAreaMouseLeave}>
      {/* Split Button Trigger */}
      <div
        style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
        className="fixed z-50 pointer-events-auto inline-flex h-[32px] items-stretch overflow-hidden rounded-[9px] joydict-glass-menu border border-black/12 dark:border-white/15 shadow-apple-md animate-apple-pop select-none"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPopover();
          }}
          title="JoyDict"
          aria-label="JoyDict"
          className="flex w-[32px] items-center justify-center bg-gradient-to-br from-[#1488FF] to-[#5856D6] text-white hover:brightness-110 active:brightness-95 transition-all cursor-pointer"
        >
          <JoyDictGlyph className="h-[23px] w-[23px]" />
        </button>

        <button
          type="button"
          onMouseEnter={handleChevronMouseEnter}
          onClick={(e) => {
            e.stopPropagation();
            clearTimers();
            setMenuOpen((open) => {
              const next = !open;
              setMenuPinned(next);
              return next;
            });
          }}
          title={t(lang, 'quickMenuMore')}
          aria-label={t(lang, 'quickMenuMore')}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={`flex w-[24px] items-center justify-center border-l border-black/[0.08] dark:border-white/[0.1] text-[#515154] dark:text-[#d1d1d6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer ${
            menuOpen ? 'bg-black/[0.06] dark:bg-white/[0.1]' : ''
          }`}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Quick AI Features Dropdown */}
      {menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t(lang, 'quickMenuTitle')}
          onMouseEnter={handleMenuMouseEnter}
          style={{
            left: `${Math.round(menuLeft)}px`,
            top: `${Math.round(menuTop)}px`,
            width: `${MENU_WIDTH}px`,
            maxHeight: `${maxMenuHeight}px`,
          }}
          className="fixed z-50 pointer-events-auto flex flex-col rounded-2xl joydict-glass-menu text-[#1d1d1f] dark:text-[#f5f5f7] border border-white/50 dark:border-white/15 animate-apple-pop overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 pt-3 pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#1d1d1f] dark:text-[#f5f5f7]">
              {t(lang, 'quickMenuTitle')}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenSettings();
              }}
              title={t(lang, 'navSettings')}
              aria-label={t(lang, 'navSettings')}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <Settings className="h-[14px] w-[14px]" />
            </button>
          </div>

          <div className="joydict-scroll overflow-y-auto py-1.5 px-1.5">
            {QUICK_MENU_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  setMenuPinned(false);
                  onSelectAction(item.id);
                }}
                className="group w-full flex items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-left text-[13px] font-medium text-[#2c2c2e] dark:text-[#e5e5ea] hover:bg-black/[0.055] dark:hover:bg-white/[0.085] hover:text-[#1d1d1f] dark:hover:text-white transition-colors cursor-pointer"
              >
                <span className="text-[#6e6e73] dark:text-[#98989f] group-hover:text-[#1d1d1f] dark:group-hover:text-white transition-colors">
                  {item.renderIcon()}
                </span>
                <span className="truncate flex-1">{t(lang, item.labelKey)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
