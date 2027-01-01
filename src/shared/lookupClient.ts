import type {
  FastLookupResult,
  SlangEntry,
  SynonymGroup,
  TargetLanguage,
  VocabItem,
  WordFamilyTree,
} from './types';

/**
 * Requests a fast dictionary + translation lookup from the background service worker.
 */
export async function requestFastLookup(
  text: string,
  targetLang: TargetLanguage,
): Promise<FastLookupResult> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'JOYDICT_FAST_LOOKUP',
      text,
      targetLang,
    })) as { ok: boolean; data?: FastLookupResult; error?: string } | undefined;

    if (res?.ok && res.data) {
      return res.data;
    }

    return {
      query: text,
      isSingleWord: false,
      detectedLang: 'auto',
      targetLang,
      translation: '',
      error: res?.error ?? 'Lookup failed',
    };
  } catch (err) {
    return {
      query: text,
      isSingleWord: false,
      detectedLang: 'auto',
      targetLang,
      translation: '',
      error: err instanceof Error ? err.message : 'Lookup failed',
    };
  }
}

export async function requestWordExtras(
  kind: 'slang',
  text: string,
  targetLang: TargetLanguage,
): Promise<SlangEntry[]>;
export async function requestWordExtras(
  kind: 'family',
  text: string,
  targetLang: TargetLanguage,
): Promise<WordFamilyTree | null>;
export async function requestWordExtras(
  kind: 'synonyms',
  text: string,
  targetLang: TargetLanguage,
): Promise<SynonymGroup[]>;
export async function requestWordExtras(
  kind: 'slang' | 'family' | 'synonyms',
  text: string,
  targetLang: TargetLanguage,
): Promise<unknown> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'JOYDICT_WORD_EXTRAS',
      kind,
      text,
      targetLang,
    })) as { ok?: boolean; data?: unknown } | undefined;
    if (kind === 'family') {
      return res?.ok ? (res.data ?? null) : null;
    }
    return res?.ok && Array.isArray(res.data) ? res.data : [];
  } catch {
    return kind === 'family' ? null : [];
  }
}

export async function requestSubtitleBatchTranslation(
  texts: string[],
  targetLang: TargetLanguage,
  sourceLang = 'auto',
): Promise<string[]> {
  if (texts.length === 0) return [];
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'JOYDICT_TRANSLATE_SUBTITLES',
      texts,
      targetLang,
      sourceLang,
    })) as { ok?: boolean; translations?: string[] } | undefined;
    if (res?.ok && Array.isArray(res.translations)) {
      return res.translations;
    }
    return texts.map(() => '');
  } catch {
    return texts.map(() => '');
  }
}

const MAX_TEXT_TRANSLATION_CACHE = 400;
const textTranslationCache = new Map<string, string>();

/**
 * Translates an array of UI/dictionary strings into `targetLang` in a single
 * batched background request, reusing an in-memory cache so toggling back and
 * forth is instantaneous with zero redundant network calls.
 */
export async function requestTextBatchTranslation(
  texts: string[],
  targetLang: TargetLanguage,
  sourceLang = 'en',
): Promise<Record<string, string>> {
  const unique = Array.from(
    new Set(texts.map((s) => s.trim()).filter(Boolean)),
  );
  const result: Record<string, string> = {};
  if (unique.length === 0) return result;

  const missing: string[] = [];
  for (const item of unique) {
    const key = `${sourceLang}::${targetLang}::${item}`;
    const cached = textTranslationCache.get(key);
    if (cached) {
      result[item] = cached;
    } else {
      missing.push(item);
    }
  }

  if (missing.length > 0) {
    const translated = await requestSubtitleBatchTranslation(missing, targetLang, sourceLang);
    missing.forEach((orig, idx) => {
      const tr = translated[idx]?.trim();
      if (!tr) return;
      result[orig] = tr;
      const key = `${sourceLang}::${targetLang}::${orig}`;
      textTranslationCache.set(key, tr);
      if (textTranslationCache.size > MAX_TEXT_TRANSLATION_CACHE) {
        const oldestKey = textTranslationCache.keys().next().value;
        if (oldestKey !== undefined) {
          textTranslationCache.delete(oldestKey);
        }
      }
    });
  }

  return result;
}

/**
 * Builds a normalized payload for `upsertVocabItem` from lookup + context metadata.
 */
export function buildVocabInput(params: {
  id?: string;
  text: string;
  fastResult: FastLookupResult | null;
  translationOverride?: string;
  context?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  aiNote?: string;
}): Omit<VocabItem, 'id' | 'createdAt' | 'updatedAt' | 'srs'> & { id?: string } {
  const { id, text, fastResult, translationOverride, context, sourceUrl, sourceTitle, aiNote } =
    params;
  const firstMeaning = fastResult?.dictionary?.meanings?.[0];
  const detectedLang =
    fastResult?.detectedLang && fastResult.detectedLang !== 'auto'
      ? fastResult.detectedLang
      : undefined;

  return {
    id,
    text,
    detectedLang,
    phonetic: fastResult?.dictionary?.phonetic ?? fastResult?.phonetic,
    audioUrl: fastResult?.dictionary?.audioUrl,
    partOfSpeech: firstMeaning?.localizedPartOfSpeech ?? firstMeaning?.partOfSpeech,
    translation: translationOverride?.trim() || fastResult?.translation || text,
    definitions: firstMeaning?.definitions?.map((d) => d.definition),
    context,
    sourceUrl,
    sourceTitle,
    aiNote: aiNote || undefined,
  };
}
