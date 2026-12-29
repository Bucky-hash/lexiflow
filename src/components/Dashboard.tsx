import React, { useMemo, useState } from 'react';
import {
  Flame,
  Play,
  AlertTriangle,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { ReviewMode, UserStats, VocabLevel, VocabWord } from '../types';
import { getTodayKey, isDue, isLeech, LEVEL_INTERVAL_LABELS, LEVEL_LABELS } from '../utils/srs';
import { ActivityHeatmap } from './ActivityHeatmap';

interface DashboardProps {
  words: VocabWord[];
  stats: UserStats;
  defaultSessionSize: number;
  onStartReview: (mode: ReviewMode, count: number, onlyLeech?: boolean) => void;
  onOpenLevelFilter: (level: VocabLevel | 'due' | 'leech') => void;
}

const LEVEL_COLORS: Record<VocabLevel, string> = {
  1: 'bg-[#FF4B4B]',
  2: 'bg-[#FF9600]',
  3: 'bg-[#1CB0F6]',
  4: 'bg-[#CE82FF]',
  5: 'bg-[#58CC02]',
};

export const Dashboard: React.FC<DashboardProps> = ({
  words,
  stats,
  defaultSessionSize,
  onStartReview,
  onOpenLevelFilter,
}) => {
  const [selectedMode, setSelectedMode] = useState<ReviewMode>('mixed');
  const [sessionCount, setSessionCount] = useState<number>(
    [50, 100, 200].includes(defaultSessionSize) ? defaultSessionSize : 50
  );

  const summary = useMemo(() => {
    const now = Date.now();
    const counts: Record<VocabLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let dueCount = 0;
    let leechCount = 0;
    let masteredCount = 0;
    let enrichedCount = 0;

    for (const w of words) {
      if (w.status === 'mastered') masteredCount++;
      if (w.status === 'active') counts[w.level]++;
      if (isDue(w, now)) dueCount++;
      if (w.status === 'active' && isLeech(w)) leechCount++;
      if (w.aiEnriched) enrichedCount++;
    }

    const maxLevelCount = Math.max(1, ...Object.values(counts));
    const todayReviews = stats.dailyHistory[getTodayKey()] || 0;

    return {
      counts,
      dueCount,
      leechCount,
      masteredCount,
      enrichedCount,
      maxLevelCount,
      todayReviews,
    };
  }, [words, stats]);

  const modes: { id: ReviewMode; label: string; desc: string }[] = [
    { id: 'mixed', label: 'Hỗn hợp Duolingo', desc: 'Trắc nghiệm + Nghe + Điền từ' },
    { id: 'quiz', label: 'Trắc nghiệm 4 đáp án', desc: 'Chọn từ điền vào chỗ trống' },
    { id: 'listen-quiz', label: 'Nghe & Chọn loa', desc: '4 nút loa chọn từ đúng' },
    { id: 'typing', label: 'Điền từng chữ cái', desc: 'Ô gạch chân + Typo Tolerance' },
    { id: 'flashcard', label: 'Flashcard', desc: 'Lật thẻ ghi nhớ nhanh' },
  ];

  const activeWordCount = words.filter((w) => w.status === 'active').length;
  const targetCount = Math.min(sessionCount, Math.max(summary.dueCount, activeWordCount));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#58CC02]/15 px-3 py-1 text-xs font-bold text-[#46A302] dark:text-[#78e024]">
                <Clock className="h-3.5 w-3.5" />
                Thời điểm vàng (Spaced Repetition)
              </div>
              <div className="mt-3 flex items-baseline gap-3">
                <span className="text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {summary.dueCount}
                </span>
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  từ đến hạn ôn tập ngay
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Hôm nay đã ôn {summary.todayReviews} lượt • Tổng {words.length} từ trong sổ tay
              </p>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[#FF9600]/30 bg-[#FF9600]/10 px-4 py-2.5">
              <Flame className="h-7 w-7 fill-[#FF9600] text-[#FF9600]" />
              <div>
                <div className="text-xl font-extrabold leading-none text-[#E08000] dark:text-[#FFA826]">
                  {stats.streak} ngày
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Kỷ lục: {stats.longestStreak} ngày
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMode(m.id)}
                className={`rounded-2xl border-2 border-b-4 px-3 py-2.5 text-left transition active:translate-y-[2px] active:border-b-2 ${
                  selectedMode === m.id
                    ? 'border-[#1CB0F6] bg-[#1CB0F6]/10 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#58ccff]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200'
                }`}
              >
                <div className="text-xs font-extrabold">{m.label}</div>
                <div className="mt-0.5 text-[10px] opacity-75">{m.desc}</div>
              </button>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartReview(selectedMode, sessionCount, false)}
              disabled={words.length === 0}
              className="inline-flex items-center gap-2 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-6 py-3.5 text-sm font-extrabold tracking-wide text-white uppercase transition hover:brightness-105 active:translate-y-[3px] active:border-b-0 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              Bắt đầu học ({targetCount} từ)
            </button>

            <div className="flex items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              {[50, 100, 200].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSessionCount(n)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    sessionCount === n
                      ? 'bg-[#1CB0F6] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {n} từ
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase dark:text-slate-400">
                Tổng quan sổ tay
              </span>
              <BookOpen className="h-4 w-4 text-slate-400" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border-2 border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#58CC02]" />
                  Cấp độ 5
                </div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {summary.counts[5]}
                </div>
              </div>
              <div className="rounded-2xl border-2 border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-[#1CB0F6]" />
                  Đã có ví dụ AI
                </div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {summary.enrichedCount}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#FF9600]/30 bg-[#FF9600]/10 p-3.5 dark:border-[#FF9600]/40 dark:bg-[#FF9600]/10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#FF9600]" />
                <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  Từ hay quên (Leech)
                </span>
              </div>
              <span className="rounded-full bg-[#FF9600] px-2.5 py-0.5 text-xs font-extrabold text-white">
                {summary.leechCount}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-amber-900/80 dark:text-amber-200/80">
              {summary.leechCount > 0
                ? 'Các từ trả lời sai từ 3 lần trở lên, nên ôn kỹ cùng mẹo nhớ AI.'
                : 'Chưa có từ nào sai ≥ 3 lần. Phong độ đang rất tốt!'}
            </p>
            {summary.leechCount > 0 && (
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => onStartReview('mixed', Math.min(50, summary.leechCount), true)}
                  className="rounded-xl border-b-3 border-[#CC7800] bg-[#FF9600] px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
                >
                  Ôn từ khó
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLevelFilter('leech')}
                  className="rounded-xl border-2 border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                >
                  Xem danh sách
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              Phân bố 5 cấp độ ghi nhớ
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nhấn vào từng cột để xem danh sách từ trong sổ tay
            </p>
          </div>
          {summary.masteredCount > 0 && (
            <span className="rounded-full bg-[#58CC02]/15 px-3 py-1 text-xs font-bold text-[#46A302] dark:text-[#78e024]">
              Đã thuộc bỏ qua: {summary.masteredCount}
            </span>
          )}
        </div>

        <div className="grid h-52 grid-cols-5 items-end gap-3 sm:gap-6">
          {([1, 2, 3, 4, 5] as VocabLevel[]).map((lv) => {
            const count = summary.counts[lv];
            const pct = Math.max(8, Math.round((count / summary.maxLevelCount) * 100));
            return (
              <button
                key={lv}
                type="button"
                onClick={() => onOpenLevelFilter(lv)}
                className="group flex h-full flex-col items-center justify-end gap-2 focus:outline-none"
              >
                <span className="text-xs font-extrabold text-slate-700 transition group-hover:scale-110 dark:text-slate-200">
                  {count}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    style={{ height: `${count === 0 ? 4 : pct}%` }}
                    className={`w-full max-w-[56px] rounded-t-2xl transition-all duration-300 group-hover:brightness-105 ${LEVEL_COLORS[lv]}`}
                  />
                </div>
                <div className="text-center">
                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    Cấp {lv}
                  </div>
                  <div className="hidden text-[10px] text-slate-500 sm:block dark:text-slate-400">
                    {LEVEL_LABELS[lv]} ({LEVEL_INTERVAL_LABELS[lv]})
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <ActivityHeatmap dailyHistory={stats.dailyHistory} />
    </div>
  );
};
