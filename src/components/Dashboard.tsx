import React, { useMemo, useState } from 'react';
import {
  Flame,
  Play,
  AlertTriangle,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Clock,
  Calendar,
  Target,
  Zap,
  Award,
  Pencil,
  Check,
  AudioLines,
} from 'lucide-react';
import {
  AppSettings,
  ExamAttemptRecord,
  ReviewMode,
  UserStats,
  VSTEP_TOPICS,
  VocabLevel,
  VocabWord,
  VstepBandTarget,
} from '../types';
import {
  getTodayKey,
  getVstepBandLabel,
  isDue,
  isLeech,
  LEVEL_INTERVAL_LABELS,
  LEVEL_LABELS,
  roundVstepScore,
} from '../utils/srs';
import { ActivityHeatmap } from './ActivityHeatmap';

interface DashboardProps {
  words: VocabWord[];
  stats: UserStats;
  settings: AppSettings;
  examAttempts: ExamAttemptRecord[];
  activeWrongCount: number;
  onUpdateGoalSettings: (patch: Partial<AppSettings>) => void;
  onStartReview: (mode: ReviewMode, count: number, onlyLeech?: boolean, topic?: string) => void;
  onOpenLevelFilter: (level: VocabLevel | 'due' | 'leech') => void;
  onOpenVstepLab: () => void;
  onOpenSpeakingLab: () => void;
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
  settings,
  examAttempts,
  activeWrongCount,
  onUpdateGoalSettings,
  onStartReview,
  onOpenLevelFilter,
  onOpenVstepLab,
  onOpenSpeakingLab,
}) => {
  const [selectedMode, setSelectedMode] = useState<ReviewMode>('mixed');
  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [sessionCount, setSessionCount] = useState<number>(
    [50, 100, 200].includes(settings.sessionSize) ? settings.sessionSize : 50
  );
  const [editingGoal, setEditingGoal] = useState(false);
  const [draftDate, setDraftDate] = useState(settings.examDate || '');
  const [draftBand, setDraftBand] = useState<VstepBandTarget>(settings.vstepTargetBand || 'B2');
  const [draftDaily, setDraftDaily] = useState<number>(settings.dailyGoalWords || 50);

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

  // Latest VSTEP 4-skill score snapshot
  const vstepSummary = useMemo(() => {
    const vstepAttempts = examAttempts.filter((a) => a.examType === 'VSTEP');
    let l: number | null = null;
    let r: number | null = null;
    let w: number | null = null;
    let s: number | null = null;
    for (const att of vstepAttempts) {
      if (l === null && att.listeningScore !== null) l = att.listeningScore;
      if (r === null && att.readingScore !== null) r = att.readingScore;
      if (w === null && att.writingAvgScore !== null) w = att.writingAvgScore;
      if (s === null && att.speakingAvgScore !== null) s = att.speakingAvgScore;
    }
    const available = [l, r, w, s].filter((v): v is number => v !== null);
    const overall =
      available.length > 0
        ? roundVstepScore(available.reduce((a, b) => a + b, 0) / available.length)
        : null;
    return { l, r, w, s, overall, count: available.length };
  }, [examAttempts]);

  const daysUntilExam = useMemo(() => {
    if (!settings.examDate) return null;
    const target = new Date(`${settings.examDate}T00:00:00`).getTime();
    if (Number.isNaN(target)) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.ceil((target - today.getTime()) / (24 * 60 * 60 * 1000));
  }, [settings.examDate]);

  const dailyGoal = Math.max(10, settings.dailyGoalWords || 50);
  const dailyPct = Math.min(100, Math.round((summary.todayReviews / dailyGoal) * 100));

  const modes: { id: ReviewMode; label: string; desc: string }[] = [
    { id: 'mixed', label: 'Hỗn hợp Duolingo', desc: 'Trắc nghiệm + Nghe + Điền từ' },
    { id: 'sprint', label: '⚡ Sprint 3 phút', desc: 'Cày tốc độ + đếm combo' },
    { id: 'flashcard', label: 'Flashcard 4 mức', desc: 'Quên / Khó / Nhớ / Quá dễ' },
    { id: 'quiz', label: 'Trắc nghiệm', desc: 'Chọn từ điền chỗ trống' },
    { id: 'listen-quiz', label: 'Nghe & Chọn loa', desc: '4 nút loa chọn từ đúng' },
    { id: 'typing', label: 'Điền chữ cái', desc: 'Gõ từ + Typo Tolerance' },
  ];

  const activeWordCount = words.filter(
    (w) => w.status === 'active' && (selectedTopic === 'all' || (w.topic || 'General') === selectedTopic)
  ).length;
  const targetCount = Math.min(sessionCount, Math.max(1, activeWordCount));

  return (
    <div className="space-y-6">
      {/* VSTEP COUNTDOWN + KPI + 4-SKILL CONVERSION BANNER */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-3xl border-2 border-[#0f2942]/15 bg-gradient-to-br from-[#0f2942] to-[#1a3f63] p-5 text-white shadow-sm lg:col-span-7 dark:border-sky-900/60">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase">
                <Target className="h-3.5 w-3.5 text-amber-300" />
                Lộ trình VSTEP mục tiêu: {settings.vstepTargetBand || 'B2'}
              </div>
              <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                {daysUntilExam !== null ? (
                  daysUntilExam >= 0 ? (
                    <>
                      <span className="text-3xl font-black text-amber-300 sm:text-4xl">
                        Còn {daysUntilExam} ngày
                      </span>
                      <span className="text-xs text-slate-200">
                        đến ngày thi ({settings.examDate})
                      </span>
                    </>
                  ) : (
                    <span className="text-2xl font-black text-emerald-300">
                      Đã qua ngày thi ({settings.examDate})
                    </span>
                  )
                ) : (
                  <span className="text-xl font-extrabold text-white">
                    Đặt ngày thi VSTEP để kích hoạt đếm ngược & KPI
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftDate(settings.examDate || '');
                setDraftBand(settings.vstepTargetBand || 'B2');
                setDraftDaily(settings.dailyGoalWords || 50);
                setEditingGoal((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
            >
              <Pencil className="h-3.5 w-3.5" />
              {editingGoal ? 'Đóng' : 'Đặt mục tiêu'}
            </button>
          </div>

          {editingGoal && (
            <div className="mt-4 grid gap-2.5 rounded-2xl bg-black/20 p-3.5 sm:grid-cols-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-300">
                  Mục tiêu Band
                </label>
                <select
                  value={draftBand}
                  onChange={(e) => setDraftBand(e.target.value as VstepBandTarget)}
                  className="mt-1 w-full rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white outline-none"
                >
                  <option value="B1" className="text-slate-900">B1 (4.0–5.5)</option>
                  <option value="B2" className="text-slate-900">B2 (6.0–8.0)</option>
                  <option value="C1" className="text-slate-900">C1 (8.5–10)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-300">
                  Ngày thi
                </label>
                <input
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-300">
                  KPI từ / ngày
                </label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={draftDaily}
                  onChange={(e) => setDraftDaily(Number(e.target.value) || 50)}
                  className="mt-1 w-full rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white outline-none"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateGoalSettings({
                      vstepTargetBand: draftBand,
                      examDate: draftDate,
                      dailyGoalWords: Math.max(10, draftDaily),
                    });
                    setEditingGoal(false);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#58CC02] py-1.5 text-xs font-extrabold text-white hover:brightness-105"
                >
                  <Check className="h-3.5 w-3.5" />
                  Lưu
                </button>
              </div>
            </div>
          )}

          {/* Daily KPI bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <Calendar className="h-3.5 w-3.5 text-sky-300" />
                KPI từ vựng hôm nay: {summary.todayReviews} / {dailyGoal} lượt
              </span>
              <span className="text-amber-300">{dailyPct}%</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/15">
              <div
                style={{ width: `${dailyPct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#89e219] transition-all duration-300"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenSpeakingLab}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#58CC02] to-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105"
            >
              <AudioLines className="h-3.5 w-3.5" />
              Luyện nói 1:1 với AI Bản xứ
            </button>
            <button
              type="button"
              onClick={onOpenVstepLab}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
            >
              <Zap className="h-3.5 w-3.5" />
              Mở Phòng Luyện Cấp Tốc VSTEP
            </button>
            {activeWrongCount > 0 && (
              <button
                type="button"
                onClick={onOpenVstepLab}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/90 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-rose-500"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Ôn {activeWrongCount} câu thi làm sai
              </button>
            )}
          </div>
        </div>

        {/* 4-Skill VSTEP Score Conversion Card */}
        <div className="flex flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400">
                <Award className="h-4 w-4 text-amber-500" />
                Quy đổi VSTEP 4 kỹ năng
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Tổng hợp điểm thi thử gần nhất (làm tròn 0.5 chuẩn Bộ GD&ĐT)
              </p>
            </div>
            {vstepSummary.overall !== null && (
              <span
                className={`rounded-xl px-2.5 py-1 text-xs font-extrabold ${getVstepBandLabel(vstepSummary.overall).color}`}
              >
                {vstepSummary.overall.toFixed(1)} • {getVstepBandLabel(vstepSummary.overall).band}
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {[
              { label: 'Nghe', val: vstepSummary.l, color: 'text-[#1899D6]' },
              { label: 'Đọc', val: vstepSummary.r, color: 'text-[#46A302]' },
              { label: 'Viết', val: vstepSummary.w, color: 'text-purple-600 dark:text-purple-400' },
              { label: 'Nói', val: vstepSummary.s, color: 'text-[#CC7800] dark:text-[#FFA826]' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-100 bg-slate-50 px-2 py-2.5 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div className="text-[10px] font-bold uppercase text-slate-400">{item.label}</div>
                <div className={`mt-1 text-lg font-black ${item.color}`}>
                  {item.val !== null ? item.val.toFixed(1) : '—'}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2 text-[11px] font-bold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <span>
              {vstepSummary.overall !== null
                ? `Mức hiện tại: ${getVstepBandLabel(vstepSummary.overall).title} (${vstepSummary.count}/4 kỹ năng)`
                : 'Chưa có bài thi VSTEP — vào tab Thi thử để ước lượng band'}
            </span>
            <span className="text-[10px] text-slate-400">B1≥4 • B2≥6 • C1≥8.5</span>
          </div>
        </div>
      </div>

      {/* MAIN SRS STUDY CONSOLE */}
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

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
              onClick={() =>
                onStartReview(
                  selectedMode,
                  selectedMode === 'sprint' ? 100 : sessionCount,
                  false,
                  selectedTopic === 'all' ? undefined : selectedTopic
                )
              }
              disabled={activeWordCount === 0}
              className="inline-flex items-center gap-2 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-6 py-3.5 text-sm font-extrabold tracking-wide text-white uppercase transition hover:brightness-105 active:translate-y-[3px] active:border-b-0 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              {selectedMode === 'sprint'
                ? 'Chạy Sprint 3 phút'
                : `Bắt đầu học (${targetCount} từ)`}
            </button>

            <div className="flex items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              {[50, 100, 200].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSessionCount(n)}
                  className={`rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                    sessionCount === n
                      ? 'bg-[#1CB0F6] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {n} từ
                </button>
              ))}
            </div>

            <select
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="rounded-2xl border-2 border-slate-200 bg-white px-3 py-2.5 text-xs font-extrabold text-slate-700 outline-none focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="Lọc ôn tập theo chủ đề VSTEP"
            >
              <option value="all">Tất cả chủ đề</option>
              {VSTEP_TOPICS.map((t) => (
                <option key={t} value={t}>
                  Chủ đề: {t}
                </option>
              ))}
            </select>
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
