import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lightbulb,
  Repeat,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { t } from '../../shared/i18n';
import type { UILanguage } from '../../shared/types';
import {
  buildQuizQuestion,
  isEligibleQuizCue,
  normalizeCompareWord,
  type QuizDifficulty,
} from './quizEngine';
import { compareSpeechToTarget, type SpeechComparisonResult } from './speechDiff';
import { formatTimestamp } from './subtitleParser';
import type { SubtitleCue } from './types';

interface QuizTabProps {
  cues: SubtitleCue[];
  activeCueIndex: number;
  lang: UILanguage;
  onPlayCue: (cue: SubtitleCue, loop: boolean) => void;
  onStopLoop: () => void;
}

type CheckStatus = 'idle' | 'correct' | 'almost' | 'wrong';

export function QuizTab({
  cues,
  activeCueIndex,
  lang,
  onPlayCue,
  onStopLoop,
}: QuizTabProps) {
  const eligibleCues = useMemo(() => cues.filter(isEligibleQuizCue), [cues]);

  const [difficulty, setDifficulty] = useState<QuizDifficulty>('easy');
  const [quizPos, setQuizPos] = useState<number>(() => {
    if (eligibleCues.length === 0) return 0;
    const matchIdx = eligibleCues.findIndex((c) => c.index >= Math.max(0, activeCueIndex));
    return matchIdx >= 0 ? matchIdx : 0;
  });
  const [autoLoop, setAutoLoop] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);

  // Per-question answer states
  const [blankValues, setBlankValues] = useState<string[]>([]);
  const [usedBankIndices, setUsedBankIndices] = useState<Array<number | null>>([]);
  const [dictationText, setDictationText] = useState('');
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [blankResults, setBlankResults] = useState<boolean[]>([]);
  const [dictationDiff, setDictationDiff] = useState<SpeechComparisonResult | null>(null);
  const [hintStep, setHintStep] = useState(0);

  // Session stats
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Clamp quizPos when video changes
  useEffect(() => {
    if (eligibleCues.length === 0) {
      setQuizPos(0);
      return;
    }
    setQuizPos((prev) => Math.min(prev, eligibleCues.length - 1));
  }, [eligibleCues]);

  const currentCue = eligibleCues[quizPos] ?? null;

  const question = useMemo(() => {
    if (!currentCue) return null;
    return buildQuizQuestion(currentCue, cues, difficulty);
  }, [currentCue, cues, difficulty]);

  // Reset per-question inputs & trigger audio playback when question changes
  useEffect(() => {
    if (!question) return;
    setBlankValues(question.blanks.map(() => ''));
    setUsedBankIndices(question.blanks.map(() => null));
    setDictationText('');
    setStatus('idle');
    setBlankResults([]);
    setDictationDiff(null);
    setHintStep(0);
    onPlayCue(question.cue, autoLoop);
  }, [question?.cue.id, difficulty]);

  // Keep loop flag synced when user toggles autoLoop
  useEffect(() => {
    if (!question) return;
    if (autoLoop) {
      onPlayCue(question.cue, true);
    } else {
      onStopLoop();
    }
  }, [autoLoop]);

  useEffect(() => {
    return () => onStopLoop();
  }, [onStopLoop]);

  if (eligibleCues.length === 0 || !question) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 py-10 text-center text-[#86868b]">
        <p className="text-[13px] font-medium">{t(lang, 'quizNoEligibleCues')}</p>
      </div>
    );
  }

  const handleBankChipClick = (bankIdx: number, word: string) => {
    if (status === 'correct') return;
    if (usedBankIndices.includes(bankIdx)) return;
    const emptySlot = blankValues.findIndex((v) => !v);
    if (emptySlot < 0) return;

    const nextVals = [...blankValues];
    nextVals[emptySlot] = word;
    const nextUsed = [...usedBankIndices];
    nextUsed[emptySlot] = bankIdx;
    setBlankValues(nextVals);
    setUsedBankIndices(nextUsed);
    setStatus('idle');
  };

  const handleClearBlankSlot = (slotIdx: number) => {
    if (status === 'correct') return;
    const nextVals = [...blankValues];
    nextVals[slotIdx] = '';
    const nextUsed = [...usedBankIndices];
    nextUsed[slotIdx] = null;
    setBlankValues(nextVals);
    setUsedBankIndices(nextUsed);
    setStatus('idle');
  };

  const handleCheck = () => {
    if (difficulty === 'hard') {
      const diff = compareSpeechToTarget(question.cue.text, dictationText);
      setDictationDiff(diff);
      if (diff.accuracy >= 95) {
        if (status !== 'correct') {
          setScore((s) => s + 10);
          setStreak((st) => st + 1);
        }
        setStatus('correct');
        onStopLoop();
      } else if (diff.accuracy >= 65) {
        setStatus('almost');
        setStreak(0);
      } else {
        setStatus('wrong');
        setStreak(0);
      }
      return;
    }

    const res = question.blanks.map((blank, idx) => {
      const userVal = normalizeCompareWord(blankValues[idx] ?? '');
      return userVal === blank.normalized;
    });
    setBlankResults(res);

    const correctCount = res.filter(Boolean).length;
    if (correctCount === res.length) {
      if (status !== 'correct') {
        setScore((s) => s + (difficulty === 'easy' ? 5 : 8));
        setStreak((st) => st + 1);
      }
      setStatus('correct');
      onStopLoop();
    } else if (correctCount > 0) {
      setStatus('almost');
      setStreak(0);
    } else {
      setStatus('wrong');
      setStreak(0);
    }
  };

  const handleHint = () => {
    if (difficulty === 'hard') {
      const words = question.cue.text.split(/\s+/);
      const nextCount = Math.min(words.length, hintStep + 2);
      setHintStep(nextCount);
      setDictationText(words.slice(0, nextCount).join(' ') + (nextCount < words.length ? ' ' : ''));
      return;
    }

    // Find first incomplete or incorrect blank and reveal prefix or full word
    const targetIdx = question.blanks.findIndex(
      (b, i) => normalizeCompareWord(blankValues[i] ?? '') !== b.normalized,
    );
    if (targetIdx < 0) return;

    const targetBlank = question.blanks[targetIdx];
    if (difficulty === 'easy') {
      const bankIdx = question.wordBank.findIndex(
        (w, i) => normalizeCompareWord(w) === targetBlank.normalized && !usedBankIndices.includes(i),
      );
      const nextVals = [...blankValues];
      nextVals[targetIdx] = targetBlank.answer;
      const nextUsed = [...usedBankIndices];
      nextUsed[targetIdx] = bankIdx >= 0 ? bankIdx : null;
      setBlankValues(nextVals);
      setUsedBankIndices(nextUsed);
    } else {
      const current = blankValues[targetIdx] ?? '';
      const revealLen = Math.min(targetBlank.answer.length, Math.max(1, current.length + 2));
      const nextVals = [...blankValues];
      nextVals[targetIdx] = targetBlank.answer.slice(0, revealLen);
      setBlankValues(nextVals);
      inputRefs.current[targetIdx]?.focus();
    }
  };

  const goPrev = () => {
    setQuizPos((p) => (p > 0 ? p - 1 : eligibleCues.length - 1));
  };

  const goNext = () => {
    setQuizPos((p) => (p < eligibleCues.length - 1 ? p + 1 : 0));
  };

  const blankByTokenIndex = new Map(question.blanks.map((b) => [b.tokenIndex, b]));

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top difficulty + score bar */}
      <div className="shrink-0 px-3 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
            className="rounded-lg bg-black/[0.06] dark:bg-white/[0.09] px-2.5 py-1 text-[12px] font-medium focus:outline-none"
          >
            <option value="easy" className="bg-white dark:bg-[#232326]">
              {t(lang, 'quizDifficultyEasy')}
            </option>
            <option value="medium" className="bg-white dark:bg-[#232326]">
              {t(lang, 'quizDifficultyMedium')}
            </option>
            <option value="hard" className="bg-white dark:bg-[#232326]">
              {t(lang, 'quizDifficultyHard')}
            </option>
          </select>

          <div className="flex items-center gap-2 text-[11.5px] font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-[#007AFF]/12 text-[#007AFF]">
              {t(lang, 'quizScoreLabel')}: {score}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
              {t(lang, 'quizStreakLabel')}: {streak}
            </span>
          </div>
        </div>

        {/* Playback & Cue navigation */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goPrev}
              title={t(lang, 'quizPrev')}
              className="p-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.14] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onPlayCue(question.cue, autoLoop)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-[11.5px] font-medium transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{formatTimestamp(question.cue.start)}</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              title={t(lang, 'quizNext')}
              className="p-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.14] transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono text-[#86868b] ml-1">
              {quizPos + 1}/{eligibleCues.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAutoLoop((v) => !v)}
              title={t(lang, 'quizLoopCue')}
              className={`p-1.5 rounded-lg transition-colors ${
                autoLoop
                  ? 'bg-[#007AFF]/15 text-[#007AFF]'
                  : 'bg-black/[0.05] dark:bg-white/[0.08] text-[#86868b]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              title={t(lang, 'quizShowTranslation')}
              className={`p-1.5 rounded-lg transition-colors ${
                showTranslation
                  ? 'bg-[#007AFF]/15 text-[#007AFF]'
                  : 'bg-black/[0.05] dark:bg-white/[0.08] text-[#86868b]'
              }`}
            >
              {showTranslation ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Quiz Body */}
      <div className="joydict-scroll flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5">
        {difficulty === 'hard' ? (
          <div className="space-y-2.5">
            <textarea
              rows={3}
              value={dictationText}
              onChange={(e) => {
                setDictationText(e.target.value);
                setStatus('idle');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleCheck();
                }
              }}
              placeholder={t(lang, 'quizDictationPlaceholder')}
              className="w-full rounded-xl p-3 text-[13.5px] leading-relaxed bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.12] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/45 resize-none"
            />
            {dictationDiff && (
              <div className="rounded-xl p-3 joydict-glass-card space-y-1.5">
                <div className="flex items-center justify-between text-[11.5px] font-semibold">
                  <span className="text-[#86868b]">{t(lang, 'shadowAccuracy')}</span>
                  <span className="text-[#007AFF]">{dictationDiff.accuracy}%</span>
                </div>
                <p className="text-[13px] leading-relaxed flex flex-wrap gap-1">
                  {dictationDiff.words.map((w, i) => (
                    <span
                      key={i}
                      className={`px-1 rounded ${
                        w.matched
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 underline decoration-dotted'
                      }`}
                    >
                      {w.text}
                    </span>
                  ))}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl p-3.5 joydict-glass-card">
            <div className="text-[14.5px] leading-[1.85] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] flex flex-wrap items-center gap-y-1">
              {question.tokens.map((tok, idx) => {
                const blank = blankByTokenIndex.get(idx);
                if (!blank) {
                  return (
                    <span key={idx} className="whitespace-pre-wrap">
                      {tok.text}
                    </span>
                  );
                }

                const val = blankValues[blank.blankIndex] ?? '';
                const hasChecked = blankResults.length > blank.blankIndex;
                const isOk = hasChecked && blankResults[blank.blankIndex];
                const isBad = hasChecked && !blankResults[blank.blankIndex];

                if (difficulty === 'easy') {
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleClearBlankSlot(blank.blankIndex)}
                      className={`inline-flex items-center justify-center min-w-[64px] h-[28px] mx-1 px-2.5 rounded-lg border text-[13.5px] font-semibold transition-all ${
                        isOk
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                          : isBad
                            ? 'bg-rose-500/15 border-rose-500/50 text-rose-700 dark:text-rose-300'
                            : val
                              ? 'bg-[#007AFF]/15 border-[#007AFF]/50 text-[#007AFF]'
                              : 'bg-black/[0.04] dark:bg-white/[0.07] border-dashed border-black/25 dark:border-white/25 text-[#86868b]'
                      }`}
                    >
                      {val || '___'}
                    </button>
                  );
                }

                return (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[blank.blankIndex] = el;
                    }}
                    type="text"
                    value={val}
                    onChange={(e) => {
                      const next = [...blankValues];
                      next[blank.blankIndex] = e.target.value;
                      setBlankValues(next);
                      setStatus('idle');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (blank.blankIndex < question.blanks.length - 1) {
                          inputRefs.current[blank.blankIndex + 1]?.focus();
                        } else {
                          handleCheck();
                        }
                      }
                    }}
                    style={{ width: `${Math.max(76, blank.answer.length * 10 + 20)}px` }}
                    placeholder="..."
                    className={`inline-block mx-1 px-2 py-0.5 rounded-lg border text-[13.5px] font-semibold text-center focus:outline-none focus:ring-2 focus:ring-[#007AFF]/45 ${
                      isOk
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                        : isBad
                          ? 'bg-rose-500/15 border-rose-500/50 text-rose-700 dark:text-rose-300'
                          : 'bg-black/[0.05] dark:bg-white/[0.08] border-black/15 dark:border-white/20 text-[#1d1d1f] dark:text-white'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Word Bank for Easy mode */}
        {difficulty === 'easy' && question.wordBank.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-[#86868b]">{t(lang, 'quizWordBankHint')}</p>
            <div className="flex flex-wrap gap-1.5">
              {question.wordBank.map((word, idx) => {
                const used = usedBankIndices.includes(idx);
                return (
                  <button
                    key={`${word}-${idx}`}
                    type="button"
                    disabled={used}
                    onClick={() => handleBankChipClick(idx, word)}
                    className={`px-3 py-1.5 rounded-xl text-[13px] font-medium border transition-all ${
                      used
                        ? 'opacity-30 bg-black/[0.03] dark:bg-white/[0.04] border-transparent cursor-default'
                        : 'bg-white/80 dark:bg-white/[0.08] hover:border-[#007AFF] hover:text-[#007AFF] border-black/[0.09] dark:border-white/[0.14] shadow-sm'
                    }`}
                  >
                    {word}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Translation hint */}
        {showTranslation && question.cue.translation && (
          <div className="rounded-xl px-3 py-2 bg-amber-500/10 border border-amber-500/25 text-[12.5px] text-amber-900 dark:text-amber-200">
            {question.cue.translation}
          </div>
        )}

        {/* Result feedback banner */}
        {status !== 'idle' && (
          <div
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium ${
              status === 'correct'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : status === 'almost'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {status === 'correct' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : status === 'almost' ? (
              <Sparkles className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>
              {status === 'correct'
                ? t(lang, 'quizCorrect')
                : status === 'almost'
                  ? t(lang, 'quizAlmost')
                  : t(lang, 'quizWrong')}
            </span>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="shrink-0 px-3.5 py-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleHint}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.14] text-[12px] font-medium transition-colors"
        >
          <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
          <span>{t(lang, 'quizHint')}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {status === 'correct' ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold shadow-sm transition-colors"
            >
              <span>{t(lang, 'quizNext')}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={goNext}
                className="px-2.5 py-1.5 rounded-xl text-[12px] font-medium text-[#6e6e73] dark:text-[#a1a1a6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                {t(lang, 'quizSkip')}
              </button>
              <button
                type="button"
                onClick={handleCheck}
                className="px-4 py-1.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-[12.5px] font-semibold shadow-sm transition-colors"
              >
                {t(lang, 'quizCheck')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
