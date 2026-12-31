import { SrsRating, VocabLevel, VocabWord } from '../types';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const LEVEL_INTERVALS_MS: Record<VocabLevel, number> = {
  1: 10 * MINUTE,
  2: 1 * DAY,
  3: 3 * DAY,
  4: 7 * DAY,
  5: 21 * DAY,
};

export const LEVEL_LABELS: Record<VocabLevel, string> = {
  1: 'Mới học',
  2: 'Nhớ sơ',
  3: 'Đang vững',
  4: 'Khá chắc',
  5: 'Thành thạo',
};

export const LEVEL_INTERVAL_LABELS: Record<VocabLevel, string> = {
  1: '10 phút',
  2: '1 ngày',
  3: '3 ngày',
  4: '7 ngày',
  5: '21 ngày',
};

export function isDue(word: VocabWord, now = Date.now()): boolean {
  return word.status === 'active' && word.nextReviewAt <= now;
}

export function isLeech(word: VocabWord): boolean {
  return word.wrongCount >= 3;
}

export function applyReviewResult(
  word: VocabWord,
  isCorrect: boolean,
  now = Date.now()
): VocabWord {
  return applyReviewRating(word, isCorrect ? 'good' : 'again', now);
}

export function applyReviewRating(
  word: VocabWord,
  rating: SrsRating,
  now = Date.now()
): VocabWord {
  let nextLevel: VocabLevel = word.level;
  let interval = LEVEL_INTERVALS_MS[word.level];
  let isCorrect = true;

  if (rating === 'again') {
    nextLevel = 1;
    interval = LEVEL_INTERVALS_MS[1];
    isCorrect = false;
  } else if (rating === 'hard') {
    nextLevel = (Math.max(1, word.level >= 3 ? word.level - 1 : word.level) as VocabLevel);
    interval = 6 * HOUR;
    isCorrect = true;
  } else if (rating === 'good') {
    nextLevel = (Math.min(5, word.level + 1) as VocabLevel);
    interval = LEVEL_INTERVALS_MS[nextLevel];
    isCorrect = true;
  } else if (rating === 'easy') {
    nextLevel = (Math.min(5, word.level + 2) as VocabLevel);
    interval = nextLevel === 5 ? 28 * DAY : LEVEL_INTERVALS_MS[nextLevel];
    isCorrect = true;
  }

  return {
    ...word,
    level: nextLevel,
    lastReviewedAt: now,
    nextReviewAt: now + interval,
    correctCount: word.correctCount + (isCorrect ? 1 : 0),
    wrongCount: word.wrongCount + (isCorrect ? 0 : 1),
  };
}

export function roundVstepScore(avg: number): number {
  return Math.round(avg * 2) / 2;
}

export function getVstepBandLabel(score: number): {
  band: string;
  title: string;
  color: string;
} {
  if (score >= 8.5) {
    return { band: 'C1', title: 'Bậc 5 (C1)', color: 'bg-emerald-600 text-white' };
  }
  if (score >= 6.0) {
    return { band: 'B2', title: 'Bậc 4 (B2)', color: 'bg-blue-600 text-white' };
  }
  if (score >= 4.0) {
    return { band: 'B1', title: 'Bậc 3 (B1)', color: 'bg-amber-500 text-white' };
  }
  return { band: '<B1', title: 'Chưa đạt B1', color: 'bg-rose-600 text-white' };
}

export function spreadInitialReviewTime(
  level: VocabLevel,
  indexInLevel: number,
  now = Date.now()
): number {
  if (level === 1) return now;
  if (level === 2) {
    if (indexInLevel < 15) return now - HOUR;
    return now + ((indexInLevel % 2) + 1) * DAY * 0.5;
  }
  if (level === 3) {
    if (indexInLevel < 10) return now - HOUR;
    return now + ((indexInLevel % 4) + 1) * DAY;
  }
  if (level === 4) {
    return now + ((indexInLevel % 7) + 2) * DAY;
  }
  return now + ((indexInLevel % 20) + 5) * DAY;
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diff = timestamp - now;
  if (diff <= 0) return 'Đến hạn ngay';
  const mins = Math.round(diff / MINUTE);
  if (mins < 60) return `Sau ${mins} phút`;
  const hours = Math.round(diff / HOUR);
  if (hours < 24) return `Sau ${hours} giờ`;
  const days = Math.round(diff / DAY);
  return `Sau ${days} ngày`;
}
