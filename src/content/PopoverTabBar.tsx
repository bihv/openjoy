import React, { useRef } from 'react';
import {
  BookOpen,
  FileSearch,
  Files,
  Languages,
  MessageSquareText,
  Moon,
  Pin,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { t, type I18nKey } from '../shared/i18n';
import type { UILanguage } from '../shared/types';

export type PopoverTabId =
  | 'quick'
  | 'definition'
  | 'slang'
  | 'examples'
  | 'synonyms'
  | 'family'
  | 'ai';

interface TabConfig {
  id: PopoverTabId;
  labelKey: I18nKey;
  renderIcon: () => React.ReactNode;
}

const ALL_WORD_TABS: TabConfig[] = [
  {
    id: 'quick',
    labelKey: 'tabQuick',
    renderIcon: () => <Languages className="h-[14px] w-[14px] shrink-0" />,
  },
  {
    id: 'definition',
    labelKey: 'tabDefinition',
    renderIcon: () => <FileSearch className="h-[14px] w-[14px] shrink-0" />,
  },
  {
    id: 'slang',
    labelKey: 'tabSlang',
    renderIcon: () => (
      <span
        aria-hidden="true"
        className="inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center rounded-[3.5px] border-[1.4px] border-current text-[9px] font-bold leading-none"
      >
        S
      </span>
    ),
  },
  {
    id: 'examples',
    labelKey: 'tabExamples',
    renderIcon: () => <MessageSquareText className="h-[14px] w-[14px] shrink-0" />,
  },
  {
    id: 'synonyms',
    labelKey: 'tabSynonyms',
    renderIcon: () => <Files className="h-[14px] w-[14px] shrink-0" />,
  },
  {
    id: 'family',
    labelKey: 'tabFamily',
    renderIcon: () => <BookOpen className="h-[14px] w-[14px] shrink-0" />,
  },
  {
    id: 'ai',
    labelKey: 'tabAI',
    renderIcon: () => <Sparkles className="h-[14px] w-[14px] shrink-0" />,
  },
];

interface PopoverTabBarProps {
  activeTab: PopoverTabId;
  visibleTabs: PopoverTabId[];
  isDark: boolean;
  isPinned: boolean;
  isDragging: boolean;
  lang: UILanguage;
  onSelectTab: (tab: PopoverTabId) => void;
  onTogglePin: () => void;
  onToggleTheme: () => void;
  onClose: () => void;
  onDragStart: (e: React.PointerEvent<HTMLDivElement>) => void;
}

export function PopoverTabBar({
  activeTab,
  visibleTabs,
  isDark,
  isPinned,
  isDragging,
  lang,
  onSelectTab,
  onTogglePin,
  onToggleTheme,
  onClose,
  onDragStart,
}: PopoverTabBarProps) {
  const visibleSet = new Set(visibleTabs);
  const tabs = ALL_WORD_TABS.filter((tab) => visibleSet.has(tab.id));
  const showAllLabels = tabs.length <= 3;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const themeLabel = isDark ? t(lang, 'themeLight') : t(lang, 'themeDark');
  const pinLabel = isPinned ? t(lang, 'unpinPopover') : t(lang, 'pinPopover');

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    if (nextIndex >= 0) {
      e.preventDefault();
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      onPointerDown={onDragStart}
      className={`shrink-0 flex items-center gap-1 px-2.5 h-[40px] bg-white/30 dark:bg-white/[0.02] border-b border-black/[0.06] dark:border-white/[0.08] select-none touch-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      <div
        role="tablist"
        aria-label="JoyDict lookup tabs"
        className="flex items-stretch h-full min-w-0 gap-0.5"
      >
        {tabs.map((tab, idx) => {
          const active = tab.id === activeTab;
          const label = t(lang, tab.labelKey);
          const showLabel = active || showAllLabels;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={`joydict-tab-${tab.id}`}
              aria-selected={active}
              aria-label={label}
              title={label}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`relative flex items-center justify-center gap-1.5 h-full text-[12.5px] whitespace-nowrap transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007aff]/60 dark:focus-visible:ring-[#0a84ff]/70 rounded-t-md ${
                showLabel ? 'px-2.5' : 'w-[26px] px-0'
              } ${
                active
                  ? 'font-semibold text-[#1d1d1f] dark:text-[#f5f5f7]'
                  : 'font-medium text-[#6e6e73] dark:text-[#8e8e93] hover:text-[#1d1d1f] dark:hover:text-[#e5e5ea]'
              }`}
            >
              {tab.renderIcon()}
              {showLabel && <span className="leading-none truncate">{label}</span>}
              {active && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1.5 bottom-0 border-b-2 border-current"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Dedicated grabbable drag spacer */}
      <div
        aria-hidden="true"
        title={t(lang, 'dragToMove')}
        className="flex-1 min-w-[12px] h-full"
      />

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePin}
          title={pinLabel}
          aria-label={pinLabel}
          aria-pressed={isPinned}
          className={`flex h-[26px] w-[26px] items-center justify-center rounded-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007aff]/60 dark:focus-visible:ring-[#0a84ff]/70 ${
            isPinned
              ? 'bg-[#007aff]/12 dark:bg-[#0a84ff]/18 text-[#007aff] dark:text-[#409cff]'
              : 'text-[#6e6e73] dark:text-[#8e8e93] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7]'
          }`}
        >
          <Pin className={`h-3.5 w-3.5 transition-transform ${isPinned ? 'rotate-[-45deg] fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={themeLabel}
          aria-label={themeLabel}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-lg text-[#6e6e73] dark:text-[#8e8e93] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007aff]/60 dark:focus-visible:ring-[#0a84ff]/70"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={onClose}
          title={t(lang, 'close')}
          aria-label={t(lang, 'close')}
          className="flex h-[26px] w-[26px] items-center justify-center rounded-lg text-[#6e6e73] dark:text-[#8e8e93] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#1d1d1f] dark:hover:text-[#f5f5f7] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007aff]/60 dark:focus-visible:ring-[#0a84ff]/70"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
