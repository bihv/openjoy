import type {
  DefinitionResult,
  DictionaryMeaning,
  DictionaryResult,
  FastLookupResult,
  SlangEntry,
  SynonymGroup,
  TargetLanguage,
  TranslationProviderId,
  WordExample,
  WordFamilyTree,
} from '../shared/types';
import {
  fetchDictWord,
  inferSourceLangHint,
  isShortLexicalQuery,
  normalizeBaseLang,
  type DictWordApiMeaningGroup,
  type DictWordApiResponse,
} from './dictApi';
import { getTranslationProvider } from './translators';
import { localizePartOfSpeech } from './translators/types';

export { convertNoadToIpa } from './translators/google';

function mapApiMeaningGroups(
  groups: DictWordApiMeaningGroup[] | undefined,
  targetLang: TargetLanguage,
): DictionaryMeaning[] {
  if (!groups || groups.length === 0) return [];
  return groups
    .filter((g) => g.senses && g.senses.length > 0)
    .map((g) => ({
      partOfSpeech: g.partOfSpeech,
      localizedPartOfSpeech: localizePartOfSpeech(g.partOfSpeech, targetLang),
      definitions: g.senses.map((s) => ({
        definition: s.definition,
        example: s.example,
        register: s.register && s.register.length > 0 ? s.register : undefined,
        synonyms: s.synonyms && s.synonyms.length > 0 ? s.synonyms : undefined,
      })),
    }));
}

function mapApiTranslationsToMeanings(
  entry: DictWordApiResponse,
  targetLang: TargetLanguage,
): DictionaryMeaning[] {
  const byPos = entry.translations?.[targetLang];
  if (!byPos) return [];
  const meanings: DictionaryMeaning[] = [];
  for (const [pos, words] of Object.entries(byPos)) {
    if (!Array.isArray(words) || words.length === 0) continue;
    meanings.push({
      partOfSpeech: pos,
      localizedPartOfSpeech: localizePartOfSpeech(pos, targetLang),
      definitions: words.slice(0, 6).map((w) => ({ definition: w })),
    });
  }
  return meanings;
}

function mapApiSynonyms(
  groups: Array<{ partOfSpeech: string; register?: string; words: string[] }> | undefined,
  targetLang: TargetLanguage,
): SynonymGroup[] | undefined {
  if (!groups || groups.length === 0) return undefined;
  const mapped = groups
    .filter((g) => Array.isArray(g.words) && g.words.length > 0)
    .map((g) => ({
      partOfSpeech: g.partOfSpeech,
      localizedPartOfSpeech: localizePartOfSpeech(g.partOfSpeech, targetLang),
      register: g.register,
      words: g.words,
    }));
  return mapped.length > 0 ? mapped : undefined;
}

function mapApiWordFamily(
  wf: DictWordApiResponse['wordFamily'],
  targetLang: TargetLanguage,
): WordFamilyTree | null {
  if (!wf || !wf.root || !Array.isArray(wf.children) || wf.children.length === 0) {
    return null;
  }
  return {
    root: {
      word: wf.root.word,
      partOfSpeech: wf.root.partOfSpeech,
      localizedPartOfSpeech: localizePartOfSpeech(wf.root.partOfSpeech, targetLang),
    },
    children: wf.children.map((c) => ({
      word: c.word,
      partOfSpeech: c.partOfSpeech,
      localizedPartOfSpeech: localizePartOfSpeech(c.partOfSpeech, targetLang),
    })),
  };
}

function mapApiSlang(slang: DictWordApiResponse['slang'], fallbackWord: string): SlangEntry[] | undefined {
  if (!slang || slang.length === 0) return undefined;
  const items: SlangEntry[] = slang
    .filter((s) => s.definition?.trim())
    .map((s) => ({
      word: s.word?.trim() || fallbackWord,
      definition: s.definition.trim(),
      example: s.example?.trim() || undefined,
      thumbsUp: s.thumbsUp ?? 0,
      thumbsDown: s.thumbsDown ?? 0,
      source: s.source ?? 'wiktionary',
    }));
  return items.length > 0 ? items : undefined;
}

/**
 * Performs fast lookup by running the client-side translation provider (Google Translate)
 * in parallel with the JoyDict Dictionary Edge API (`joydict-dict`) for short lexical terms.
 * Gracefully falls back to Google-only data if the Dictionary API is unreachable or returns 404.
 */
export async function performFastLookup(
  rawText: string,
  preferredTarget: TargetLanguage,
  providerId: TranslationProviderId = 'google',
): Promise<FastLookupResult> {
  const query = rawText.trim();
  const provider = getTranslationProvider(providerId);

  if (!query) {
    return {
      query: '',
      isSingleWord: false,
      provider: provider.id,
      detectedLang: 'auto',
      targetLang: preferredTarget,
      translation: '',
      dictionary: null,
      definitions: null,
    };
  }

  try {
    const canFetchLexical = isShortLexicalQuery(query);
    const hintedLang = canFetchLexical ? inferSourceLangHint(query) : null;

    // Fire Google Translate + JoyDict Dictionary API concurrently
    const [res, initialDict] = await Promise.all([
      provider.lookup(query, preferredTarget),
      hintedLang ? fetchDictWord(query, hintedLang, preferredTarget) : Promise.resolve(null),
    ]);

    const detectedLang = res.detectedLang;
    const normalizedSourceLang = normalizeBaseLang(detectedLang) ?? undefined;

    // If Google detected a different supported language (e.g. French/Spanish/German word
    // whose ASCII spelling had an 'en' initial hint), refine with a quick secondary lookup.
    let dictData: DictWordApiResponse | null = initialDict;
    if (
      canFetchLexical &&
      normalizedSourceLang &&
      normalizedSourceLang !== hintedLang &&
      (!dictData || dictData.lang !== normalizedSourceLang)
    ) {
      const refined = await fetchDictWord(query, normalizedSourceLang, preferredTarget, 1_800);
      if (refined) {
        dictData = refined;
      }
    }

    const bestAudioUrl = dictData?.phonetics?.find((p) => p.audioUrl)?.audioUrl;
    const bestPhonetic = dictData?.phonetics?.[0]?.text ?? res.phonetic;

    const bilingualMeanings =
      res.bilingualMeanings.length > 0
        ? res.bilingualMeanings
        : dictData
          ? mapApiTranslationsToMeanings(dictData, preferredTarget)
          : [];

    const dictionary: DictionaryResult | null =
      bilingualMeanings.length > 0
        ? {
            word: dictData?.word ?? query,
            phonetic: bestPhonetic,
            audioUrl: bestAudioUrl,
            provider: provider.id,
            meanings: bilingualMeanings,
          }
        : bestAudioUrl
          ? {
              word: dictData?.word ?? query,
              phonetic: bestPhonetic,
              audioUrl: bestAudioUrl,
              provider: provider.id,
              meanings: [],
            }
          : null;

    const apiEnMeanings = mapApiMeaningGroups(dictData?.definitionsEn, preferredTarget);
    const apiNativeMeanings = mapApiMeaningGroups(dictData?.definitionsNative, preferredTarget);

    const primaryDefMeanings = apiEnMeanings.length > 0 ? apiEnMeanings : res.definitions;
    const definitions: DefinitionResult | null =
      primaryDefMeanings.length > 0
        ? {
            word: dictData?.word ?? query,
            sourceLang: normalizedSourceLang ?? dictData?.lang,
            meanings: primaryDefMeanings,
          }
        : null;

    const nativeDefinitions: DefinitionResult | null =
      apiNativeMeanings.length > 0
        ? {
            word: dictData?.word ?? query,
            sourceLang: dictData?.lang ?? normalizedSourceLang,
            meanings: apiNativeMeanings,
          }
        : null;

    // Merge examples (API rich Wiktionary/Tatoeba examples first, then Google examples)
    const examples: WordExample[] = [];
    const seenExamples = new Set<string>();
    for (const ex of dictData?.examples ?? []) {
      const key = ex.text.trim().toLowerCase();
      if (key && !seenExamples.has(key) && examples.length < 8) {
        seenExamples.add(key);
        examples.push({ text: ex.text, translation: ex.translation, highlight: dictData?.word ?? query });
      }
    }
    for (const ex of res.examples) {
      const key = ex.text.trim().toLowerCase();
      if (key && !seenExamples.has(key) && examples.length < 8) {
        seenExamples.add(key);
        examples.push(ex);
      }
    }

    const apiSynonyms = mapApiSynonyms(dictData?.synonyms, preferredTarget);
    const synonyms = apiSynonyms ?? (res.synonyms.length > 0 ? res.synonyms : undefined);
    const antonyms = mapApiSynonyms(dictData?.antonyms, preferredTarget);
    const wordFamily = dictData ? mapApiWordFamily(dictData.wordFamily, preferredTarget) : null;
    const slang = dictData ? mapApiSlang(dictData.slang, dictData.word) : undefined;

    const isSingleWord =
      Boolean(dictData) ||
      Boolean(dictionary && dictionary.meanings.length > 0) ||
      Boolean(definitions) ||
      Boolean(nativeDefinitions) ||
      (res.isSingleSegment && res.alternatives.length > 0);

    return {
      query,
      lemma: dictData?.word && dictData.word.toLowerCase() !== query.toLowerCase() ? dictData.word : undefined,
      isSingleWord,
      provider: provider.id,
      lexicalSource: dictData ? 'joydict-dict' : 'provider',
      detectedLang,
      targetLang: preferredTarget,
      translation: res.translation,
      phonetic: bestPhonetic,
      phonetics: dictData?.phonetics && dictData.phonetics.length > 0 ? dictData.phonetics : undefined,
      level: dictData?.level,
      freqRank: dictData?.freqRank,
      alternatives: res.alternatives.length > 0 ? res.alternatives : undefined,
      dictionary,
      definitions,
      nativeDefinitions,
      examples: examples.length > 0 ? examples : undefined,
      synonyms,
      antonyms,
      wordFamily,
      slang,
      expressions:
        dictData?.expressions && dictData.expressions.length > 0 ? dictData.expressions : undefined,
      etymology: dictData?.etymology,
      usageNotes:
        dictData?.usageNotes && dictData.usageNotes.length > 0 ? dictData.usageNotes : undefined,
    };
  } catch (err) {
    return {
      query,
      isSingleWord: false,
      provider: provider.id,
      detectedLang: 'auto',
      targetLang: preferredTarget,
      translation: '',
      dictionary: null,
      definitions: null,
      error: err instanceof Error ? err.message : 'Lookup failed',
    };
  }
}
