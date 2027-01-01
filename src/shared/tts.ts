let currentAudio: HTMLAudioElement | null = null;
let playbackSeq = 0;

function stopCurrentPlayback(): void {
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.cancel();
  }
}

function playDataOrUrl(src: string, seq: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (seq !== playbackSeq) {
      resolve(true);
      return;
    }

    const audio = new Audio(src);
    currentAudio = audio;

    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      if (currentAudio === audio) currentAudio = null;
    };

    audio.onended = () => {
      cleanup();
      resolve(true);
    };
    audio.onerror = () => {
      cleanup();
      resolve(false);
    };

    audio.play().catch(() => {
      cleanup();
      resolve(false);
    });
  });
}

async function fetchAudioViaBackground(url: string): Promise<string | null> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'JOYDICT_FETCH_AUDIO',
      url,
    })) as { ok?: boolean; dataUrl?: string } | undefined;
    return res?.ok && res.dataUrl ? res.dataUrl : null;
  } catch {
    return null;
  }
}

async function requestGoogleTts(
  text: string,
  lang?: string,
): Promise<{ audioDataUrls: string[]; lang: string } | null> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'JOYDICT_TTS',
      text,
      lang,
    })) as { ok?: boolean; audioDataUrls?: string[]; lang?: string } | undefined;
    if (res?.ok && Array.isArray(res.audioDataUrls) && res.audioDataUrls.length > 0) {
      return { audioDataUrls: res.audioDataUrls, lang: res.lang ?? lang ?? 'en' };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Plays pronunciation audio with 3-tier fallback:
 * 1. Dictionary MP3 (fetched via background service worker to bypass host CSP)
 * 2. Google Translate TTS (fetched & chunked via background service worker)
 * 3. Web Speech API (speechSynthesis)
 */
export async function speakText(
  text: string,
  options?: { audioUrl?: string; lang?: string },
): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) return;

  const seq = ++playbackSeq;
  stopCurrentPlayback();

  // Tier 1: Dictionary audio URL (US/UK MP3 from dictionaryapi.dev)
  if (options?.audioUrl && options.audioUrl.startsWith('https://')) {
    const dataUrl = await fetchAudioViaBackground(options.audioUrl);
    if (seq !== playbackSeq) return;
    if (dataUrl) {
      const ok = await playDataOrUrl(dataUrl, seq);
      if (ok || seq !== playbackSeq) return;
    }
  }

  // Tier 2: Google Translate TTS via background service worker
  if (cleaned.length <= 1200) {
    const tts = await requestGoogleTts(cleaned, options?.lang);
    if (seq !== playbackSeq) return;
    if (tts) {
      let playedAll = true;
      for (const dataUrl of tts.audioDataUrls) {
        if (seq !== playbackSeq) return;
        const ok = await playDataOrUrl(dataUrl, seq);
        if (!ok) {
          playedAll = false;
          break;
        }
      }
      if (playedAll || seq !== playbackSeq) return;
    }
  }

  // Tier 3: Web Speech API fallback
  if (seq !== playbackSeq || typeof speechSynthesis === 'undefined') return;

  const utterance = new SpeechSynthesisUtterance(cleaned);
  const effectiveLang =
    options?.lang && options.lang !== 'auto' ? options.lang : detectSimpleLang(cleaned);
  utterance.lang = mapSpeechLang(effectiveLang);
  utterance.rate = 0.96;
  speechSynthesis.speak(utterance);
}

function detectSimpleLang(text: string): string {
  // Detect Japanese Kana
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  // Detect Korean Hangul
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(text)) return 'ko';
  // Detect Chinese Hanzi
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  // Detect Vietnamese diacritics
  if (/[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i.test(text)) {
    return 'vi';
  }
  return 'en';
}

function mapSpeechLang(code: string): string {
  const base = code.toLowerCase().slice(0, 2);
  const map: Record<string, string> = {
    en: 'en-US',
    vi: 'vi-VN',
    ja: 'ja-JP',
    ko: 'ko-KR',
    zh: 'zh-CN',
    fr: 'fr-FR',
    de: 'de-DE',
    es: 'es-ES',
  };
  return map[base] ?? 'en-US';
}
