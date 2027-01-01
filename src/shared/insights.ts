import type {
  AIActionType,
  AIDeepDiveComparison,
  AIDeepDiveData,
  AIDeepDiveNuance,
  AIDeepDivePattern,
  AIExampleItem,
  AIExamplesData,
  AIExplainData,
  AIGrammarData,
  AIReplyData,
  AIReplyOption,
  AISimplerData,
  AISummariseData,
  AISummaryPoint,
  AITranslateData,
  DetectedPhraseItem,
  DetectedPhrasesData,
  InsightAlternative,
  InsightAlternativeLevel,
  InsightKeyLearningItem,
  InsightsData,
  RewriteData,
  RewriteOption,
  UILanguage,
} from './types';

function stripCodeFences(raw: string): string {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json|JSON)?\s*\n?/, '');
  cleaned = cleaned.replace(/\n?\s*```\s*$/, '');
  return cleaned.trim();
}

function tryParseJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw || !raw.trim()) return null;
  const stripped = stripCodeFences(raw);
  const candidates = [stripped];
  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(stripped.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function decodePartialJsonString(rawInner: string): string {
  // Drop a dangling trailing backslash if stream cut mid-escape sequence
  const safe = rawInner.endsWith('\\') ? rawInner.slice(0, -1) : rawInner;
  try {
    return JSON.parse(`"${safe}"`) as string;
  } catch {
    return safe
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
}

/**
 * Slices the region belonging to a top-level field from its key up to the next
 * sibling top-level key in the same schema. This prevents malformed/unescaped quotes
 * in one field from bleeding into the next field, without ever matching nested keys.
 */
function sliceFieldRegion(src: string, field: string, siblingKeys: readonly string[] = []): string {
  const startRegex = new RegExp(`"${field}"\\s*:`);
  const startMatch = startRegex.exec(src);
  if (!startMatch) return '';
  const afterKeyIdx = startMatch.index + startMatch[0].length;
  const rest = src.slice(afterKeyIdx);

  const others = siblingKeys.filter((k) => k !== field);
  if (others.length === 0) return rest;

  const nextKeyRegex = new RegExp(`,?\\s*(?:\\r?\\n\\s*)?"(?:${others.join('|')})"\\s*:`);
  const nextMatch = nextKeyRegex.exec(rest);
  if (nextMatch && nextMatch.index > 0) {
    return rest.slice(0, nextMatch.index);
  }
  return rest;
}

function isJsonSyntaxArtifact(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (/^[\s:,\[\]{}"'`]+$/.test(trimmed)) return true;
  return false;
}

function cleanLeakedTail(val: string): string {
  return val.replace(/[\s"'”]*\]\s*,?\s*$/, '').trim();
}

/**
 * Extracts a top-level JSON string field from a streaming buffer, including
 * live in-progress text before the closing quote arrives, and tolerates
 * unescaped ASCII double quotes inside a completed bounded field.
 */
function extractPartialStringField(
  src: string,
  field: string,
  allowOpen = true,
  siblingKeys: readonly string[] = [],
): string {
  const region = sliceFieldRegion(src, field, siblingKeys).trimStart();
  if (!region.startsWith('"')) return '';

  const trimmed = region
    .trim()
    .replace(/\}\s*$/, '')
    .trim()
    .replace(/,\s*$/, '')
    .trim();

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return decodePartialJsonString(trimmed.slice(1, -1));
  }

  const closedMatch = region.match(/^"((?:[^"\\]|\\.)*)"/);
  if (closedMatch) {
    return decodePartialJsonString(closedMatch[1]);
  }
  if (!allowOpen) return '';
  const openMatch = region.match(/^"((?:[^"\\]|\\.)*)$/);
  if (openMatch) {
    return decodePartialJsonString(openMatch[1]);
  }
  return '';
}

function extractPartialBooleanField(
  src: string,
  field: string,
  siblingKeys: readonly string[] = [],
): boolean | undefined {
  const region = sliceFieldRegion(src, field, siblingKeys).trimStart();
  const match = region.match(/^(true|false)\b/);
  if (!match) return undefined;
  return match[1] === 'true';
}

/**
 * Extracts completed JSON objects inside a named array field (e.g., "keyLearning": [ {...}, {...} )
 * while the response is still streaming.
 */
function extractCompletedArrayObjects(
  src: string,
  field: string,
  siblingKeys: readonly string[] = [],
): unknown[] {
  const region = sliceFieldRegion(src, field, siblingKeys);
  const bracketIdx = region.indexOf('[');
  if (bracketIdx < 0) return [];

  let i = bracketIdx + 1;
  const results: unknown[] = [];
  let inString = false;
  let escape = false;
  let depth = 0;
  let objStart = -1;

  while (i < region.length) {
    const ch = region[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && objStart >= 0) {
          const slice = region.slice(objStart, i + 1);
          try {
            results.push(JSON.parse(slice));
          } catch {
            // Skip malformed partial object
          }
          objStart = -1;
        }
      }
    } else if (ch === ']' && depth === 0) {
      break;
    }
    i += 1;
  }

  return results;
}

/**
 * Extracts completed strings inside a named string array field (bounded to its own field region
 * so unescaped quotes can never leak subsequent JSON keys/punctuation as bullet items).
 */
function extractPartialStringArray(
  src: string,
  field: string,
  maxItems = 12,
  siblingKeys: readonly string[] = [],
): string[] {
  const region = sliceFieldRegion(src, field, siblingKeys);
  const bracketIdx = region.indexOf('[');
  if (bracketIdx < 0) return [];

  // First try clean JSON.parse on the bounded array slice
  const endBracket = region.lastIndexOf(']');
  if (endBracket > bracketIdx) {
    try {
      const parsed = JSON.parse(region.slice(bracketIdx, endBracket + 1)) as unknown;
      if (Array.isArray(parsed)) {
        return sanitizeStringArray(parsed, maxItems);
      }
    } catch {
      // Fall through to resilient line/token extraction below
    }
  }

  // Resilient line-oriented fallback when a model puts unescaped ASCII quotes inside a string item
  const inner = (
    endBracket > bracketIdx ? region.slice(bracketIdx + 1, endBracket) : region.slice(bracketIdx + 1)
  ).trim();
  if (!inner) return [];

  if (inner.includes('\n')) {
    const lineItems: string[] = [];
    for (const rawLine of inner.split('\n')) {
      const trimmed = rawLine.trim().replace(/,$/, '').trim();
      if (!trimmed || trimmed === ']' || trimmed === '[') continue;
      if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
        const innerStr = cleanLeakedTail(decodePartialJsonString(trimmed.slice(1, -1)));
        if (!isJsonSyntaxArtifact(innerStr)) {
          lineItems.push(innerStr);
        }
      }
      if (lineItems.length >= maxItems) break;
    }
    if (lineItems.length > 0) return lineItems;
  }

  // Single-line / streaming scanner bounded strictly within this field's region
  let i = bracketIdx + 1;
  const results: string[] = [];
  let inString = false;
  let escape = false;
  let strStart = -1;

  while (i < region.length && results.length < maxItems) {
    const ch = region[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        const val = cleanLeakedTail(decodePartialJsonString(region.slice(strStart, i)));
        if (!isJsonSyntaxArtifact(val)) {
          results.push(val);
        }
        inString = false;
        strStart = -1;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      strStart = i + 1;
    } else if (ch === ']') {
      break;
    }
    i += 1;
  }

  return results;
}

function sanitizeStringArray(raw: unknown, maxItems = 12): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeExampleItems(raw: unknown): AIExampleItem[] {
  if (!Array.isArray(raw)) return [];
  const items: AIExampleItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const sentence =
      typeof obj.sentence === 'string'
        ? obj.sentence.trim()
        : typeof obj.text === 'string'
          ? obj.text.trim()
          : '';
    if (!sentence) continue;
    const translation =
      typeof obj.translation === 'string' && obj.translation.trim()
        ? obj.translation.trim()
        : undefined;
    const context =
      typeof obj.context === 'string' && obj.context.trim() ? obj.context.trim() : undefined;
    items.push({ sentence, translation, context });
  }
  return items;
}

/* ============================================================================
 * Fallback badge/label localization (safety net when a model still outputs EN)
 * ========================================================================== */

const VI_BADGE_MAP: Record<string, string> = {
  // Tones / registers
  neutral: 'trung tính',
  technical: 'kỹ thuật',
  formal: 'trang trọng',
  informal: 'thân mật',
  casual: 'thân mật',
  friendly: 'thân thiện',
  academic: 'học thuật',
  professional: 'chuyên nghiệp',
  concise: 'ngắn gọn',
  brief: 'ngắn gọn',
  direct: 'trực diện',
  polite: 'lịch sự',
  conversational: 'hội thoại',
  idiomatic: 'thành ngữ',
  humorous: 'hài hước',
  persuasive: 'thuyết phục',
  explanatory: 'giải thích',
  descriptive: 'miêu tả',
  literary: 'văn chương',
  colloquial: 'khẩu ngữ',
  slang: 'tiếng lóng',
  marketing: 'tiếp thị',
  // Parts of speech / phrase categories
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  conjunction: 'Liên từ',
  preposition: 'Giới từ',
  pronoun: 'Đại từ',
  determiner: 'Từ hạn định',
  article: 'Mạo từ',
  interjection: 'Thán từ',
  phrase: 'Cụm từ',
  idiom: 'Thành ngữ',
  pattern: 'Cấu trúc',
  expression: 'Cách diễn đạt',
  collocation: 'Cụm từ cố định',
  'phrasal verb': 'Cụm động từ',
  'verb phrase': 'Cụm động từ',
  'noun phrase': 'Cụm danh từ',
  'adjective phrase': 'Cụm tính từ',
  'adverb phrase': 'Cụm trạng từ',
  'prepositional phrase': 'Cụm giới từ',
  'idiomatic expression': 'Thành ngữ',
  'idiomatic phrase': 'Cụm thành ngữ',
  'idiomatic adjective phrase': 'Cụm tính từ thành ngữ',
  'compound noun': 'Danh từ ghép',
  'compound adjective': 'Tính từ ghép',
  gerund: 'Danh động từ',
  'noun / gerund': 'Danh từ',
  'collocation / verb phrase': 'Cụm động từ',
};

export function localizeBadgeText(raw: string, lang: UILanguage): string {
  const trimmed = raw.trim();
  if (!trimmed || lang !== 'vi') return trimmed;
  const exact = VI_BADGE_MAP[trimmed.toLowerCase()];
  if (exact) return exact;
  if (trimmed.includes('/')) {
    const parts = trimmed
      .split('/')
      .map((p) => VI_BADGE_MAP[p.trim().toLowerCase()] ?? p.trim());
    const unique = Array.from(new Set(parts.filter(Boolean)));
    return unique.join(' · ');
  }
  return trimmed;
}

/* ============================================================================
 * 1. Translate JSON parser
 * ========================================================================== */

export function parseTranslateComplete(raw: string): AITranslateData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const translation = typeof obj.translation === 'string' ? obj.translation.trim() : '';
  const note = typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : undefined;
  if (!translation) return null;
  return { translation, note };
}

export function parseTranslateProgressive(raw: string): AITranslateData | null {
  const full = parseTranslateComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['translation', 'note'] as const;
  const translation = extractPartialStringField(stripped, 'translation', true, siblings);
  const note = extractPartialStringField(stripped, 'note', false, siblings).trim() || undefined;
  if (!translation && !note) return null;
  return { translation, note };
}

/* ============================================================================
 * 2. Insights JSON parser
 * ========================================================================== */

function normalizeLevel(raw: unknown): InsightAlternativeLevel {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val.includes('simpl') || val === 'easy' || val === 'basic') return 'simpler';
  if (val.includes('advanc') || val === 'formal' || val === 'higher' || val === 'complex') {
    return 'advanced';
  }
  return 'same';
}

function sanitizeKeyLearning(raw: unknown): InsightKeyLearningItem[] {
  if (!Array.isArray(raw)) return [];
  const items: InsightKeyLearningItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const term = typeof obj.term === 'string' ? obj.term.trim() : '';
    const meaning = typeof obj.meaning === 'string' ? obj.meaning.trim() : '';
    if (!term || !meaning) continue;
    const phonetic =
      typeof obj.phonetic === 'string' && obj.phonetic.trim() ? obj.phonetic.trim() : undefined;
    const partOfSpeech =
      typeof obj.partOfSpeech === 'string' && obj.partOfSpeech.trim()
        ? obj.partOfSpeech.trim()
        : typeof obj.pos === 'string' && obj.pos.trim()
          ? obj.pos.trim()
          : undefined;
    items.push({ term, phonetic, partOfSpeech, meaning });
  }
  return items;
}

function sanitizeAlternatives(raw: unknown): InsightAlternative[] {
  if (!Array.isArray(raw)) return [];
  const items: InsightAlternative[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const sentence = typeof obj.sentence === 'string' ? obj.sentence.trim() : '';
    if (!sentence) continue;
    const translation = typeof obj.translation === 'string' ? obj.translation.trim() : '';
    const highlight =
      typeof obj.highlight === 'string' && obj.highlight.trim()
        ? obj.highlight.trim()
        : undefined;
    const mapping =
      typeof obj.mapping === 'string' && obj.mapping.trim() ? obj.mapping.trim() : undefined;
    const note = typeof obj.note === 'string' ? obj.note.trim() : '';
    items.push({
      level: normalizeLevel(obj.level),
      sentence,
      highlight,
      translation,
      mapping,
      note,
    });
  }
  return items;
}

function normalizeInsightsObject(obj: Record<string, unknown>): InsightsData | null {
  const translation = typeof obj.translation === 'string' ? obj.translation.trim() : '';
  const tones = sanitizeStringArray(obj.tones, 4);
  const explanation = typeof obj.explanation === 'string' ? obj.explanation.trim() : '';
  const keyLearning = sanitizeKeyLearning(obj.keyLearning);
  const alternatives = sanitizeAlternatives(obj.alternatives);

  if (!translation && !explanation && keyLearning.length === 0 && alternatives.length === 0) {
    return null;
  }

  return { translation, tones, explanation, keyLearning, alternatives };
}

export function parseInsightsComplete(raw: string): InsightsData | null {
  const obj = tryParseJsonObject(raw);
  return obj ? normalizeInsightsObject(obj) : null;
}

export function parseInsightsProgressive(raw: string): InsightsData | null {
  const full = parseInsightsComplete(raw);
  if (full) return full;

  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['translation', 'tones', 'explanation', 'keyLearning', 'alternatives'] as const;

  const translation = extractPartialStringField(stripped, 'translation', true, siblings).trim();
  const tones = extractPartialStringArray(stripped, 'tones', 4, siblings);
  const explanation = extractPartialStringField(stripped, 'explanation', true, siblings).trim();
  const keyLearning = sanitizeKeyLearning(
    extractCompletedArrayObjects(stripped, 'keyLearning', ['alternatives']),
  );
  const alternatives = sanitizeAlternatives(extractCompletedArrayObjects(stripped, 'alternatives'));

  if (!translation && !explanation && keyLearning.length === 0 && alternatives.length === 0) {
    return null;
  }

  return { translation, tones, explanation, keyLearning, alternatives };
}

export function formatInsightsAsNote(data: InsightsData): string {
  const lines: string[] = [];
  if (data.explanation) lines.push(data.explanation);
  if (data.keyLearning.length > 0) {
    lines.push('');
    lines.push('### Key Learning');
    for (const item of data.keyLearning) {
      const meta = [item.phonetic, item.partOfSpeech].filter(Boolean).join(' · ');
      lines.push(`- **${item.term}**${meta ? ` (${meta})` : ''}: ${item.meaning}`);
    }
  }
  if (data.alternatives.length > 0) {
    lines.push('');
    lines.push('### Alternatives');
    for (const alt of data.alternatives) {
      const tag =
        alt.level === 'simpler'
          ? 'Simpler'
          : alt.level === 'advanced'
            ? 'More Advanced'
            : 'Same Level';
      lines.push(`- **${tag}**: ${alt.sentence}${alt.translation ? ` — ${alt.translation}` : ''}`);
    }
  }
  return lines.join('\n').trim();
}

/* ============================================================================
 * 3. Explain JSON parser
 * ========================================================================== */

export function parseExplainComplete(raw: string): AIExplainData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const meaning = typeof obj.meaning === 'string' ? obj.meaning.trim() : '';
  const partOfSpeech =
    typeof obj.partOfSpeech === 'string' && obj.partOfSpeech.trim()
      ? obj.partOfSpeech.trim()
      : undefined;
  const grammarNotes = sanitizeStringArray(obj.grammarNotes, 6);
  const examples = sanitizeExampleItems(obj.examples);
  if (!meaning && grammarNotes.length === 0 && examples.length === 0) return null;
  return { meaning, partOfSpeech, grammarNotes, examples };
}

export function parseExplainProgressive(raw: string): AIExplainData | null {
  const full = parseExplainComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['meaning', 'partOfSpeech', 'grammarNotes', 'examples'] as const;
  const meaning = extractPartialStringField(stripped, 'meaning', true, siblings).trim();
  const partOfSpeech =
    extractPartialStringField(stripped, 'partOfSpeech', false, siblings).trim() || undefined;
  const grammarNotes = extractPartialStringArray(stripped, 'grammarNotes', 6, siblings);
  const examples = sanitizeExampleItems(extractCompletedArrayObjects(stripped, 'examples'));
  if (!meaning && grammarNotes.length === 0 && examples.length === 0) return null;
  return { meaning, partOfSpeech, grammarNotes, examples };
}

export function formatExplainAsNote(data: AIExplainData): string {
  const lines: string[] = [];
  if (data.meaning) {
    lines.push(data.partOfSpeech ? `(${data.partOfSpeech}) ${data.meaning}` : data.meaning);
  }
  if (data.grammarNotes.length > 0) {
    lines.push('');
    for (const n of data.grammarNotes) lines.push(`- ${n}`);
  }
  if (data.examples.length > 0) {
    lines.push('');
    for (const ex of data.examples) {
      lines.push(`- *${ex.sentence}*${ex.translation ? ` — ${ex.translation}` : ''}`);
    }
  }
  return lines.join('\n').trim();
}

/* ============================================================================
 * 4. Simpler JSON parser
 * ========================================================================== */

export function parseSimplerComplete(raw: string): AISimplerData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const points = sanitizeStringArray(obj.points, 6);
  let example: AIExampleItem | undefined;
  if (obj.example && typeof obj.example === 'object') {
    const [parsedEx] = sanitizeExampleItems([obj.example]);
    example = parsedEx;
  }
  if (!summary && points.length === 0 && !example) return null;
  return { summary, points, example };
}

export function parseSimplerProgressive(raw: string): AISimplerData | null {
  const full = parseSimplerComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['summary', 'points', 'example'] as const;
  const summary = extractPartialStringField(stripped, 'summary', true, siblings).trim();
  const points = extractPartialStringArray(stripped, 'points', 6, siblings);
  if (!summary && points.length === 0) return null;
  return { summary, points };
}

export function formatSimplerAsNote(data: AISimplerData): string {
  const lines: string[] = [];
  if (data.summary) lines.push(data.summary);
  for (const p of data.points) lines.push(`- ${p}`);
  if (data.example) {
    lines.push(
      `- *${data.example.sentence}*${data.example.translation ? ` — ${data.example.translation}` : ''}`,
    );
  }
  return lines.join('\n').trim();
}

/* ============================================================================
 * 5. Examples JSON parser
 * ========================================================================== */

export function parseExamplesComplete(raw: string): AIExamplesData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const examples = sanitizeExampleItems(obj.examples);
  if (examples.length === 0) return null;
  return { examples };
}

export function parseExamplesProgressive(raw: string): AIExamplesData | null {
  const full = parseExamplesComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const examples = sanitizeExampleItems(extractCompletedArrayObjects(stripped, 'examples'));
  if (examples.length === 0) return null;
  return { examples };
}

export function formatExamplesAsNote(data: AIExamplesData): string {
  return data.examples
    .map((ex) => `- *${ex.sentence}*${ex.translation ? ` — ${ex.translation}` : ''}`)
    .join('\n')
    .trim();
}

/* ============================================================================
 * 6. Rewrite JSON parser
 * ========================================================================== */

function sanitizeRewriteOptions(raw: unknown): RewriteOption[] {
  if (!Array.isArray(raw)) return [];
  const items: RewriteOption[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const text =
      typeof obj.text === 'string'
        ? obj.text.trim()
        : typeof obj.sentence === 'string'
          ? obj.sentence.trim()
          : '';
    if (!text) continue;
    const style = typeof obj.style === 'string' ? obj.style.trim() : '';
    const note = typeof obj.note === 'string' ? obj.note.trim() : '';
    items.push({ style, text, note });
  }
  return items;
}

export function parseRewriteComplete(raw: string): RewriteData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const options = sanitizeRewriteOptions(obj.options);
  if (options.length === 0) return null;
  return { options };
}

export function parseRewriteProgressive(raw: string): RewriteData | null {
  const full = parseRewriteComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const options = sanitizeRewriteOptions(extractCompletedArrayObjects(stripped, 'options'));
  if (options.length === 0) return null;
  return { options };
}

export function formatRewriteAsNote(data: RewriteData): string {
  return data.options
    .map((opt) => `- **${opt.style || 'Option'}**: ${opt.text}${opt.note ? ` — ${opt.note}` : ''}`)
    .join('\n')
    .trim();
}

/* ============================================================================
 * 7. Reply JSON parser
 * ========================================================================== */

function sanitizeReplies(raw: unknown): AIReplyOption[] {
  if (!Array.isArray(raw)) return [];
  const items: AIReplyOption[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const text =
      typeof obj.text === 'string'
        ? obj.text.trim()
        : typeof obj.reply === 'string'
          ? obj.reply.trim()
          : '';
    if (!text) continue;
    const tone =
      typeof obj.tone === 'string'
        ? obj.tone.trim()
        : typeof obj.style === 'string'
          ? obj.style.trim()
          : '';
    const intent =
      typeof obj.intent === 'string'
        ? obj.intent.trim()
        : typeof obj.note === 'string'
          ? obj.note.trim()
          : '';
    items.push({ tone, text, intent });
  }
  return items;
}

export function parseReplyComplete(raw: string): AIReplyData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const replies = sanitizeReplies(obj.replies);
  if (replies.length === 0) return null;
  return { replies };
}

export function parseReplyProgressive(raw: string): AIReplyData | null {
  const full = parseReplyComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const replies = sanitizeReplies(extractCompletedArrayObjects(stripped, 'replies'));
  if (replies.length === 0) return null;
  return { replies };
}

export function formatReplyAsNote(data: AIReplyData): string {
  return data.replies
    .map((r) => `- **${r.tone || 'Reply'}**: ${r.text}${r.intent ? ` — ${r.intent}` : ''}`)
    .join('\n')
    .trim();
}

/* ============================================================================
 * 8. Grammar JSON parser
 * ========================================================================== */

export function parseGrammarComplete(raw: string): AIGrammarData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const structure = typeof obj.structure === 'string' ? obj.structure.trim() : '';
  const isNatural = typeof obj.isNatural === 'boolean' ? obj.isNatural : undefined;
  const corrected =
    typeof obj.corrected === 'string' && obj.corrected.trim() ? obj.corrected.trim() : undefined;
  const notes = sanitizeStringArray(obj.notes, 8);
  const takeaways = sanitizeStringArray(obj.takeaways, 6);
  if (!structure && !corrected && notes.length === 0 && takeaways.length === 0) return null;
  return { structure, isNatural, corrected, notes, takeaways };
}

export function parseGrammarProgressive(raw: string): AIGrammarData | null {
  const full = parseGrammarComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['structure', 'isNatural', 'corrected', 'notes', 'takeaways'] as const;
  const structure = extractPartialStringField(stripped, 'structure', true, siblings).trim();
  const isNatural = extractPartialBooleanField(stripped, 'isNatural', siblings);
  const corrected =
    extractPartialStringField(stripped, 'corrected', false, siblings).trim() || undefined;
  const notes = extractPartialStringArray(stripped, 'notes', 8, siblings);
  const takeaways = extractPartialStringArray(stripped, 'takeaways', 6, siblings);
  if (!structure && !corrected && notes.length === 0 && takeaways.length === 0) return null;
  return { structure, isNatural, corrected, notes, takeaways };
}

export function formatGrammarAsNote(data: AIGrammarData): string {
  const lines: string[] = [];
  if (data.structure) lines.push(data.structure);
  if (data.corrected) lines.push(`- **Corrected**: ${data.corrected}`);
  for (const n of data.notes) lines.push(`- ${n}`);
  for (const tk of data.takeaways) lines.push(`- ${tk}`);
  return lines.join('\n').trim();
}

/* ============================================================================
 * 9. Summarise JSON parser
 * ========================================================================== */

function sanitizeSummaryPoints(raw: unknown): AISummaryPoint[] {
  if (!Array.isArray(raw)) return [];
  const items: AISummaryPoint[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ detail: entry.trim() });
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const detail =
      typeof obj.detail === 'string'
        ? obj.detail.trim()
        : typeof obj.text === 'string'
          ? obj.text.trim()
          : '';
    const title =
      typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : undefined;
    if (!detail && !title) continue;
    items.push({ title, detail: detail || title || '' });
  }
  return items;
}

export function parseSummariseComplete(raw: string): AISummariseData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const keyPoints = sanitizeSummaryPoints(obj.keyPoints);
  if (!summary && keyPoints.length === 0) return null;
  return { summary, keyPoints };
}

export function parseSummariseProgressive(raw: string): AISummariseData | null {
  const full = parseSummariseComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['summary', 'keyPoints'] as const;
  const summary = extractPartialStringField(stripped, 'summary', true, siblings).trim();
  const keyPoints = sanitizeSummaryPoints(extractCompletedArrayObjects(stripped, 'keyPoints'));
  if (!summary && keyPoints.length === 0) return null;
  return { summary, keyPoints };
}

export function formatSummariseAsNote(data: AISummariseData): string {
  const lines: string[] = [];
  if (data.summary) lines.push(data.summary);
  if (data.keyPoints.length > 0) {
    lines.push('');
    for (const kp of data.keyPoints) {
      lines.push(kp.title ? `- **${kp.title}**: ${kp.detail}` : `- ${kp.detail}`);
    }
  }
  return lines.join('\n').trim();
}

/* ============================================================================
 * 10. Detect Phrase JSON parser
 * ========================================================================== */

function sanitizeDetectedPhrases(raw: unknown): DetectedPhraseItem[] {
  if (!Array.isArray(raw)) return [];
  const items: DetectedPhraseItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const phrase =
      typeof obj.phrase === 'string'
        ? obj.phrase.trim()
        : typeof obj.term === 'string'
          ? obj.term.trim()
          : '';
    const meaning = typeof obj.meaning === 'string' ? obj.meaning.trim() : '';
    if (!phrase || !meaning) continue;
    const phonetic =
      typeof obj.phonetic === 'string' && obj.phonetic.trim() ? obj.phonetic.trim() : undefined;
    const category =
      typeof obj.category === 'string' && obj.category.trim()
        ? obj.category.trim()
        : typeof obj.type === 'string' && obj.type.trim()
          ? obj.type.trim()
          : undefined;
    const example =
      typeof obj.example === 'string' && obj.example.trim() ? obj.example.trim() : undefined;
    const exampleTranslation =
      typeof obj.exampleTranslation === 'string' && obj.exampleTranslation.trim()
        ? obj.exampleTranslation.trim()
        : undefined;
    items.push({ phrase, phonetic, category, meaning, example, exampleTranslation });
  }
  return items;
}

export function parseDetectedPhrasesComplete(raw: string): DetectedPhrasesData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const phrases = sanitizeDetectedPhrases(obj.phrases);
  if (phrases.length === 0) return null;
  return { phrases };
}

export function parseDetectedPhrasesProgressive(raw: string): DetectedPhrasesData | null {
  const full = parseDetectedPhrasesComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const phrases = sanitizeDetectedPhrases(extractCompletedArrayObjects(stripped, 'phrases'));
  if (phrases.length === 0) return null;
  return { phrases };
}

export function formatDetectedPhrasesAsNote(data: DetectedPhrasesData): string {
  const lines: string[] = [];
  for (const item of data.phrases) {
    const meta = [item.phonetic, item.category].filter(Boolean).join(' · ');
    lines.push(`- **${item.phrase}**${meta ? ` (${meta})` : ''}: ${item.meaning}`);
    if (item.example) {
      lines.push(
        `  - *${item.example}*${item.exampleTranslation ? ` — ${item.exampleTranslation}` : ''}`,
      );
    }
  }
  return lines.join('\n').trim();
}

/* ============================================================================
 * 11. Deep Dive JSON parser
 * ========================================================================== */

function sanitizeNuances(raw: unknown): AIDeepDiveNuance[] {
  if (!Array.isArray(raw)) return [];
  const items: AIDeepDiveNuance[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const item = typeof obj.item === 'string' ? obj.item.trim() : '';
    const detail = typeof obj.detail === 'string' ? obj.detail.trim() : '';
    if (!item && !detail) continue;
    items.push({ item, detail });
  }
  return items;
}

function sanitizePatterns(raw: unknown): AIDeepDivePattern[] {
  if (!Array.isArray(raw)) return [];
  const items: AIDeepDivePattern[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ pattern: entry.trim(), note: '' });
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const pattern = typeof obj.pattern === 'string' ? obj.pattern.trim() : '';
    const note = typeof obj.note === 'string' ? obj.note.trim() : '';
    if (!pattern) continue;
    items.push({ pattern, note });
  }
  return items;
}

function sanitizeComparisons(raw: unknown): AIDeepDiveComparison[] {
  if (!Array.isArray(raw)) return [];
  const items: AIDeepDiveComparison[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const pair = typeof obj.pair === 'string' ? obj.pair.trim() : '';
    const difference = typeof obj.difference === 'string' ? obj.difference.trim() : '';
    if (!pair || !difference) continue;
    items.push({ pair, difference });
  }
  return items;
}

export function parseDeepDiveComplete(raw: string): AIDeepDiveData | null {
  const obj = tryParseJsonObject(raw);
  if (!obj) return null;
  const nuances = sanitizeNuances(obj.nuances);
  const patterns = sanitizePatterns(obj.patterns);
  const comparisons = sanitizeComparisons(obj.comparisons);
  const pitfalls = sanitizeStringArray(obj.pitfalls, 8);
  if (
    nuances.length === 0 &&
    patterns.length === 0 &&
    comparisons.length === 0 &&
    pitfalls.length === 0
  ) {
    return null;
  }
  return { nuances, patterns, comparisons, pitfalls };
}

export function parseDeepDiveProgressive(raw: string): AIDeepDiveData | null {
  const full = parseDeepDiveComplete(raw);
  if (full) return full;
  if (!raw || !raw.includes('{')) return null;
  const stripped = stripCodeFences(raw);
  const siblings = ['nuances', 'patterns', 'comparisons', 'pitfalls'] as const;
  const nuances = sanitizeNuances(extractCompletedArrayObjects(stripped, 'nuances', siblings));
  const patterns = sanitizePatterns(extractCompletedArrayObjects(stripped, 'patterns', siblings));
  const comparisons = sanitizeComparisons(
    extractCompletedArrayObjects(stripped, 'comparisons', siblings),
  );
  const pitfalls = extractPartialStringArray(stripped, 'pitfalls', 8, siblings);
  if (
    nuances.length === 0 &&
    patterns.length === 0 &&
    comparisons.length === 0 &&
    pitfalls.length === 0
  ) {
    return null;
  }
  return { nuances, patterns, comparisons, pitfalls };
}

export function formatDeepDiveAsNote(data: AIDeepDiveData): string {
  const lines: string[] = [];
  for (const n of data.nuances) {
    lines.push(n.item ? `- **${n.item}**: ${n.detail}` : `- ${n.detail}`);
  }
  if (data.patterns.length > 0) {
    lines.push('');
    for (const p of data.patterns) {
      lines.push(`- \`${p.pattern}\`${p.note ? ` — ${p.note}` : ''}`);
    }
  }
  if (data.comparisons.length > 0) {
    lines.push('');
    for (const c of data.comparisons) {
      lines.push(`- **${c.pair}**: ${c.difference}`);
    }
  }
  if (data.pitfalls.length > 0) {
    lines.push('');
    for (const pf of data.pitfalls) lines.push(`- ${pf}`);
  }
  return lines.join('\n').trim();
}

/**
 * Formats any AI response cleanly for saving into VocabItem.aiNote,
 * converting structured JSON actions into readable Markdown.
 */
export function formatAIContentAsNote(action: AIActionType, content: string): string {
  if (!content.trim()) return '';
  switch (action) {
    case 'translate': {
      const parsed = parseTranslateComplete(content);
      return parsed ? parsed.translation : content.trim();
    }
    case 'insights': {
      const parsed = parseInsightsComplete(content);
      return parsed ? formatInsightsAsNote(parsed) : content.trim();
    }
    case 'explain': {
      const parsed = parseExplainComplete(content);
      return parsed ? formatExplainAsNote(parsed) : content.trim();
    }
    case 'simpler': {
      const parsed = parseSimplerComplete(content);
      return parsed ? formatSimplerAsNote(parsed) : content.trim();
    }
    case 'examples': {
      const parsed = parseExamplesComplete(content);
      return parsed ? formatExamplesAsNote(parsed) : content.trim();
    }
    case 'rewrite': {
      const parsed = parseRewriteComplete(content);
      return parsed ? formatRewriteAsNote(parsed) : content.trim();
    }
    case 'reply': {
      const parsed = parseReplyComplete(content);
      return parsed ? formatReplyAsNote(parsed) : content.trim();
    }
    case 'grammar': {
      const parsed = parseGrammarComplete(content);
      return parsed ? formatGrammarAsNote(parsed) : content.trim();
    }
    case 'summarise': {
      const parsed = parseSummariseComplete(content);
      return parsed ? formatSummariseAsNote(parsed) : content.trim();
    }
    case 'detect_phrase': {
      const parsed = parseDetectedPhrasesComplete(content);
      return parsed ? formatDetectedPhrasesAsNote(parsed) : content.trim();
    }
    case 'deep_dive': {
      const parsed = parseDeepDiveComplete(content);
      return parsed ? formatDeepDiveAsNote(parsed) : content.trim();
    }
    default:
      return content.trim();
  }
}
