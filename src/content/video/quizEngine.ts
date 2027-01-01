import { tokenizeSubtitleLine, type SubtitleToken } from './subtitleParser';
import type { SubtitleCue } from './types';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizBlankItem {
  blankIndex: number;
  tokenIndex: number;
  answer: string;
  normalized: string;
}

export interface QuizQuestion {
  cue: SubtitleCue;
  tokens: SubtitleToken[];
  blanks: QuizBlankItem[];
  wordBank: string[];
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'of', 'for', 'by', 'as',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those',
  'i', 'you', 'he', 'she', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'our',
  'so', 'no', 'not', 'yes', 'oh', 'uh', 'um', 'ah', 'ok', 'okay', 'do', 'does', 'did',
]);

export function normalizeCompareWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .trim();
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = hashString(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isEligibleQuizCue(cue: SubtitleCue): boolean {
  const tokens = tokenizeSubtitleLine(cue.text).filter((tok) => tok.isWord);
  return tokens.length >= 3;
}

export function buildQuizQuestion(
  cue: SubtitleCue,
  allCues: SubtitleCue[],
  difficulty: QuizDifficulty,
): QuizQuestion {
  const tokens = tokenizeSubtitleLine(cue.text);

  if (difficulty === 'hard') {
    return { cue, tokens, blanks: [], wordBank: [] };
  }

  const wordTokenIndices: number[] = [];
  tokens.forEach((tok, idx) => {
    if (!tok.isWord) return;
    const norm = normalizeCompareWord(tok.text);
    if (!norm) return;
    wordTokenIndices.push(idx);
  });

  // Prefer content words (non-stopword, >= 3 chars); fallback to all words if needed
  const preferred = wordTokenIndices.filter((idx) => {
    const norm = normalizeCompareWord(tokens[idx].text);
    return norm.length >= 3 && !STOPWORDS.has(norm);
  });
  const pool = preferred.length >= 2 ? preferred : wordTokenIndices;

  const targetCount =
    difficulty === 'easy'
      ? Math.min(pool.length, Math.max(1, Math.min(2, Math.floor(wordTokenIndices.length / 4) || 1)))
      : Math.min(pool.length, Math.max(2, Math.min(3, Math.floor(wordTokenIndices.length / 3) || 2)));

  const pickedIndices = deterministicShuffle(pool, `${cue.id}:${difficulty}`)
    .slice(0, targetCount)
    .sort((a, b) => a - b);

  const blanks: QuizBlankItem[] = pickedIndices.map((tokenIndex, blankIndex) => ({
    blankIndex,
    tokenIndex,
    answer: tokens[tokenIndex].text,
    normalized: normalizeCompareWord(tokens[tokenIndex].text),
  }));

  let wordBank: string[] = [];
  if (difficulty === 'easy') {
    const answerSet = new Set(blanks.map((b) => b.normalized));
    const distractors: string[] = [];

    // Pull 2-3 plausible distractors from neighboring cues
    const neighborRange = allCues.slice(
      Math.max(0, cue.index - 5),
      Math.min(allCues.length, cue.index + 6),
    );
    for (const neighbor of neighborRange) {
      if (neighbor.index === cue.index) continue;
      for (const tok of tokenizeSubtitleLine(neighbor.text)) {
        if (!tok.isWord) continue;
        const norm = normalizeCompareWord(tok.text);
        if (norm.length >= 3 && !STOPWORDS.has(norm) && !answerSet.has(norm)) {
          answerSet.add(norm);
          distractors.push(tok.text);
          if (distractors.length >= 3) break;
        }
      }
      if (distractors.length >= 3) break;
    }

    wordBank = deterministicShuffle(
      [...blanks.map((b) => b.answer), ...distractors],
      `bank:${cue.id}`,
    );
  }

  return { cue, tokens, blanks, wordBank };
}
