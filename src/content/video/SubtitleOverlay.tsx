import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GripHorizontal, Sparkles } from 'lucide-react';
import { t } from '../../shared/i18n';
import type { SubtitleSettings, UILanguage } from '../../shared/types';
import type { AnchorRect } from '../selection';
import { tokenizeSubtitleLine } from './subtitleParser';
import type { SubtitleCue } from './types';

interface SubtitleOverlayProps {
  cue: SubtitleCue | null;
  playerRect: DOMRect | null;
  settings: SubtitleSettings;
  showSecondaryLine: boolean;
  tempRevealSecondary: boolean;
  lang: UILanguage;
  onHoverChange: (hovering: boolean) => void;
  onWordLookup: (word: string, cue: SubtitleCue, rect: AnchorRect) => void;
  onExplainCue: (cue: SubtitleCue, rect: AnchorRect) => void;
  onPositionChange: (positionX: number, positionY: number) => void;
}

function getShadowSelectionText(container: HTMLElement | null): { text: string; rect: AnchorRect } | null {
  if (!container) return null;
  const root = container.getRootNode();
  const sel =
    root instanceof ShadowRoot && 'getSelection' in root
      ? (root as unknown as { getSelection: () => Selection | null }).getSelection()
      : window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;

  const text = sel.toString().replace(/\s+/g, ' ').trim();
  if (!text || text.length > 240) return null;

  const r = range.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    text,
    rect: {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    },
  };
}

export function SubtitleOverlay({
  cue,
  playerRect,
  settings,
  showSecondaryLine,
  tempRevealSecondary,
  lang,
  onHoverChange,
  onWordLookup,
  onExplainCue,
  onPositionChange,
}: SubtitleOverlayProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [secondaryHovered, setSecondaryHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);

  const tokens = useMemo(() => (cue ? tokenizeSubtitleLine(cue.text) : []), [cue?.text]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  if (!cue || !playerRect || playerRect.width < 120 || playerRect.height < 80) {
    return null;
  }

  const hasPrimary = settings.showPrimary && Boolean(cue.text.trim());
  const hasSecondary =
    showSecondaryLine && settings.showSecondary && Boolean(cue.translation?.trim());

  if (!hasPrimary && !hasSecondary) {
    return null;
  }

  const posX = dragPos ? dragPos.x : settings.positionX;
  const posY = dragPos ? dragPos.y : settings.positionY;

  const leftPx = playerRect.left + (playerRect.width * posX) / 100;
  const topPx = playerRect.top + (playerRect.height * posY) / 100;
  const maxWidthPx = Math.max(240, Math.min(playerRect.width * 0.88, 920));

  const isBlurred = settings.blurSecondary && !secondaryHovered && !tempRevealSecondary;

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !playerRect) return;
    e.preventDefault();
    e.stopPropagation();
    dragCleanupRef.current?.();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = settings.positionX;
    const startY = settings.positionY;
    let moved = false;
    let latestX = startX;
    let latestY = startY;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      setIsDragging(true);
      latestX = Math.min(85, Math.max(15, startX + (dx / playerRect.width) * 100));
      latestY = Math.min(94, Math.max(10, startY + (dy / playerRect.height) * 100));
      setDragPos({ x: Number(latestX.toFixed(1)), y: Number(latestY.toFixed(1)) });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      dragCleanupRef.current = null;
      setIsDragging(false);
      setDragPos(null);
      if (moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        onPositionChange(Number(latestX.toFixed(1)), Number(latestY.toFixed(1)));
      }
    };

    dragCleanupRef.current = onUp;
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  };

  const buildSubtitleAnchorRect = (wordRect: AnchorRect): AnchorRect => {
    const pillRect = pillRef.current?.getBoundingClientRect();
    if (!pillRect || pillRect.height <= 0) return wordRect;
    return {
      left: wordRect.left,
      right: wordRect.right,
      width: wordRect.width,
      top: pillRect.top,
      bottom: pillRect.bottom,
      height: pillRect.height,
    };
  };

  const handleContainerMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) return;
    const selected = getShadowSelectionText(boxRef.current);
    if (selected && selected.text.includes(' ')) {
      e.stopPropagation();
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
      onWordLookup(selected.text, cue, buildSubtitleAnchorRect(selected.rect));
    }
  };

  const handleWordClick = (e: React.MouseEvent<HTMLSpanElement>, word: string) => {
    e.stopPropagation();
    if (suppressClickRef.current) return;

    // If user dragged a multi-word selection, let mouseup handler handle it
    const selected = getShadowSelectionText(boxRef.current);
    if (selected && selected.text.includes(' ')) return;

    const r = e.currentTarget.getBoundingClientRect();
    onWordLookup(
      word,
      cue,
      buildSubtitleAnchorRect({
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      }),
    );
  };

  const handleExplainClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    onExplainCue(cue, {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    });
  };

  return (
    <div
      ref={boxRef}
      style={{
        left: `${leftPx}px`,
        top: `${topPx}px`,
        maxWidth: `${maxWidthPx}px`,
        transform: 'translate(-50%, -100%)',
      }}
      onMouseEnter={() => {
        setIsHovered(true);
        onHoverChange(true);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        setSecondaryHovered(false);
        onHoverChange(false);
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onMouseUp={handleContainerMouseUp}
      className={`fixed pointer-events-auto z-20 transition-opacity duration-150 ${
        isDragging ? 'select-none cursor-grabbing' : ''
      }`}
    >
      {/* Subtle top action bar revealed on hover */}
      <div
        className={`flex items-center justify-center gap-1.5 mb-1 transition-opacity duration-150 ${
          isHovered || isDragging ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          onPointerDown={handleDragStart}
          title={t(lang, 'videoDragHint')}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 text-white/85 hover:text-white border border-white/15 cursor-grab active:cursor-grabbing text-[11px] backdrop-blur-md shadow-sm"
        >
          <GripHorizontal className="w-3.5 h-3.5" />
        </div>
        <button
          type="button"
          onClick={handleExplainClick}
          title={t(lang, 'videoAIExplainLine')}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 hover:bg-[#007AFF] text-white border border-white/15 text-[11px] font-medium backdrop-blur-md shadow-sm transition-colors"
        >
          <Sparkles className="w-3 h-3" />
          <span>AI</span>
        </button>
      </div>

      {/* Dual Subtitle Glass Pill */}
      <div
        ref={pillRef}
        style={{
          backgroundColor: `rgba(12, 12, 16, ${settings.backgroundOpacity})`,
          backdropFilter: settings.backgroundOpacity > 0.05 ? 'blur(12px) saturate(150%)' : 'none',
          WebkitBackdropFilter:
            settings.backgroundOpacity > 0.05 ? 'blur(12px) saturate(150%)' : 'none',
        }}
        className={`rounded-xl px-4 py-2 text-center space-y-1 ${
          settings.backgroundOpacity > 0
            ? 'border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.45)]'
            : ''
        }`}
      >
        {hasPrimary && (
          <div
            style={{
              fontSize: `${settings.primaryFontSize}px`,
              lineHeight: 1.38,
              color: settings.primaryColor,
            }}
            className="font-semibold tracking-[-0.01em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] select-text"
          >
            {tokens.map((tok, idx) =>
              tok.isWord ? (
                <span
                  key={idx}
                  onClick={(e) => handleWordClick(e, tok.text)}
                  className="inline rounded px-0.5 -mx-0.5 cursor-pointer hover:bg-[#007AFF]/70 hover:text-white transition-colors duration-75"
                >
                  {tok.text}
                </span>
              ) : (
                <span key={idx}>{tok.text}</span>
              ),
            )}
          </div>
        )}

        {hasSecondary && (
          <div
            onMouseEnter={() => setSecondaryHovered(true)}
            onMouseLeave={() => setSecondaryHovered(false)}
            style={{
              fontSize: `${settings.secondaryFontSize}px`,
              lineHeight: 1.38,
              color: settings.secondaryColor,
              filter: isBlurred ? 'blur(6px)' : 'none',
            }}
            className={`font-normal drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] transition-[filter,opacity] duration-150 select-text ${
              isBlurred ? 'cursor-pointer opacity-80' : ''
            }`}
          >
            {cue.translation}
          </div>
        )}
      </div>
    </div>
  );
}
