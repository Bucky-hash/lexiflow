import React, { useState } from 'react';
import {
  Award,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  Volume2,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
} from 'lucide-react';
import { SavedSpeakingSession, VoiceAccent } from '../../types';
import { speakTextAsync } from '../../utils/speech';

interface SpeakingReportModalProps {
  session: SavedSpeakingSession;
  accent: VoiceAccent;
  onQuickAddWord: (rawWord: string, contextSentence?: string) => Promise<void>;
  onRetryScenario?: () => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}p ${s.toString().padStart(2, '0')}s`;
}

export const SpeakingReportModal: React.FC<SpeakingReportModalProps> = ({
  session,
  accent,
  onQuickAddWord,
  onRetryScenario,
  onClose,
}) => {
  const [savedPhrases, setSavedPhrases] = useState<Record<string, boolean>>({});
  const [savingPhrase, setSavingPhrase] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);

  const report = session.report;

  const handleSavePhrase = async (phrase: string, exampleEn: string) => {
    if (savedPhrases[phrase] || savingPhrase) return;
    setSavingPhrase(phrase);
    try {
      await onQuickAddWord(phrase, exampleEn);
      setSavedPhrases((prev) => ({ ...prev, [phrase]: true }));
    } finally {
      setSavingPhrase(null);
    }
  };

  const scoreColor =
    (report?.overallScore ?? 0) >= 8
      ? 'from-emerald-500 to-teal-600'
      : (report?.overallScore ?? 0) >= 6
        ? 'from-[#1CB0F6] to-indigo-600'
        : 'from-amber-500 to-orange-600';

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về Phòng Luyện Nói
        </button>

        {onRetryScenario && (
          <button
            type="button"
            onClick={onRetryScenario}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#58CC02] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105"
          >
            <RotateCcw className="h-4 w-4" />
            Luyện lại kịch bản này
          </button>
        )}
      </div>

      {/* Hero Score Banner */}
      <div
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${scoreColor} p-6 text-white shadow-lg`}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold backdrop-blur-xs">
              <span>{session.personaAvatar}</span>
              <span>
                {session.scenarioTitle} • {session.difficulty}
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
              {report ? report.cefrBand : 'Hoàn thành buổi luyện nói 1:1'}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-white/90">
              {report
                ? report.summaryVi
                : 'Buổi đối thoại của bạn đã được lưu lại. Nhập Gemini API Key để nhận chấm điểm chi tiết theo tiêu chí bản xứ & VSTEP.'}
            </p>
          </div>

          {report && (
            <div className="flex shrink-0 flex-col items-center justify-center rounded-2xl bg-white/15 px-6 py-4 backdrop-blur-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                Tổng điểm
              </span>
              <span className="text-4xl font-black leading-none mt-1">
                {report.overallScore.toFixed(1)}
              </span>
              <span className="mt-1 text-xs font-bold text-white/80">/ 10.0</span>
            </div>
          )}
        </div>

        {/* 4 Compact Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl bg-black/15 px-3.5 py-2.5 backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/80">
              <Clock className="h-3.5 w-3.5" /> Thời lượng
            </div>
            <div className="mt-1 text-lg font-black">{formatDuration(session.durationSeconds)}</div>
          </div>
          <div className="rounded-2xl bg-black/15 px-3.5 py-2.5 backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/80">
              <Gauge className="h-3.5 w-3.5" /> Độ trôi chảy
            </div>
            <div className="mt-1 text-lg font-black">
              {session.wpm > 0 ? `${session.wpm} WPM` : `${session.totalUserWords} từ`}
            </div>
          </div>
          <div className="rounded-2xl bg-black/15 px-3.5 py-2.5 backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/80">
              <Target className="h-3.5 w-3.5" /> Nhiệm vụ
            </div>
            <div className="mt-1 text-lg font-black">
              {session.completedMissionIds.length} / {session.totalMissions}
            </div>
          </div>
          <div className="rounded-2xl bg-black/15 px-3.5 py-2.5 backdrop-blur-xs">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white/80">
              <Flame className="h-3.5 w-3.5" /> Số lượt nói
            </div>
            <div className="mt-1 text-lg font-black">
              {session.userTurnsCount} lượt ({session.totalUserWords} từ)
            </div>
          </div>
        </div>
      </div>

      {report && (
        <>
          {/* 4 Criteria Breakdown */}
          <div className="rounded-3xl border-2 border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
              <Award className="h-4.5 w-4.5 text-amber-500" />
              Phân tích 4 tiêu chí giao tiếp
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {report.criteria.map((c) => {
                const pct = Math.min(100, Math.max(0, Math.round((c.score / 10) * 100)));
                return (
                  <div
                    key={c.name}
                    className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {c.name}
                      </span>
                      <span className="rounded-lg bg-indigo-500/10 px-2 py-0.5 text-xs font-black text-indigo-600 dark:text-indigo-400">
                        {c.score.toFixed(1)}/10
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#1CB0F6] to-[#58CC02]"
                      />
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {c.commentVi}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Golden Upgrades: User Said vs Native Version */}
          {report.goldenUpgrades?.length > 0 && (
            <div className="rounded-3xl border-2 border-amber-200/80 bg-gradient-to-b from-amber-50/60 to-white p-5 shadow-xs dark:border-amber-900/50 dark:from-amber-950/20 dark:to-slate-900">
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                <Sparkles className="h-4.5 w-4.5 text-amber-500" />
                Nâng cấp vàng: Bạn nói → Người bản xứ sẽ nói
              </h3>
              <div className="mt-4 space-y-3">
                {report.goldenUpgrades.map((up, i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-amber-200/70 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/90"
                  >
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                        <div className="text-[10px] font-extrabold uppercase text-slate-400">
                          Bạn đã nói
                        </div>
                        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                          “{up.userSaid}”
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/80 p-3 dark:bg-emerald-950/30">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-400">
                            ✨ Cách nói bản xứ
                          </span>
                          <button
                            type="button"
                            onClick={() => speakTextAsync(up.nativeVersion, { accent, rate: 0.96 })}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white hover:brightness-110"
                          >
                            <Volume2 className="h-3 w-3" /> Nghe
                          </button>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                          “{up.nativeVersion}”
                        </p>
                      </div>
                    </div>
                    <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                      💡 {up.whyBetterVi}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Key Expressions with 1-click Save to SRS */}
          {report.keyExpressions?.length > 0 && (
            <div className="rounded-3xl border-2 border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  <BookmarkPlus className="h-4.5 w-4.5 text-[#1CB0F6]" />
                  Cụm từ đắt giá nên lưu vào Sổ tay SRS
                </h3>
              </div>
              <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                {report.keyExpressions.map((exp, i) => {
                  const isSaved = savedPhrases[exp.phrase];
                  return (
                    <div
                      key={i}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {exp.phrase}
                          </span>
                          <button
                            type="button"
                            onClick={() => speakTextAsync(exp.phrase, { accent })}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                            title="Nghe phát âm"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                          {exp.meaningVi}
                        </p>
                        <p className="mt-1.5 text-xs italic text-slate-600 dark:text-slate-400">
                          “{exp.exampleEn}”
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isSaved || savingPhrase === exp.phrase}
                        onClick={() => handleSavePhrase(exp.phrase, exp.exampleEn)}
                        className={`mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          isSaved
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-[#1CB0F6]/15 text-[#1899D6] hover:bg-[#1CB0F6]/25 dark:text-[#66d1ff]'
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Đã lưu vào Sổ tay SRS
                          </>
                        ) : savingPhrase === exp.phrase ? (
                          'Đang lưu...'
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5" /> Lưu vào Sổ tay SRS
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Strengths + Improvements + Next Step */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-3xl border border-emerald-200/80 bg-emerald-50/50 p-5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Điểm bạn làm rất tốt
              </h4>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {report.strengthsVi.map((s, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-emerald-500">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl border border-sky-200/80 bg-sky-50/50 p-5 dark:border-sky-900/40 dark:bg-sky-950/20">
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-sky-700 dark:text-sky-400">
                <TrendingUp className="h-4 w-4" /> Điểm nâng cấp buổi tới
              </h4>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {report.improvementsVi.map((s, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-sky-500">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
              {report.nextStepVi && (
                <div className="mt-3 rounded-xl bg-white/80 p-2.5 text-xs font-semibold text-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
                  🎯 Gợi ý kế tiếp: {report.nextStepVi}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Collapsible Full Transcript */}
      <div className="rounded-3xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setShowTranscript((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300"
        >
          <span className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-slate-400" />
            Xem lại toàn bộ hội thoại ({session.turns.length} lượt)
          </span>
          {showTranscript ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showTranscript && (
          <div className="space-y-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
            {session.turns.map((t) => (
              <div
                key={t.id}
                className={`rounded-2xl p-3.5 text-sm ${
                  t.role === 'ai'
                    ? 'bg-slate-50 text-slate-800 dark:bg-slate-800/70 dark:text-slate-100'
                    : 'bg-sky-50 text-slate-900 dark:bg-sky-950/30 dark:text-sky-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase text-slate-400">
                    {t.role === 'ai' ? `${session.personaAvatar} ${session.personaName}` : '🎙️ Bạn'}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakTextAsync(t.textEn, { accent })}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 leading-relaxed">{t.textEn}</p>
                {t.feedback?.nativeUpgradeEn && (
                  <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                    ✨ Bản xứ: “{t.feedback.nativeUpgradeEn}”
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
