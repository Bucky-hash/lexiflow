import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Maximize2,
  Minimize2,
  ShieldCheck,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  FileText,
  Award,
  Check,
  UserCheck,
  Volume1,
  BookmarkPlus,
  Highlighter,
  Search,
} from 'lucide-react';
import {
  AiSkillFeedback,
  ExamAttemptRecord,
  ExamSkill,
  MockExam,
  VoiceAccent,
  WrongQuestionRecord,
} from '../types';
import { speakText } from '../utils/speech';
import { roundVstepScore } from '../utils/srs';
import { gradeSpeakingTask, gradeWritingTask, hasUsableAi } from '../services/gemini';

interface MockTestRunnerProps {
  exam: MockExam;
  skills: ExamSkill[];
  accent: VoiceAccent;
  geminiApiKey: string;
  geminiModel: string;
  initialAttempt?: ExamAttemptRecord;
  onSaveAttempt: (attempt: ExamAttemptRecord) => void;
  onRecordWrongQuestions: (
    wrongItems: Omit<WrongQuestionRecord, 'wrongCount' | 'lastMissedAt'>[]
  ) => void;
  onQuickAddWord: (rawWord: string, contextSentence?: string) => Promise<void>;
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

type ExamPhase = 'lobby' | 'running' | 'submitted';
type ExamMode = 'real' | 'practice';
type FontScale = 'sm' | 'md' | 'lg';
type SpeakingTimerPhase = 'idle' | 'prep' | 'speak' | 'done';

function formatTimer(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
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

function getVstepBand(score: number): { label: string; color: string } {
  if (score >= 8.5) return { label: 'Bậc 5 (C1)', color: 'bg-emerald-600 text-white' };
  if (score >= 6.0) return { label: 'Bậc 4 (B2)', color: 'bg-blue-600 text-white' };
  if (score >= 4.0) return { label: 'Bậc 3 (B1)', color: 'bg-amber-500 text-white' };
  return { label: 'Chưa đạt B1', color: 'bg-rose-600 text-white' };
}

function playExamBeep(freq = 880, durationMs = 260) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.value = 0.14;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close().catch(() => {});
    }, durationMs);
  } catch {
  }
}

export const MockTestRunner: React.FC<MockTestRunnerProps> = ({
  exam,
  skills,
  accent,
  geminiApiKey,
  geminiModel,
  initialAttempt,
  onSaveAttempt,
  onRecordWrongQuestions,
  onQuickAddWord,
  onExit,
}) => {
  const [phase, setPhase] = useState<ExamPhase>(initialAttempt ? 'submitted' : 'lobby');
  const [examMode, setExamMode] = useState<ExamMode>('real');
  const [candidateName, setCandidateName] = useState('Thí sinh LexiFlow');
  const [candidateId] = useState(() => {
    const prefix = exam.type === 'VSTEP' ? 'VS' : 'TO';
    return `${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  });
  const [audioTested, setAudioTested] = useState(false);
  const [micTested, setMicTested] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>('md');

  const [activeSkill, setActiveSkill] = useState<ExamSkill>(skills[0]);
  const [activeListeningIdx, setActiveListeningIdx] = useState(0);
  const [activeReadingIdx, setActiveReadingIdx] = useState(0);
  const [activeWritingIdx, setActiveWritingIdx] = useState(0);
  const [activeSpeakingIdx, setActiveSpeakingIdx] = useState(0);

  const [answers, setAnswers] = useState<Record<string, number>>(initialAttempt?.answers || {});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [writingTexts, setWritingTexts] = useState<Record<string, string>>(
    initialAttempt?.writingTexts || {}
  );
  const [speakingTexts, setSpeakingTexts] = useState<Record<string, string>>(
    initialAttempt?.speakingTexts || {}
  );
  const [speakingAudioUrls, setSpeakingAudioUrls] = useState<Record<string, string>>({});

  // Reading yellow highlights & selection 1-click SRS vocab saver
  const [passageHighlights, setPassageHighlights] = useState<Record<string, string[]>>({});
  const [activeEvidencePhrase, setActiveEvidencePhrase] = useState<string | null>(null);
  const [selectedSnippet, setSelectedSnippet] = useState<{ text: string; context: string } | null>(
    null
  );
  const [savingSnippet, setSavingSnippet] = useState(false);
  const attemptIdRef = useRef<string>(initialAttempt?.id || `att-${Date.now()}`);

  const [playingSectionId, setPlayingSectionId] = useState<string | null>(null);
  const [audioPlayCounts, setAudioPlayCounts] = useState<Record<string, number>>({});
  const [audioRate, setAudioRate] = useState<number>(1.0);

  const [recordingTaskId, setRecordingTaskId] = useState<string | null>(null);
  const [speakingTimerPhase, setSpeakingTimerPhase] = useState<SpeakingTimerPhase>('idle');
  const [speakingCountdown, setSpeakingCountdown] = useState<number>(0);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showScoreOverlay, setShowScoreOverlay] = useState(true);

  const totalInitialMinutes = useMemo(() => {
    let mins = 0;
    if (skills.includes('listening')) mins += exam.listening.durationMinutes;
    if (skills.includes('reading')) mins += exam.reading.durationMinutes;
    if (skills.includes('writing')) mins += exam.writing.durationMinutes;
    if (skills.includes('speaking')) mins += exam.speaking.durationMinutes;
    return Math.max(5, mins);
  }, [exam, skills]);

  const [secondsLeft, setSecondsLeft] = useState(totalInitialMinutes * 60);
  const startedAtRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef(false);

  const [aiGrading, setAiGrading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [writingFeedback, setWritingFeedback] = useState<Record<string, AiSkillFeedback>>(
    initialAttempt?.writingFeedback || {}
  );
  const [speakingFeedback, setSpeakingFeedback] = useState<Record<string, AiSkillFeedback>>(
    initialAttempt?.speakingFeedback || {}
  );

  const listeningQuestions = useMemo(
    () =>
      exam.listening.sections.flatMap((sec, secIdx) =>
        sec.questions.map((q) => ({ ...q, secIdx }))
      ),
    [exam]
  );

  const readingQuestions = useMemo(
    () =>
      exam.reading.passages.flatMap((p, pIdx) =>
        p.questions.map((q) => ({ ...q, pIdx }))
      ),
    [exam]
  );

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

  const stopAllRecording = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
    }
    recognitionRef.current = null;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    setRecordingTaskId(null);
  }, []);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      stopAllRecording();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [stopAllRecording]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const runAiGrading = useCallback(async () => {
    if (!hasUsableAi(geminiApiKey)) {
      setAiError('Vui lòng nhập Gemini API Key trong trang Cài đặt để AI chấm phần Viết & Nói.');
      return {
        wAvg: null as number | null,
        sAvg: null as number | null,
        wResults: {} as Record<string, AiSkillFeedback>,
        sResults: {} as Record<string, AiSkillFeedback>,
      };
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
      return { wAvg, sAvg, wResults, sResults };
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini AI chấm bài.');
      return { wAvg: null, sAvg: null, wResults, sResults };
    } finally {
      setAiGrading(false);
    }
  }, [exam, geminiApiKey, geminiModel, skills, speakingTexts, writingTexts]);

  const computeOverallVstep = useCallback(
    (wAvg: number | null, sAvg: number | null): number | null => {
      if (exam.type !== 'VSTEP') return null;
      const vals = [mcqStats.lScore, mcqStats.rScore, wAvg, sAvg].filter(
        (v): v is number => v !== null
      );
      if (vals.length === 0) return null;
      return roundVstepScore(vals.reduce((a, b) => a + b, 0) / vals.length);
    },
    [exam.type, mcqStats.lScore, mcqStats.rScore]
  );

  const finalizeSubmit = useCallback(async () => {
    setShowSubmitModal(false);
    window.speechSynthesis?.cancel();
    stopAllRecording();
    setPlayingSectionId(null);
    setSpeakingTimerPhase('idle');
    setPhase('submitted');
    setShowScoreOverlay(true);

    // Collect wrong MCQ questions into Mistake Bank
    const missedItems: Omit<WrongQuestionRecord, 'wrongCount' | 'lastMissedAt'>[] = [];
    if (skills.includes('listening')) {
      for (const sec of exam.listening.sections) {
        for (const q of sec.questions) {
          if (answers[q.id] !== q.answer) {
            missedItems.push({
              id: `${exam.id}__${q.id}`,
              examId: exam.id,
              examTitle: exam.title,
              examType: exam.type,
              skill: 'listening',
              sectionTitle: sec.title,
              contextSnippet: sec.transcript.slice(0, 600),
              question: q.question,
              options: q.options,
              correctAnswer: q.answer,
              lastChosen: answers[q.id] ?? -1,
              explanation: q.explanation,
            });
          }
        }
      }
    }
    if (skills.includes('reading')) {
      for (const p of exam.reading.passages) {
        for (const q of p.questions) {
          if (answers[q.id] !== q.answer) {
            missedItems.push({
              id: `${exam.id}__${q.id}`,
              examId: exam.id,
              examTitle: exam.title,
              examType: exam.type,
              skill: 'reading',
              sectionTitle: p.title,
              contextSnippet: p.content.slice(0, 650),
              question: q.question,
              options: q.options,
              correctAnswer: q.answer,
              lastChosen: answers[q.id] ?? -1,
              explanation: q.explanation,
            });
          }
        }
      }
    }
    if (missedItems.length > 0) {
      onRecordWrongQuestions(missedItems);
    }

    let wAvg: number | null = null;
    let sAvg: number | null = null;
    let wFb: Record<string, AiSkillFeedback> = writingFeedback;
    let sFb: Record<string, AiSkillFeedback> = speakingFeedback;
    const hasSubjective =
      (skills.includes('writing') &&
        Object.values(writingTexts).some((t) => t.trim().length >= 15)) ||
      (skills.includes('speaking') &&
        Object.values(speakingTexts).some((t) => t.trim().length >= 10));

    if (hasSubjective && hasUsableAi(geminiApiKey)) {
      const graded = await runAiGrading();
      wAvg = graded.wAvg;
      sAvg = graded.sAvg;
      wFb = graded.wResults;
      sFb = graded.sResults;
    }

    onSaveAttempt({
      id: attemptIdRef.current,
      examId: exam.id,
      examTitle: exam.title,
      examType: exam.type,
      skillsTaken: skills,
      submittedAt: Date.now(),
      durationSeconds: Math.round((Date.now() - startedAtRef.current) / 1000),
      listeningCorrect: mcqStats.lCorrect,
      listeningTotal: mcqStats.lTotal,
      listeningScore: mcqStats.lScore,
      readingCorrect: mcqStats.rCorrect,
      readingTotal: mcqStats.rTotal,
      readingScore: mcqStats.rScore,
      writingAvgScore: wAvg,
      speakingAvgScore: sAvg,
      overallVstepScore: computeOverallVstep(wAvg, sAvg),
      answers,
      writingTexts,
      speakingTexts,
      writingFeedback: wFb,
      speakingFeedback: sFb,
    });
  }, [
    answers,
    computeOverallVstep,
    exam,
    geminiApiKey,
    mcqStats,
    onRecordWrongQuestions,
    onSaveAttempt,
    runAiGrading,
    skills,
    speakingFeedback,
    speakingTexts,
    stopAllRecording,
    writingFeedback,
    writingTexts,
  ]);

  // Main Exam Countdown Timer
  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            setTimeout(() => {
              finalizeSubmit();
            }, 0);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, finalizeSubmit]);

  const startRecordingForTask = useCallback(
    async (taskId: string) => {
      stopAllRecording();

      // Start MediaRecorder for authentic audio playback
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaStreamRef.current = stream;
          const recorder = new MediaRecorder(stream);
          mediaChunksRef.current = [];
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) mediaChunksRef.current.push(e.data);
          };
          recorder.onstop = () => {
            const blob = new Blob(mediaChunksRef.current, { type: 'audio/webm' });
            const url = URL.createObjectURL(blob);
            setSpeakingAudioUrls((prev) => ({ ...prev, [taskId]: url }));
          };
          mediaRecorderRef.current = recorder;
          recorder.start();
        }
      } catch {
      }

      // Start SpeechRecognition for live transcript
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (SpeechRec) {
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
        rec.onerror = () => {};
        rec.onend = () => {};
        recognitionRef.current = rec;
        try {
          rec.start();
        } catch {
        }
      }
      setRecordingTaskId(taskId);
    },
    [accent, speakingTexts, stopAllRecording]
  );

  // Speaking 2-phase CBT timer (Prep -> Beep -> Speak -> Stop)
  useEffect(() => {
    if (phase !== 'running') return;
    if (speakingTimerPhase !== 'prep' && speakingTimerPhase !== 'speak') return;
    const task = exam.speaking.tasks.find((t) => t.id === activeTimerTaskId);
    if (!task) return;

    const id = window.setInterval(() => {
      setSpeakingCountdown((prev) => {
        if (prev <= 1) {
          if (speakingTimerPhase === 'prep') {
            playExamBeep(880, 300);
            setSpeakingTimerPhase('speak');
            startRecordingForTask(task.id);
            return task.speakSeconds;
          } else {
            playExamBeep(520, 350);
            stopAllRecording();
            setSpeakingTimerPhase('done');
            return 0;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    phase,
    speakingTimerPhase,
    activeTimerTaskId,
    exam.speaking.tasks,
    startRecordingForTask,
    stopAllRecording,
  ]);

  const startSpeakingCycle = (taskId: string, prepSec: number) => {
    stopAllRecording();
    setActiveTimerTaskId(taskId);
    if (prepSec > 0) {
      setSpeakingTimerPhase('prep');
      setSpeakingCountdown(prepSec);
    } else {
      playExamBeep(880, 300);
      setSpeakingTimerPhase('speak');
      const task = exam.speaking.tasks.find((t) => t.id === taskId);
      setSpeakingCountdown(task?.speakSeconds || 60);
      startRecordingForTask(taskId);
    }
  };

  const handlePlayTranscript = (sectionId: string, transcript: string) => {
    if (playingSectionId === sectionId) {
      window.speechSynthesis?.cancel();
      setPlayingSectionId(null);
      return;
    }
    const used = audioPlayCounts[sectionId] || 0;
    if (phase === 'running' && examMode === 'real' && used >= 1) {
      return;
    }
    setAudioPlayCounts((prev) => ({ ...prev, [sectionId]: (prev[sectionId] || 0) + 1 }));
    setPlayingSectionId(sectionId);
    const rate = phase === 'running' && examMode === 'real' ? 1.0 : audioRate;
    window.speechSynthesis?.cancel();
    if ('speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(transcript);
      utter.lang = accent;
      utter.rate = rate;
      utter.onend = () => setPlayingSectionId((cur) => (cur === sectionId ? null : cur));
      utter.onerror = () => setPlayingSectionId((cur) => (cur === sectionId ? null : cur));
      window.speechSynthesis.speak(utter);
    } else {
      speakText(transcript, accent, rate);
    }
  };

  const toggleFlag = (qId: string) => {
    setFlagged((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const handleStartExamNow = () => {
    window.speechSynthesis?.cancel();
    startedAtRef.current = Date.now();
    setSecondsLeft(totalInitialMinutes * 60);
    setPhase('running');
  };

  const jumpToListeningQuestion = (qId: string, secIdx: number) => {
    setActiveSkill('listening');
    setActiveListeningIdx(secIdx);
    setTimeout(() => {
      document.getElementById(`q-${qId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const jumpToReadingQuestion = (qId: string, pIdx: number) => {
    setActiveSkill('reading');
    setActiveReadingIdx(pIdx);
    setTimeout(() => {
      document.getElementById(`q-${qId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const skillMeta: Record<ExamSkill, { label: string; vi: string; icon: React.FC<{ className?: string }> }> = {
    listening: { label: 'Listening', vi: 'Nghe hiểu', icon: Headphones },
    reading: { label: 'Reading', vi: 'Đọc hiểu', icon: BookOpen },
    writing: { label: 'Writing', vi: 'Viết', icon: PenTool },
    speaking: { label: 'Speaking', vi: 'Nói', icon: Mic },
  };

  const textSizeClass =
    fontScale === 'sm' ? 'text-xs leading-relaxed' : fontScale === 'lg' ? 'text-base leading-8' : 'text-sm leading-7';

  const submitted = phase === 'submitted';

  // Text selection listener for 1-click Save to SRS & Reading Yellow Highlighter
  useEffect(() => {
    if (phase === 'lobby') return;
    const handleSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      const raw = sel.toString().trim().replace(/\s+/g, ' ');
      if (!raw || raw.length < 2 || raw.length > 60) return;
      // Only trigger on English-looking selections
      if (!/[a-zA-Z]{2,}/.test(raw)) return;
      const anchorText = sel.anchorNode?.textContent || '';
      setSelectedSnippet({ text: raw, context: anchorText.slice(0, 320) });
    };
    document.addEventListener('mouseup', handleSelection);
    document.addEventListener('touchend', handleSelection);
    return () => {
      document.removeEventListener('mouseup', handleSelection);
      document.removeEventListener('touchend', handleSelection);
    };
  }, [phase]);

  const togglePassageHighlight = (passageId: string, phrase: string) => {
    const clean = phrase.trim();
    if (!clean) return;
    setPassageHighlights((prev) => {
      const existing = prev[passageId] || [];
      const exists = existing.some((p) => p.toLowerCase() === clean.toLowerCase());
      return {
        ...prev,
        [passageId]: exists
          ? existing.filter((p) => p.toLowerCase() !== clean.toLowerCase())
          : [...existing, clean],
      };
    });
  };

  const extractEvidencePhrase = (q: { evidenceQuote?: string; explanation: string }): string | null => {
    if (q.evidenceQuote) return q.evidenceQuote;
    const quoted = q.explanation.match(/[“"]([^”"]{6,120})[”"]/);
    if (quoted?.[1]) return quoted[1];
    return null;
  };

  const renderHighlightedPassage = (content: string, passageId: string) => {
    const userHighlights = passageHighlights[passageId] || [];
    const phrases = [
      ...(activeEvidencePhrase ? [{ text: activeEvidencePhrase, kind: 'evidence' as const }] : []),
      ...userHighlights.map((t) => ({ text: t, kind: 'user' as const })),
    ].filter((p) => p.text.length >= 2);

    if (phrases.length === 0) return content;

    const escaped = phrases
      .map((p) => p.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .sort((a, b) => b.length - a.length);
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = content.split(regex);

    return parts.map((part, idx) => {
      const lower = part.toLowerCase();
      if (activeEvidencePhrase && lower === activeEvidencePhrase.toLowerCase()) {
        return (
          <mark
            key={idx}
            className="rounded bg-emerald-300/80 px-1 py-0.5 font-semibold text-slate-950 ring-2 ring-emerald-500"
          >
            {part}
          </mark>
        );
      }
      if (userHighlights.some((h) => h.toLowerCase() === lower)) {
        return (
          <mark
            key={idx}
            className="rounded bg-amber-200/90 px-0.5 text-slate-950 dark:bg-amber-400/80"
          >
            {part}
          </mark>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const renderAiFeedbackCard = (fb: AiSkillFeedback) => (
    <div className="mt-4 space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            Nhận xét chi tiết từ Gemini AI
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-emerald-600 px-3 py-1 text-sm font-bold text-white">
            {fb.score} / {fb.maxScore}
          </span>
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
            {fb.bandLevel}
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{fb.overallComment}</p>

      {fb.criteria?.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {fb.criteria.map((c, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{c.name}</span>
                <span className="text-emerald-600 dark:text-emerald-400">{c.score}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{c.comment}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {fb.strengths?.length > 0 && (
          <div className="rounded-lg bg-emerald-500/10 p-3">
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Điểm mạnh</div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
              {fb.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {fb.improvements?.length > 0 && (
          <div className="rounded-lg bg-amber-500/10 p-3">
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400">Cần cải thiện</div>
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
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Sửa lỗi ngữ pháp & diễn đạt:
          </div>
          {fb.corrections.map((cor, i) => (
            <div
              key={i}
              className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="text-rose-600 line-through">{cor.original}</div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">→ {cor.fixed}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{cor.reason}</div>
            </div>
          ))}
        </div>
      )}

      {fb.sampleUpgrade && (
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900 dark:bg-blue-950/30">
          <div className="text-xs font-bold text-blue-700 dark:text-blue-400">Bài mẫu tham khảo (B2–C1)</div>
          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {fb.sampleUpgrade}
          </p>
        </div>
      )}
    </div>
  );

  // ============================================================
  // PHASE 1: PRE-EXAM CHECK-IN LOBBY (PHÒNG CHỜ KIỂM TRA THI)
  // ============================================================
  if (phase === 'lobby') {
    return (
      <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header className="flex items-center justify-between bg-[#0f2942] px-5 py-3.5 text-white shadow-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại
            </button>
            <div className="h-5 w-px bg-white/20" />
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-slate-950">
                  {exam.type} CBT
                </span>
                <span className="text-sm font-bold tracking-tight">HỆ THỐNG PHÒNG THI TRÊN MÁY TÍNH</span>
              </div>
              <div className="text-[11px] text-slate-300">Computer-Based Testing Simulation Terminal</div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          </button>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-5 p-4 sm:p-6">
          <div className="grid gap-5 lg:grid-cols-3">
            {/* Left 2 cols: Exam & Candidate Info */}
            <div className="space-y-5 lg:col-span-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0f2942] dark:text-sky-400">
                  <ShieldCheck className="h-4 w-4" />
                  Thông tin ca thi & Thí sinh
                </div>
                <h1 className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white">
                  {exam.title}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {exam.description}
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Họ và tên thí sinh
                    </label>
                    <input
                      type="text"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Số báo danh (Candidate ID)
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                      <UserCheck className="h-4 w-4 text-blue-600" />
                      {candidateId}
                    </div>
                  </div>
                </div>

                <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-800/80 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Kỹ năng</th>
                        <th className="px-4 py-2.5">Số lượng</th>
                        <th className="px-4 py-2.5 text-right">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {skills.map((sk) => {
                        const Icon = skillMeta[sk].icon;
                        const detail =
                          sk === 'listening'
                            ? `${listeningQuestions.length} câu hỏi (${exam.listening.sections.length} phần)`
                            : sk === 'reading'
                              ? `${readingQuestions.length} câu hỏi (${exam.reading.passages.length} bài)`
                              : sk === 'writing'
                                ? `${exam.writing.tasks.length} bài viết`
                                : `${exam.speaking.tasks.length} phần nói`;
                        const mins =
                          sk === 'listening'
                            ? exam.listening.durationMinutes
                            : sk === 'reading'
                              ? exam.reading.durationMinutes
                              : sk === 'writing'
                                ? exam.writing.durationMinutes
                                : exam.speaking.durationMinutes;
                        return (
                          <tr key={sk} className="bg-white dark:bg-slate-900">
                            <td className="px-4 py-2.5 font-bold">
                              <span className="inline-flex items-center gap-2">
                                <Icon className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                                {skillMeta[sk].label} ({skillMeta[sk].vi})
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{detail}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold">
                              {mins} phút
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-50 font-bold dark:bg-slate-800/80">
                      <tr>
                        <td className="px-4 py-2.5" colSpan={2}>
                          Tổng thời gian làm bài
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-blue-700 dark:text-sky-400">
                          {totalInitialMinutes} phút
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Chế độ mô phỏng phòng thi
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setExamMode('real')}
                    className={`rounded-xl border-2 p-4 text-left transition ${
                      examMode === 'real'
                        ? 'border-[#0f2942] bg-[#0f2942]/5 dark:border-sky-400 dark:bg-sky-950/30'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Phòng thi thật (Strict CBT)
                      </span>
                      {examMode === 'real' && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Nghe đúng 1 lần (1.0x), ẩn gợi ý & kiểm tra chính tả, tự động nộp khi hết giờ.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExamMode('practice')}
                    className={`rounded-xl border-2 p-4 text-left transition ${
                      examMode === 'practice'
                        ? 'border-[#0f2942] bg-[#0f2942]/5 dark:border-sky-400 dark:bg-sky-950/30'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Luyện tập linh hoạt
                      </span>
                      {examMode === 'practice' && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Cho phép nghe lại nhiều lần, tùy chỉnh tốc độ audio và xem mẹo làm bài.
                    </p>
                  </button>
                </div>
              </div>
            </div>

            {/* Right col: Hardware Check & Rules */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[#0f2942] dark:text-sky-400">
                  Kiểm tra thiết bị trước khi thi
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-bold">
                      <Headphones className="h-4 w-4 text-blue-600" />
                      Tai nghe / Loa
                    </span>
                    {audioTested && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <Check className="h-3.5 w-3.5" /> Đã kiểm tra
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Bấm nút bên dưới để nghe thử âm thanh tiếng Anh.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      speakText(
                        'Audio check. Welcome to the computer-based English examination room.',
                        accent,
                        1.0
                      );
                      setAudioTested(true);
                    }}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Volume1 className="h-4 w-4" />
                    Phát âm thanh kiểm tra
                  </button>
                </div>

                {skills.includes('speaking') && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-xs font-bold">
                        <Mic className="h-4 w-4 text-amber-600" />
                        Microphone (Speaking)
                      </span>
                      {micTested && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                          <Check className="h-3.5 w-3.5" /> Sẵn sàng
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Cấp quyền micro để thu âm phần thi Nói như phòng thi thật.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
                          s.getTracks().forEach((t) => t.stop());
                          playExamBeep(660, 180);
                          setMicTested(true);
                        } catch {
                          alert(
                            'Không thể truy cập micro. Bạn vẫn có thể gõ bài nói vào khung văn bản.'
                          );
                        }
                      }}
                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <Mic className="h-4 w-4" />
                      Kiểm tra Micro
                    </button>
                  </div>
                )}

                <div className="rounded-xl bg-amber-50 p-3.5 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Lưu ý phòng thi:
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    <li>Đồng hồ sẽ bắt đầu đếm ngược ngay khi bạn bấm Bắt đầu.</li>
                    <li>Sử dụng cờ (Flag) để đánh dấu câu phân vân và xem lại ở thanh câu hỏi bên dưới.</li>
                    <li>Hệ thống tự động lưu bài và chấm điểm ngay khi hết giờ hoặc khi bạn nhấn Nộp bài.</li>
                  </ul>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartExamNow}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f2942] py-3.5 text-sm font-extrabold uppercase tracking-wide text-white shadow-md transition hover:bg-[#163a5f] active:scale-[0.99]"
              >
                <Play className="h-4 w-4 fill-current" />
                Vào phòng thi ngay
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ============================================================
  // ACTIVE EXAM ROOM & POST-SUBMIT REVIEW SHELL
  // ============================================================
  const activeListeningSection = exam.listening.sections[activeListeningIdx] || exam.listening.sections[0];
  const activeReadingPassage = exam.reading.passages[activeReadingIdx] || exam.reading.passages[0];
  const activeWritingTask = exam.writing.tasks[activeWritingIdx] || exam.writing.tasks[0];
  const activeSpeakingTask = exam.speaking.tasks[activeSpeakingIdx] || exam.speaking.tasks[0];

  const totalMcq =
    (skills.includes('listening') ? listeningQuestions.length : 0) +
    (skills.includes('reading') ? readingQuestions.length : 0);
  const answeredMcq =
    (skills.includes('listening')
      ? listeningQuestions.filter((q) => answers[q.id] !== undefined).length
      : 0) +
    (skills.includes('reading')
      ? readingQuestions.filter((q) => answers[q.id] !== undefined).length
      : 0);
  const flaggedCount = Object.values(flagged).filter(Boolean).length;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* OFFICIAL EXAM TOP BAR */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-[#0f2942] px-3 py-2.5 text-white shadow-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (
                !submitted &&
                !confirm('Bạn chắc chắn muốn rời khỏi phòng thi? Bài làm chưa nộp sẽ không được lưu.')
              ) {
                return;
              }
              window.speechSynthesis?.cancel();
              stopAllRecording();
              onExit();
            }}
            className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            title="Thoát phòng thi"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="shrink-0 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                {exam.type}
              </span>
              <span className="truncate text-xs font-bold sm:text-sm">{exam.title}</span>
            </div>
            <div className="hidden items-center gap-2 text-[11px] text-slate-300 sm:flex">
              <span>Thí sinh: {candidateName}</span>
              <span>•</span>
              <span className="font-mono">SBD: {candidateId}</span>
              <span>•</span>
              <span>{submitted ? 'Chế độ xem đáp án' : examMode === 'real' ? 'Phòng thi thật' : 'Luyện tập'}</span>
            </div>
          </div>
        </div>

        {/* SKILL SWITCHER IN HEADER */}
        <div className="flex items-center gap-1 rounded-xl bg-black/20 p-1">
          {skills.map((sk) => {
            const Icon = skillMeta[sk].icon;
            const isActive = activeSkill === sk;
            const countBadge =
              sk === 'listening'
                ? `${listeningQuestions.filter((q) => answers[q.id] !== undefined).length}/${listeningQuestions.length}`
                : sk === 'reading'
                  ? `${readingQuestions.filter((q) => answers[q.id] !== undefined).length}/${readingQuestions.length}`
                  : sk === 'writing'
                    ? `${exam.writing.tasks.filter((t) => (writingTexts[t.id] || '').trim().length > 0).length}/${exam.writing.tasks.length}`
                    : `${exam.speaking.tasks.filter((t) => (speakingTexts[t.id] || '').trim().length > 0).length}/${exam.speaking.tasks.length}`;
            return (
              <button
                key={sk}
                type="button"
                onClick={() => setActiveSkill(sk)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                  isActive
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{skillMeta[sk].label}</span>
                <span
                  className={`rounded px-1 text-[10px] font-mono ${
                    isActive ? 'bg-slate-200 text-slate-800' : 'bg-white/15 text-slate-200'
                  }`}
                >
                  {countBadge}
                </span>
              </button>
            );
          })}
        </div>

        {/* RIGHT CONTROLS: FONT, TIMER, FULLSCREEN, SUBMIT */}
        <div className="flex items-center gap-2">
          <div className="hidden items-center rounded-lg bg-white/10 p-0.5 text-[11px] font-bold sm:flex">
            {(['sm', 'md', 'lg'] as FontScale[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setFontScale(sc)}
                className={`rounded px-2 py-1 transition ${
                  fontScale === sc ? 'bg-white text-[#0f2942]' : 'text-slate-200 hover:bg-white/10'
                }`}
                title="Cỡ chữ bài thi"
              >
                {sc === 'sm' ? 'A-' : sc === 'md' ? 'A' : 'A+'}
              </button>
            ))}
          </div>

          {!submitted ? (
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-extrabold ${
                secondsLeft <= 60
                  ? 'animate-pulse bg-rose-600 text-white'
                  : secondsLeft <= 300
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/15 text-white'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowScoreOverlay((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
            >
              <Award className="h-4 w-4" />
              {showScoreOverlay ? 'Ẩn phiếu điểm' : 'Xem phiếu điểm'}
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 sm:inline-flex"
            title="Toàn màn hình"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          {!submitted ? (
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide text-white shadow-xs transition hover:bg-emerald-400"
            >
              <Send className="h-3.5 w-3.5" />
              Nộp bài
            </button>
          ) : (
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-sky-400"
            >
              Thoát
            </button>
          )}
        </div>
      </header>

      {/* OFFICIAL SCORE REPORT BANNER (AFTER SUBMIT) */}
      {submitted && showScoreOverlay && (
        <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  PHIẾU KẾT QUẢ BÀI THI ({exam.type})
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Chọn từng kỹ năng trên thanh tiêu đề để xem chi tiết đáp án đúng/sai, lời thoại (Transcript) và chấm điểm AI.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {skills.includes('listening') && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 dark:border-sky-900 dark:bg-sky-950/40">
                  <div className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
                    Listening
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-lg font-black text-slate-900 dark:text-white">
                      {mcqStats.lScore}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      / {exam.type === 'VSTEP' ? '10' : '495'} ({mcqStats.lCorrect}/{mcqStats.lTotal})
                    </span>
                  </div>
                  {exam.type === 'VSTEP' && mcqStats.lScore !== null && (
                    <span
                      className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getVstepBand(mcqStats.lScore).color}`}
                    >
                      {getVstepBand(mcqStats.lScore).label}
                    </span>
                  )}
                </div>
              )}

              {skills.includes('reading') && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 dark:border-emerald-900 dark:bg-emerald-950/40">
                  <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Reading
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-lg font-black text-slate-900 dark:text-white">
                      {mcqStats.rScore}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      / {exam.type === 'VSTEP' ? '10' : '495'} ({mcqStats.rCorrect}/{mcqStats.rTotal})
                    </span>
                  </div>
                  {exam.type === 'VSTEP' && mcqStats.rScore !== null && (
                    <span
                      className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getVstepBand(mcqStats.rScore).color}`}
                    >
                      {getVstepBand(mcqStats.rScore).label}
                    </span>
                  )}
                </div>
              )}

              {skills.includes('writing') && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 dark:border-indigo-900 dark:bg-indigo-950/40">
                  <div className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                    Writing (AI)
                  </div>
                  <div className="text-lg font-black text-slate-900 dark:text-white">
                    {Object.keys(writingFeedback).length > 0
                      ? Math.round(
                          (Object.values(writingFeedback).reduce((a, b) => a + b.score, 0) /
                            Object.values(writingFeedback).length) *
                            10
                        ) / 10
                      : '—'}
                  </div>
                </div>
              )}

              {skills.includes('speaking') && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 dark:border-amber-900 dark:bg-amber-950/40">
                  <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                    Speaking (AI)
                  </div>
                  <div className="text-lg font-black text-slate-900 dark:text-white">
                    {Object.keys(speakingFeedback).length > 0
                      ? Math.round(
                          (Object.values(speakingFeedback).reduce((a, b) => a + b.score, 0) /
                            Object.values(speakingFeedback).length) *
                            10
                        ) / 10
                      : '—'}
                  </div>
                </div>
              )}

              {(skills.includes('writing') || skills.includes('speaking')) && (
                <button
                  type="button"
                  disabled={aiGrading}
                  onClick={async () => {
                    const graded = await runAiGrading();
                    onSaveAttempt({
                      id: attemptIdRef.current,
                      examId: exam.id,
                      examTitle: exam.title,
                      examType: exam.type,
                      skillsTaken: skills,
                      submittedAt: initialAttempt?.submittedAt || Date.now(),
                      durationSeconds:
                        initialAttempt?.durationSeconds ||
                        Math.round((Date.now() - startedAtRef.current) / 1000),
                      listeningCorrect: mcqStats.lCorrect,
                      listeningTotal: mcqStats.lTotal,
                      listeningScore: mcqStats.lScore,
                      readingCorrect: mcqStats.rCorrect,
                      readingTotal: mcqStats.rTotal,
                      readingScore: mcqStats.rScore,
                      writingAvgScore: graded.wAvg,
                      speakingAvgScore: graded.sAvg,
                      overallVstepScore: computeOverallVstep(graded.wAvg, graded.sAvg),
                      answers,
                      writingTexts,
                      speakingTexts,
                      writingFeedback: graded.wResults,
                      speakingFeedback: graded.sResults,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {aiGrading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI đang chấm...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Chấm Viết/Nói AI
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          {aiError && (
            <div className="mx-auto mt-2 max-w-7xl rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {aiError}
            </div>
          )}
        </div>
      )}

      {/* MAIN EXAM WORKSPACE */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* ================= LISTENING WORKSPACE ================= */}
        {activeSkill === 'listening' && activeListeningSection && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Section Switcher Bar */}
            <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5">
                {exam.listening.sections.map((sec, idx) => {
                  const doneInSec = sec.questions.filter((q) => answers[q.id] !== undefined).length;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setActiveListeningIdx(idx)}
                      className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        activeListeningIdx === idx
                          ? 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-500 dark:bg-sky-600'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {sec.partLabel || `Part ${idx + 1}`} ({doneInSec}/{sec.questions.length})
                    </button>
                  );
                })}
              </div>
              <span className="hidden text-xs font-semibold text-slate-500 lg:inline">
                {activeListeningSection.title}
              </span>
            </div>

            {/* Audio Console + Questions */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mx-auto max-w-4xl space-y-5">
                {/* Official Audio Player Box */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-sky-400">
                        {activeListeningSection.title}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {activeListeningSection.instruction}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {(!submitted && examMode === 'real') ? (
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Lượt nghe: {audioPlayCounts[activeListeningSection.id] || 0}/1 (1.0x)
                        </span>
                      ) : (
                        <select
                          value={audioRate}
                          onChange={(e) => setAudioRate(Number(e.target.value))}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value={1.15}>1.15x</option>
                          <option value={1.0}>1.0x</option>
                          <option value={0.85}>0.85x</option>
                          <option value={0.75}>0.75x</option>
                        </select>
                      )}

                      <button
                        type="button"
                        disabled={
                          !submitted &&
                          examMode === 'real' &&
                          (audioPlayCounts[activeListeningSection.id] || 0) >= 1 &&
                          playingSectionId !== activeListeningSection.id
                        }
                        onClick={() =>
                          handlePlayTranscript(
                            activeListeningSection.id,
                            activeListeningSection.transcript
                          )
                        }
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-white transition disabled:cursor-not-allowed disabled:opacity-45 ${
                          playingSectionId === activeListeningSection.id
                            ? 'bg-rose-600 hover:bg-rose-500'
                            : 'bg-[#0f2942] hover:bg-[#183e63] dark:bg-sky-600 dark:hover:bg-sky-500'
                        }`}
                      >
                        {playingSectionId === activeListeningSection.id ? (
                          <>
                            <Square className="h-3.5 w-3.5 fill-current" />
                            Đang phát (Dừng)
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-4 w-4" />
                            {!submitted &&
                            examMode === 'real' &&
                            (audioPlayCounts[activeListeningSection.id] || 0) >= 1
                              ? 'Đã hết lượt nghe'
                              : 'Phát băng nghe'}
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {activeListeningSection.audioUrl && (
                    <audio controls src={activeListeningSection.audioUrl} className="mt-3 w-full" />
                  )}

                  {activeListeningSection.graphicText && (
                    <div className="mt-4 rounded-xl border-2 border-slate-300 bg-slate-50 p-4 font-mono text-xs whitespace-pre-line text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100">
                      <div className="mb-1.5 font-sans text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Bảng thông tin / Graphic kèm theo
                      </div>
                      {activeListeningSection.graphicText}
                    </div>
                  )}

                  {submitted && (
                    <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-xs leading-relaxed text-slate-800 dark:border-sky-900 dark:bg-sky-950/30 dark:text-slate-200">
                      <div className="mb-1 font-extrabold text-sky-800 dark:text-sky-300">
                        Transcript (Lời thoại băng nghe):
                      </div>
                      <div className="whitespace-pre-line">
                        {renderHighlightedPassage(
                          activeListeningSection.transcript,
                          activeListeningSection.id
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Questions in Active Listening Section */}
                <div className="space-y-4">
                  {activeListeningSection.questions.map((q, qIdx) => {
                    const chosen = answers[q.id];
                    const qLabel = q.number ?? qIdx + 1;
                    return (
                      <div
                        id={`q-${q.id}`}
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        {q.imageUrl && (
                          <div className="mb-3 flex justify-center rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                            <img
                              src={q.imageUrl}
                              alt={`Question ${qLabel}`}
                              className="max-h-72 rounded object-contain"
                            />
                          </div>
                        )}

                        <div className="flex items-start justify-between gap-2">
                          <p className={`font-bold text-slate-900 dark:text-white ${textSizeClass}`}>
                            <span className="mr-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded bg-slate-200 px-1.5 font-mono text-xs font-extrabold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                              {qLabel}
                            </span>
                            {q.question}
                          </p>
                          {!submitted && (
                            <button
                              type="button"
                              onClick={() => toggleFlag(q.id)}
                              className={`shrink-0 rounded-lg p-1.5 transition ${
                                flagged[q.id]
                                  ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400'
                                  : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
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
                              'border-slate-200 bg-white text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
                            if (!submitted && isSelected) {
                              cls =
                                'border-[#0f2942] bg-[#0f2942]/10 text-[#0f2942] dark:border-sky-400 dark:bg-sky-900/30 dark:text-sky-200';
                            } else if (submitted) {
                              if (isAnswer) {
                                cls =
                                  'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
                              } else if (isSelected && !isAnswer) {
                                cls =
                                  'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300';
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
                                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left font-medium transition ${textSizeClass} ${cls}`}
                              >
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${
                                    !submitted && isSelected
                                      ? 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                                      : 'border-current/40'
                                  }`}
                                >
                                  {letter}
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>

                        {submitted && (
                          <div className="mt-3 space-y-1.5 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                            <div className="flex items-start gap-2">
                              {chosen === q.answer ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                              )}
                              <span>
                                <strong>Đáp án {String.fromCharCode(65 + q.answer)}:</strong> {q.explanation}
                              </span>
                            </div>
                            {q.paraphraseNote && (
                              <div className="pl-6 font-semibold text-indigo-700 dark:text-indigo-300">
                                🔁 Paraphrase: {q.paraphraseNote}
                              </div>
                            )}
                            {extractEvidencePhrase(q) && (
                              <div className="pl-6">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveEvidencePhrase(extractEvidencePhrase(q))
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                                >
                                  <Search className="h-3 w-3" />
                                  Đánh dấu dẫn chứng
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= READING SPLIT-PANE CBT WORKSPACE ================= */}
        {activeSkill === 'reading' && activeReadingPassage && (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Passage Switcher Bar */}
            <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5">
                {exam.reading.passages.map((p, idx) => {
                  const doneInP = p.questions.filter((q) => answers[q.id] !== undefined).length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActiveReadingIdx(idx)}
                      className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        activeReadingIdx === idx
                          ? 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-500 dark:bg-sky-600'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {p.partLabel || `Passage ${idx + 1}`} ({doneInP}/{p.questions.length})
                    </button>
                  );
                })}
              </div>
              <span className="hidden text-xs font-semibold text-slate-500 lg:inline">
                {activeReadingPassage.title}
              </span>
            </div>

            {/* 50/50 Split Pane: Left = Reading Text, Right = Questions */}
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 overflow-hidden md:grid-cols-2 md:divide-x md:divide-y-0 dark:divide-slate-800">
              {/* Left Pane: Passage */}
              <div className="min-h-0 overflow-y-auto bg-white p-5 sm:p-7 dark:bg-slate-900">
                <div className="mx-auto max-w-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <FileText className="h-3.5 w-3.5" />
                      {activeReadingPassage.partLabel || `Passage ${activeReadingIdx + 1}`}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>Bôi đen từ để Lưu SRS / Bôi vàng</span>
                      {(passageHighlights[activeReadingPassage.id]?.length || 0) > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPassageHighlights((prev) => ({
                              ...prev,
                              [activeReadingPassage.id]: [],
                            }))
                          }
                          className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-800 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300"
                        >
                          Xóa bôi vàng ({passageHighlights[activeReadingPassage.id].length})
                        </button>
                      )}
                    </div>
                  </div>
                  <h2 className="mt-2.5 text-lg font-extrabold text-slate-900 dark:text-white">
                    {activeReadingPassage.title}
                  </h2>
                  <div
                    className={`mt-4 whitespace-pre-line font-serif text-slate-800 selection:bg-amber-200 dark:text-slate-200 dark:selection:bg-amber-700 ${textSizeClass}`}
                  >
                    {renderHighlightedPassage(activeReadingPassage.content, activeReadingPassage.id)}
                  </div>
                </div>
              </div>

              {/* Right Pane: Questions */}
              <div className="min-h-0 overflow-y-auto bg-slate-50 p-4 sm:p-6 dark:bg-slate-950">
                <div className="mx-auto max-w-2xl space-y-4">
                  {activeReadingPassage.questions.map((q, qIdx) => {
                    const chosen = answers[q.id];
                    const qLabel = q.number ?? qIdx + 1;
                    return (
                      <div
                        id={`q-${q.id}`}
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className={`font-bold text-slate-900 dark:text-white ${textSizeClass}`}>
                            <span className="mr-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded bg-slate-200 px-1.5 font-mono text-xs font-extrabold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                              {qLabel}
                            </span>
                            {q.question}
                          </p>
                          {!submitted && (
                            <button
                              type="button"
                              onClick={() => toggleFlag(q.id)}
                              className={`shrink-0 rounded-lg p-1.5 transition ${
                                flagged[q.id]
                                  ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400'
                                  : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                              title="Đánh dấu xem lại"
                            >
                              <Flag className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="mt-3 space-y-2">
                          {q.options.map((opt, optIdx) => {
                            const letter = String.fromCharCode(65 + optIdx);
                            const isSelected = chosen === optIdx;
                            const isAnswer = q.answer === optIdx;
                            let cls =
                              'border-slate-200 bg-white text-slate-700 hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
                            if (!submitted && isSelected) {
                              cls =
                                'border-[#0f2942] bg-[#0f2942]/10 text-[#0f2942] dark:border-sky-400 dark:bg-sky-900/30 dark:text-sky-200';
                            } else if (submitted) {
                              if (isAnswer) {
                                cls =
                                  'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
                              } else if (isSelected && !isAnswer) {
                                cls =
                                  'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300';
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
                                className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left font-medium transition ${textSizeClass} ${cls}`}
                              >
                                <span
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${
                                    !submitted && isSelected
                                      ? 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                                      : 'border-current/40'
                                  }`}
                                >
                                  {letter}
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>

                        {submitted && (
                          <div className="mt-3 space-y-1.5 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                            <div className="flex items-start gap-2">
                              {chosen === q.answer ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                              )}
                              <span>
                                <strong>Đáp án {String.fromCharCode(65 + q.answer)}:</strong> {q.explanation}
                              </span>
                            </div>
                            {q.paraphraseNote && (
                              <div className="pl-6 font-semibold text-indigo-700 dark:text-indigo-300">
                                🔁 Paraphrase: {q.paraphraseNote}
                              </div>
                            )}
                            {extractEvidencePhrase(q) && (
                              <div className="pl-6">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveEvidencePhrase(extractEvidencePhrase(q))
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                                >
                                  <Search className="h-3 w-3" />
                                  Đánh dấu dẫn chứng
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= WRITING SPLIT-PANE CBT WORKSPACE ================= */}
        {activeSkill === 'writing' && activeWritingTask && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5">
                {exam.writing.tasks.map((t, idx) => {
                  const wc = countWords(writingTexts[t.id] || '');
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveWritingIdx(idx)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        activeWritingIdx === idx
                          ? 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-500 dark:bg-sky-600'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      Task {idx + 1} ({wc} từ)
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-semibold text-slate-500">
                Yêu cầu tối thiểu: {activeWritingTask.minWords} từ
                {activeWritingTask.recommendedMinutes
                  ? ` • Khuyến nghị ${activeWritingTask.recommendedMinutes} phút`
                  : ''}
              </span>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-200 overflow-hidden md:grid-cols-2 md:divide-x md:divide-y-0 dark:divide-slate-800">
              {/* Left: Official Prompt */}
              <div className="min-h-0 overflow-y-auto bg-white p-5 sm:p-7 dark:bg-slate-900">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {activeWritingTask.title}
                </h2>
                {activeWritingTask.imageUrl && (
                  <div className="mt-4 flex justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                    <img
                      src={activeWritingTask.imageUrl}
                      alt={activeWritingTask.title}
                      className="max-h-64 rounded object-contain"
                    />
                  </div>
                )}
                <div
                  className={`mt-4 whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-5 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 ${textSizeClass}`}
                >
                  {activeWritingTask.prompt}
                </div>
                {activeWritingTask.tips && (examMode === 'practice' || submitted) && (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                    <strong>Gợi ý làm bài:</strong> {activeWritingTask.tips}
                  </div>
                )}
              </div>

              {/* Right: CBT Writing Editor */}
              <div className="flex min-h-0 flex-col overflow-y-auto bg-slate-50 p-5 sm:p-6 dark:bg-slate-950">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Khung làm bài viết
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 font-mono text-xs font-extrabold ${
                        countWords(writingTexts[activeWritingTask.id] || '') >=
                        activeWritingTask.minWords
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      Word Count: {countWords(writingTexts[activeWritingTask.id] || '')} /{' '}
                      {activeWritingTask.minWords}
                    </span>
                  </div>
                </div>

                <textarea
                  disabled={submitted}
                  spellCheck={examMode === 'practice'}
                  value={writingTexts[activeWritingTask.id] || ''}
                  onChange={(e) =>
                    setWritingTexts((prev) => ({
                      ...prev,
                      [activeWritingTask.id]: e.target.value,
                    }))
                  }
                  placeholder="Nhập bài viết tiếng Anh của bạn tại đây..."
                  className={`min-h-[320px] flex-1 resize-none rounded-xl border border-slate-300 bg-white p-4 font-sans outline-none focus:border-[#0f2942] disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:focus:border-sky-400 dark:disabled:bg-slate-900/60 ${textSizeClass}`}
                />

                {writingFeedback[activeWritingTask.id] &&
                  renderAiFeedbackCard(writingFeedback[activeWritingTask.id])}
              </div>
            </div>
          </div>
        )}

        {/* ================= SPEAKING BOOTH CBT WORKSPACE ================= */}
        {activeSkill === 'speaking' && activeSpeakingTask && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5">
                {exam.speaking.tasks.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      stopAllRecording();
                      setSpeakingTimerPhase('idle');
                      setActiveSpeakingIdx(idx);
                    }}
                    className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      activeSpeakingIdx === idx
                        ? 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-500 dark:bg-sky-600'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    Part {idx + 1}
                  </button>
                ))}
              </div>
              <span className="text-xs font-semibold text-slate-500">
                Chuẩn bị: {activeSpeakingTask.prepSeconds}s • Trả lời: {activeSpeakingTask.speakSeconds}s
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {activeSpeakingTask.title}
                    </h2>
                    <span className="rounded-lg bg-amber-100 px-3 py-1 font-mono text-xs font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                      Prep {activeSpeakingTask.prepSeconds}s • Speak {activeSpeakingTask.speakSeconds}s
                    </span>
                  </div>

                  {activeSpeakingTask.imageUrl && (
                    <div className="mt-4 flex justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                      <img
                        src={activeSpeakingTask.imageUrl}
                        alt={activeSpeakingTask.title}
                        className="max-h-72 rounded object-contain"
                      />
                    </div>
                  )}

                  {activeSpeakingTask.referenceText && (
                    <div className="mt-4 rounded-xl border-2 border-slate-300 bg-slate-50 p-4 font-mono text-xs whitespace-pre-line text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100">
                      {activeSpeakingTask.referenceText}
                    </div>
                  )}

                  <div
                    className={`mt-4 whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 ${textSizeClass}`}
                  >
                    {activeSpeakingTask.prompt}
                  </div>

                  {/* VSTEP Part 3 Visual Mindmap */}
                  {activeSpeakingTask.mindmap && (
                    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/50">
                      <div className="mb-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Sơ đồ gợi ý (Mindmap)
                      </div>
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-lg border-2 border-[#0f2942] bg-[#0f2942] px-5 py-2 text-sm font-extrabold text-white dark:border-sky-400 dark:bg-sky-600">
                          {activeSpeakingTask.mindmap.center}
                        </div>
                        <div className="grid w-full max-w-xl grid-cols-2 gap-2.5 sm:grid-cols-4">
                          {activeSpeakingTask.mindmap.nodes.map((node, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-center text-xs font-bold text-slate-800 shadow-2xs dark:border-sky-700 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {node}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {activeSpeakingTask.bullets && activeSpeakingTask.bullets.length > 0 && (
                    <ul className="mt-4 space-y-1.5 rounded-xl bg-blue-50/60 p-3.5 text-xs text-slate-700 dark:bg-blue-950/25 dark:text-slate-200">
                      {activeSpeakingTask.bullets.map((b, i) => (
                        <li key={i} className="font-semibold">
                          • {b}
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* CBT Speaking Timer & Recording Console */}
                  {!submitted && (
                    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              startSpeakingCycle(
                                activeSpeakingTask.id,
                                activeSpeakingTask.prepSeconds
                              )
                            }
                            className="inline-flex items-center gap-2 rounded-lg bg-[#0f2942] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wide text-white hover:bg-[#173c61] dark:bg-sky-600"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            Bắt đầu đếm giờ chuẩn bị → Nói
                          </button>

                          {recordingTaskId === activeSpeakingTask.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                stopAllRecording();
                                setSpeakingTimerPhase('done');
                              }}
                              className="inline-flex animate-pulse items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-extrabold uppercase text-white"
                            >
                              <MicOff className="h-4 w-4" />
                              Dừng thu âm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTimerTaskId(activeSpeakingTask.id);
                                setSpeakingTimerPhase('speak');
                                setSpeakingCountdown(activeSpeakingTask.speakSeconds);
                                playExamBeep(880, 240);
                                startRecordingForTask(activeSpeakingTask.id);
                              }}
                              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-extrabold uppercase text-white hover:bg-emerald-500"
                            >
                              <Mic className="h-4 w-4" />
                              Nói ngay
                            </button>
                          )}
                        </div>

                        {activeTimerTaskId === activeSpeakingTask.id &&
                          speakingTimerPhase !== 'idle' && (
                            <div
                              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-sm font-black ${
                                speakingTimerPhase === 'prep'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                                  : speakingTimerPhase === 'speak'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              }`}
                            >
                              {speakingTimerPhase === 'prep' && (
                                <>CHUẨN BỊ: {formatTimer(speakingCountdown)}</>
                              )}
                              {speakingTimerPhase === 'speak' && (
                                <>● ĐANG GHI ÂM: {formatTimer(speakingCountdown)}</>
                              )}
                              {speakingTimerPhase === 'done' && <>ĐÃ HOÀN THÀNH PHẦN NÓI</>}
                            </div>
                          )}
                      </div>
                    </div>
                  )}

                  {speakingAudioUrls[activeSpeakingTask.id] && (
                    <div className="mt-4">
                      <div className="mb-1 text-xs font-bold text-slate-500">
                        Bản ghi âm của bạn:
                      </div>
                      <audio
                        controls
                        src={speakingAudioUrls[activeSpeakingTask.id]}
                        className="w-full"
                      />
                    </div>
                  )}

                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-500">
                      <span>Bản gỡ băng giọng nói (Speech-to-Text để AI chấm điểm):</span>
                      {!submitted && speakingTexts[activeSpeakingTask.id] && (
                        <button
                          type="button"
                          onClick={() =>
                            setSpeakingTexts((prev) => ({
                              ...prev,
                              [activeSpeakingTask.id]: '',
                            }))
                          }
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-500"
                        >
                          <RotateCcw className="h-3 w-3" /> Xóa
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={5}
                      disabled={submitted}
                      value={speakingTexts[activeSpeakingTask.id] || ''}
                      onChange={(e) =>
                        setSpeakingTexts((prev) => ({
                          ...prev,
                          [activeSpeakingTask.id]: e.target.value,
                        }))
                      }
                      placeholder="Giọng nói sẽ tự động hiện tại đây khi bạn bấm ghi âm (hoặc bạn có thể nhập/chỉnh sửa trực tiếp)..."
                      className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm leading-relaxed outline-none focus:border-[#0f2942] disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:disabled:bg-slate-900"
                    />
                  </div>

                  {speakingFeedback[activeSpeakingTask.id] &&
                    renderAiFeedbackCard(speakingFeedback[activeSpeakingTask.id])}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM QUESTION NAVIGATOR BAR (CBT ANSWER SHEET) */}
      {(activeSkill === 'listening' || activeSkill === 'reading') && (
        <footer className="shrink-0 border-t border-slate-200 bg-white px-3 py-2.5 shadow-inner sm:px-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            {/* Prev Part Button */}
            <button
              type="button"
              disabled={
                activeSkill === 'listening' ? activeListeningIdx === 0 : activeReadingIdx === 0
              }
              onClick={() => {
                if (activeSkill === 'listening') setActiveListeningIdx((i) => Math.max(0, i - 1));
                else setActiveReadingIdx((i) => Math.max(0, i - 1));
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Phần trước</span>
            </button>

            {/* Numbered Question Strip */}
            <div className="flex flex-1 items-center gap-1 overflow-x-auto py-0.5">
              {(activeSkill === 'listening' ? listeningQuestions : readingQuestions).map(
                (q, idx) => {
                  const isAnswered = answers[q.id] !== undefined;
                  const isFlagged = Boolean(flagged[q.id]);
                  const isCorrect = submitted && answers[q.id] === q.answer;
                  const isWrong = submitted && isAnswered && answers[q.id] !== q.answer;
                  let cls =
                    'border-slate-300 bg-white text-slate-700 hover:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
                  if (submitted) {
                    if (isCorrect) cls = 'border-emerald-600 bg-emerald-600 text-white';
                    else if (isWrong) cls = 'border-rose-600 bg-rose-600 text-white';
                    else cls = 'border-slate-300 bg-slate-100 text-slate-400';
                  } else if (isFlagged) {
                    cls = isAnswered
                      ? 'border-amber-500 bg-[#0f2942] text-amber-300 ring-2 ring-amber-400/60'
                      : 'border-amber-500 bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200';
                  } else if (isAnswered) {
                    cls = 'border-[#0f2942] bg-[#0f2942] text-white dark:border-sky-500 dark:bg-sky-600';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        if (activeSkill === 'listening') {
                          jumpToListeningQuestion(q.id, (q as { secIdx: number }).secIdx);
                        } else {
                          jumpToReadingQuestion(q.id, (q as { pIdx: number }).pIdx);
                        }
                      }}
                      className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-extrabold transition ${cls}`}
                      title={`Câu ${q.number ?? idx + 1}`}
                    >
                      {q.number ?? idx + 1}
                    </button>
                  );
                }
              )}
            </div>

            {/* Next Part Button */}
            <button
              type="button"
              disabled={
                activeSkill === 'listening'
                  ? activeListeningIdx >= exam.listening.sections.length - 1
                  : activeReadingIdx >= exam.reading.passages.length - 1
              }
              onClick={() => {
                if (activeSkill === 'listening') {
                  setActiveListeningIdx((i) =>
                    Math.min(exam.listening.sections.length - 1, i + 1)
                  );
                } else {
                  setActiveReadingIdx((i) => Math.min(exam.reading.passages.length - 1, i + 1));
                }
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span className="hidden sm:inline">Phần tiếp</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      )}

      {/* FLOATING 1-CLICK VOCAB SAVER & HIGHLIGHTER BAR */}
      {selectedSnippet && (
        <div className="fixed bottom-16 left-1/2 z-50 flex max-w-[95vw] -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border-2 border-[#1CB0F6] bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-2xl">
          <span className="max-w-[180px] truncate text-amber-300">“{selectedSnippet.text}”</span>
          <button
            type="button"
            onClick={() => speakText(selectedSnippet.text, accent, 1.0)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Nghe
          </button>
          {activeSkill === 'reading' && activeReadingPassage && (
            <button
              type="button"
              onClick={() => {
                togglePassageHighlight(activeReadingPassage.id, selectedSnippet.text);
                setSelectedSnippet(null);
                window.getSelection()?.removeAllRanges();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-slate-950 hover:bg-amber-300"
            >
              <Highlighter className="h-3.5 w-3.5" />
              Bôi vàng
            </button>
          )}
          <button
            type="button"
            disabled={savingSnippet}
            onClick={async () => {
              setSavingSnippet(true);
              try {
                await onQuickAddWord(selectedSnippet.text, selectedSnippet.context);
                setSelectedSnippet(null);
                window.getSelection()?.removeAllRanges();
              } finally {
                setSavingSnippet(false);
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#58CC02] px-2.5 py-1 text-white hover:brightness-105 disabled:opacity-50"
          >
            {savingSnippet ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" />
            )}
            Lưu vào Sổ tay SRS
          </button>
          <button
            type="button"
            onClick={() => setSelectedSnippet(null)}
            className="rounded px-1.5 py-0.5 text-slate-400 hover:text-white"
            title="Đóng"
          >
            ✕
          </button>
        </div>
      )}

      {/* SUBMIT CONFIRMATION MODAL */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Xác nhận nộp bài thi?
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Sau khi nộp bài, bạn không thể thay đổi đáp án và hệ thống sẽ chấm điểm ngay lập tức.
            </p>

            <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/70">
              <div className="flex justify-between">
                <span className="text-slate-500">Thời gian còn lại:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatTimer(secondsLeft)}
                </span>
              </div>
              {totalMcq > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Trắc nghiệm đã làm:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {answeredMcq} / {totalMcq} câu
                    {answeredMcq < totalMcq && (
                      <span className="ml-1 text-rose-600">
                        (còn {totalMcq - answeredMcq} câu bỏ trống)
                      </span>
                    )}
                  </span>
                </div>
              )}
              {flaggedCount > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Câu đang đánh dấu cờ:</span>
                  <span className="font-bold text-amber-600">{flaggedCount} câu</span>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Quay lại làm tiếp
              </button>
              <button
                type="button"
                onClick={finalizeSubmit}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold uppercase text-white hover:bg-emerald-500"
              >
                Xác nhận nộp bài
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
