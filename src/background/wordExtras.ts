import type {
  SlangEntry,
  SynonymGroup,
  TargetLanguage,
  WordFamilyNode,
  WordFamilyTree,
} from '../shared/types';
import { fetchDictSlang, getPersistentCache, setPersistentCache } from './dictApi';
import { localizePartOfSpeech } from './translators/types';

const FETCH_TIMEOUT_MS = 6_000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours persisted in chrome.storage.local
const inflightRequests = new Map<string, Promise<unknown>>();

async function withExtrasCache<T>(
  key: string,
  loader: () => Promise<{ ok: boolean; value: T }>,
  fallback: T,
): Promise<T> {
  const persistedKey = `extras:${key}`;
  const cached = await getPersistentCache<T>(persistedKey);
  if (cached.hit) return cached.value;

  const inflight = inflightRequests.get(persistedKey);
  if (inflight) {
    return (await inflight) as T;
  }

  const promise = (async () => {
    try {
      const res = await loader();
      if (res.ok) {
        await setPersistentCache(persistedKey, res.value, CACHE_TTL_MS);
      }
      return res.value;
    } catch {
      return fallback;
    } finally {
      inflightRequests.delete(persistedKey);
    }
  })();

  inflightRequests.set(persistedKey, promise);
  return promise;
}

function normalizeSlangTerm(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[-–—]/g, ' ')
    .replace(/[^a-z0-9'\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEnglishShortTerm(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned || cleaned.includes('\n') || cleaned.length < 2 || cleaned.length > 45) {
    return false;
  }
  if (cleaned.split(/\s+/).length > 3) {
    return false;
  }
  return /^[a-z][a-z\s'-]*$/i.test(cleaned);
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface UrbanDictRawItem {
  word?: string;
  definition?: string;
  example?: string;
  thumbs_up?: number;
  thumbs_down?: number;
}

function cleanUrbanText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Fetches community slang definitions via the JoyDict Dictionary API (R2 cached) first,
 * falling back cleanly to direct Urban Dictionary if the API is unreachable.
 */
export async function fetchSlangEntries(rawWord: string): Promise<SlangEntry[]> {
  const word = rawWord.trim();
  if (!isEnglishShortTerm(word)) return [];

  const targetNorm = normalizeSlangTerm(word);
  if (!targetNorm) return [];

  const fromApi = await fetchDictSlang(word);
  if (fromApi !== null) {
    return fromApi;
  }

  return withExtrasCache<SlangEntry[]>(
    `slang:${targetNorm}`,
    async () => {
      const res = await fetchWithTimeout(
        `https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(word)}`,
      );
      if (!res.ok) return { ok: false, value: [] };
      const data = (await res.json()) as { list?: UrbanDictRawItem[] };
      if (!Array.isArray(data.list) || data.list.length === 0) {
        return { ok: true, value: [] };
      }

      const entries = [...data.list]
        .filter(
          (item) =>
            typeof item?.definition === 'string' &&
            item.definition.trim() &&
            normalizeSlangTerm(item.word ?? '') === targetNorm,
        )
        .sort((a, b) => (b.thumbs_up ?? 0) - (a.thumbs_up ?? 0))
        .slice(0, 4)
        .map((item) => ({
          word: item.word?.trim() || word,
          definition: cleanUrbanText(item.definition),
          example: cleanUrbanText(item.example) || undefined,
          thumbsUp: item.thumbs_up ?? 0,
          thumbsDown: item.thumbs_down ?? 0,
          source: 'urbandictionary' as const,
        }));

      return { ok: true, value: entries };
    },
    [],
  );
}

const FAMILY_PREFIXES = new Set([
  '',
  'un',
  'in',
  'im',
  'ir',
  'il',
  'dis',
  're',
  'pre',
  'post',
  'non',
  'over',
  'under',
  'out',
  'mis',
  'sub',
  'inter',
  'counter',
  'co',
  'de',
  'en',
  'em',
  'fore',
  'mid',
  'multi',
  'pro',
  'semi',
  'super',
  'trans',
  'straight',
  'hence',
  'there',
]);

const FAMILY_SUFFIXES = new Set([
  '',
  's',
  'es',
  'ed',
  'd',
  'ing',
  'ingly',
  'edly',
  'er',
  'or',
  'ers',
  'ors',
  'est',
  'ly',
  'ily',
  'ally',
  'ness',
  'iness',
  'ment',
  'ion',
  'ions',
  'tion',
  'ation',
  'ition',
  'sion',
  'ive',
  'ively',
  'iveness',
  'ative',
  'itive',
  'ity',
  'ivity',
  'ality',
  'al',
  'ial',
  'ic',
  'ical',
  'ically',
  'ful',
  'less',
  'able',
  'ible',
  'ous',
  'ious',
  'ance',
  'ence',
  'ant',
  'ent',
  'ary',
  'ery',
  'ory',
  'ize',
  'ise',
  'ward',
  'wards',
  'y',
]);

const DATAMUSE_POS_MAP: Record<string, string> = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
};

const INFLECTED_SUFFIX_RE = /(ing|ed|ly|ness|ment|tion|sion|er|est|s)$/;

function extractStems(word: string): string[] {
  const w = word.toLowerCase();
  const baseCandidates = new Set<string>([w]);
  const prefixMatch = w.match(/^(un|in|im|ir|il|dis|re|pre|non|over|under|mis|straight)(.{4,})$/);
  if (prefixMatch) {
    baseCandidates.add(prefixMatch[2]);
  }

  const stems = new Set<string>();
  for (const cand of baseCandidates) {
    stems.add(cand);
    const stripped = cand.replace(
      /(iness|iveness|ation|ition|ively|ivity|ingly|ment|ness|able|ible|less|ful|ous|ive|ing|ies|ied|ion|ed|ly|er|or|al|ic|es|s)$/,
      '',
    );
    if (stripped.length >= 4) {
      stems.add(stripped);
      // Recover silent trailing 'e' after stripping -ing/-ed (e.g. schedul -> schedule, creat -> create)
      if (!/[aeiou]$/.test(stripped)) {
        stems.add(`${stripped}e`);
      }
    }
  }

  for (const s of [...stems]) {
    if (s.endsWith('e') && s.length >= 5) stems.add(s.slice(0, -1));
    if (s.endsWith('y') && s.length >= 4) stems.add(`${s.slice(0, -1)}i`);
    if (s.endsWith('i') && s.length >= 4) stems.add(`${s.slice(0, -1)}y`);
    if (s.endsWith('de') && s.length >= 5) stems.add(`${s.slice(0, -2)}s`);
    if (s.endsWith('s') && s.length >= 5) stems.add(`${s.slice(0, -1)}de`);
  }

  return [...stems]
    .filter((s) => s.length >= 4)
    .sort((a, b) => a.length - b.length)
    .slice(0, 4);
}

function classifyRelation(
  candidate: string,
  stems: string[],
): { pre: string; suf: string } | null {
  for (const stem of stems) {
    const idx = candidate.indexOf(stem);
    if (idx < 0) continue;
    const pre = candidate.slice(0, idx);
    const suf = candidate.slice(idx + stem.length);
    if (FAMILY_PREFIXES.has(pre) && FAMILY_SUFFIXES.has(suf)) {
      return { pre, suf };
    }
  }
  return null;
}

interface DatamuseWord {
  word?: string;
  tags?: string[];
}

/**
 * Fetches an English word family tree (root base word + derived/inflected branches)
 * via Datamuse, filtered by morphological affixes and real-world frequency.
 */
export async function fetchWordFamily(
  rawWord: string,
  targetLang: TargetLanguage,
): Promise<WordFamilyTree | null> {
  const word = rawWord.trim().toLowerCase();
  if (!/^[a-z]{3,35}$/.test(word)) return null;

  const stems = extractStems(word);
  if (stems.length === 0) return null;

  return withExtrasCache<WordFamilyTree | null>(
    `family:${word}:${targetLang}`,
    async () => {
      const urls = stems.slice(0, 3).flatMap((stem) => [
        `https://api.datamuse.com/words?sp=${encodeURIComponent(stem)}*&md=pf&max=35`,
        `https://api.datamuse.com/words?sp=*${encodeURIComponent(stem)}*&md=pf&max=20`,
      ]);

      let anySucceeded = false;
      const batches = await Promise.all(
        urls.map((url) =>
          fetchWithTimeout(url)
            .then((r) => {
              if (!r.ok) return [] as DatamuseWord[];
              anySucceeded = true;
              return r.json() as Promise<DatamuseWord[]>;
            })
            .catch(() => [] as DatamuseWord[]),
        ),
      );

      if (!anySucceeded) return { ok: false, value: null };

      type Candidate = {
        word: string;
        pos: string;
        freq: number;
        hasPrefix: boolean;
      };

      const bestByWord = new Map<string, Candidate>();
      for (const item of batches.flat()) {
        const candidate = item?.word?.toLowerCase();
        if (!candidate || !/^[a-z]+$/.test(candidate)) continue;
        const rel = classifyRelation(candidate, stems);
        if (!rel) continue;

        const tags = Array.isArray(item.tags) ? item.tags : [];
        const freqTag = tags.find((tag) => tag.startsWith('f:'));
        const freq = freqTag ? Number.parseFloat(freqTag.slice(2)) : 0;
        const posCode = tags.find((tag) => tag in DATAMUSE_POS_MAP);
        if (!posCode) continue;

        const minFreq = rel.pre === '' ? 0.05 : 0.3;
        if (candidate !== word && freq < minFreq) continue;

        const pos = DATAMUSE_POS_MAP[posCode];
        const existing = bestByWord.get(candidate);
        if (!existing || freq > existing.freq) {
          bestByWord.set(candidate, {
            word: candidate,
            pos,
            freq,
            hasPrefix: rel.pre !== '',
          });
        }
      }

      const all = Array.from(bestByWord.values());
      if (all.length === 0) return { ok: true, value: null };

      // Pick the most natural root lemma: common (>= 1.0 freq when available), unprefixed, non-inflected, shortest
      const commonPool = all.filter((c) => c.freq >= 1.0);
      const rootPool = commonPool.length > 0 ? commonPool : all;
      const sortedForRoot = [...rootPool].sort((a, b) => {
        if (a.hasPrefix !== b.hasPrefix) return a.hasPrefix ? 1 : -1;
        const aInflected = INFLECTED_SUFFIX_RE.test(a.word) && a.word.length > 5;
        const bInflected = INFLECTED_SUFFIX_RE.test(b.word) && b.word.length > 5;
        if (aInflected !== bInflected) return aInflected ? 1 : -1;
        if (a.word.length !== b.word.length) return a.word.length - b.word.length;
        return b.freq - a.freq;
      });

      const rootItem = sortedForRoot[0];
      const toNode = (item: Candidate): WordFamilyNode => ({
        word: item.word,
        partOfSpeech: item.pos,
        localizedPartOfSpeech: localizePartOfSpeech(item.pos, targetLang),
      });

      // Order branches: direct suffix derivations first (short & frequent), then prefixed relatives
      const branchCandidates = all
        .filter((item) => item.word !== rootItem.word)
        .sort((a, b) => {
          if (a.hasPrefix !== b.hasPrefix) return a.hasPrefix ? 1 : -1;
          return b.freq - a.freq;
        })
        .slice(0, 10);

      // Ensure the currently looked-up word is always visible in the tree
      if (word !== rootItem.word && !branchCandidates.some((c) => c.word === word)) {
        const currentItem = bestByWord.get(word);
        if (currentItem) {
          branchCandidates.push(currentItem);
        }
      }

      // Hide Family tab when there are no derived/related forms beyond the root word itself
      if (branchCandidates.length === 0) {
        return { ok: true, value: null };
      }

      return {
        ok: true,
        value: {
          root: toNode(rootItem),
          children: branchCandidates.map(toNode),
        },
      };
    },
    null,
  );
}

/**
 * Fallback synonym fetcher (via Datamuse, cached) when the active translation provider
 * does not bundle synonyms directly.
 */
export async function fetchFallbackSynonyms(
  rawWord: string,
  targetLang: TargetLanguage,
): Promise<SynonymGroup[]> {
  const word = rawWord.trim().toLowerCase();
  if (!isEnglishShortTerm(word)) return [];

  return withExtrasCache<SynonymGroup[]>(
    `syn:${word}:${targetLang}`,
    async () => {
      const res = await fetchWithTimeout(
        `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word)}&md=p&max=16`,
      );
      if (!res.ok) return { ok: false, value: [] };
      const data = (await res.json()) as DatamuseWord[];
      if (!Array.isArray(data) || data.length === 0) {
        return { ok: true, value: [] };
      }

      const grouped = new Map<string, string[]>();
      for (const item of data) {
        const w = item?.word?.trim();
        if (!w) continue;
        const posCode = (item.tags ?? []).find((tag) => tag in DATAMUSE_POS_MAP);
        const pos = posCode ? DATAMUSE_POS_MAP[posCode] : 'related';
        const list = grouped.get(pos) ?? [];
        if (!list.includes(w) && list.length < 12) {
          list.push(w);
          grouped.set(pos, list);
        }
      }

      const groups = Array.from(grouped.entries()).map(([pos, words]) => ({
        partOfSpeech: pos,
        localizedPartOfSpeech: pos === 'related' ? undefined : localizePartOfSpeech(pos, targetLang),
        words,
      }));

      return { ok: true, value: groups };
    },
    [],
  );
}
