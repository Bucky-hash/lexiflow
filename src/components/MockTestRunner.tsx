import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Flag,
  Volume2,
  Square,
  Mic,
  MicOff,
  CheckCircle2,
  XCircle,
  Sparkles,
  Loader2,
  Send,
  Headphones,
  BookOpen,
  PenTool,
} from 'lucide-react';
import {
  AiSkillFeedback,
  ExamAttemptRecord,
  ExamSkill,
  MockExam,
  VoiceAccent,
} from '../types';
import { speakText } from '../utils/speech';
import { gradeSpeakingTask, gradeWritingTask } from '../services/gemini';

interface MockTestRunnerProps {
  exam: MockExam;
  skills: ExamSkill[];
  accent: VoiceAccent;
  geminiApiKey: string;
  geminiModel: string;
  onSaveAttempt: (attempt: ExamAttemptRecord) => void;
  onExit: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function formatTimer(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function calcMcqScaleScore(correct: number, total: number, examType: 'VSTEP' | 'TOEIC'): number {
  if (total === 0) return 0;
  if (examType === 'VSTEP') {
    return Math.round((correct / total) * 10 * 10) / 10;
  }
  return Math.round((correct / total) * 495);
}

export const MockTestRunner: React.FC<MockTestRunnerProps> = ({
  exam,
  skills,
  accent,
  geminiApiKey,
  geminiModel,
  onSaveAttempt,
  onExit,
}) => {
  const [activeSkill, setActiveSkill] = useState<ExamSkill>(skills[0]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [writingTexts, setWritingTexts] = useState<Record<string, string>>({});
  const [speakingTexts, setSpeakingTexts] = useState<Record<string, string>>({});
  const [playingSectionId, setPlayingSectionId] = useState<string | null>(null);
  const [audioRate, setAudioRate] = useState<number>(1.0);
  const [recordingTaskId, setRecordingTaskId] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const totalInitialMinutes = useMemo(() => {
    let mins = 0;
    if (skills.includes('listening')) mins += exam.listening.durationMinutes;
    if (skills.includes('reading')) mins += exam.reading.durationMinutes;
    if (skills.includes('writing')) mins += exam.writing.durationMinutes;
    if (skills.includes('speaking')) mins += exam.speaking.durationMinutes;
    return Math.max(5, mins);
  }, [exam, skills]);

  const [secondsLeft, setSecondsLeft] = useState(totalInitialMinutes * 60);
  const [startedAt] = useState(() => Date.now());
  const [submitted, setSubmitted] = useState(false);

  const [aiGrading, setAiGrading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [writingFeedback, setWritingFeedback] = useState<Record<string, AiSkillFeedback>>({});
  const [speakingFeedback, setSpeakingFeedback] = useState<Record<string, AiSkillFeedback>>({});

  useEffect(() => {
    if (submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [submitted]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop();
    };
  }, []);

  const listeningQuestions = useMemo(
    () => exam.listening.sections.flatMap((s) => s.questions),
    [exam]
  );
  const readingQuestions = useMemo(
    () => exam.reading.passages.flatMap((p) => p.questions),
    [exam]
  );

  const toggleFlag = (qId: string) => {
    setFlagged((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const handlePlayTranscript = (sectionId: string, transcript: string) => {
    if (playingSectionId === sectionId) {
      window.speechSynthesis?.cancel();
      setPlayingSectionId(null);
      return;
    }
    setPlayingSectionId(sectionId);
    speakText(transcript, accent, audioRate);
  };

  const toggleRecording = (taskId: string) => {
    if (recordingTaskId === taskId) {
      recognitionRef.current?.stop();
      setRecordingTaskId(null);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert(
        'Trình duyệt hiện tại không hỗ trợ nhận diện giọng nói tự động. Bạn vẫn có thể gõ trực tiếp bài nói của mình vào khung bên dưới để AI chấm điểm.'
      );
      return;
    }

    recognitionRef.current?.stop();
    const rec = new SpeechRec();
    rec.lang = accent;
    rec.continuous = true;
    rec.interimResults = true;

    const baseText = speakingTexts[taskId] ? `${speakingTexts[taskId].trim()} ` : '';
    rec.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + ' ';
      }
      setSpeakingTexts((prev) => ({
        ...prev,
        [taskId]: (baseText + combined).trim(),
      }));
    };
    rec.onerror = () => setRecordingTaskId(null);
    rec.onend = () => setRecordingTaskId(null);

    recognitionRef.current = rec;
    setRecordingTaskId(taskId);
    rec.start();
  };

  const runAiGrading = async () => {
    if (!geminiApiKey) {
      setAiError('Vui lòng nhập Gemini API Key trong trang Cài đặt để AI chấm phần Viết & Nói.');
      return { wAvg: null as number | null, sAvg: null as number | null };
    }
    setAiGrading(true);
    setAiError('');
    const wResults: Record<string, AiSkillFeedback> = {};
    const sResults: Record<string, AiSkillFeedback> = {};

    try {
      if (skills.includes('writing')) {
        for (const task of exam.writing.tasks) {
          const text = (writingTexts[task.id] || '').trim();
          if (text.length >= 15) {
            wResults[task.id] = await gradeWritingTask(
              exam.type,
              task,
              text,
              geminiApiKey,
              geminiModel
            );
          }
        }
      }
      if (skills.includes('speaking')) {
        for (const task of exam.speaking.tasks) {
          const text = (speakingTexts[task.id] || '').trim();
          if (text.length >= 10) {
            sResults[task.id] = await gradeSpeakingTask(
              exam.type,
              task,
              text,
              geminiApiKey,
              geminiModel
            );
          }
        }
      }
      setWritingFeedback(wResults);
      setSpeakingFeedback(sResults);

      const wScores = Object.values(wResults).map((r) => r.score);
      const sScores = Object.values(sResults).map((r) => r.score);
      const wAvg =
        wScores.length > 0
          ? Math.round((wScores.reduce((a, b) => a + b, 0) / wScores.length) * 10) / 10
          : null;
      const sAvg =
        sScores.length > 0
          ? Math.round((sScores.reduce((a, b) => a + b, 0) / sScores.length) * 10) / 10
          : null;
      return { wAvg, sAvg };
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini AI chấm bài.');
      return { wAvg: null, sAvg: null };
    } finally {
      setAiGrading(false);
    }
  };

  const mcqStats = useMemo(() => {
    const lCorrect = listeningQuestions.filter((q) => answers[q.id] === q.answer).length;
    const rCorrect = readingQuestions.filter((q) => answers[q.id] === q.answer).length;
    return {
      lCorrect,
      lTotal: listeningQuestions.length,
      lScore: skills.includes('listening')
        ? calcMcqScaleScore(lCorrect, listeningQuestions.length, exam.type)
        : null,
      rCorrect,
      rTotal: readingQuestions.length,
      rScore: skills.includes('reading')
        ? calcMcqScaleScore(rCorrect, readingQuestions.length, exam.type)
        : null,
    };
  }, [answers, listeningQuestions, readingQuestions, skills, exam.type]);

  const handleSubmit = async () => {
    if (
      !submitted &&
      !confirm('Bạn chắc chắn muốn nộp bài và xem điểm + phân tích đáp án?')
    ) {
      return;
    }
    window.speechSynthesis?.cancel();
    recognitionRef.current?.stop();
    setPlayingSectionId(null);
    setRecordingTaskId(null);
    setSubmitted(true);

    let wAvg: number | null = null;
    let sAvg: number | null = null;
    const hasSubjective =
      (skills.includes('writing') &&
        Object.values(writingTexts).some((t) => t.trim().length >= 15)) ||
      (skills.includes('speaking') &&
        Object.values(speakingTexts).some((t) => t.trim().length >= 10));

    if (hasSubjective && geminiApiKey) {
      const graded = await runAiGrading();
      wAvg = graded.wAvg;
      sAvg = graded.sAvg;
    }

    onSaveAttempt({
      id: `att-${Date.now()}`,
      examId: exam.id,
      examTitle: exam.title,
      examType: exam.type,
      skillsTaken: skills,
      submittedAt: Date.now(),
      durationSeconds: Math.round((Date.now() - startedAt) / 1000),
      listeningCorrect: mcqStats.lCorrect,
      listeningTotal: mcqStats.lTotal,
      listeningScore: mcqStats.lScore,
      readingCorrect: mcqStats.rCorrect,
      readingTotal: mcqStats.rTotal,
      readingScore: mcqStats.rScore,
      writingAvgScore: wAvg,
      speakingAvgScore: sAvg,
    });
  };

  const skillMeta: Record<ExamSkill, { label: string; icon: React.FC<{ className?: string }> }> = {
    listening: { label: 'Listening', icon: Headphones },
    reading: { label: 'Reading', icon: BookOpen },
    writing: { label: 'Writing', icon: PenTool },
    speaking: { label: 'Speaking', icon: Mic },
  };

  const scrollToQuestion = (qId: string, skill: ExamSkill) => {
    setActiveSkill(skill);
    setTimeout(() => {
      document.getElementById(`q-${qId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const renderAiFeedbackCard = (fb: AiSkillFeedback) => (
    <div className="mt-4 space-y-4 rounded-2xl border-2 border-[#CE82FF]/40 bg-purple-50/40 p-4 dark:border-purple-900 dark:bg-purple-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#CE82FF]" />
          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
            Đánh giá chi tiết từ Gemini AI
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-[#58CC02] px-3 py-1 text-sm font-extrabold text-white">
            {fb.score} / {fb.maxScore}
          </span>
          <span className="rounded-xl bg-[#1CB0F6] px-2.5 py-1 text-xs font-extrabold text-white">
            {fb.bandLevel}
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        {fb.overallComment}
      </p>

      {fb.criteria?.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {fb.criteria.map((c, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>{c.name}</span>
                <span className="text-[#46A302] dark:text-[#89e219]">{c.score}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{c.comment}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {fb.strengths?.length > 0 && (
          <div className="rounded-xl bg-[#58CC02]/10 p-3">
            <div className="text-xs font-extrabold text-[#46A302]">Điểm mạnh</div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
              {fb.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {fb.improvements?.length > 0 && (
          <div className="rounded-xl bg-[#FF9600]/10 p-3">
            <div className="text-xs font-extrabold text-[#CC7800]">Cần cải thiện</div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
              {fb.improvements.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {fb.corrections?.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
            Sửa lỗi ngữ pháp & diễn đạt:
          </div>
          {fb.corrections.map((cor, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="text-[#EA2B2B] line-through">{cor.original}</div>
              <div className="font-bold text-[#46A302] dark:text-[#89e219]">→ {cor.fixed}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{cor.reason}</div>
            </div>
          ))}
        </div>
      )}

      {fb.sampleUpgrade && (
        <div className="rounded-xl border border-[#1CB0F6]/40 bg-[#1CB0F6]/5 p-3">
          <div className="text-xs font-extrabold text-[#1899D6]">Bài mẫu nâng cấp (B2–C1)</div>
          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {fb.sampleUpgrade}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-200 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!submitted && !confirm('Thoát phòng thi hiện tại? Bài làm chưa nộp sẽ bị mất.')) {
                return;
              }
              onExit();
            }}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="text-xs font-extrabold text-slate-900 sm:text-sm dark:text-white">
              {exam.title}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">
              {exam.type} • {submitted ? 'Chế độ xem điểm & đáp án' : 'Đang làm bài thi'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {!submitted && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-extrabold ${
                secondsLeft < 180
                  ? 'bg-[#FF4B4B]/15 text-[#EA2B2B]'
                  : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </div>
          )}

          {!submitted ? (
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-4 py-2 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
            >
              <Send className="h-3.5 w-3.5" />
              Nộp bài
            </button>
          ) : (
            <button
              type="button"
              onClick={onExit}
              className="rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 py-2 text-xs font-extrabold text-white uppercase"
            >
              Về danh sách đề
            </button>
          )}
        </div>
      </div>

      {submitted && (
        <div className="rounded-3xl border-2 border-[#58CC02]/40 bg-white p-5 shadow-xs dark:border-[#58CC02]/30 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Kết quả bài thi thử
              </h3>
              <p className="text-xs text-slate-500">
                Chọn từng tab kỹ năng bên dưới để xem transcript, đáp án giải thích và nhận xét AI.
              </p>
            </div>
            {(skills.includes('writing') || skills.includes('speaking')) && (
              <button
                type="button"
                disabled={aiGrading}
                onClick={runAiGrading}
                className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 py-2.5 text-xs font-extrabold text-white uppercase transition hover:brightness-105 disabled:opacity-50"
              >
                {aiGrading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gemini AI đang chấm...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Chấm lại Viết & Nói bằng AI
                  </>
                )}
              </button>
            )}
          </div>

          {aiError && (
            <div className="mt-3 rounded-xl bg-[#FF4B4B]/10 px-3.5 py-2 text-xs font-bold text-[#EA2B2B]">
              {aiError}
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {skills.includes('listening') && (
              <div className="rounded-2xl border-2 border-[#1CB0F6]/30 bg-[#1CB0F6]/10 p-3.5">
                <div className="text-xs font-bold text-[#1899D6]">Listening</div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {mcqStats.lScore}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    / {exam.type === 'VSTEP' ? '10' : '495'}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Đúng {mcqStats.lCorrect} / {mcqStats.lTotal} câu
                </div>
              </div>
            )}

            {skills.includes('reading') && (
              <div className="rounded-2xl border-2 border-[#58CC02]/30 bg-[#58CC02]/10 p-3.5">
                <div className="text-xs font-bold text-[#46A302]">Reading</div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {mcqStats.rScore}{' '}
                  <span className="text-xs font-semibold text-slate-500">
                    / {exam.type === 'VSTEP' ? '10' : '495'}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Đúng {mcqStats.rCorrect} / {mcqStats.rTotal} câu
                </div>
              </div>
            )}

            {skills.includes('writing') && (
              <div className="rounded-2xl border-2 border-[#CE82FF]/40 bg-[#CE82FF]/10 p-3.5">
                <div className="text-xs font-bold text-purple-700 dark:text-purple-300">
                  Writing (AI)
                </div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {Object.keys(writingFeedback).length > 0
                    ? Math.round(
                        (Object.values(writingFeedback).reduce((a, b) => a + b.score, 0) /
                          Object.values(writingFeedback).length) *
                          10
                      ) / 10
                    : '—'}
                </div>
                <div className="text-xs text-slate-500">
                  {Object.keys(writingFeedback).length}/{exam.writing.tasks.length} bài đã chấm
                </div>
              </div>
            )}

            {skills.includes('speaking') && (
              <div className="rounded-2xl border-2 border-[#FF9600]/30 bg-[#FF9600]/10 p-3.5">
                <div className="text-xs font-bold text-[#CC7800]">Speaking (AI)</div>
                <div className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {Object.keys(speakingFeedback).length > 0
                    ? Math.round(
                        (Object.values(speakingFeedback).reduce((a, b) => a + b.score, 0) /
                          Object.values(speakingFeedback).length) *
                          10
                      ) / 10
                    : '—'}
                </div>
                <div className="text-xs text-slate-500">
                  {Object.keys(speakingFeedback).length}/{exam.speaking.tasks.length} phần đã chấm
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {skills.map((sk) => {
          const MetaIcon = skillMeta[sk].icon;
          return (
            <button
              key={sk}
              type="button"
              onClick={() => setActiveSkill(sk)}
              className={`inline-flex items-center gap-2 rounded-2xl border-2 px-4 py-2 text-xs font-extrabold transition ${
                activeSkill === sk
                  ? 'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <MetaIcon className="h-4 w-4" />
              {skillMeta[sk].label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-4">
        <div className="space-y-5 lg:col-span-3">
          {activeSkill === 'listening' && (
            <div className="space-y-5">
              {exam.listening.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {sec.title}
                      </h3>
                      <p className="text-xs text-slate-500">{sec.instruction}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={audioRate}
                        onChange={(e) => setAudioRate(Number(e.target.value))}
                        className="rounded-xl border-2 border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value={1.0}>1.0x</option>
                        <option value={0.85}>0.85x</option>
                        <option value={0.7}>0.7x</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handlePlayTranscript(sec.id, sec.transcript)}
                        className={`inline-flex items-center gap-1.5 rounded-2xl border-b-4 px-4 py-2 text-xs font-extrabold text-white uppercase transition ${
                          playingSectionId === sec.id
                            ? 'border-[#EA2B2B] bg-[#FF4B4B]'
                            : 'border-[#1899D6] bg-[#1CB0F6]'
                        }`}
                      >
                        {playingSectionId === sec.id ? (
                          <>
                            <Square className="h-3.5 w-3.5 fill-current" />
                            Dừng nghe
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-4 w-4" />
                            Nghe đoạn audio
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {sec.audioUrl && (
                    <audio controls src={sec.audioUrl} className="mt-3 w-full" />
                  )}

                  {submitted && (
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                      <div className="mb-1 font-extrabold text-[#1899D6]">Transcript (Lời thoại):</div>
                      {sec.transcript}
                    </div>
                  )}

                  <div className="mt-4 space-y-4">
                    {sec.questions.map((q, qIdx) => {
                      const chosen = answers[q.id];
                      return (
                        <div
                          id={`q-${q.id}`}
                          key={q.id}
                          className="rounded-2xl border-2 border-slate-100 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              Câu {qIdx + 1}. {q.question}
                            </p>
                            {!submitted && (
                              <button
                                type="button"
                                onClick={() => toggleFlag(q.id)}
                                className={`rounded-lg p-1.5 ${
                                  flagged[q.id]
                                    ? 'bg-[#FF9600]/20 text-[#CC7800]'
                                    : 'text-slate-400 hover:bg-slate-200/60'
                                }`}
                                title="Đánh dấu xem lại"
                              >
                                <Flag className="h-4 w-4" />
                              </button>
                            )}
                          </div>

                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {q.options.map((opt, optIdx) => {
                              const letter = String.fromCharCode(65 + optIdx);
                              const isSelected = chosen === optIdx;
                              const isAnswer = q.answer === optIdx;
                              let cls =
                                'border-slate-200 bg-white text-slate-700 hover:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
                              if (!submitted && isSelected) {
                                cls =
                                  'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:text-[#66d1ff]';
                              } else if (submitted) {
                                if (isAnswer) {
                                  cls =
                                    'border-[#58CC02] bg-[#58CC02]/15 text-[#46A302] dark:text-[#89e219]';
                                } else if (isSelected && !isAnswer) {
                                  cls =
                                    'border-[#FF4B4B] bg-[#FF4B4B]/15 text-[#EA2B2B] dark:text-[#ff6b6b]';
                                }
                              }

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={submitted}
                                  onClick={() =>
                                    setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                  }
                                  className={`flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-bold transition ${cls}`}
                                >
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/30 text-[11px] font-extrabold">
                                    {letter}
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>

                          {submitted && (
                            <div className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {chosen === q.answer ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#58CC02]" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF4B4B]" />
                              )}
                              <span>
                                <strong>Giải thích:</strong> {q.explanation}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSkill === 'reading' && (
            <div className="space-y-6">
              {exam.reading.passages.map((passage) => (
                <div
                  key={passage.id}
                  className="grid gap-4 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="max-h-[540px] overflow-y-auto rounded-2xl bg-slate-50 p-4 md:pr-5 dark:bg-slate-800/50">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {passage.title}
                    </h3>
                    <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {passage.content}
                    </div>
                  </div>

                  <div className="max-h-[540px] space-y-4 overflow-y-auto pr-1">
                    {passage.questions.map((q, qIdx) => {
                      const chosen = answers[q.id];
                      return (
                        <div
                          id={`q-${q.id}`}
                          key={q.id}
                          className="rounded-2xl border-2 border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-extrabold text-slate-900 sm:text-sm dark:text-white">
                              Câu {qIdx + 1}. {q.question}
                            </p>
                            {!submitted && (
                              <button
                                type="button"
                                onClick={() => toggleFlag(q.id)}
                                className={`rounded-lg p-1 ${
                                  flagged[q.id]
                                    ? 'bg-[#FF9600]/20 text-[#CC7800]'
                                    : 'text-slate-400 hover:bg-slate-200/60'
                                }`}
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="mt-2.5 space-y-2">
                            {q.options.map((opt, optIdx) => {
                              const letter = String.fromCharCode(65 + optIdx);
                              const isSelected = chosen === optIdx;
                              const isAnswer = q.answer === optIdx;
                              let cls =
                                'border-slate-200 bg-white text-slate-700 hover:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
                              if (!submitted && isSelected) {
                                cls =
                                  'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:text-[#66d1ff]';
                              } else if (submitted) {
                                if (isAnswer) {
                                  cls =
                                    'border-[#58CC02] bg-[#58CC02]/15 text-[#46A302] dark:text-[#89e219]';
                                } else if (isSelected && !isAnswer) {
                                  cls =
                                    'border-[#FF4B4B] bg-[#FF4B4B]/15 text-[#EA2B2B] dark:text-[#ff6b6b]';
                                }
                              }

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={submitted}
                                  onClick={() =>
                                    setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                  }
                                  className={`flex w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-xs font-bold transition ${cls}`}
                                >
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current/30 text-[10px] font-extrabold">
                                    {letter}
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>

                          {submitted && (
                            <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {chosen === q.answer ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#58CC02]" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF4B4B]" />
                              )}
                              <span>
                                <strong>Giải thích:</strong> {q.explanation}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSkill === 'writing' && (
            <div className="space-y-5">
              {exam.writing.tasks.map((task) => {
                const text = writingTexts[task.id] || '';
                const wc = countWords(text);
                const fb = writingFeedback[task.id];
                return (
                  <div
                    key={task.id}
                    className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {task.title}
                      </h3>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                          wc >= task.minWords
                            ? 'bg-[#58CC02]/15 text-[#46A302]'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {wc} / {task.minWords} từ
                      </span>
                    </div>

                    <div className="mt-3 whitespace-pre-line rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                      {task.prompt}
                    </div>
                    {task.tips && (
                      <p className="mt-2 text-xs font-semibold text-[#1899D6]">
                        💡 Mẹo làm bài: {task.tips}
                      </p>
                    )}

                    <textarea
                      rows={9}
                      disabled={submitted}
                      value={text}
                      onChange={(e) =>
                        setWritingTexts((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                      placeholder="Nhập bài viết tiếng Anh của bạn vào đây..."
                      className="mt-3 w-full rounded-2xl border-2 border-slate-200 bg-white p-4 text-sm leading-relaxed outline-none focus:border-[#1CB0F6] disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-900"
                    />

                    {fb && renderAiFeedbackCard(fb)}
                  </div>
                );
              })}
            </div>
          )}

          {activeSkill === 'speaking' && (
            <div className="space-y-5">
              {exam.speaking.tasks.map((task) => {
                const text = speakingTexts[task.id] || '';
                const isRec = recordingTaskId === task.id;
                const fb = speakingFeedback[task.id];
                return (
                  <div
                    key={task.id}
                    className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {task.title}
                      </h3>
                      <span className="rounded-full bg-[#FF9600]/15 px-3 py-1 text-xs font-extrabold text-[#CC7800]">
                        Chuẩn bị {task.prepSeconds}s • Nói {task.speakSeconds}s
                      </span>
                    </div>

                    <div className="mt-3 whitespace-pre-line rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                      {task.prompt}
                    </div>

                    {task.bullets && task.bullets.length > 0 && (
                      <ul className="mt-2.5 flex flex-wrap gap-2">
                        {task.bullets.map((b, i) => (
                          <li
                            key={i}
                            className="rounded-xl bg-[#1CB0F6]/10 px-3 py-1 text-xs font-bold text-[#1899D6]"
                          >
                            • {b}
                          </li>
                        ))}
                      </ul>
                    )}

                    {!submitted && (
                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => toggleRecording(task.id)}
                          className={`inline-flex items-center gap-2 rounded-2xl border-b-4 px-5 py-2.5 text-xs font-extrabold text-white uppercase transition ${
                            isRec
                              ? 'animate-pulse border-[#EA2B2B] bg-[#FF4B4B]'
                              : 'border-[#46A302] bg-[#58CC02]'
                          }`}
                        >
                          {isRec ? (
                            <>
                              <MicOff className="h-4 w-4" />
                              Dừng thu âm
                            </>
                          ) : (
                            <>
                              <Mic className="h-4 w-4" />
                              Bấm để Nói (Micro)
                            </>
                          )}
                        </button>
                        <span className="text-xs text-slate-400">
                          {isRec
                            ? 'Đang nghe và chuyển giọng nói sang văn bản...'
                            : 'Giọng nói sẽ tự động chuyển thành chữ (có thể chỉnh sửa trước khi nộp).'}
                        </span>
                      </div>
                    )}

                    <textarea
                      rows={5}
                      disabled={submitted}
                      value={text}
                      onChange={(e) =>
                        setSpeakingTexts((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                      placeholder="Bản ghi lời nói của bạn sẽ hiện ở đây (hoặc gõ trực tiếp để AI chấm)..."
                      className="mt-3 w-full rounded-2xl border-2 border-slate-200 bg-white p-3.5 text-sm leading-relaxed outline-none focus:border-[#1CB0F6] disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-900"
                    />

                    {fb && renderAiFeedbackCard(fb)}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <aside className="h-fit space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-4 shadow-xs lg:sticky lg:top-24 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-extrabold text-slate-900 uppercase dark:text-white">
            Bảng câu hỏi (Study4 Palette)
          </div>

          {skills.includes('listening') && listeningQuestions.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-bold text-slate-500">Listening</div>
              <div className="grid grid-cols-5 gap-1.5">
                {listeningQuestions.map((q, idx) => {
                  const answered = answers[q.id] !== undefined;
                  const isCorrect = submitted && answers[q.id] === q.answer;
                  const isFlag = flagged[q.id];
                  let cls =
                    'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
                  if (submitted) {
                    cls = isCorrect
                      ? 'border-[#58CC02] bg-[#58CC02] text-white'
                      : 'border-[#FF4B4B] bg-[#FF4B4B] text-white';
                  } else if (isFlag) {
                    cls = 'border-[#FF9600] bg-[#FF9600] text-white';
                  } else if (answered) {
                    cls = 'border-[#1CB0F6] bg-[#1CB0F6] text-white';
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => scrollToQuestion(q.id, 'listening')}
                      className={`h-8 rounded-lg border text-xs font-extrabold transition hover:scale-105 ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {skills.includes('reading') && readingQuestions.length > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-bold text-slate-500">Reading</div>
              <div className="grid grid-cols-5 gap-1.5">
                {readingQuestions.map((q, idx) => {
                  const answered = answers[q.id] !== undefined;
                  const isCorrect = submitted && answers[q.id] === q.answer;
                  const isFlag = flagged[q.id];
                  let cls =
                    'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
                  if (submitted) {
                    cls = isCorrect
                      ? 'border-[#58CC02] bg-[#58CC02] text-white'
                      : 'border-[#FF4B4B] bg-[#FF4B4B] text-white';
                  } else if (isFlag) {
                    cls = 'border-[#FF9600] bg-[#FF9600] text-white';
                  } else if (answered) {
                    cls = 'border-[#1CB0F6] bg-[#1CB0F6] text-white';
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => scrollToQuestion(q.id, 'reading')}
                      className={`h-8 rounded-lg border text-xs font-extrabold transition hover:scale-105 ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-[#1CB0F6]" /> Đã chọn đáp án
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-[#FF9600]" /> Đã gắn cờ xem lại
            </div>
            {submitted && (
              <>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded bg-[#58CC02]" /> Đúng
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded bg-[#FF4B4B]" /> Sai
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
