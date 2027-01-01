import type { AnchorRect } from '../selection';

export interface VideoLookupRequest {
  text: string;
  context?: string;
  rect: AnchorRect;
  sourceUrl?: string;
  sourceTitle?: string;
  preferAbove?: boolean;
}

type LookupListener = (req: VideoLookupRequest) => void;
type OverlayStateListener = (isOpen: boolean) => void;

const lookupListeners = new Set<LookupListener>();
const insightsListeners = new Set<LookupListener>();
const overlayStateListeners = new Set<OverlayStateListener>();

let currentOverlayOpen = false;

export function emitVideoLookup(req: VideoLookupRequest): void {
  for (const listener of lookupListeners) {
    listener(req);
  }
}

export function onVideoLookup(listener: LookupListener): () => void {
  lookupListeners.add(listener);
  return () => lookupListeners.delete(listener);
}

export function emitVideoInsights(req: VideoLookupRequest): void {
  for (const listener of insightsListeners) {
    listener(req);
  }
}

export function onVideoInsights(listener: LookupListener): () => void {
  insightsListeners.add(listener);
  return () => insightsListeners.delete(listener);
}

export function notifyPopoverOverlayState(isOpen: boolean): void {
  if (currentOverlayOpen === isOpen) return;
  currentOverlayOpen = isOpen;
  for (const listener of overlayStateListeners) {
    listener(isOpen);
  }
}

export function isPopoverOverlayOpen(): boolean {
  return currentOverlayOpen;
}

export function onPopoverOverlayState(listener: OverlayStateListener): () => void {
  overlayStateListeners.add(listener);
  return () => overlayStateListeners.delete(listener);
}
