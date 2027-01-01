import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpenText, SlidersHorizontal } from 'lucide-react';
import { t } from '../../shared/i18n';
import type { UILanguage } from '../../shared/types';
import type { AnchorRect } from '../selection';

interface PlayerControlButtonProps {
  controlBar: HTMLElement | null;
  playerRect: DOMRect | null;
  enabled: boolean;
  hasCaptions: boolean;
  panelOpen: boolean;
  lang: UILanguage;
  onToggleEnabled: () => void;
  onOpenQuickSettings: (anchor: AnchorRect) => void;
  onTogglePanel: () => void;
}

const CONTROL_WRAPPER_ID = 'joydict-player-controls';

function toAnchorRect(el: HTMLElement): AnchorRect {
  const r = el.getBoundingClientRect();
  return {
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

/**
 * Injects native-styled JoyDict controls directly into the video player's control bar
 * (e.g. YouTube `.ytp-right-controls`), falling back to a sleek floating pill inside
 * the player corner if no control bar is present.
 */
export function PlayerControlButton({
  controlBar,
  playerRect,
  enabled,
  hasCaptions,
  panelOpen,
  lang,
  onToggleEnabled,
  onOpenQuickSettings,
  onTogglePanel,
}: PlayerControlButtonProps) {
  const [mountEl, setMountEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!controlBar) {
      setMountEl(null);
      return;
    }

    let wrapper = controlBar.querySelector<HTMLElement>(`#${CONTROL_WRAPPER_ID}`);
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.id = CONTROL_WRAPPER_ID;
      wrapper.style.display = 'inline-flex';
      wrapper.style.alignItems = 'center';
      wrapper.style.gap = '2px';
      wrapper.style.height = '100%';
      wrapper.style.verticalAlign = 'top';
      wrapper.style.marginRight = '4px';
      controlBar.insertBefore(wrapper, controlBar.firstChild);
    }
    setMountEl(wrapper);

    return () => {
      wrapper?.remove();
    };
  }, [controlBar]);

  // Native control-bar portal (YouTube player bar)
  if (mountEl) {
    return createPortal(
      <>
        <button
          type="button"
          title={`${t(lang, 'videoEnabledLabel')} (${enabled ? t(lang, 'on') : t(lang, 'off')})`}
          aria-label={t(lang, 'videoEnabledLabel')}
          aria-pressed={enabled}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleEnabled();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            padding: '0 6px',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            position: 'relative',
            opacity: hasCaptions ? 1 : 0.55,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '22px',
              padding: '0 7px',
              borderRadius: '6px',
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              color: '#ffffff',
              background: enabled ? '#007AFF' : 'rgba(255,255,255,0.16)',
              boxShadow: enabled ? '0 0 0 1px rgba(255,255,255,0.22)' : 'none',
              transition: 'background 150ms ease, opacity 150ms ease',
            }}
          >
            JD
          </span>
        </button>

        <button
          type="button"
          title={t(lang, 'videoQuickSettings')}
          aria-label={t(lang, 'videoQuickSettings')}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onOpenQuickSettings(toAnchorRect(e.currentTarget));
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            width: '32px',
            background: 'transparent',
            border: 'none',
            color: 'rgba(255,255,255,0.9)',
            cursor: 'pointer',
          }}
        >
          <SlidersHorizontal size={16} />
        </button>

        <button
          type="button"
          title={t(lang, 'videoOpenPanel')}
          aria-label={t(lang, 'videoOpenPanel')}
          aria-pressed={panelOpen}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTogglePanel();
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            width: '32px',
            background: 'transparent',
            border: 'none',
            color: panelOpen ? '#5AC8FA' : 'rgba(255,255,255,0.9)',
            cursor: 'pointer',
          }}
        >
          <BookOpenText size={16} />
        </button>
      </>,
      mountEl,
    );
  }

  // Fallback floating pill when player control bar is unavailable
  if (!playerRect || playerRect.width < 120) return null;

  return (
    <div
      style={{
        left: `${Math.max(12, playerRect.right - 126)}px`,
        top: `${Math.max(12, playerRect.top + 12)}px`,
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed pointer-events-auto z-30 inline-flex items-center gap-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-2 py-1 text-white shadow-lg"
    >
      <button
        type="button"
        onClick={onToggleEnabled}
        title={t(lang, 'videoEnabledLabel')}
        className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
          enabled ? 'bg-[#007AFF] text-white' : 'bg-white/15 text-white/80'
        }`}
      >
        JD
      </button>
      <button
        type="button"
        onClick={(e) => onOpenQuickSettings(toAnchorRect(e.currentTarget))}
        title={t(lang, 'videoQuickSettings')}
        className="p-1 rounded-full hover:bg-white/15 transition-colors"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onTogglePanel}
        title={t(lang, 'videoOpenPanel')}
        className={`p-1 rounded-full hover:bg-white/15 transition-colors ${
          panelOpen ? 'text-[#5AC8FA]' : 'text-white'
        }`}
      >
        <BookOpenText className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
