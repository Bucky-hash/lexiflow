import React, { useMemo, useRef, useState } from 'react';
import {
  Headphones,
  BookOpen,
  PenTool,
  Mic,
  Upload,
  Download,
  Play,
  Trash2,
  History,
  FileCheck2,
  Clock,
  Eye,
} from 'lucide-react';
import { ExamAttemptRecord, ExamSkill, ExamType, MockExam } from '../types';
import { buildExamTemplateJson, validateImportedExam } from '../services/examStorage';
import { getVstepBandLabel } from '../utils/srs';

interface MockTestHubProps {
  exams: MockExam[];
  attempts: ExamAttemptRecord[];
  onStartExam: (exam: MockExam, skills: ExamSkill[]) => void;
  onReviewAttempt: (attempt: ExamAttemptRecord) => void;
  onImportExams: (exams: MockExam[]) => void;
  onDeleteCustomExam: (id: string) => void;
}

type HubFilter = 'all' | ExamType | 'custom' | 'history';

export const MockTestHub: React.FC<MockTestHubProps> = ({
  exams,
  attempts,
  onStartExam,
  onReviewAttempt,
  onImportExams,
  onDeleteCustomExam,
}) => {
  const [filter, setFilter] = useState<HubFilter>('all');
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(() => {
    const vstep = exams.filter((e) => e.type === 'VSTEP').length;
    const toeic = exams.filter((e) => e.type === 'TOEIC').length;
    const custom = exams.filter((e) => e.isCustom).length;
    return { all: exams.length, vstep, toeic, custom };
  }, [exams]);

  const visibleExams = useMemo(() => {
    if (filter === 'all') return exams;
    if (filter === 'custom') return exams.filter((e) => e.isCustom);
    if (filter === 'VSTEP' || filter === 'TOEIC') return exams.filter((e) => e.type === filter);
    return [];
  }, [exams, filter]);

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImportSuccess('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid = validateImportedExam(parsed);
      if (valid.length === 0) {
        setImportError(
          'File JSON không đúng định dạng đề thi. Hãy tải file mẫu JSON để xem cấu trúc chuẩn.'
        );
      } else {
        onImportExams(valid);
        setImportSuccess(`Đã import thành công ${valid.length} đề thi mới!`);
      }
    } catch {
      setImportError('Không thể đọc file JSON. Vui lòng kiểm tra lại cú pháp JSON.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([buildExamTemplateJson()], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lexiflow-exam-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const countMcq = (exam: MockExam) => {
    const l = exam.listening.sections.reduce((s, sec) => s + sec.questions.length, 0);
    const r = exam.reading.passages.reduce((s, p) => s + p.questions.length, 0);
    return { l, r, w: exam.writing.tasks.length, s: exam.speaking.tasks.length };
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0f2942]/10 px-3 py-1 text-xs font-extrabold text-[#0f2942] dark:bg-sky-500/20 dark:text-sky-300">
            <FileCheck2 className="h-3.5 w-3.5" />
            Phòng thi máy tính mô phỏng thật (CBT) — VSTEP & TOEIC
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
            Thư viện đề thi VSTEP & TOEIC ({exams.length} đề chính thức)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Mô phỏng phòng thi máy tính chuẩn • Kiểm tra tai nghe/micro • Nghe 1 lần • Split-screen Reading/Writing • AI chấm Viết & Nói
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Mẫu JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 py-2.5 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Import đề thi (.json)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>
      </div>

      {importError && (
        <div className="rounded-2xl bg-[#FF4B4B]/10 px-4 py-3 text-xs font-bold text-[#EA2B2B] dark:text-[#ff6b6b]">
          {importError}
        </div>
      )}
      {importSuccess && (
        <div className="rounded-2xl bg-[#58CC02]/15 px-4 py-3 text-xs font-bold text-[#46A302] dark:text-[#89e219]">
          {importSuccess}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `Tất cả (${counts.all})` },
            { id: 'VSTEP', label: `VSTEP (${counts.vstep})` },
            { id: 'TOEIC', label: `TOEIC (${counts.toeic})` },
            { id: 'custom', label: `Đề tự Import (${counts.custom})` },
            { id: 'history', label: `Lịch sử thi (${attempts.length})` },
          ] as { id: HubFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-2xl border-2 px-4 py-2 text-xs font-extrabold transition ${
              filter === tab.id
                ? 'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter === 'history' ? (
        <div className="space-y-3">
          {attempts.length === 0 ? (
            <div className="rounded-3xl border-2 border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Bạn chưa hoàn thành bài thi thử nào. Hãy chọn một đề VSTEP hoặc TOEIC để bắt đầu!
            </div>
          ) : (
            attempts.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold text-white ${
                        att.examType === 'VSTEP' ? 'bg-[#58CC02]' : 'bg-[#1CB0F6]'
                      }`}
                    >
                      {att.examType}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {att.examTitle}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <History className="h-3.5 w-3.5" />
                      {new Date(att.submittedAt).toLocaleString('vi-VN')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.max(1, Math.round(att.durationSeconds / 60))} phút
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                  {att.overallVstepScore !== undefined && att.overallVstepScore !== null && (
                    <span
                      className={`rounded-xl px-3 py-1.5 ${getVstepBandLabel(att.overallVstepScore).color}`}
                    >
                      Tổng VSTEP: {att.overallVstepScore.toFixed(1)} ({getVstepBandLabel(att.overallVstepScore).band})
                    </span>
                  )}
                  {att.listeningScore !== null && (
                    <span className="rounded-xl bg-[#1CB0F6]/15 px-3 py-1.5 text-[#1899D6]">
                      Nghe: {att.listeningCorrect}/{att.listeningTotal} ({att.listeningScore})
                    </span>
                  )}
                  {att.readingScore !== null && (
                    <span className="rounded-xl bg-[#58CC02]/15 px-3 py-1.5 text-[#46A302]">
                      Đọc: {att.readingCorrect}/{att.readingTotal} ({att.readingScore})
                    </span>
                  )}
                  {att.writingAvgScore !== null && (
                    <span className="rounded-xl bg-[#CE82FF]/20 px-3 py-1.5 text-purple-700 dark:text-purple-300">
                      Viết AI: {att.writingAvgScore}
                    </span>
                  )}
                  {att.speakingAvgScore !== null && (
                    <span className="rounded-xl bg-[#FF9600]/15 px-3 py-1.5 text-[#CC7800]">
                      Nói AI: {att.speakingAvgScore}
                    </span>
                  )}
                  {att.answers && (
                    <button
                      type="button"
                      onClick={() => onReviewAttempt(att)}
                      className="inline-flex items-center gap-1 rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:border-[#1CB0F6] hover:text-[#1899D6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Xem lại bài
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleExams.map((exam) => {
            const c = countMcq(exam);
            return (
              <div
                key={exam.id}
                className="flex flex-col justify-between rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#1CB0F6] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#1CB0F6]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold text-white ${
                          exam.type === 'VSTEP' ? 'bg-[#58CC02]' : 'bg-[#1CB0F6]'
                        }`}
                      >
                        {exam.type}
                      </span>
                      <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {exam.year}
                      </span>
                      {exam.isCustom && (
                        <span className="rounded-xl bg-[#FF9600]/15 px-2.5 py-1 text-[11px] font-extrabold text-[#CC7800]">
                          Tự Import
                        </span>
                      )}
                    </div>
                    {exam.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Xóa đề "${exam.title}"?`)) onDeleteCustomExam(exam.id);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        title="Xóa đề tự import"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
                    {exam.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {exam.description}
                  </p>

                  <div className="mt-3.5 grid grid-cols-4 gap-2 text-center text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <div className={`rounded-xl py-1.5 ${c.l > 0 ? 'bg-slate-50 dark:bg-slate-800/70' : 'bg-slate-50/40 text-slate-400 dark:bg-slate-800/30 dark:text-slate-600'}`}>
                      🎧 {c.l} câu
                    </div>
                    <div className={`rounded-xl py-1.5 ${c.r > 0 ? 'bg-slate-50 dark:bg-slate-800/70' : 'bg-slate-50/40 text-slate-400 dark:bg-slate-800/30 dark:text-slate-600'}`}>
                      📖 {c.r} câu
                    </div>
                    <div className={`rounded-xl py-1.5 ${c.w > 0 ? 'bg-slate-50 dark:bg-slate-800/70' : 'bg-slate-50/40 text-slate-400 dark:bg-slate-800/30 dark:text-slate-600'}`}>
                      ✍️ {c.w} bài
                    </div>
                    <div className={`rounded-xl py-1.5 ${c.s > 0 ? 'bg-slate-50 dark:bg-slate-800/70' : 'bg-slate-50/40 text-slate-400 dark:bg-slate-800/30 dark:text-slate-600'}`}>
                      🎙️ {c.s} phần
                    </div>
                  </div>
                </div>

                {(() => {
                  const availableSkills: ExamSkill[] = [];
                  if (c.l > 0) availableSkills.push('listening');
                  if (c.r > 0) availableSkills.push('reading');
                  if (c.w > 0) availableSkills.push('writing');
                  if (c.s > 0) availableSkills.push('speaking');
                  const mainLabel =
                    availableSkills.length === 4
                      ? 'Vào phòng thi Full 4 Kỹ năng'
                      : availableSkills.includes('listening') && availableSkills.includes('reading')
                        ? 'Vào phòng thi Listening & Reading'
                        : availableSkills.includes('speaking') && availableSkills.includes('writing')
                          ? 'Vào phòng thi Speaking & Writing'
                          : 'Vào phòng thi';

                  return (
                    <div className="mt-4 space-y-2 border-t-2 border-slate-100 pt-4 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={availableSkills.length === 0}
                        onClick={() => onStartExam(exam, availableSkills)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#0a1d30] bg-[#0f2942] py-3 text-xs font-extrabold tracking-wide text-white uppercase transition hover:bg-[#173b5e] active:translate-y-[2px] active:border-b-0 disabled:opacity-40"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        {mainLabel}
                      </button>

                      <div className="grid grid-cols-4 gap-1.5">
                        <button
                          type="button"
                          disabled={c.l === 0}
                          onClick={() => onStartExam(exam, ['listening'])}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border-2 border-slate-200 bg-white py-2 text-[11px] font-extrabold text-slate-700 hover:border-[#1CB0F6] hover:text-[#1899D6] disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Headphones className="h-3.5 w-3.5" />
                          Nghe
                        </button>
                        <button
                          type="button"
                          disabled={c.r === 0}
                          onClick={() => onStartExam(exam, ['reading'])}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border-2 border-slate-200 bg-white py-2 text-[11px] font-extrabold text-slate-700 hover:border-[#58CC02] hover:text-[#46A302] disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Đọc
                        </button>
                        <button
                          type="button"
                          disabled={c.w === 0}
                          onClick={() => onStartExam(exam, ['writing'])}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border-2 border-slate-200 bg-white py-2 text-[11px] font-extrabold text-slate-700 hover:border-[#CE82FF] hover:text-purple-600 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <PenTool className="h-3.5 w-3.5" />
                          Viết
                        </button>
                        <button
                          type="button"
                          disabled={c.s === 0}
                          onClick={() => onStartExam(exam, ['speaking'])}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border-2 border-slate-200 bg-white py-2 text-[11px] font-extrabold text-slate-700 hover:border-[#FF9600] hover:text-[#CC7800] disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Mic className="h-3.5 w-3.5" />
                          Nói
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
