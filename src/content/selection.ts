export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SelectionSnapshot {
  text: string;
  context?: string;
  rect: AnchorRect;
}

const SEMANTIC_BLOCKS = new Set([
  'P',
  'LI',
  'TD',
  'TH',
  'BLOCKQUOTE',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'FIGCAPTION',
  'PRE',
]);

const GENERIC_BLOCKS = new Set(['DIV', 'ARTICLE', 'SECTION']);

const IGNORED_TAGS = new Set([
  'BUTTON',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'NAV',
  'SELECT',
  'OPTION',
  'INPUT',
  'TEXTAREA',
]);

function extractCleanText(root: HTMLElement): string {
  const parts: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      let cur = node.parentElement;
      while (cur && cur !== root) {
        if (
          IGNORED_TAGS.has(cur.tagName) ||
          cur.getAttribute('aria-hidden') === 'true' ||
          cur.getAttribute('role') === 'button' ||
          cur.getAttribute('role') === 'menu'
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        cur = cur.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current = walker.nextNode();
  while (current) {
    const val = current.nodeValue?.trim();
    if (val) parts.push(val);
    current = walker.nextNode();
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function findClosestMatchIndex(
  blockText: string,
  selectedText: string,
  root: HTMLElement,
  range: Range,
): number {
  const lowerBlock = blockText.toLowerCase();
  const lowerSel = selectedText.toLowerCase();
  const firstIdx = lowerBlock.indexOf(lowerSel);
  if (firstIdx < 0) return -1;

  // Fast path if there is only one match in the block
  if (lowerBlock.indexOf(lowerSel, firstIdx + 1) < 0) {
    return firstIdx;
  }

  // Approximate character offset of the actual Range start inside the block
  let approxOffset = 0;
  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(root);
    preRange.setEnd(range.startContainer, range.startOffset);
    approxOffset = preRange.toString().replace(/\s+/g, ' ').trim().length;
  } catch {
    return firstIdx;
  }

  let bestIdx = firstIdx;
  let bestDist = Math.abs(firstIdx - approxOffset);
  let searchFrom = firstIdx + 1;
  while (searchFrom < lowerBlock.length) {
    const nextIdx = lowerBlock.indexOf(lowerSel, searchFrom);
    if (nextIdx < 0) break;
    const dist = Math.abs(nextIdx - approxOffset);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = nextIdx;
    }
    searchFrom = nextIdx + 1;
  }
  return bestIdx;
}
/**
 * Extracts the surrounding sentence containing the selected text for contextual AI analysis.
 * Skips UI controls/buttons and avoids attaching noisy context when the selection is already long.
 */
function extractSentenceContext(range: Range, selectedText: string): string | undefined {
  // If user already highlighted a multi-line block or long sentence/paragraph, it already carries its own context
  if (selectedText.includes('\n')) {
    return undefined;
  }
  const wordCount = selectedText.split(/\s+/).filter(Boolean).length;
  if (selectedText.length >= 120 || wordCount >= 18) {
    return undefined;
  }

  let node: Node | null = range.commonAncestorContainer;
  if (node.nodeType === Node.TEXT_NODE) {
    node = node.parentElement;
  }

  let el = node as HTMLElement | null;
  while (
    el &&
    !SEMANTIC_BLOCKS.has(el.tagName) &&
    !GENERIC_BLOCKS.has(el.tagName) &&
    el.parentElement
  ) {
    el = el.parentElement;
  }
  if (!el) return undefined;

  const blockText = extractCleanText(el);
  // Avoid grabbing entire page wrappers or meaningless duplicates
  if (!blockText || blockText.length <= selectedText.length + 6) return undefined;
  if (GENERIC_BLOCKS.has(el.tagName) && blockText.length > 1000) return undefined;

  const idx = findClosestMatchIndex(blockText, selectedText, el, range);
  if (idx < 0) return undefined;

  // Expand left/right to sentence or UI delimiter boundaries
  const boundaryRe = /[.!?。！？\n·•|]/;
  let start = idx;
  while (start > 0 && !boundaryRe.test(blockText[start - 1])) {
    start -= 1;
    if (idx - start > 140) break;
  }
  let end = idx + selectedText.length;
  while (end < blockText.length && !boundaryRe.test(blockText[end])) {
    end += 1;
    if (end - (idx + selectedText.length) > 140) break;
  }
  if (end < blockText.length && /[.!?。！？]/.test(blockText[end])) {
    end += 1;
  }

  const sentence = blockText
    .slice(start, end)
    .replace(/^[\s·•|—–-]+/, '')
    .trim();

  if (sentence.length <= selectedText.length + 6) return undefined;
  return sentence.slice(0, 260);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function isEditableEvent(e: Event): boolean {
  const path = e.composedPath();
  for (const node of path) {
    if (isEditableTarget(node)) return true;
  }
  return isEditableTarget(e.target);
}

/**
 * Normalizes selected text while preserving single line breaks (\n)
 * and paragraph breaks (\n\n).
 */
export function normalizeSelectedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function captureSelection(): SelectionSnapshot | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;

  const text = normalizeSelectedText(selection.toString());
  if (!text) return null;

  const range = selection.getRangeAt(0);
  const rawRect = range.getBoundingClientRect();
  if (rawRect.width === 0 && rawRect.height === 0) return null;

  return {
    text,
    context: extractSentenceContext(range, text),
    rect: {
      left: rawRect.left,
      top: rawRect.top,
      right: rawRect.right,
      bottom: rawRect.bottom,
      width: rawRect.width,
      height: rawRect.height,
    },
  };
}

/**
 * Computes viewport-safe fixed coordinates (x, y) for floating pill or popover,
 * flipping above the selection when near the bottom edge and strictly clamping
 * within the viewport so content is never clipped off-screen.
 */
export function computeFloatingPosition(
  anchor: AnchorRect,
  boxWidth: number,
  boxHeight: number,
  gap = 10,
  preferAbove = false,
): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 12;

  const clampedW = Math.min(boxWidth, Math.max(0, vw - pad * 2));
  const clampedH = Math.min(boxHeight, Math.max(0, vh - pad * 2));

  // Center horizontally on anchor, clamped inside viewport
  let left = anchor.left + anchor.width / 2 - clampedW / 2;
  left = Math.max(pad, Math.min(left, vw - clampedW - pad));

  const maxTop = Math.max(pad, vh - clampedH - pad);
  const belowTop = anchor.bottom + gap;
  const aboveTop = anchor.top - clampedH - gap;

  let top: number;
  if (preferAbove) {
    if (aboveTop >= pad) {
      top = aboveTop;
    } else if (belowTop + clampedH <= vh - pad) {
      top = belowTop;
    } else {
      top = Math.max(pad, Math.min(aboveTop, maxTop));
    }
  } else {
    top = belowTop;
    if (top + clampedH > vh - pad) {
      if (aboveTop >= pad && aboveTop <= maxTop) {
        top = aboveTop;
      } else {
        top = maxTop;
      }
    }
  }
  top = Math.max(pad, Math.min(top, maxTop));

  return { left: Math.round(left), top: Math.round(top) };
}

export type PopoverPlacement = 'below' | 'above' | 'right' | 'left' | 'clamped';

export interface PopoverLayout {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: PopoverPlacement;
}

/**
 * Computes viewport-safe anchored popover coordinates and maxHeight so the
 * popover never slides over and obscures the user's highlighted text, even
 * in compact windows or when tall content (like AI explanations) expands.
 *
 * Strategy:
 * 1. Place on preferred vertical side if full height fits; else flip vertically.
 * 2. If neither vertical side fits the full height, pick the roomier vertical side
 *    and constrain `maxHeight` so the popover scrolls cleanly inside itself.
 * 3. In very short viewports (both vertical spaces < 220px), dock beside the
 *    selection horizontally (right, then left) if room allows.
 */
export function computePopoverLayout(
  anchor: AnchorRect,
  boxWidth: number,
  desiredHeight: number,
  baseMaxHeight: number,
  gap = 10,
  preferAbove = false,
  pad = 12,
): PopoverLayout {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const MIN_COMFORTABLE_H = 220;

  const clampedW = Math.min(boxWidth, Math.max(0, vw - pad * 2));
  const clampedBaseMaxH = Math.max(160, Math.min(baseMaxHeight, vh - pad * 2));
  const targetH = Math.min(Math.max(desiredHeight, 120), clampedBaseMaxH);

  const centeredLeft = Math.round(
    Math.max(pad, Math.min(anchor.left + anchor.width / 2 - clampedW / 2, vw - clampedW - pad)),
  );

  const spaceBelow = Math.floor(vh - anchor.bottom - pad - gap);
  const spaceAbove = Math.floor(anchor.top - pad - gap);

  const placeBelow = (maxH: number): PopoverLayout => ({
    left: centeredLeft,
    top: Math.round(Math.max(pad, anchor.bottom + gap)),
    maxHeight: Math.max(160, Math.min(clampedBaseMaxH, maxH)),
    placement: 'below',
  });

  const placeAbove = (maxH: number): PopoverLayout => ({
    left: centeredLeft,
    bottom: Math.round(Math.max(pad, vh - (anchor.top - gap))),
    maxHeight: Math.max(160, Math.min(clampedBaseMaxH, maxH)),
    placement: 'above',
  });

  // 1. Preferred vertical side fits full desired height without shrinking
  if (preferAbove) {
    if (spaceAbove >= targetH) return placeAbove(spaceAbove);
    if (spaceBelow >= targetH) return placeBelow(spaceBelow);
  } else {
    if (spaceBelow >= targetH) return placeBelow(spaceBelow);
    if (spaceAbove >= targetH) return placeAbove(spaceAbove);
  }

  // 2. Neither vertical side fits full height: stay strictly above or below the
  //    selection on the roomier side and let the popover body scroll internally.
  const bestVerticalSpace = Math.max(spaceBelow, spaceAbove);
  if (bestVerticalSpace >= MIN_COMFORTABLE_H) {
    const pickAbove = preferAbove ? spaceAbove >= spaceBelow : spaceAbove > spaceBelow;
    return pickAbove ? placeAbove(spaceAbove) : placeBelow(spaceBelow);
  }

  // 3. Very short viewport or tall multi-line selection: try docking beside the selection
  const spaceRight = Math.floor(vw - anchor.right - pad - gap);
  const spaceLeft = Math.floor(anchor.left - pad - gap);
  const sideH = Math.min(targetH, clampedBaseMaxH);
  const sideTop = Math.round(Math.max(pad, Math.min(anchor.top, vh - sideH - pad)));

  if (spaceRight >= clampedW) {
    return {
      left: Math.round(anchor.right + gap),
      top: sideTop,
      maxHeight: clampedBaseMaxH,
      placement: 'right',
    };
  }
  if (spaceLeft >= clampedW) {
    return {
      left: Math.round(anchor.left - clampedW - gap),
      top: sideTop,
      maxHeight: clampedBaseMaxH,
      placement: 'left',
    };
  }

  // 4. Compact fallback: avoid covering selection if at least 160px exists vertically
  if (bestVerticalSpace >= 160) {
    const pickAbove = preferAbove ? spaceAbove >= spaceBelow : spaceAbove > spaceBelow;
    return pickAbove ? placeAbove(spaceAbove) : placeBelow(spaceBelow);
  }

  // Truly tiny viewport where no non-overlapping placement is possible
  const fallbackTop = Math.round(
    Math.max(pad, Math.min(anchor.bottom + gap, vh - Math.min(targetH, clampedBaseMaxH) - pad)),
  );
  return {
    left: centeredLeft,
    top: fallbackTop,
    maxHeight: clampedBaseMaxH,
    placement: 'clamped',
  };
}
