import type { VideoSiteAdapter } from './types';
import { YouTubeAdapter } from './youtubeAdapter';

export function isSupportedVideoHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com';
  } catch {
    return false;
  }
}

/**
 * Instantiates the matching site adapter for the current host (even before
 * SPA-navigating onto a watch URL) so SPA transitions are tracked seamlessly.
 */
export function createHostAdapter(url: string): VideoSiteAdapter | null {
  if (isSupportedVideoHost(url)) {
    return new YouTubeAdapter();
  }
  return null;
}
