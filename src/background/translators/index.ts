import type { TranslationProviderId } from '../../shared/types';
import { googleTranslationProvider } from './google';
import type { TranslationProvider } from './types';

const TRANSLATION_PROVIDER_REGISTRY: Record<TranslationProviderId, TranslationProvider> = {
  google: googleTranslationProvider,
};

/**
 * Resolves the active translation provider adapter by ID.
 * Add future providers (e.g. Microsoft Translator, DeepL) to this registry.
 */
export function getTranslationProvider(id?: TranslationProviderId): TranslationProvider {
  if (id && id in TRANSLATION_PROVIDER_REGISTRY) {
    return TRANSLATION_PROVIDER_REGISTRY[id];
  }
  return googleTranslationProvider;
}
