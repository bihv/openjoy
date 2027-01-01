const TTS_FETCH_TIMEOUT_MS = 8_000;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB guard
const MAX_TTS_CHUNK_CHARS = 180;
const MAX_TTS_CHUNKS = 8;
const TTS_CONCURRENCY = 3;

const ALLOWED_AUDIO_HOSTS = new Set([
  'api.dictionaryapi.dev',
  'translate.googleapis.com',
  'upload.wikimedia.org',
]);

async function fetchWithTimeout(url: string, timeoutMs = TTS_FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

/**
 * Fetches an allowlisted HTTPS audio file from the background service worker
 * and returns a base64 data URI to avoid host page CSP/CORS blocks.
 */
export async function fetchAudioAsDataUrl(rawUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_AUDIO_HOSTS.has(parsed.hostname)) {
      return null;
    }

    const res = await fetchWithTimeout(parsed.toString());
    if (!res.ok) return null;

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_AUDIO_BYTES) {
      return null;
    }

    const rawMime = res.headers.get('content-type')?.split(';')[0]?.trim() || 'audio/mpeg';
    const mime = rawMime.startsWith('audio/') ? rawMime : 'audio/mpeg';
    return `data:${mime};base64,${arrayBufferToBase64(buffer)}`;
  } catch {
    return null;
  }
}

function detectScriptLang(text: string): string | null {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(text)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh-CN';
  if (
    /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i.test(text)
  ) {
    return 'vi';
  }
  if (/[\u0400-\u04ff]/.test(text)) return 'ru';
  if (/[\u0e00-\u0e7f]/.test(text)) return 'th';
  return null;
}

export async function detectLanguageLocal(text: string): Promise<string> {
  const scriptLang = detectScriptLang(text);
  if (scriptLang) return scriptLang;

  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.detectLanguage) {
      const res = await chrome.i18n.detectLanguage(text);
      const top = res?.languages?.[0];
      if (top?.language && top.language !== 'und') {
        return top.language;
      }
    }
  } catch {
    // Ignore and fall back below
  }

  return 'en';
}

function normalizeTtsLang(code: string): string {
  const lower = code.trim().toLowerCase();
  if (!lower || lower === 'auto' || lower === 'und') return 'en';
  if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-hans') return 'zh-CN';
  if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-hant') return 'zh-TW';
  if (lower === 'pt-br') return 'pt-BR';
  return lower.split('-')[0] || 'en';
}

function splitTtsChunks(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= MAX_TTS_CHUNK_CHARS) return [cleaned];

  const sentenceUnits = cleaned.split(/(?<=[.!?。！？;；\n])\s+/).filter(Boolean);
  const pieces: string[] = [];

  const pushPiece = (piece: string) => {
    const trimmed = piece.trim();
    if (!trimmed) return;
    if (trimmed.length <= MAX_TTS_CHUNK_CHARS) {
      pieces.push(trimmed);
      return;
    }
    // Split oversized sentence on commas/spaces
    const words = trimmed.split(/\s+/);
    let buf = '';
    for (const w of words) {
      if (buf && buf.length + 1 + w.length > MAX_TTS_CHUNK_CHARS) {
        pieces.push(buf);
        buf = w;
      } else {
        buf = buf ? `${buf} ${w}` : w;
      }
      while (buf.length > MAX_TTS_CHUNK_CHARS) {
        pieces.push(buf.slice(0, MAX_TTS_CHUNK_CHARS));
        buf = buf.slice(MAX_TTS_CHUNK_CHARS);
      }
    }
    if (buf) pieces.push(buf);
  };

  for (const unit of sentenceUnits) {
    pushPiece(unit);
  }

  // Pack consecutive small pieces up to MAX_TTS_CHUNK_CHARS
  const packed: string[] = [];
  let current = '';
  for (const p of pieces) {
    if (!current) {
      current = p;
    } else if (current.length + 1 + p.length <= MAX_TTS_CHUNK_CHARS) {
      current = `${current} ${p}`;
    } else {
      packed.push(current);
      current = p;
    }
  }
  if (current) packed.push(current);

  return packed;
}

export async function synthesizeGoogleTts(
  text: string,
  lang?: string,
): Promise<{ audioDataUrls: string[]; lang: string } | null> {
  const cleaned = text.trim();
  if (!cleaned) return null;

  const chunks = splitTtsChunks(cleaned);
  if (chunks.length === 0 || chunks.length > MAX_TTS_CHUNKS) {
    return null;
  }

  const resolvedLang = normalizeTtsLang(
    lang && lang !== 'auto' ? lang : await detectLanguageLocal(cleaned),
  );

  const audioDataUrls: string[] = [];
  for (let i = 0; i < chunks.length; i += TTS_CONCURRENCY) {
    const batch = chunks.slice(i, i + TTS_CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map((chunk) => {
        const url =
          `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8` +
          `&tl=${encodeURIComponent(resolvedLang)}&q=${encodeURIComponent(chunk)}`;
        return fetchAudioAsDataUrl(url);
      }),
    );
    if (batchResults.some((item) => !item)) {
      return null;
    }
    audioDataUrls.push(...(batchResults as string[]));
  }

  return { audioDataUrls, lang: resolvedLang };
}
