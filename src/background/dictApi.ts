import { DICT_API_BASE_URL, DICT_API_SUPPORTED_LANGS } from '../shared/constants';
import type {
  DictExpression,
  DictPhonetic,
  DictWordLevel,
  SlangEntry,
  TargetLanguage,
} from '../shared/types';

const WORD_API_TIMEOUT_MS = 2_800;
const SLANG_API_TIMEOUT_MS = 4_500;
const CACHE_STORAGE_KEY = 'joydict_dict_cache_v1';
const CACHE_HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const CACHE_MISS_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PERSISTED_ENTRIES = 300;

export interface DictWordApiSense {
  definition: string;
  example?: string;
  register?: string[];
  synonyms?: string[];
  antonyms?: string[];
}

export interface DictWordApiMeaningGroup {
  partOfSpeech: string;
  senses: DictWordApiSense[];
}

export interface DictWordApiResponse {
  v: 1;
  word: string;
  lang: string;
  query?: string;
  level?: DictWordLevel;
  freqRank?: number;
  phonetics?: DictPhonetic[];
  definitionsEn?: DictWordApiMeaningGroup[];
  definitionsNative?: DictWordApiMeaningGroup[];
  examples?: Array<{ text: string; translation?: string; source?: string }>;
  synonyms?: Array<{ partOfSpeech: string; register?: string; words: string[] }>;
  antonyms?: Array<{ partOfSpeech: string; register?: string; words: string[] }>;
  wordFamily?: {
    root: { word: string; partOfSpeech: string };
    children: Array<{ word: string; partOfSpeech: string }>;
  };
  expressions?: DictExpression[];
  slang?: Array<{
    word: string;
    definition: string;
    example?: string;
    thumbsUp?: number;
    thumbsDown?: number;
    source?: 'wiktionary' | 'urbandictionary';
  }>;
  etymology?: string;
  usageNotes?: string[];
  translations?: Record<string, Record<string, string[]>>;
}

interface PersistedCacheRecord {
  value: unknown;
  expiresAt: number;
  touchedAt: number;
}

type CacheStore = Record<string, PersistedCacheRecord>;

let memoryCache: CacheStore | null = null;
let loadCachePromise: Promise<CacheStore> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
const inflightRequests = new Map<string, Promise<unknown>>();

async function loadCache(): Promise<CacheStore> {
  if (memoryCache) return memoryCache;
  if (loadCachePromise) return loadCachePromise;

  loadCachePromise = (async () => {
    try {
      const res = await chrome.storage.local.get(CACHE_STORAGE_KEY);
      const raw = res?.[CACHE_STORAGE_KEY];
      if (raw && typeof raw === 'object') {
        memoryCache = raw as CacheStore;
        return memoryCache;
      }
    } catch {
      // ignore storage errors
    }
    memoryCache = {};
    return memoryCache;
  })();

  const store = await loadCachePromise;
  loadCachePromise = null;
  return store;
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (!memoryCache) return;
    const now = Date.now();
    const validEntries = Object.entries(memoryCache)
      .filter(([, rec]) => rec && rec.expiresAt > now)
      .sort((a, b) => b[1].touchedAt - a[1].touchedAt)
      .slice(0, MAX_PERSISTED_ENTRIES);

    const trimmed: CacheStore = Object.fromEntries(validEntries);
    memoryCache = trimmed;
    void chrome.storage.local.set({ [CACHE_STORAGE_KEY]: trimmed }).catch(() => {});
  }, 400);
}

export async function getPersistentCache<T>(key: string): Promise<{ hit: true; value: T } | { hit: false }> {
  const store = await loadCache();
  const entry = store[key];
  if (!entry) return { hit: false };
  const now = Date.now();
  if (now > entry.expiresAt) {
    delete store[key];
    schedulePersist();
    return { hit: false };
  }
  entry.touchedAt = now;
  return { hit: true, value: entry.value as T };
}

export async function setPersistentCache<T>(key: string, value: T, ttlMs: number): Promise<void> {
  const store = await loadCache();
  const now = Date.now();
  store[key] = {
    value,
    expiresAt: now + ttlMs,
    touchedAt: now,
  };
  schedulePersist();
}

export function isShortLexicalQuery(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('\n') || trimmed.length > 48) {
    return false;
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length >= 1 && words.length <= 3;
}

/**
 * Infers the most likely JoyDict dictionary source language before Google responds
 * so both requests can fire in parallel.
 */
export function inferSourceLangHint(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/[\u3040-\u30ff]/.test(s)) return 'ja';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(s)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  // Vietnamese-specific diacritics
  if (/[ăâđêôơưĂÂĐÊÔƠƯảãạắằẳẵặấầẩẫậẻẽẹếềểễệỉĩịỏõọốồổỗộớờởỡợủũụứừửữựỷỹỵ]/.test(s)) {
    return 'vi';
  }
  // German-specific characters
  if (/[ßäöüÄÖÜ]/.test(s)) return 'de';
  // Spanish-specific characters
  if (/[ñÑ¿¡]/.test(s)) return 'es';
  // French-specific characters
  if (/[œŒçÇ]/.test(s)) return 'fr';
  // Pure ASCII Latin short terms default to English as the initial optimistic hint
  if (/^[a-z][a-z\s'-]*$/i.test(s)) return 'en';
  return null;
}

export function normalizeBaseLang(lang?: string): string | null {
  if (!lang) return null;
  const base = lang.toLowerCase().trim().split('-')[0];
  if (!base || base === 'auto') return null;
  return DICT_API_SUPPORTED_LANGS.has(base) ? base : null;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<{ status: number; data: T | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) {
      return { status: 404, data: null };
    }
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    const data = (await res.json()) as T;
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches rich lexical data from the JoyDict Dictionary Edge API (`GET /v1/words/:lang/:word?target=`).
 * Returns `null` on 404 or network failure so callers gracefully fall back to Google/Datamuse.
 */
export async function fetchDictWord(
  rawWord: string,
  sourceLang: string,
  targetLang: TargetLanguage,
  timeoutMs = WORD_API_TIMEOUT_MS,
): Promise<DictWordApiResponse | null> {
  if (!DICT_API_BASE_URL || !isShortLexicalQuery(rawWord)) return null;
  const lang = normalizeBaseLang(sourceLang);
  if (!lang) return null;

  const trimmed = rawWord.trim();
  const normKey = trimmed.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const cacheKey = `word:${lang}:${normKey}:${targetLang}`;

  const cached = await getPersistentCache<DictWordApiResponse | null>(cacheKey);
  if (cached.hit) return cached.value;

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) {
    return (await inflight) as DictWordApiResponse | null;
  }

  const promise = (async () => {
    try {
      const url = `${DICT_API_BASE_URL}/v1/words/${encodeURIComponent(lang)}/${encodeURIComponent(trimmed)}?target=${encodeURIComponent(targetLang)}`;
      const { status, data } = await fetchJsonWithTimeout<DictWordApiResponse>(url, timeoutMs);
      if (status === 200 && data && data.word) {
        await setPersistentCache(cacheKey, data, CACHE_HIT_TTL_MS);
        return data;
      }
      if (status === 404) {
        await setPersistentCache(cacheKey, null, CACHE_MISS_TTL_MS);
      }
      return null;
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, promise);
  return promise;
}

/**
 * Fetches Urban Dictionary slang cached on R2 via `GET /v1/slang/:word`.
 * Returns `null` if the JoyDict API is unreachable so callers can fall back to direct UD.
 */
export async function fetchDictSlang(rawWord: string): Promise<SlangEntry[] | null> {
  if (!DICT_API_BASE_URL || !isShortLexicalQuery(rawWord)) return null;

  const trimmed = rawWord.trim();
  const normKey = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const cacheKey = `slang:api:${normKey}`;

  const cached = await getPersistentCache<SlangEntry[]>(cacheKey);
  if (cached.hit) return cached.value;

  const inflight = inflightRequests.get(cacheKey);
  if (inflight) {
    return (await inflight) as SlangEntry[] | null;
  }

  const promise = (async () => {
    try {
      const url = `${DICT_API_BASE_URL}/v1/slang/${encodeURIComponent(trimmed)}`;
      const { status, data } = await fetchJsonWithTimeout<{
        entries?: Array<{
          word?: string;
          definition?: string;
          example?: string;
          thumbsUp?: number;
          thumbsDown?: number;
        }>;
      }>(url, SLANG_API_TIMEOUT_MS);

      if (status !== 200 || !data || !Array.isArray(data.entries)) {
        return null;
      }

      const entries: SlangEntry[] = data.entries
        .filter((e) => typeof e.definition === 'string' && e.definition.trim())
        .map((e) => ({
          word: e.word?.trim() || trimmed,
          definition: e.definition!.trim(),
          example: e.example?.trim() || undefined,
          thumbsUp: e.thumbsUp ?? 0,
          thumbsDown: e.thumbsDown ?? 0,
          source: 'urbandictionary',
        }));

      await setPersistentCache(cacheKey, entries, CACHE_HIT_TTL_MS);
      return entries;
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, promise);
  return promise;
}
