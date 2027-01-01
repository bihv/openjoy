import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Layers, RotateCw, Volume2 } from 'lucide-react';
import { t } from '../shared/i18n';
import { SimpleMarkdown } from '../shared/markdown';
import { isDue, previewIntervalLabel, reviewSRS } from '../shared/srs';
import { updateVocabItem } from '../shared/storage';
import { speakText } from '../shared/tts';
import type { SRSRating, UILanguage, VocabItem } from '../shared/types';

interface ReviewViewProps {
  items: VocabItem[];
  lang: UILanguage;
}

export function ReviewView({ items, lang }: ReviewViewProps) {
  const [queue, setQueue] = useState<VocabItem[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'active' | 'done'>('idle');
  const submittingRef = useRef(false);

  const dueItems = items.filter((item) => isDue(item));
  const currentCard = queue[index];

  const startSession = (cards: VocabItem[]) => {
    if (cards.length === 0) return;
    submittingRef.current = false;
    setQueue([...cards]);
    setIndex(0);
    setFlipped(false);
    setReviewedCount(0);
    setPhase('active');
  };

  const handleRate = useCallback(
    async (rating: SRSRating) => {
      if (!currentCard || submittingRef.current) return;
      submittingRef.current = true;
      try {
        const nextSrs = reviewSRS(currentCard.srs, rating);
        await updateVocabItem(currentCard.id, { srs: nextSrs });
        setReviewedCount((c) => c + 1);

        // If 'again', re-append at end of current session queue for immediate reinforcement
        const updatedQueue =
          rating === 'again'
            ? [...queue, { ...currentCard, srs: nextSrs }]
            : queue;

        if (index + 1 >= updatedQueue.length) {
          setPhase('done');
        } else {
          setQueue(updatedQueue);
          setIndex((i) => i + 1);
          setFlipped(false);
        }
      } finally {
        submittingRef.current = false;
      }
    },
    [currentCard, index, queue],
  );

  // Keyboard shortcuts during active session: Space to flip, 1-4 to rate
  useEffect(() => {
    if (phase !== 'active') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped) {
        if (e.key === '1') void handleRate('again');
        else if (e.key === '2') void handleRate('hard');
        else if (e.key === '3') void handleRate('good');
        else if (e.key === '4') void handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipped, handleRate, phase]);

  if (phase === 'done') {
    return (
      <div className="apple-card p-8 text-center space-y-4 animate-apple-pop">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#34c759]/15 text-[#34c759]">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-[17px] font-semibold">{t(lang, 'sessionCompleteTitle')}</h3>
          <p className="text-[13px] text-[#86868b]">
            {t(lang, 'sessionCompleteDesc', { count: reviewedCount })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPhase('idle')}
          className="apple-btn-primary px-6"
        >
          {t(lang, 'backToReview')}
        </button>
      </div>
    );
  }

  if (phase === 'idle') {
    const hasDue = dueItems.length > 0;
    return (
      <div className="apple-card p-7 text-center space-y-4">
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
            hasDue
              ? 'bg-apple-blue/15 text-apple-blue dark:text-[#409cff]'
              : 'bg-[#34c759]/15 text-[#34c759]'
          }`}
        >
          {hasDue ? <Layers className="h-6 w-6" /> : <CheckCircle2 className="h-6 w-6" />}
        </div>

        <div className="space-y-1">
          <h3 className="text-[16px] font-semibold">
            {hasDue ? t(lang, 'reviewReadyTitle') : t(lang, 'reviewAllCaughtUpTitle')}
          </h3>
          <p className="text-[13px] text-[#86868b] leading-relaxed max-w-[260px] mx-auto">
            {hasDue
              ? t(lang, 'reviewReadyDesc', { count: dueItems.length })
              : t(lang, 'reviewAllCaughtUpDesc')}
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1 max-w-[220px] mx-auto">
          {hasDue && (
            <button
              type="button"
              onClick={() => startSession(dueItems)}
              className="apple-btn-primary w-full py-2.5"
            >
              {t(lang, 'startReviewBtn')}
            </button>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => startSession(items)}
              className="apple-btn-secondary w-full py-2"
            >
              {t(lang, 'practiceAllBtn', { count: items.length })}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!currentCard) return null;

  const progressPct = Math.round(((index + 1) / queue.length) * 100);

  return (
    <div className="space-y-4 pb-6">
      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11.5px] font-medium text-[#86868b]">
          <span>
            {index + 1} / {queue.length}
          </span>
          <span>{t(lang, 'keyboardHint')}</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden">
          <div
            className="h-full rounded-full bg-apple-blue dark:bg-apple-blue-dark transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Flashcard Surface */}
      <div
        onClick={() => setFlipped((f) => !f)}
        className="apple-card min-h-[260px] p-6 flex flex-col justify-between cursor-pointer select-none transition-all hover:shadow-apple-md"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-md bg-black/[0.05] dark:bg-white/[0.1] px-2 py-0.5 text-[11px] font-medium text-[#6e6e73] dark:text-[#d1d1d6]">
            {currentCard.partOfSpeech || (flipped ? t(lang, 'translationLabel') : t(lang, 'fieldWord'))}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void speakText(currentCard.text, {
                audioUrl: currentCard.audioUrl,
                lang: currentCard.detectedLang,
              });
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.04] dark:bg-white/[0.08] text-[#1d1d1f] dark:text-white hover:bg-apple-blue/15 hover:text-apple-blue transition-colors"
            title={t(lang, 'listen')}
            aria-label={t(lang, 'listen')}
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        <div className="my-5 text-center space-y-2.5">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] leading-snug break-words">
            {currentCard.text}
          </h2>
          {currentCard.phonetic && (
            <p className="font-mono text-[13px] text-[#86868b]">{currentCard.phonetic}</p>
          )}
          {currentCard.context && !flipped && (
            <p className="text-[12.5px] italic text-[#86868b] max-w-[300px] mx-auto pt-1">
              “{currentCard.context}”
            </p>
          )}

          {flipped && (
            <div className="pt-4 mt-4 border-t border-black/[0.07] dark:border-white/[0.1] text-left space-y-2.5 animate-apple-pop">
              <p className="text-[16px] font-semibold text-apple-blue dark:text-apple-blue-dark text-center whitespace-pre-wrap break-words">
                {currentCard.translation}
              </p>
              {currentCard.context && (
                <p className="text-[12px] italic text-[#6e6e73] dark:text-[#a1a1a6] text-center">
                  “{currentCard.context}”
                </p>
              )}
              {currentCard.aiNote && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-xl bg-black/[0.03] dark:bg-white/[0.06] p-3 max-h-40 overflow-y-auto cursor-text select-text"
                >
                  <SimpleMarkdown content={currentCard.aiNote} />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11.5px] text-[#86868b]">
          <RotateCw className="h-3 w-3" />
          <span>{t(lang, 'tapToFlip')}</span>
        </div>
      </div>

      {/* Controls */}
      {!flipped ? (
        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="apple-btn-primary w-full py-2.5"
        >
          {t(lang, 'showAnswer')}
        </button>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              ['again', 'ratingAgain', 'text-[#ff3b30] dark:text-[#ff453a] bg-[#ff3b30]/15 hover:bg-[#ff3b30]/20'],
              ['hard', 'ratingHard', 'text-[#d97706] dark:text-[#ff9f0a] bg-[#ff9500]/15 hover:bg-[#ff9500]/20'],
              ['good', 'ratingGood', 'text-[#0066d6] dark:text-[#409cff] bg-[#007aff]/15 hover:bg-[#007aff]/20'],
              ['easy', 'ratingEasy', 'text-[#248a3d] dark:text-[#30d158] bg-[#34c759]/15 hover:bg-[#34c759]/25'],
            ] as const
          ).map(([rating, labelKey, colors]) => (
            <button
              key={rating}
              type="button"
              onClick={() => void handleRate(rating)}
              className={`rounded-xl py-2.5 px-2 flex flex-col items-center justify-center transition-all active:scale-95 ${colors}`}
            >
              <span className="text-[12.5px] font-semibold">{t(lang, labelKey)}</span>
              <span className="text-[10.5px] opacity-80 mt-0.5">
                {previewIntervalLabel(currentCard.srs, rating, lang)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
