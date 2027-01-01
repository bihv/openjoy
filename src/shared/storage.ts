import { DEFAULT_SETTINGS } from './constants';
import { createInitialSRS } from './srs';
import type { SRSState, UserSettings, VocabItem } from './types';

const SETTINGS_KEY = 'joydict_settings';
const VOCAB_KEY = 'joydict_vocab';
const LEGACY_SETTINGS_KEY = 'openjoy_settings';
const LEGACY_VOCAB_KEY = 'openjoy_vocab';

/**
 * Validates that a URL uses an allowed http(s) protocol before persisting or rendering.
 */
export function sanitizeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function sanitizeSRS(raw: unknown, now: number): SRSState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createInitialSRS(now);
  }
  const obj = raw as Record<string, unknown>;
  const interval = typeof obj.interval === 'number' && Number.isFinite(obj.interval) && obj.interval >= 0
    ? obj.interval
    : 0;
  const repetitions = typeof obj.repetitions === 'number' && Number.isFinite(obj.repetitions) && obj.repetitions >= 0
    ? Math.floor(obj.repetitions)
    : 0;
  const easeFactor = typeof obj.easeFactor === 'number' && Number.isFinite(obj.easeFactor)
    ? Math.max(1.3, Number(obj.easeFactor.toFixed(2)))
    : 2.5;
  const dueAt = typeof obj.dueAt === 'number' && Number.isFinite(obj.dueAt) && obj.dueAt > 0
    ? obj.dueAt
    : now;
  const lastReviewedAt =
    typeof obj.lastReviewedAt === 'number' && Number.isFinite(obj.lastReviewedAt) && obj.lastReviewedAt > 0
      ? obj.lastReviewedAt
      : undefined;

  return { interval, repetitions, easeFactor, dueAt, lastReviewedAt };
}

function mergeSettings(raw?: Partial<UserSettings>): UserSettings {
  if (!raw) return structuredClone(DEFAULT_SETTINGS);
  const rawSub: Partial<UserSettings['subtitle']> = raw.subtitle ?? {};
  const mergedSub = {
    ...DEFAULT_SETTINGS.subtitle,
    ...rawSub,
  };
  // Migrate legacy storage where `subtitle.enabled` was false while line toggles were still true
  if (rawSub.enabled === false) {
    mergedSub.showPrimary = false;
    mergedSub.showSecondary = false;
  }
  mergedSub.enabled = mergedSub.showPrimary || mergedSub.showSecondary;

  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    ai: {
      ...DEFAULT_SETTINGS.ai,
      ...(raw.ai ?? {}),
    },
    subtitle: mergedSub,
    videoSites: {
      ...DEFAULT_SETTINGS.videoSites,
      ...(raw.videoSites ?? {}),
    },
  };
}

export async function getSettings(): Promise<UserSettings> {
  const result = await chrome.storage.local.get([SETTINGS_KEY, LEGACY_SETTINGS_KEY]);
  const raw = (result[SETTINGS_KEY] ?? result[LEGACY_SETTINGS_KEY]) as Partial<UserSettings> | undefined;
  const merged = mergeSettings(raw);
  if (!result[SETTINGS_KEY] && result[LEGACY_SETTINGS_KEY]) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: merged });
  }
  return merged;
}

export async function saveSettings(
  patch: Partial<Omit<UserSettings, 'ai' | 'subtitle' | 'videoSites'>> & {
    ai?: Partial<UserSettings['ai']>;
    subtitle?: Partial<UserSettings['subtitle']>;
    videoSites?: Partial<UserSettings['videoSites']>;
  },
): Promise<UserSettings> {
  const current = await getSettings();
  const nextSubtitle = {
    ...current.subtitle,
    ...(patch.subtitle ?? {}),
  };
  if (patch.subtitle?.enabled === false && patch.subtitle.showPrimary === undefined && patch.subtitle.showSecondary === undefined) {
    nextSubtitle.showPrimary = false;
    nextSubtitle.showSecondary = false;
  }
  nextSubtitle.enabled = nextSubtitle.showPrimary || nextSubtitle.showSecondary;

  const next: UserSettings = {
    ...current,
    ...patch,
    ai: {
      ...current.ai,
      ...(patch.ai ?? {}),
    },
    subtitle: nextSubtitle,
    videoSites: {
      ...current.videoSites,
      ...(patch.videoSites ?? {}),
    },
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export function subscribeSettings(listener: (settings: UserSettings) => void): () => void {
  const handler = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName === 'local' && changes[SETTINGS_KEY]) {
      listener(mergeSettings(changes[SETTINGS_KEY].newValue as Partial<UserSettings>));
    }
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}

export async function getVocab(): Promise<VocabItem[]> {
  const result = await chrome.storage.local.get([VOCAB_KEY, LEGACY_VOCAB_KEY]);
  const items = result[VOCAB_KEY] ?? result[LEGACY_VOCAB_KEY];
  if (!result[VOCAB_KEY] && Array.isArray(result[LEGACY_VOCAB_KEY])) {
    await chrome.storage.local.set({ [VOCAB_KEY]: result[LEGACY_VOCAB_KEY] });
  }
  return Array.isArray(items) ? (items as VocabItem[]) : [];
}

export async function setVocab(items: VocabItem[]): Promise<void> {
  await chrome.storage.local.set({ [VOCAB_KEY]: items });
}

export async function upsertVocabItem(
  input: Omit<VocabItem, 'id' | 'createdAt' | 'updatedAt' | 'srs'> & { id?: string },
): Promise<VocabItem> {
  const list = await getVocab();
  const now = Date.now();
  const normalized = input.text.trim().toLowerCase();

  const existingIndex = list.findIndex(
    (item) =>
      (input.id && item.id === input.id) || item.text.trim().toLowerCase() === normalized,
  );

  if (existingIndex >= 0) {
    const existing = list[existingIndex];
    const updated: VocabItem = {
      ...existing,
      ...input,
      id: existing.id,
      text: input.text.trim(),
      createdAt: existing.createdAt,
      updatedAt: now,
      srs: existing.srs,
    };
    const nextList = [updated, ...list.filter((_, idx) => idx !== existingIndex)];
    await setVocab(nextList);
    return updated;
  }

  const created: VocabItem = {
    ...input,
    id: crypto.randomUUID(),
    text: input.text.trim(),
    createdAt: now,
    updatedAt: now,
    srs: createInitialSRS(now),
  };
  await setVocab([created, ...list]);
  return created;
}

export async function updateVocabItem(
  id: string,
  patch: Partial<VocabItem>,
): Promise<VocabItem | null> {
  const list = await getVocab();
  const index = list.findIndex((i) => i.id === id);
  if (index < 0) return null;
  const updated: VocabItem = {
    ...list[index],
    ...patch,
    id,
    updatedAt: Date.now(),
  };
  const next = [...list];
  next[index] = updated;
  await setVocab(next);
  return updated;
}

export async function deleteVocabItem(id: string): Promise<void> {
  const list = await getVocab();
  await setVocab(list.filter((item) => item.id !== id));
}

export async function importVocabItems(rawItems: unknown): Promise<number> {
  if (!Array.isArray(rawItems)) {
    throw new Error('Expected an array of vocabulary items');
  }
  const existing = await getVocab();
  const existingMap = new Map(existing.map((i) => [i.text.trim().toLowerCase(), i]));
  const usedIds = new Set(existing.map((i) => i.id));
  const now = Date.now();
  let importedCount = 0;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const obj = raw as Record<string, unknown>;
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    const translation = typeof obj.translation === 'string' ? obj.translation.trim() : '';
    if (!text) continue;

    const key = text.toLowerCase();
    if (!existingMap.has(key)) {
      const candidateId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
      const id = candidateId && !usedIds.has(candidateId) ? candidateId : crypto.randomUUID();
      usedIds.add(id);

      const definitions = Array.isArray(obj.definitions)
        ? obj.definitions.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
        : undefined;

      existingMap.set(key, {
        id,
        text,
        detectedLang: typeof obj.detectedLang === 'string' ? obj.detectedLang : undefined,
        translation,
        phonetic: typeof obj.phonetic === 'string' ? obj.phonetic : undefined,
        audioUrl: sanitizeHttpUrl(obj.audioUrl),
        partOfSpeech: typeof obj.partOfSpeech === 'string' ? obj.partOfSpeech : undefined,
        definitions: definitions && definitions.length > 0 ? definitions : undefined,
        context: typeof obj.context === 'string' ? obj.context : undefined,
        sourceUrl: sanitizeHttpUrl(obj.sourceUrl),
        sourceTitle: typeof obj.sourceTitle === 'string' ? obj.sourceTitle : undefined,
        aiNote: typeof obj.aiNote === 'string' ? obj.aiNote : undefined,
        createdAt:
          typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : now,
        updatedAt: now,
        srs: sanitizeSRS(obj.srs, now),
      });
      importedCount += 1;
    }
  }

  const merged = Array.from(existingMap.values()).sort((a, b) => b.createdAt - a.createdAt);
  await setVocab(merged);
  return importedCount;
}

export function subscribeVocab(listener: (items: VocabItem[]) => void): () => void {
  const handler = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName === 'local' && changes[VOCAB_KEY]) {
      const next = changes[VOCAB_KEY].newValue;
      listener(Array.isArray(next) ? (next as VocabItem[]) : []);
    }
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}

function escapeCSV(val?: string): string {
  let str = (val ?? '').replace(/\r?\n/g, ' ');
  // Guard against spreadsheet formula injection (=, +, -, @, tab)
  if (/^[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function exportVocabCSV(items: VocabItem[]): string {
  const header = ['Word', 'Phonetic', 'Part of Speech', 'Translation', 'Context', 'AI Note', 'Source URL'];
  const rows = items.map((item) =>
    [
      escapeCSV(item.text),
      escapeCSV(item.phonetic),
      escapeCSV(item.partOfSpeech),
      escapeCSV(item.translation),
      escapeCSV(item.context),
      escapeCSV(item.aiNote),
      escapeCSV(item.sourceUrl),
    ].join(','),
  );
  // UTF-8 BOM so Excel/Anki renders Vietnamese cleanly
  return '\uFEFF' + [header.join(','), ...rows].join('\n');
}

export function exportVocabJSON(items: VocabItem[]): string {
  return JSON.stringify(items, null, 2);
}

export function isAIConfigured(settings: UserSettings): boolean {
  const { baseUrl, apiKey, model, preset } = settings.ai;
  if (!baseUrl.trim() || !model.trim()) return false;
  if (preset === 'ollama') return true;
  return apiKey.trim().length > 0;
}
