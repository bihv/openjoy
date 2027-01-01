import type { SRSRating, SRSState, UILanguage, VocabItem } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createInitialSRS(now = Date.now()): SRSState {
  return {
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    dueAt: now,
  };
}

/**
 * SM-2 Spaced Repetition calculation.
 */
export function reviewSRS(current: SRSState, rating: SRSRating, now = Date.now()): SRSState {
  let { interval, repetitions, easeFactor } = current;

  if (rating === 'again') {
    repetitions = 0;
    interval = 0;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    // Due again in 10 minutes
    return {
      interval,
      repetitions,
      easeFactor: Number(easeFactor.toFixed(2)),
      dueAt: now + 10 * 60 * 1000,
      lastReviewedAt: now,
    };
  }

  const quality = rating === 'hard' ? 3 : rating === 'good' ? 4 : 5;

  if (repetitions === 0) {
    interval = rating === 'hard' ? 1 : rating === 'good' ? 1 : 4;
  } else if (repetitions === 1) {
    interval = rating === 'hard' ? 3 : rating === 'good' ? 6 : 8;
  } else {
    const multiplier = rating === 'hard' ? 1.2 : rating === 'easy' ? easeFactor * 1.3 : easeFactor;
    interval = Math.max(1, Math.round(interval * multiplier));
  }

  repetitions += 1;
  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  easeFactor = Math.max(1.3, Number(easeFactor.toFixed(2)));

  return {
    interval,
    repetitions,
    easeFactor,
    dueAt: now + interval * DAY_MS,
    lastReviewedAt: now,
  };
}

export function isDue(item: VocabItem, now = Date.now()): boolean {
  return item.srs.dueAt <= now;
}

export function isMastered(item: VocabItem): boolean {
  return item.srs.repetitions >= 3 && item.srs.interval >= 14;
}

export function previewIntervalLabel(current: SRSState, rating: SRSRating, lang: UILanguage): string {
  const next = reviewSRS(current, rating);
  if (next.interval === 0) {
    return lang === 'vi' ? '10 phút' : '10m';
  }
  if (next.interval === 1) {
    return lang === 'vi' ? '1 ngày' : '1d';
  }
  if (next.interval < 30) {
    return lang === 'vi' ? `${next.interval} ngày` : `${next.interval}d`;
  }
  const months = Math.round(next.interval / 30);
  return lang === 'vi' ? `${months} tháng` : `${months}mo`;
}
