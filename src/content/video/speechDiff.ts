import { normalizeCompareWord } from './quizEngine';
import { tokenizeSubtitleLine } from './subtitleParser';

export interface DiffWordResult {
  text: string;
  matched: boolean;
}

export interface SpeechComparisonResult {
  words: DiffWordResult[];
  matchedCount: number;
  totalCount: number;
  accuracy: number; // 0..100
}

/**
 * Compares a target subtitle sentence against user speech or dictation text using
 * Longest Common Subsequence (LCS) at the normalized word level.
 */
export function compareSpeechToTarget(targetText: string, spokenText: string): SpeechComparisonResult {
  const targetTokens = tokenizeSubtitleLine(targetText).filter((tok) => tok.isWord);
  const spokenTokens = tokenizeSubtitleLine(spokenText)
    .filter((tok) => tok.isWord)
    .map((tok) => normalizeCompareWord(tok.text))
    .filter(Boolean);

  const targetNorms = targetTokens.map((tok) => normalizeCompareWord(tok.text));
  const m = targetNorms.length;
  const n = spokenTokens.length;

  if (m === 0) {
    return { words: [], matchedCount: 0, totalCount: 0, accuracy: 100 };
  }

  // Standard LCS DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (targetNorms[i] && targetNorms[i] === spokenTokens[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedFlags = new Array<boolean>(m).fill(false);
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (targetNorms[i] && targetNorms[i] === spokenTokens[j]) {
      matchedFlags[i] = true;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }

  let matchedCount = 0;
  const words: DiffWordResult[] = targetTokens.map((tok, idx) => {
    const matched = matchedFlags[idx];
    if (matched) matchedCount += 1;
    return { text: tok.text, matched };
  });

  const accuracy = Math.round((matchedCount / m) * 100);
  return { words, matchedCount, totalCount: m, accuracy };
}

const LOCALE_MAP: Record<string, string> = {
  en: 'en-US',
  vi: 'vi-VN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  zh: 'zh-CN',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  pt: 'pt-BR',
  it: 'it-IT',
  ru: 'ru-RU',
  th: 'th-TH',
  id: 'id-ID',
};

export function mapTrackLangToSpeechLocale(langCode?: string): string {
  if (!langCode) return 'en-US';
  if (langCode.includes('-')) return langCode;
  const base = langCode.toLowerCase().split(/[-_]/)[0];
  return LOCALE_MAP[base] ?? 'en-US';
}
