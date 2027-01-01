import type { DictionaryMeaning, SynonymGroup, TargetLanguage, WordExample } from '../../shared/types';
import {
  localizePartOfSpeech,
  normalizeTranslatedText,
  type TranslationProvider,
  type TranslationProviderOutput,
} from './types';

const FETCH_TIMEOUT_MS = 12_000;
const MAX_GT_CHUNK_CHARS = 1500;
const MAX_GT_ENCODED_BYTES = 4500;
const GT_CHUNK_CONCURRENCY = 3;

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface GoogleTranslateDictEntry {
  word?: string;
  reverse_translation?: string[];
  score?: number;
}

interface GoogleTranslateDefinitionEntry {
  gloss?: string;
  example?: string;
}

interface GoogleTranslateResponse {
  sentences?: Array<{
    trans?: string;
    orig?: string;
    src_translit?: string;
    translit?: string;
  }>;
  src?: string;
  alternative_translations?: Array<{
    alternative?: Array<{ word_postproc?: string }>;
  }>;
  dict?: Array<{
    pos?: string;
    terms?: string[];
    entry?: GoogleTranslateDictEntry[];
  }>;
  definitions?: Array<{
    pos?: string;
    entry?: GoogleTranslateDefinitionEntry[];
  }>;
  examples?: {
    example?: Array<{
      text?: string;
    }>;
  };
  synsets?: Array<{
    pos?: string;
    entry?: Array<{
      synonym?: string[];
      label_info?: {
        register?: string[];
      };
    }>;
  }>;
}

const NOAD_TO_IPA_MAP: Record<string, string> = {
  'T\u035fH': 'ð',
  TH: 'θ',
  SH: 'ʃ',
  ZH: 'ʒ',
  CH: 'tʃ',
  NG: 'ŋ',
  HW: 'hw',
  KH: 'x',
  'o\u035eo': 'uː',
  'o\u035do': 'ʊ',
  oi: 'ɔɪ',
  ou: 'aʊ',
  ā: 'eɪ',
  ē: 'iː',
  ī: 'aɪ',
  ō: 'oʊ',
  ä: 'ɑː',
  ô: 'ɔː',
  a: 'æ',
  e: 'ɛ',
  i: 'ɪ',
  j: 'dʒ',
  y: 'j',
};

const NOAD_TOKEN_RE = /T\u035fH|o\u035eo|o\u035do|TH|SH|ZH|CH|NG|HW|KH|oi|ou|[āēīōäôaeijy]/g;

/**
 * Converts Google's New Oxford American Dictionary (NOAD) respelling
 * (e.g. "ˈap(ə)l", "ˈskeˌjo͞ol") into clean IPA ("/ˈæpl/", "/ˈskɛˌdʒuːl/").
 */
export function convertNoadToIpa(raw: string): string {
  const cleaned = raw.trim().replace(/^\/+|\/+$/g, '');
  if (!cleaned) return '';

  // Match Oxford Learner's concise style by dropping optional schwa before syllabic l/n/m
  const normalized = cleaned.replace(/\(ə\)(?=[lnm])/g, '');
  const ipa = normalized.replace(NOAD_TOKEN_RE, (tok) => NOAD_TO_IPA_MAP[tok] ?? tok);
  return `/${ipa}/`;
}

interface TranslateChunk {
  text: string;
  sep: string;
}

function fitsInTranslateChunk(text: string): boolean {
  return text.length <= MAX_GT_CHUNK_CHARS && encodeURIComponent(text).length <= MAX_GT_ENCODED_BYTES;
}

function splitOversizedText(text: string, level = 0): TranslateChunk[] {
  if (fitsInTranslateChunk(text)) {
    return [{ text, sep: '' }];
  }

  const splitters = [/(\n+)/, /(?<=[.!?。！？])(\s+)/, /(\s+)/];
  if (level < splitters.length) {
    const parts = text.split(splitters[level]);
    if (parts.length > 1) {
      const units: TranslateChunk[] = [];
      for (let i = 0; i < parts.length; i += 2) {
        const piece = parts[i] ?? '';
        const sep = parts[i + 1] ?? '';
        if (!piece) {
          if (sep && units.length > 0) {
            units[units.length - 1].sep += sep;
          }
          continue;
        }
        if (fitsInTranslateChunk(piece)) {
          units.push({ text: piece, sep });
        } else {
          const sub = splitOversizedText(piece, level + 1);
          if (sub.length > 0) {
            sub[sub.length - 1].sep += sep;
            units.push(...sub);
          }
        }
      }
      return units;
    }
    return splitOversizedText(text, level + 1);
  }

  // Last resort: hard split by Unicode code points so surrogate pairs are never broken
  const chars = Array.from(text);
  const hardChunks: TranslateChunk[] = [];
  let buf = '';
  for (const ch of chars) {
    if (buf && !fitsInTranslateChunk(buf + ch)) {
      hardChunks.push({ text: buf, sep: '' });
      buf = ch;
    } else {
      buf += ch;
    }
  }
  if (buf) {
    hardChunks.push({ text: buf, sep: '' });
  }
  return hardChunks;
}

function splitIntoTranslateChunks(text: string): TranslateChunk[] {
  if (fitsInTranslateChunk(text)) {
    return [{ text, sep: '' }];
  }

  const units = splitOversizedText(text, 0);
  const packed: TranslateChunk[] = [];
  let current: TranslateChunk | null = null;

  for (const unit of units) {
    if (!current) {
      current = { ...unit };
      continue;
    }
    const merged: string = current.text + current.sep + unit.text;
    if (fitsInTranslateChunk(merged)) {
      current = { text: merged, sep: unit.sep };
    } else {
      packed.push(current);
      current = { ...unit };
    }
  }
  if (current) {
    packed.push(current);
  }
  return packed;
}

function extractBilingualMeanings(
  dict: GoogleTranslateResponse['dict'],
  targetLang: string,
  query: string,
  primaryTranslation: string,
  alternatives: string[],
): DictionaryMeaning[] {
  if (!Array.isArray(dict) || dict.length === 0) return [];

  const queryLower = query.trim().toLowerCase();
  const primaryLower = primaryTranslation.trim().toLowerCase();
  const altLowers = alternatives.map((a) => a.trim().toLowerCase()).filter(Boolean);
  const altSet = new Set(altLowers);

  const computeMatchBoost = (wordLower: string): number => {
    if (primaryLower && wordLower === primaryLower) return 3;
    if (altSet.has(wordLower)) return 2;
    if (
      primaryLower &&
      wordLower.length >= 2 &&
      (primaryLower.includes(wordLower) || wordLower.includes(primaryLower))
    ) {
      return 2;
    }
    if (
      wordLower.length >= 2 &&
      altLowers.some((alt) => alt.includes(wordLower) || wordLower.includes(alt))
    ) {
      return 1;
    }
    return 0;
  };

  const meanings: DictionaryMeaning[] = [];
  for (const group of dict) {
    const pos = group?.pos?.trim();
    if (!pos) continue;

    type RankedEntry = {
      word: string;
      revs?: string[];
      score: number;
      matchBoost: number;
      revTightness: number;
      index: number;
    };

    const ranked: RankedEntry[] = [];
    if (Array.isArray(group.entry) && group.entry.length > 0) {
      group.entry.forEach((e, index) => {
        if (typeof e?.word !== 'string' || !e.word.trim()) return;
        const word = e.word.trim().normalize('NFC');
        const wordLower = word.toLowerCase();
        const revs = Array.isArray(e.reverse_translation)
          ? e.reverse_translation
              .filter((r): r is string => typeof r === 'string' && Boolean(r.trim()))
              .map((r) => r.trim().normalize('NFC'))
          : [];
        const revTightness =
          revs.length === 1 && revs[0].toLowerCase() === queryLower
            ? 2
            : revs[0]?.toLowerCase() === queryLower
              ? 1
              : 0;

        ranked.push({
          word,
          revs: revs.length > 0 ? revs.slice(0, 4) : undefined,
          score: typeof e.score === 'number' && Number.isFinite(e.score) ? e.score : 0,
          matchBoost: computeMatchBoost(wordLower),
          revTightness,
          index,
        });
      });

      ranked.sort((a, b) => {
        if (a.score >= 0.001 || b.score >= 0.001) {
          if (b.score !== a.score) return b.score - a.score;
        }
        if (b.matchBoost !== a.matchBoost) return b.matchBoost - a.matchBoost;
        if (b.score !== a.score) return b.score - a.score;
        if (b.revTightness !== a.revTightness) return b.revTightness - a.revTightness;
        return a.index - b.index;
      });
    } else if (Array.isArray(group.terms)) {
      group.terms.forEach((term, index) => {
        if (typeof term !== 'string' || !term.trim()) return;
        const word = term.trim().normalize('NFC');
        ranked.push({
          word,
          score: 0,
          matchBoost: computeMatchBoost(word.toLowerCase()),
          revTightness: 0,
          index,
        });
      });
    }

    const definitions: DictionaryMeaning['definitions'] = [];
    const seen = new Set<string>();
    for (const item of ranked) {
      const key = item.word.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      definitions.push({
        definition: item.word,
        reverseTranslations: item.revs,
      });
      if (definitions.length >= 6) break;
    }

    if (definitions.length > 0) {
      meanings.push({
        partOfSpeech: pos,
        localizedPartOfSpeech: localizePartOfSpeech(pos, targetLang),
        definitions,
      });
    }
    if (meanings.length >= 5) break;
  }

  return meanings;
}

function extractSourceDefinitions(
  rawDefs: GoogleTranslateResponse['definitions'],
  targetLang: string,
): DictionaryMeaning[] {
  if (!Array.isArray(rawDefs) || rawDefs.length === 0) return [];

  const meanings: DictionaryMeaning[] = [];
  for (const group of rawDefs) {
    const pos = group?.pos?.trim();
    if (!pos || !Array.isArray(group.entry)) continue;

    const definitions: DictionaryMeaning['definitions'] = [];
    for (const entry of group.entry) {
      const gloss = entry?.gloss?.trim();
      if (!gloss) continue;
      definitions.push({
        definition: gloss,
        example: entry?.example?.trim() || undefined,
      });
      if (definitions.length >= 4) break;
    }

    if (definitions.length > 0) {
      meanings.push({
        partOfSpeech: pos,
        localizedPartOfSpeech: localizePartOfSpeech(pos, targetLang),
        definitions,
      });
    }
    if (meanings.length >= 5) break;
  }

  return meanings;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<\/?b>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractExamples(
  rawExamples: GoogleTranslateResponse['examples'],
  definitions: DictionaryMeaning[],
  query: string,
): WordExample[] {
  const results: WordExample[] = [];
  const seen = new Set<string>();
  const highlight = query.trim();

  const pushExample = (raw?: string) => {
    if (!raw) return;
    const cleaned = stripHtmlTags(raw);
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ text: cleaned, highlight });
  };

  for (const item of rawExamples?.example ?? []) {
    pushExample(item?.text);
    if (results.length >= 10) break;
  }

  // Merge Oxford definition examples when dt=ex is empty or sparse
  if (results.length < 6) {
    for (const meaning of definitions) {
      for (const def of meaning.definitions) {
        pushExample(def.example);
        if (results.length >= 10) break;
      }
      if (results.length >= 10) break;
    }
  }

  return results;
}

function extractSynonyms(
  rawSynsets: GoogleTranslateResponse['synsets'],
  targetLang: string,
): SynonymGroup[] {
  if (!Array.isArray(rawSynsets) || rawSynsets.length === 0) return [];

  const groups: SynonymGroup[] = [];
  for (const synset of rawSynsets) {
    const pos = synset?.pos?.trim();
    if (!pos || !Array.isArray(synset.entry)) continue;

    // Group normal vs informal/register-tagged entries cleanly per POS
    const standardWords: string[] = [];
    const seenStandard = new Set<string>();
    const taggedEntries: Array<{ register: string; words: string[] }> = [];

    for (const entry of synset.entry) {
      const words = Array.isArray(entry.synonym)
        ? entry.synonym
            .filter((w): w is string => typeof w === 'string' && Boolean(w.trim()))
            .map((w) => w.trim())
        : [];
      if (words.length === 0) continue;

      const register = entry.label_info?.register?.[0]?.trim();
      if (register) {
        taggedEntries.push({ register, words: words.slice(0, 8) });
      } else {
        for (const w of words) {
          const key = w.toLowerCase();
          if (!seenStandard.has(key)) {
            seenStandard.add(key);
            standardWords.push(w);
            if (standardWords.length >= 18) break;
          }
        }
      }
    }

    if (standardWords.length > 0) {
      groups.push({
        partOfSpeech: pos,
        localizedPartOfSpeech: localizePartOfSpeech(pos, targetLang),
        words: standardWords,
      });
    }

    // Keep at most 1 register group per POS if there are distinct informal/formal synonyms
    for (const tagged of taggedEntries.slice(0, 1)) {
      const unique = tagged.words.filter((w) => !seenStandard.has(w.toLowerCase()));
      if (unique.length > 0) {
        groups.push({
          partOfSpeech: pos,
          localizedPartOfSpeech: localizePartOfSpeech(pos, targetLang),
          register: tagged.register,
          words: unique,
        });
      }
    }

    if (groups.length >= 6) break;
  }

  return groups;
}

async function fetchGoogleTranslateSingle(
  text: string,
  targetLang: string,
  sourceLang = 'auto',
): Promise<TranslationProviderOutput> {
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}` +
    `&tl=${encodeURIComponent(targetLang)}&dj=1&dt=t&dt=at&dt=bd&dt=rm&dt=md&dt=ex&dt=ss&q=${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`Translation HTTP ${res.status}`);
  }
  const data = (await res.json()) as GoogleTranslateResponse;
  const sentences = data.sentences ?? [];
  const transSegments = sentences.filter((seg) => typeof seg?.trans === 'string');
  const translation = normalizeTranslatedText(
    transSegments.map((seg) => seg.trans ?? '').join(''),
  );
  const detectedLang = typeof data.src === 'string' ? data.src : 'auto';
  const sourceBaseLang = detectedLang.toLowerCase().split('-')[0];
  const isSingleSegment = transSegments.length <= 1;

  const srcTranslit =
    sentences
      .map((seg) => (typeof seg?.src_translit === 'string' ? seg.src_translit.trim() : ''))
      .filter(Boolean)
      .join(' ') || undefined;

  const phonetic = srcTranslit
    ? sourceBaseLang === 'en'
      ? convertNoadToIpa(srcTranslit)
      : srcTranslit
    : undefined;

  const alternatives: string[] = [];
  if (Array.isArray(data.alternative_translations) && data.alternative_translations.length === 1) {
    const seen = new Set<string>([text.trim().toLowerCase(), translation.toLowerCase()]);
    for (const item of data.alternative_translations[0]?.alternative ?? []) {
      const candidate = item?.word_postproc?.trim();
      if (!candidate) continue;
      const key = candidate.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        alternatives.push(candidate);
        if (alternatives.length >= 4) break;
      }
    }
  }

  const bilingualMeanings = extractBilingualMeanings(
    data.dict,
    targetLang,
    text,
    translation,
    alternatives,
  );
  const definitions = extractSourceDefinitions(data.definitions, targetLang);
  const examples = extractExamples(data.examples, definitions, text);
  const synonyms = extractSynonyms(data.synsets, targetLang);

  return {
    translation,
    detectedLang,
    phonetic,
    alternatives,
    bilingualMeanings,
    definitions,
    examples,
    synonyms,
    isSingleSegment,
  };
}

export const googleTranslationProvider: TranslationProvider = {
  id: 'google',
  async lookup(text: string, targetLang: TargetLanguage): Promise<TranslationProviderOutput> {
    const chunks = splitIntoTranslateChunks(text);
    if (chunks.length <= 1) {
      return fetchGoogleTranslateSingle(text, targetLang);
    }

    const results: TranslationProviderOutput[] = [];
    for (let i = 0; i < chunks.length; i += GT_CHUNK_CONCURRENCY) {
      const batch = chunks.slice(i, i + GT_CHUNK_CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map((chunk) => fetchGoogleTranslateSingle(chunk.text, targetLang)),
      );
      results.push(...batchResults);
    }

    const translation = normalizeTranslatedText(
      chunks.map((chunk, idx) => (results[idx]?.translation ?? '') + chunk.sep).join(''),
    );
    const detectedLang = results[0]?.detectedLang ?? 'auto';
    const phonetic =
      results
        .map((r) => r.phonetic)
        .filter(Boolean)
        .join(' ') || undefined;

    return {
      translation,
      detectedLang,
      phonetic,
      alternatives: [],
      bilingualMeanings: [],
      definitions: [],
      examples: [],
      synonyms: [],
      isSingleSegment: false,
    };
  },
};

const SUBTITLE_BATCH_DELIMITER = '\n';

async function fetchGoogleTranslateLight(
  text: string,
  targetLang: string,
  sourceLang = 'auto',
): Promise<string> {
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang)}` +
    `&tl=${encodeURIComponent(targetLang)}&dj=1&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`Subtitle translation HTTP ${res.status}`);
  }
  const data = (await res.json()) as GoogleTranslateResponse;
  const sentences = data.sentences ?? [];
  return normalizeTranslatedText(
    sentences.map((seg) => (typeof seg?.trans === 'string' ? seg.trans : '')).join(''),
  );
}

/**
 * Lightweight dt=t-only batch translator for subtitle cues.
 * Packs multiple cues separated by newlines within Google Translate limits;
 * falls back to smaller splits if line count diverges so cue alignment never breaks.
 */
export async function translateSubtitleBatch(
  texts: string[],
  targetLang: TargetLanguage,
  sourceLang = 'auto',
): Promise<string[]> {
  if (texts.length === 0) return [];

  const sanitized = texts.map((line) => line.replace(/\r?\n+/g, ' ').trim());
  const results = new Array<string>(sanitized.length).fill('');

  // Pack indices into chunks respecting character and encoded-byte limits
  const batches: number[][] = [];
  let currentBatch: number[] = [];
  let currentPayload = '';

  for (let i = 0; i < sanitized.length; i += 1) {
    const line = sanitized[i];
    if (!line) continue;
    const candidate = currentPayload ? `${currentPayload}${SUBTITLE_BATCH_DELIMITER}${line}` : line;
    if (currentBatch.length > 0 && (!fitsInTranslateChunk(candidate) || currentBatch.length >= 25)) {
      batches.push(currentBatch);
      currentBatch = [i];
      currentPayload = line;
    } else {
      currentBatch.push(i);
      currentPayload = candidate;
    }
  }
  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  const translateIndices = async (indices: number[]): Promise<void> => {
    if (indices.length === 0) return;
    if (indices.length === 1) {
      const idx = indices[0];
      try {
        results[idx] = await fetchGoogleTranslateLight(sanitized[idx], targetLang, sourceLang);
      } catch {
        results[idx] = '';
      }
      return;
    }

    const joined = indices.map((idx) => sanitized[idx]).join(SUBTITLE_BATCH_DELIMITER);
    try {
      const translated = await fetchGoogleTranslateLight(joined, targetLang, sourceLang);
      const lines = translated.split(/\r?\n/);
      if (lines.length === indices.length) {
        indices.forEach((idx, pos) => {
          results[idx] = lines[pos].trim();
        });
        return;
      }
    } catch {
      // Fall through to split retry
    }

    // Divide and conquer to preserve 1:1 cue alignment
    const mid = Math.ceil(indices.length / 2);
    await Promise.all([
      translateIndices(indices.slice(0, mid)),
      translateIndices(indices.slice(mid)),
    ]);
  };

  for (let i = 0; i < batches.length; i += GT_CHUNK_CONCURRENCY) {
    const slice = batches.slice(i, i + GT_CHUNK_CONCURRENCY);
    await Promise.all(slice.map((batch) => translateIndices(batch)));
  }

  return results;
}
