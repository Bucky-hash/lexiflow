import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Mic,
  MicOff,
  Headphones,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Volume2,
  Copy,
  Check,
  Loader2,
  Clock,
  RotateCcw,
  Trash2,
  FileText,
  Wand2,
  Play,
  BookmarkPlus,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Award,
} from 'lucide-react';
import {
  AiSkillFeedback,
  GeneratedReadingDrill,
  GeneratedSpeakingDrill,
  GeneratedWritingDrill,
  MockExam,
  VSTEP_TOPICS,
  VocabWord,
  VoiceAccent,
  VstepBandTarget,
  WrongQuestionRecord,
} from '../types';
import {
  DictationItem,
  MicroDrillPrompt,
  VSTEP_DICTATION_DRILLS,
  VSTEP_MICRO_DRILLS,
  VSTEP_TEMPLATES,
} from '../data/vstepTemplates';
import {
  generateReadingDrillFromVocab,
  generateSpeakingDrillFromVocab,
  generateWritingDrillFromVocab,
  gradeSpeakingTask,
  gradeWritingTask,
  hasUsableAi,
} from '../services/gemini';
import { isLeech } from '../utils/srs';
import { speakText } from '../utils/speech';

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

interface VstepAcceleratorProps {
  words: VocabWord[];
  exams: MockExam[];
  wrongQuestions: WrongQuestionRecord[];
  accent: VoiceAccent;
  targetBand: VstepBandTarget;
  geminiApiKey: string;
  geminiModel: string;
  onMarkWrongMastered: (id: string, mastered: boolean) => void;
  onDeleteWrong: (id: string) => void;
  onQuickAddWord: (rawWord: string, contextSentence?: string) => Promise<void>;
}

type LabTab = 'drills' | 'ai-gen' | 'mistakes' | 'dictation';

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function normalizeToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9']/g, '');
}

export const VstepAccelerator: React.FC<VstepAcceleratorProps> = ({
  words,
  exams,
  wrongQuestions,
  accent,
  targetBand,
  geminiApiKey,
  geminiModel,
  onMarkWrongMastered,
  onDeleteWrong,
  onQuickAddWord,
}) => {
  const [subTab, setSubTab] = useState<LabTab>('drills');
  const [focusMode, setFocusMode] = useState(false);

  // --- SUBTAB 1: MICRO-DRILLS & TEMPLATES ---
  const [selectedDrillId, setSelectedDrillId] = useState<string>(VSTEP_MICRO_DRILLS[0].id);
  const [leftPaneTab, setLeftPaneTab] = useState<'prompt' | 'template'>('prompt');
  const [rightPaneTab, setRightPaneTab] = useState<'editor' | 'feedback'>('editor');
  const [drillResponse, setDrillResponse] = useState('');
  const [drillTimerSec, setDrillTimerSec] = useState(
    (VSTEP_MICRO_DRILLS[0].recommendedMinutes || 10) * 60
  );
  const [drillTimerRunning, setDrillTimerRunning] = useState(false);
  const [drillGrading, setDrillGrading] = useState(false);
  const [drillFeedback, setDrillFeedback] = useState<AiSkillFeedback | null>(null);
  const [drillError, setDrillError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const activeDrillIdx = useMemo(
    () => Math.max(0, VSTEP_MICRO_DRILLS.findIndex((d) => d.id === selectedDrillId)),
    [selectedDrillId]
  );
  const activeDrill: MicroDrillPrompt = VSTEP_MICRO_DRILLS[activeDrillIdx] || VSTEP_MICRO_DRILLS[0];
  const activeTemplate = useMemo(
    () => VSTEP_TEMPLATES.find((t) => t.id === activeDrill.templateId) || VSTEP_TEMPLATES[0],
    [activeDrill]
  );

  // --- SUBTAB 2: AI VOCAB-TARGETED GENERATOR ---
  const [genPool, setGenPool] = useState<'leech' | 'weak' | 'topic'>('weak');
  const [genTopic, setGenTopic] = useState<string>(VSTEP_TOPICS[0]);
  const [genKind, setGenKind] = useState<
    'reading' | 'writing-1' | 'writing-2' | 'speaking-2' | 'speaking-3'
  >('writing-1');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [genReading, setGenReading] = useState<GeneratedReadingDrill | null>(null);
  const [genReadingAnswers, setGenReadingAnswers] = useState<Record<string, number>>({});
  const [genReadingChecked, setGenReadingChecked] = useState(false);
  const [genWriting, setGenWriting] = useState<GeneratedWritingDrill | null>(null);
  const [genWritingText, setGenWritingText] = useState('');
  const [genWritingFb, setGenWritingFb] = useState<AiSkillFeedback | null>(null);
  const [genSpeaking, setGenSpeaking] = useState<GeneratedSpeakingDrill | null>(null);
  const [genSpeakingText, setGenSpeakingText] = useState('');
  const [genSpeakingFb, setGenSpeakingFb] = useState<AiSkillFeedback | null>(null);
  const [genRightTab, setGenRightTab] = useState<'editor' | 'feedback'>('editor');
  const [genGrading, setGenGrading] = useState(false);

  // --- SUBTAB 3: MISTAKE BANK ---
  const [mistakeFilter, setMistakeFilter] = useState<'active' | 'mastered'>('active');
  const [mistakeQuizMode, setMistakeQuizMode] = useState(false);
  const [mistakeQuizIdx, setMistakeQuizIdx] = useState(0);
  const [mistakeChosen, setMistakeChosen] = useState<number | null>(null);

  // --- SUBTAB 4: DICTATION & SPEED DRILL ---
  const [dictIdx, setDictIdx] = useState(0);
  const [dictMode, setDictMode] = useState<'keyword' | 'full'>('keyword');
  const [dictRate, setDictRate] = useState<number>(1.0);
  const [dictInput, setDictInput] = useState('');
  const [dictChecked, setDictChecked] = useState(false);
  const [dictScore, setDictScore] = useState({ right: 0, total: 0 });
  const [savingWord, setSavingWord] = useState<string | null>(null);

  const allDictationItems: DictationItem[] = useMemo(() => {
    const extra: DictationItem[] = [];
    for (const ex of exams) {
      if (ex.type !== 'VSTEP') continue;
      for (const sec of ex.listening.sections.slice(0, 2)) {
        const sentences = sec.transcript
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.replace(/^[A-Za-z]+:\s*/, '').trim())
          .filter((s) => {
            const wc = countWords(s);
            return wc >= 9 && wc <= 22 && !s.includes('Question');
          });
        if (sentences[0]) {
          const toks = sentences[0].split(/\s+/);
          const candidate =
            toks.find((t) => normalizeToken(t).length >= 7) ||
            toks[Math.floor(toks.length / 2)] ||
            '';
          const clean = normalizeToken(candidate);
          if (clean.length >= 4) {
            extra.push({
              id: `ex-dict-${ex.id}-${sec.id}`,
              category: `${ex.title.slice(0, 28)} — ${sec.partLabel || 'Listening'}`,
              sentence: sentences[0],
              missingWord: clean,
              hintVi: `Từ khóa ${clean.length} chữ cái trong đề ${ex.type}`,
              source: ex.title,
            });
          }
        }
      }
    }
    return [...VSTEP_DICTATION_DRILLS, ...extra.slice(0, 12)];
  }, [exams]);

  const currentDict = allDictationItems[dictIdx % allDictationItems.length];

  // Timer for Micro-Drills
  useEffect(() => {
    if (!drillTimerRunning) return;
    const id = window.setInterval(() => {
      setDrillTimerSec((s) => {
        if (s <= 1) {
          setDrillTimerRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [drillTimerRunning]);

  const stopSpeechRec = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
    }
    recognitionRef.current = null;
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => stopSpeechRec();
  }, [stopSpeechRec]);

  // ESC exits Focus Mode
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode]);

  const toggleMicFor = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    currentVal: string
  ) => {
    if (isRecording) {
      stopSpeechRec();
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Trình duyệt của bạn không hỗ trợ Speech-to-Text. Bạn có thể gõ trực tiếp vào khung.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = accent;
    rec.continuous = true;
    rec.interimResults = true;
    const base = currentVal.trim() ? `${currentVal.trim()} ` : '';
    rec.onresult = (e) => {
      let combined = '';
      for (let i = 0; i < e.results.length; i++) {
        combined += e.results[i][0].transcript + ' ';
      }
      setter((base + combined).trim());
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);
    recognitionRef.current = rec;
    rec.start();
    setIsRecording(true);
  };

  const handleSelectDrill = (drill: MicroDrillPrompt) => {
    stopSpeechRec();
    setSelectedDrillId(drill.id);
    setDrillResponse('');
    setDrillFeedback(null);
    setDrillError('');
    setLeftPaneTab('prompt');
    setRightPaneTab('editor');
    setDrillTimerRunning(false);
    setDrillTimerSec((drill.recommendedMinutes || 10) * 60);
  };

  const handleGradeMicroDrill = async () => {
    if (!hasUsableAi(geminiApiKey)) {
      setDrillError('Hãy nhập Gemini API Key trong tab Cài đặt để AI chấm bài ngay.');
      return;
    }
    if (drillResponse.trim().length < 20) {
      setDrillError('Hãy viết hoặc nói ít nhất một vài câu để AI có đủ dữ liệu chấm điểm.');
      return;
    }
    setDrillGrading(true);
    setDrillError('');
    try {
      const isWriting = activeDrill.skill.startsWith('writing');
      const fb = isWriting
        ? await gradeWritingTask(
            'VSTEP',
            {
              id: activeDrill.id,
              title: activeDrill.title,
              minWords: activeDrill.minWords || 120,
              prompt: activeDrill.prompt,
            },
            drillResponse,
            geminiApiKey,
            geminiModel
          )
        : await gradeSpeakingTask(
            'VSTEP',
            {
              id: activeDrill.id,
              title: activeDrill.title,
              prepSeconds: activeDrill.prepSeconds || 60,
              speakSeconds: activeDrill.speakSeconds || 120,
              prompt: activeDrill.prompt,
              mindmap: activeDrill.mindmap,
            },
            drillResponse,
            geminiApiKey,
            geminiModel
          );
      setDrillFeedback(fb);
      setRightPaneTab('feedback');
    } catch (err) {
      setDrillError(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini AI.');
    } finally {
      setDrillGrading(false);
    }
  };

  const candidateGenWords = useMemo(() => {
    const active = words.filter((w) => w.status === 'active');
    if (genPool === 'leech') {
      const leeches = active.filter((w) => isLeech(w));
      return leeches.length > 0 ? leeches : active.filter((w) => w.level <= 2);
    }
    if (genPool === 'topic') {
      const byTopic = active.filter((w) => (w.topic || 'General') === genTopic);
      return byTopic.length > 0 ? byTopic : active.filter((w) => w.level <= 2);
    }
    return active.filter((w) => w.level <= 2);
  }, [words, genPool, genTopic]);

  const handleGenerateTargetedDrill = async () => {
    if (!hasUsableAi(geminiApiKey)) {
      setGenError('Vui lòng nhập Gemini API Key trong tab Cài đặt để dùng AI tạo đề.');
      return;
    }
    const picked = [...candidateGenWords].sort(() => Math.random() - 0.5).slice(0, 7);
    if (picked.length === 0) {
      setGenError('Không tìm thấy từ vựng phù hợp trong sổ tay.');
      return;
    }
    setGenerating(true);
    setGenError('');
    setGenReading(null);
    setGenWriting(null);
    setGenSpeaking(null);
    setGenReadingAnswers({});
    setGenReadingChecked(false);
    setGenWritingText('');
    setGenWritingFb(null);
    setGenSpeakingText('');
    setGenSpeakingFb(null);
    setGenRightTab('editor');

    try {
      if (genKind === 'reading') {
        const res = await generateReadingDrillFromVocab(
          picked,
          targetBand,
          geminiApiKey,
          geminiModel
        );
        setGenReading(res);
      } else if (genKind === 'writing-1' || genKind === 'writing-2') {
        const res = await generateWritingDrillFromVocab(
          picked,
          targetBand,
          genKind === 'writing-1' ? 'Task 1 (Email/Letter)' : 'Task 2 (Essay)',
          geminiApiKey,
          geminiModel
        );
        setGenWriting(res);
      } else {
        const res = await generateSpeakingDrillFromVocab(
          picked,
          targetBand,
          genKind === 'speaking-2'
            ? 'Part 2 (Solution Discussion)'
            : 'Part 3 (Topic Development)',
          geminiApiKey,
          geminiModel
        );
        setGenSpeaking(res);
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Lỗi khi tạo đề bằng Gemini AI.');
    } finally {
      setGenerating(false);
    }
  };

  const activeMistakes = useMemo(
    () => wrongQuestions.filter((q) => !q.mastered),
    [wrongQuestions]
  );
  const masteredMistakes = useMemo(
    () => wrongQuestions.filter((q) => q.mastered),
    [wrongQuestions]
  );
  const visibleMistakes = mistakeFilter === 'active' ? activeMistakes : masteredMistakes;

  const renderFeedbackBox = (fb: AiSkillFeedback) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Award className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          Đánh giá chi tiết từ Gemini AI
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-[#58CC02] px-3 py-1 text-sm font-black text-white">
            {fb.score} / {fb.maxScore}
          </span>
          <span className="rounded-xl bg-[#1CB0F6] px-2.5 py-1 text-xs font-extrabold text-white">
            {fb.bandLevel}
          </span>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {fb.overallComment}
      </p>

      {fb.criteria?.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {fb.criteria.map((c, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
            >
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>{c.name}</span>
                <span className="text-[#46A302] dark:text-[#89e219]">{c.score}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {c.comment}
              </p>
            </div>
          ))}
        </div>
      )}

      {fb.corrections?.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
            Lỗi cần sửa để nâng band:
          </div>
          {fb.corrections.map((cor, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="text-rose-600 line-through">{cor.original}</div>
              <div className="mt-0.5 font-bold text-emerald-700 dark:text-emerald-400">
                → {cor.fixed}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{cor.reason}</div>
            </div>
          ))}
        </div>
      )}

      {fb.sampleUpgrade && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/30">
          <div className="text-xs font-extrabold text-sky-700 dark:text-sky-300">
            Bài mẫu nâng cấp ({targetBand}):
          </div>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {fb.sampleUpgrade}
          </p>
        </div>
      )}
    </div>
  );

  const handleSaveDictWord = async (w: string, sentence: string) => {
    setSavingWord(w);
    try {
      await onQuickAddWord(w, sentence);
    } finally {
      setSavingWord(null);
    }
  };

  const drillWordCount = countWords(drillResponse);
  const meetsDrillWords = activeDrill.minWords ? drillWordCount >= activeDrill.minWords : drillWordCount >= 40;

  return (
    <div
      className={
        focusMode
          ? 'fixed inset-0 z-50 flex flex-col bg-slate-50 p-3 sm:p-4 dark:bg-slate-950'
          : 'flex flex-col gap-3'
      }
    >
      {/* COMPACT 1-ROW TOP BAR */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'drills', label: 'Luyện Viết & Nói', icon: FileText },
              { id: 'ai-gen', label: 'AI Tạo Đề', icon: Wand2 },
              {
                id: 'mistakes',
                label: `Câu sai (${activeMistakes.length})`,
                icon: AlertTriangle,
              },
              { id: 'dictation', label: 'Nghe phản xạ', icon: Headphones },
            ] as { id: LabTab; label: string; icon: React.FC<{ className?: string }> }[]
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                subTab === id
                  ? 'bg-[#1CB0F6] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-extrabold text-amber-700 sm:inline-block dark:text-amber-300">
            Mục tiêu {targetBand}
          </span>
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
              focusMode
                ? 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#1CB0F6] hover:text-[#1899D6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
            title="Phóng to toàn màn hình tập trung làm bài (ESC để thoát)"
          >
            {focusMode ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                Thoát tập trung
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                Tập trung toàn màn hình
              </>
            )}
          </button>
        </div>
      </div>

      {/* ======================================================= */}
      {/* SUBTAB 1: DISTRACTION-FREE 2-PANE WRITING/SPEAKING LAB  */}
      {/* ======================================================= */}
      {subTab === 'drills' && (
        <div
          className={`flex min-h-0 flex-1 flex-col gap-3 ${
            focusMode ? 'h-full' : 'lg:h-[calc(100vh-7.25rem)]'
          }`}
        >
          {/* Single clean Prompt Selector & Timer Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const prevIdx =
                    (activeDrillIdx - 1 + VSTEP_MICRO_DRILLS.length) % VSTEP_MICRO_DRILLS.length;
                  handleSelectDrill(VSTEP_MICRO_DRILLS[prevIdx]);
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                title="Đề trước"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <select
                value={activeDrill.id}
                onChange={(e) => {
                  const found = VSTEP_MICRO_DRILLS.find((d) => d.id === e.target.value);
                  if (found) handleSelectDrill(found);
                }}
                className="min-w-0 flex-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 outline-none focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <optgroup label="✍️ Writing Task 1 (Email / Letter)">
                  {VSTEP_MICRO_DRILLS.filter((d) => d.skill === 'writing-1').map((d) => (
                    <option key={d.id} value={d.id}>
                      [Writing T1] {d.title}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="✍️ Writing Task 2 (Essay)">
                  {VSTEP_MICRO_DRILLS.filter((d) => d.skill === 'writing-2').map((d) => (
                    <option key={d.id} value={d.id}>
                      [Writing T2] {d.title}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="🎙️ Speaking Part 2 (Solution Discussion)">
                  {VSTEP_MICRO_DRILLS.filter((d) => d.skill === 'speaking-2').map((d) => (
                    <option key={d.id} value={d.id}>
                      [Speaking P2] {d.title}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="🎙️ Speaking Part 3 (Topic Mindmap)">
                  {VSTEP_MICRO_DRILLS.filter((d) => d.skill === 'speaking-3').map((d) => (
                    <option key={d.id} value={d.id}>
                      [Speaking P3] {d.title}
                    </option>
                  ))}
                </optgroup>
              </select>

              <button
                type="button"
                onClick={() => {
                  const nextIdx = (activeDrillIdx + 1) % VSTEP_MICRO_DRILLS.length;
                  handleSelectDrill(VSTEP_MICRO_DRILLS[nextIdx]);
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                title="Đề tiếp theo"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!drillTimerRunning) {
                    if (drillTimerSec === 0) {
                      setDrillTimerSec((activeDrill.recommendedMinutes || 10) * 60);
                    }
                    setDrillTimerRunning(true);
                  } else {
                    setDrillTimerRunning(false);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-xs font-extrabold transition ${
                  drillTimerRunning
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                }`}
                title="Bấm để bắt đầu / tạm dừng đồng hồ"
              >
                <Clock className="h-3.5 w-3.5" />
                {String(Math.floor(drillTimerSec / 60)).padStart(2, '0')}:
                {String(drillTimerSec % 60).padStart(2, '0')}
              </button>
            </div>
          </div>

          {/* CLEAN 2-PANE SPLIT STUDIO (LEFT = PROMPT / TEMPLATE TAB, RIGHT = FULL-HEIGHT EDITOR) */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
            {/* LEFT PANE (5 cols): Prompt OR Template — never cluttered at the same time */}
            <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setLeftPaneTab('prompt')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                      leftPaneTab === 'prompt'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Đề bài
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftPaneTab('template')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                      leftPaneTab === 'template'
                        ? 'bg-white text-indigo-600 shadow-2xs dark:bg-slate-900 dark:text-indigo-400'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Khung mẫu ({activeTemplate.targetBand})
                  </button>
                </div>

                {leftPaneTab === 'template' && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeTemplate.skeleton);
                      setCopiedId(activeTemplate.id);
                      setTimeout(() => setCopiedId(null), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {copiedId === activeTemplate.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" /> Đã copy
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {leftPaneTab === 'prompt' ? (
                  <div className="space-y-4">
                    <div>
                      <span className="inline-block rounded-lg bg-[#1CB0F6]/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1899D6] dark:text-[#66d1ff]">
                        {activeDrill.skill === 'writing-1'
                          ? 'Writing Task 1'
                          : activeDrill.skill === 'writing-2'
                            ? 'Writing Task 2'
                            : activeDrill.skill === 'speaking-2'
                              ? 'Speaking Part 2'
                              : 'Speaking Part 3'}
                        {activeDrill.minWords ? ` • Tối thiểu ${activeDrill.minWords} từ` : ''}
                      </span>
                      <h3 className="mt-2 text-lg font-extrabold leading-snug text-slate-900 dark:text-white">
                        {activeDrill.title}
                      </h3>
                    </div>

                    <div className="whitespace-pre-line rounded-2xl border border-slate-200 bg-slate-50 p-5 text-[15px] leading-7 text-slate-800 dark:border-slate-700/80 dark:bg-slate-800/60 dark:text-slate-100">
                      {activeDrill.prompt}
                    </div>

                    {activeDrill.mindmap && (
                      <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 dark:border-sky-900 dark:bg-sky-950/30">
                        <div className="text-center text-xs font-extrabold text-[#0f2942] dark:text-sky-300">
                          Sơ đồ Mindmap: {activeDrill.mindmap.center}
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                          {activeDrill.mindmap.nodes.map((n, i) => (
                            <div
                              key={i}
                              className="rounded-xl border border-sky-200 bg-white px-3 py-2 text-center text-xs font-bold text-slate-700 dark:border-sky-800 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {n}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-1">
                      <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
                        Từ vựng gợi ý (bấm để lưu vào Sổ tay SRS):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeDrill.suggestedVocab.map((v) => {
                          const used = drillResponse.toLowerCase().includes(v.toLowerCase());
                          return (
                            <button
                              key={v}
                              type="button"
                              onClick={() => handleSaveDictWord(v, activeDrill.prompt)}
                              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                                used
                                  ? 'bg-[#58CC02] text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-sky-100 hover:text-sky-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-900/50'
                              }`}
                            >
                              {used ? '✓ ' : '+ '}
                              {v}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                        {activeTemplate.category}
                      </div>
                      <h4 className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                        {activeTemplate.title}
                      </h4>
                    </div>

                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-slate-400">
                        Bố cục 4 bước:
                      </div>
                      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {activeTemplate.structure.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase text-slate-400">
                          Khung bài mẫu:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDrillResponse(activeTemplate.skeleton);
                            setLeftPaneTab('prompt');
                            setRightPaneTab('editor');
                          }}
                          className="text-xs font-extrabold text-[#1CB0F6] hover:underline"
                        >
                          Chèn vào khung viết →
                        </button>
                      </div>
                      <pre className="mt-1.5 whitespace-pre-wrap rounded-xl bg-slate-50 p-3.5 font-sans text-xs leading-relaxed text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                        {activeTemplate.skeleton}
                      </pre>
                    </div>

                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-slate-400">
                        Cụm câu ăn điểm (bấm để chèn nhanh):
                      </div>
                      <div className="mt-1.5 space-y-1.5">
                        {activeTemplate.powerPhrases.map((ph, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setDrillResponse((prev) => (prev ? `${prev}\n${ph}` : ph));
                              setRightPaneTab('editor');
                            }}
                            className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:border-[#1CB0F6] hover:bg-sky-50/50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
                          >
                            + {ph}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT PANE (7 cols): Pure Distraction-Free Writing / Speaking Canvas */}
            <div className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-7 lg:min-h-0 dark:border-slate-800 dark:bg-slate-900">
              {/* Editor Header */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2 dark:border-slate-800">
                <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setRightPaneTab('editor')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                      rightPaneTab === 'editor'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {activeDrill.skill.startsWith('writing') ? '✍️ Bài viết của bạn' : '🎙️ Bài nói của bạn'}
                  </button>
                  {drillFeedback && (
                    <button
                      type="button"
                      onClick={() => setRightPaneTab('feedback')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                        rightPaneTab === 'feedback'
                          ? 'bg-[#58CC02] text-white shadow-2xs'
                          : 'text-[#46A302] dark:text-[#89e219]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Chấm AI: {drillFeedback.score}/{drillFeedback.maxScore} ({drillFeedback.bandLevel})
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {activeDrill.skill.startsWith('speaking') && (
                    <button
                      type="button"
                      onClick={() => toggleMicFor(setDrillResponse, drillResponse)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white ${
                        isRecording ? 'animate-pulse bg-rose-600' : 'bg-[#FF9600] hover:brightness-105'
                      }`}
                    >
                      {isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                      {isRecording ? 'Dừng nói' : 'Nói bằng Micro'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDrillResponse(activeTemplate.skeleton);
                      setRightPaneTab('editor');
                    }}
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:border-[#1CB0F6] hover:text-[#1899D6] dark:border-slate-700 dark:text-slate-300"
                    title="Chèn nhanh khung mẫu vào khung soạn thảo"
                  >
                    + Chèn khung mẫu
                  </button>
                  <span
                    className={`rounded-full px-3 py-1 font-mono text-xs font-extrabold ${
                      meetsDrillWords
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {drillWordCount}
                    {activeDrill.minWords ? ` / ${activeDrill.minWords}` : ''} từ
                  </span>
                </div>
              </div>

              {/* Editor Body OR AI Feedback Body */}
              {rightPaneTab === 'editor' ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <textarea
                    value={drillResponse}
                    onChange={(e) => setDrillResponse(e.target.value)}
                    placeholder={
                      activeDrill.skill.startsWith('writing')
                        ? 'Bắt đầu viết bài tiếng Anh của bạn tại đây...\n\nMẹo: Bạn có thể bấm tab "Khung mẫu" ở bên trái hoặc nút "+ Chèn khung mẫu" phía trên bất cứ lúc nào.'
                        : 'Bấm "Nói bằng Micro" để ghi âm thành văn bản tự động, hoặc gõ dàn ý/bài nói của bạn tại đây...'
                    }
                    className="min-h-0 w-full flex-1 resize-none bg-transparent p-5 text-[15px] leading-8 text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  {drillError && (
                    <div className="mx-4 mb-2 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      {drillError}
                    </div>
                  )}
                </div>
              ) : (
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  {drillFeedback && renderFeedbackBox(drillFeedback)}
                </div>
              )}

              {/* Editor Footer Action Bar */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                <button
                  type="button"
                  onClick={() => {
                    if (drillResponse && !confirm('Xóa toàn bộ nội dung đang viết?')) return;
                    setDrillResponse('');
                    setDrillFeedback(null);
                    setRightPaneTab('editor');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Làm mới
                </button>

                <button
                  type="button"
                  disabled={drillGrading}
                  onClick={handleGradeMicroDrill}
                  className="inline-flex items-center gap-2 rounded-xl border-b-3 border-[#46A302] bg-[#58CC02] px-5 py-2 text-xs font-extrabold uppercase tracking-wide text-white transition hover:brightness-105 active:translate-y-[2px] active:border-b-0 disabled:opacity-50"
                >
                  {drillGrading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI đang chấm...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Chấm điểm VSTEP AI
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* SUBTAB 2: AI VOCAB-TARGETED VSTEP DRILL GENERATOR       */}
      {/* ======================================================= */}
      {subTab === 'ai-gen' && (
        <div
          className={`flex min-h-0 flex-1 flex-col gap-3 ${
            focusMode ? 'h-full' : 'lg:min-h-[calc(100vh-7.25rem)]'
          }`}
        >
          {/* Compact 1-row Generator Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <select
              value={genPool}
              onChange={(e) => setGenPool(e.target.value as 'leech' | 'weak' | 'topic')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="weak">Nguồn: Từ Cấp 1–2 ({words.filter((w) => w.status === 'active' && w.level <= 2).length})</option>
              <option value="leech">Nguồn: Từ hay quên Leech</option>
              <option value="topic">Nguồn: Theo Chủ đề VSTEP</option>
            </select>

            {genPool === 'topic' && (
              <select
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {VSTEP_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <select
              value={genKind}
              onChange={(e) =>
                setGenKind(
                  e.target.value as
                    | 'reading'
                    | 'writing-1'
                    | 'writing-2'
                    | 'speaking-2'
                    | 'speaking-3'
                )
              }
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="writing-1">✍️ Writing Task 1 (Email / Letter)</option>
              <option value="writing-2">✍️ Writing Task 2 (Essay)</option>
              <option value="reading">📖 Reading ngắn + 4 câu hỏi Paraphrase</option>
              <option value="speaking-2">🎙️ Speaking Part 2 (Solution Discussion)</option>
              <option value="speaking-3">🎙️ Speaking Part 3 (Topic Mindmap)</option>
            </select>

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateTargetedDrill}
              className="inline-flex items-center gap-2 rounded-xl border-b-3 border-[#1899D6] bg-[#1CB0F6] px-4 py-2 text-xs font-extrabold uppercase text-white transition hover:brightness-105 active:translate-y-[2px] active:border-b-0 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang tạo đề...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Tạo đề AI ({candidateGenWords.length} từ)
                </>
              )}
            </button>
          </div>

          {genError && (
            <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {genError}
            </div>
          )}

          {!genReading && !genWriting && !genSpeaking && !generating && (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-800 dark:bg-slate-900/40">
              <Wand2 className="h-10 w-10 text-[#1CB0F6]" />
              <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
                Tạo đề VSTEP cá nhân hóa từ từ vựng bạn đang yếu
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Chọn nguồn từ vựng và dạng bài phía trên, sau đó bấm <strong>Tạo đề AI</strong> để luyện tập ngay trong giao diện chia đôi tập trung.
              </p>
            </div>
          )}

          {/* Generated Reading Split Pane */}
          {genReading && (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:h-[calc(100vh-11.5rem)] lg:grid-cols-2">
              <div className="flex min-h-0 flex-col overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <span className="w-fit rounded-full bg-[#58CC02]/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#46A302]">
                  AI Reading • {genReading.topic}
                </span>
                <h4 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
                  {genReading.title}
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {genReading.targetWordsUsed.map((w) => (
                    <span
                      key={w}
                      className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    >
                      {w}
                    </span>
                  ))}
                </div>
                <div className="mt-4 whitespace-pre-line font-serif text-[15px] leading-8 text-slate-800 dark:text-slate-200">
                  {genReading.passage}
                </div>
              </div>

              <div className="flex min-h-0 flex-col overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-4">
                  {genReading.questions.map((q, idx) => {
                    const chosen = genReadingAnswers[q.id];
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                      >
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {idx + 1}. {q.question}
                        </p>
                        <div className="mt-2.5 space-y-1.5">
                          {q.options.map((opt, oi) => {
                            const isSel = chosen === oi;
                            const isAns = q.answer === oi;
                            let cls =
                              'border-slate-200 bg-white text-slate-700 hover:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200';
                            if (!genReadingChecked && isSel) {
                              cls = 'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6]';
                            } else if (genReadingChecked) {
                              if (isAns)
                                cls =
                                  'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
                              else if (isSel)
                                cls =
                                  'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300';
                            }
                            return (
                              <button
                                key={oi}
                                type="button"
                                disabled={genReadingChecked}
                                onClick={() =>
                                  setGenReadingAnswers((prev) => ({ ...prev, [q.id]: oi }))
                                }
                                className={`block w-full rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${cls}`}
                              >
                                {String.fromCharCode(65 + oi)}. {opt}
                              </button>
                            );
                          })}
                        </div>
                        {genReadingChecked && (
                          <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
                            <div className="font-bold text-emerald-700 dark:text-emerald-400">
                              Đáp án {String.fromCharCode(65 + q.answer)}: {q.explanation}
                            </div>
                            {q.evidenceQuote && (
                              <div className="text-slate-600 italic dark:text-slate-300">
                                📌 Dẫn chứng: “{q.evidenceQuote}”
                              </div>
                            )}
                            {q.paraphraseNote && (
                              <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                                🔁 Paraphrase: {q.paraphraseNote}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {!genReadingChecked && (
                  <button
                    type="button"
                    onClick={() => setGenReadingChecked(true)}
                    className="mt-4 w-full rounded-xl border-b-3 border-[#46A302] bg-[#58CC02] py-2.5 text-xs font-extrabold uppercase text-white"
                  >
                    Kiểm tra đáp án & Xem Paraphrase
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Generated Writing Split Pane */}
          {genWriting && (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:h-[calc(100vh-11.5rem)] lg:grid-cols-12">
              <div className="flex min-h-0 flex-col gap-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <span className="rounded-lg bg-purple-100 px-2.5 py-0.5 text-[11px] font-extrabold text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    {genWriting.taskType} • Tối thiểu {genWriting.minWords} từ
                  </span>
                  <h4 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
                    {genWriting.title}
                  </h4>
                </div>
                <div className="whitespace-pre-line rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[15px] leading-7 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100">
                  {genWriting.prompt}
                </div>
                <div>
                  <div className="mb-1.5 text-[11px] font-extrabold uppercase text-slate-400">
                    Từ mục tiêu cần ép dùng (
                    {
                      genWriting.targetWords.filter((w) =>
                        genWritingText.toLowerCase().includes(w.toLowerCase())
                      ).length
                    }
                    /{genWriting.targetWords.length}):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {genWriting.targetWords.map((w) => {
                      const used = genWritingText.toLowerCase().includes(w.toLowerCase());
                      return (
                        <span
                          key={w}
                          className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                            used
                              ? 'bg-[#58CC02] text-white'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {used ? '✓ ' : ''}
                          {w}
                        </span>
                      );
                    })}
                  </div>
                </div>
                {genWriting.outlineHints?.length > 0 && (
                  <ul className="list-disc space-y-1.5 rounded-xl bg-sky-50/60 p-3.5 pl-7 text-xs leading-relaxed text-slate-700 dark:bg-sky-950/30 dark:text-slate-300">
                    {genWriting.outlineHints.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-7 lg:min-h-0 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-800">
                  <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setGenRightTab('editor')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                        genRightTab === 'editor'
                          ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      ✍️ Bài viết của bạn
                    </button>
                    {genWritingFb && (
                      <button
                        type="button"
                        onClick={() => setGenRightTab('feedback')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                          genRightTab === 'feedback'
                            ? 'bg-[#58CC02] text-white'
                            : 'text-[#46A302] dark:text-[#89e219]'
                        }`}
                      >
                        Chấm AI: {genWritingFb.score}/{genWritingFb.maxScore}
                      </button>
                    )}
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-extrabold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {countWords(genWritingText)} / {genWriting.minWords} từ
                  </span>
                </div>

                {genRightTab === 'editor' ? (
                  <textarea
                    value={genWritingText}
                    onChange={(e) => setGenWritingText(e.target.value)}
                    placeholder="Viết bài tại đây và cố gắng dùng hết các từ mục tiêu ở cột trái..."
                    className="min-h-0 w-full flex-1 resize-none bg-transparent p-5 text-[15px] leading-8 outline-none"
                  />
                ) : (
                  <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {genWritingFb && renderFeedbackBox(genWritingFb)}
                  </div>
                )}

                <div className="flex shrink-0 justify-end border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <button
                    type="button"
                    disabled={genGrading || genWritingText.trim().length < 20}
                    onClick={async () => {
                      setGenGrading(true);
                      try {
                        const fb = await gradeWritingTask(
                          'VSTEP',
                          {
                            id: 'gen-w',
                            title: genWriting.title,
                            minWords: genWriting.minWords,
                            prompt: genWriting.prompt,
                          },
                          genWritingText,
                          geminiApiKey,
                          geminiModel
                        );
                        setGenWritingFb(fb);
                        setGenRightTab('feedback');
                      } catch (err) {
                        setGenError(err instanceof Error ? err.message : 'Lỗi chấm bài');
                      } finally {
                        setGenGrading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border-b-3 border-[#46A302] bg-[#58CC02] px-5 py-2 text-xs font-extrabold uppercase text-white disabled:opacity-50"
                  >
                    {genGrading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Chấm bài AI
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Generated Speaking Split Pane */}
          {genSpeaking && (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:h-[calc(100vh-11.5rem)] lg:grid-cols-12">
              <div className="flex min-h-0 flex-col gap-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    {genSpeaking.partLabel}
                  </span>
                  <h4 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
                    {genSpeaking.title}
                  </h4>
                </div>
                <div className="whitespace-pre-line rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[15px] leading-7 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100">
                  {genSpeaking.prompt}
                </div>
                {genSpeaking.mindmap && (
                  <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 dark:border-sky-900 dark:bg-sky-950/25">
                    <div className="text-center text-xs font-extrabold text-[#0f2942] dark:text-sky-300">
                      {genSpeaking.mindmap.center}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {genSpeaking.mindmap.nodes.map((n, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-center text-xs font-bold dark:border-sky-800 dark:bg-slate-900"
                        >
                          {n}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {genSpeaking.targetWords.map((w) => {
                    const used = genSpeakingText.toLowerCase().includes(w.toLowerCase());
                    return (
                      <span
                        key={w}
                        className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          used
                            ? 'bg-[#58CC02] text-white'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {used ? '✓ ' : ''}
                        {w}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-7 lg:min-h-0 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-800">
                  <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setGenRightTab('editor')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                        genRightTab === 'editor'
                          ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      🎙️ Bài nói của bạn
                    </button>
                    {genSpeakingFb && (
                      <button
                        type="button"
                        onClick={() => setGenRightTab('feedback')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                          genRightTab === 'feedback'
                            ? 'bg-[#58CC02] text-white'
                            : 'text-[#46A302] dark:text-[#89e219]'
                        }`}
                      >
                        Chấm AI: {genSpeakingFb.score}/{genSpeakingFb.maxScore}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleMicFor(setGenSpeakingText, genSpeakingText)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white ${
                      isRecording ? 'animate-pulse bg-rose-600' : 'bg-[#FF9600]'
                    }`}
                  >
                    {isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {isRecording ? 'Dừng nói' : 'Nói bằng Micro'}
                  </button>
                </div>

                {genRightTab === 'editor' ? (
                  <textarea
                    value={genSpeakingText}
                    onChange={(e) => setGenSpeakingText(e.target.value)}
                    placeholder="Bấm 'Nói bằng Micro' hoặc gõ dàn ý/bài nói của bạn tại đây..."
                    className="min-h-0 w-full flex-1 resize-none bg-transparent p-5 text-[15px] leading-8 outline-none"
                  />
                ) : (
                  <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {genSpeakingFb && renderFeedbackBox(genSpeakingFb)}
                  </div>
                )}

                <div className="flex shrink-0 justify-end border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <button
                    type="button"
                    disabled={genGrading || genSpeakingText.trim().length < 15}
                    onClick={async () => {
                      setGenGrading(true);
                      try {
                        const fb = await gradeSpeakingTask(
                          'VSTEP',
                          {
                            id: 'gen-s',
                            title: genSpeaking.title,
                            prepSeconds: genSpeaking.prepSeconds,
                            speakSeconds: genSpeaking.speakSeconds,
                            prompt: genSpeaking.prompt,
                            mindmap: genSpeaking.mindmap,
                          },
                          genSpeakingText,
                          geminiApiKey,
                          geminiModel
                        );
                        setGenSpeakingFb(fb);
                        setGenRightTab('feedback');
                      } catch (err) {
                        setGenError(err instanceof Error ? err.message : 'Lỗi chấm bài');
                      } finally {
                        setGenGrading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border-b-3 border-[#46A302] bg-[#58CC02] px-5 py-2 text-xs font-extrabold uppercase text-white disabled:opacity-50"
                  >
                    {genGrading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Chấm Speaking AI
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================= */}
      {/* SUBTAB 3: MISTAKE BANK (NGÂN HÀNG CÂU SAI)              */}
      {/* ======================================================= */}
      {subTab === 'mistakes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMistakeFilter('active');
                  setMistakeQuizMode(false);
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                  mistakeFilter === 'active'
                    ? 'bg-[#FF4B4B] text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Chưa khắc phục ({activeMistakes.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMistakeFilter('mastered');
                  setMistakeQuizMode(false);
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                  mistakeFilter === 'mastered'
                    ? 'bg-[#58CC02] text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Đã khắc phục ({masteredMistakes.length})
              </button>
            </div>

            {activeMistakes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMistakeQuizMode((v) => !v);
                  setMistakeQuizIdx(0);
                  setMistakeChosen(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border-b-3 border-[#1899D6] bg-[#1CB0F6] px-4 py-2 text-xs font-extrabold uppercase text-white"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {mistakeQuizMode ? 'Xem dạng danh sách' : `Luyện lại ${activeMistakes.length} câu sai`}
              </button>
            )}
          </div>

          {mistakeQuizMode && activeMistakes.length > 0 ? (
            (() => {
              const q = activeMistakes[mistakeQuizIdx % activeMistakes.length];
              return (
                <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                    <span>
                      {q.examTitle} • {q.skill === 'listening' ? '🎧 Listening' : '📖 Reading'}
                    </span>
                    <span>
                      Câu {(mistakeQuizIdx % activeMistakes.length) + 1} / {activeMistakes.length}
                    </span>
                  </div>

                  {q.contextSnippet && (
                    <div className="mt-3 max-h-44 overflow-y-auto rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                      {q.skill === 'listening' && (
                        <button
                          type="button"
                          onClick={() => speakText(q.contextSnippet, accent, 1.0)}
                          className="mb-2 inline-flex items-center gap-1 rounded-lg bg-[#1CB0F6] px-2.5 py-1 text-[11px] font-extrabold text-white"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          Nghe lại đoạn băng
                        </button>
                      )}
                      <div>{q.contextSnippet}</div>
                    </div>
                  )}

                  <h4 className="mt-4 text-base font-extrabold text-slate-900 dark:text-white">
                    {q.question}
                  </h4>

                  <div className="mt-3 space-y-2">
                    {q.options.map((opt, idx) => {
                      const isSel = mistakeChosen === idx;
                      const isAns = q.correctAnswer === idx;
                      let cls =
                        'border-slate-200 bg-white text-slate-700 hover:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200';
                      if (mistakeChosen !== null) {
                        if (isAns)
                          cls =
                            'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
                        else if (isSel)
                          cls =
                            'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={mistakeChosen !== null}
                          onClick={() => setMistakeChosen(idx)}
                          className={`flex w-full items-center gap-2.5 rounded-xl border-2 px-4 py-3 text-left text-sm font-bold transition ${cls}`}
                        >
                          <span className="font-mono">{String.fromCharCode(65 + idx)}.</span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  {mistakeChosen !== null && (
                    <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        {mistakeChosen === q.correctAnswer ? (
                          <>
                            <CheckCircle2 className="h-5 w-5 text-[#58CC02]" />
                            <span className="text-[#46A302] dark:text-[#89e219]">
                              Chính xác! Bạn đã khắc phục được câu này.
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-5 w-5 text-[#FF4B4B]" />
                            <span className="text-[#EA2B2B]">
                              Vẫn nhầm! Đáp án chuẩn: {String.fromCharCode(65 + q.correctAnswer)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{q.explanation}</p>
                      <div className="flex flex-wrap gap-2">
                        {mistakeChosen === q.correctAnswer && (
                          <button
                            type="button"
                            onClick={() => {
                              onMarkWrongMastered(q.id, true);
                              setMistakeChosen(null);
                            }}
                            className="rounded-xl bg-[#58CC02] px-4 py-2 text-xs font-extrabold text-white"
                          >
                            Đánh dấu Đã khắc phục & Tiếp
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMistakeChosen(null);
                            setMistakeQuizIdx((i) => i + 1);
                          }}
                          className="rounded-xl bg-[#1CB0F6] px-4 py-2 text-xs font-extrabold text-white"
                        >
                          Câu tiếp theo
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          ) : visibleMistakes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              {mistakeFilter === 'active'
                ? 'Chưa có câu sai nào! Khi bạn làm bài thi thử Listening hoặc Reading, mọi câu làm sai sẽ tự động gom vào đây.'
                : 'Chưa có câu nào được đánh dấu đã khắc phục.'}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {visibleMistakes.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {q.skill === 'listening' ? '🎧 Listening' : '📖 Reading'}
                      </span>
                      <span className="truncate text-slate-500">{q.examTitle}</span>
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        Sai {q.wrongCount}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onMarkWrongMastered(q.id, !q.mastered)}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                      >
                        {q.mastered ? 'Đưa lại ôn' : 'Đã hiểu'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWrong(q.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    {q.question}
                  </p>
                  <div className="mt-2 grid gap-1.5 text-xs sm:grid-cols-2">
                    <div className="rounded-lg bg-rose-50 px-3 py-1.5 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                      Đã chọn: <strong>{q.options[q.lastChosen] ?? 'Bỏ trống'}</strong>
                    </div>
                    <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      Đúng: <strong>{q.options[q.correctAnswer]}</strong>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{q.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================================================= */}
      {/* SUBTAB 4: LISTENING DICTATION & SPEED DRILL             */}
      {/* ======================================================= */}
      {subTab === 'dictation' && currentDict && (
        <div className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-[#1CB0F6]/15 px-3 py-1 text-[11px] font-extrabold text-[#1899D6]">
                {currentDict.category}
              </span>
              <div className="mt-1 text-xs text-slate-500">
                Câu {(dictIdx % allDictationItems.length) + 1} / {allDictationItems.length} • Đúng{' '}
                {dictScore.right}/{dictScore.total}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={dictRate}
                onChange={(e) => setDictRate(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-extrabold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value={0.85}>0.85x (Chậm)</option>
                <option value={1.0}>1.0x (Chuẩn VSTEP)</option>
                <option value={1.15}>1.15x (Nhanh)</option>
                <option value={1.25}>1.25x (Siêu phản xạ)</option>
              </select>
              <div className="flex rounded-xl border border-slate-200 p-0.5 text-xs font-extrabold dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setDictMode('keyword');
                    setDictInput('');
                    setDictChecked(false);
                  }}
                  className={`rounded-lg px-2.5 py-1 ${
                    dictMode === 'keyword' ? 'bg-[#1CB0F6] text-white' : 'text-slate-500'
                  }`}
                >
                  Điền từ khóa
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDictMode('full');
                    setDictInput('');
                    setDictChecked(false);
                  }}
                  className={`rounded-lg px-2.5 py-1 ${
                    dictMode === 'full' ? 'bg-[#1CB0F6] text-white' : 'text-slate-500'
                  }`}
                >
                  Chép cả câu
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-800/50">
            <button
              type="button"
              onClick={() => speakText(currentDict.sentence, accent, dictRate)}
              className="inline-flex items-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-6 py-3 text-sm font-extrabold uppercase text-white transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
            >
              <Volume2 className="h-5 w-5" />
              Nghe băng ({dictRate}x)
            </button>

            {dictMode === 'keyword' ? (
              <div className="mt-5 space-y-2">
                <p className="text-lg leading-relaxed font-bold text-slate-800 dark:text-slate-100">
                  {currentDict.sentence.replace(
                    new RegExp(`\\b${currentDict.missingWord}\\b`, 'i'),
                    '____________'
                  )}
                </p>
                <p className="text-xs text-slate-500">Gợi ý: {currentDict.hintVi}</p>
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                Nghe và gõ lại toàn bộ câu tiếng Anh bạn nghe được (tập bắt từ khóa trong 1 lượt nghe).
              </p>
            )}
          </div>

          <div className="mt-4">
            {dictMode === 'keyword' ? (
              <input
                type="text"
                disabled={dictChecked}
                value={dictInput}
                onChange={(e) => setDictInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !dictChecked && dictInput.trim()) {
                    const ok =
                      normalizeToken(dictInput) === normalizeToken(currentDict.missingWord);
                    setDictChecked(true);
                    setDictScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
                  }
                }}
                placeholder="Nhập từ còn thiếu..."
                className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-center font-mono text-base font-bold outline-none focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-950"
              />
            ) : (
              <textarea
                rows={3}
                disabled={dictChecked}
                value={dictInput}
                onChange={(e) => setDictInput(e.target.value)}
                placeholder="Gõ lại toàn bộ câu bạn nghe được..."
                className="w-full rounded-xl border-2 border-slate-200 bg-white p-3.5 text-sm outline-none focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-950"
              />
            )}
          </div>

          {dictChecked && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
              {dictMode === 'keyword' ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-extrabold">
                    {normalizeToken(dictInput) === normalizeToken(currentDict.missingWord) ? (
                      <span className="text-[#46A302] dark:text-[#89e219]">
                        ✓ Chính xác! Từ khóa: {currentDict.missingWord}
                      </span>
                    ) : (
                      <span className="text-[#EA2B2B]">
                        ✗ Đáp án chuẩn:{' '}
                        <span className="underline">{currentDict.missingWord}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={savingWord === currentDict.missingWord}
                    onClick={() =>
                      handleSaveDictWord(currentDict.missingWord, currentDict.sentence)
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Lưu "{currentDict.missingWord}" vào Sổ tay
                  </button>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="font-bold text-slate-500">So sánh từng từ:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentDict.sentence.split(/\s+/).map((tok, i) => {
                      const userToks = dictInput.trim().split(/\s+/).map(normalizeToken);
                      const matched = userToks.includes(normalizeToken(tok));
                      return (
                        <span
                          key={i}
                          className={`rounded-md px-1.5 py-0.5 font-semibold ${
                            matched
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {tok}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                <strong>Câu đầy đủ:</strong> {currentDict.sentence}
              </p>
            </div>
          )}

          <div className="mt-5">
            {!dictChecked ? (
              <button
                type="button"
                disabled={!dictInput.trim()}
                onClick={() => {
                  let ok = false;
                  if (dictMode === 'keyword') {
                    ok = normalizeToken(dictInput) === normalizeToken(currentDict.missingWord);
                  } else {
                    const targetTokens = currentDict.sentence.split(/\s+/).map(normalizeToken);
                    const userTokens = new Set(dictInput.trim().split(/\s+/).map(normalizeToken));
                    const hit = targetTokens.filter((t) => userTokens.has(t)).length;
                    ok = hit / Math.max(1, targetTokens.length) >= 0.75;
                  }
                  setDictChecked(true);
                  setDictScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
                }}
                className="w-full rounded-xl border-b-3 border-[#46A302] bg-[#58CC02] py-3 text-xs font-extrabold uppercase text-white disabled:opacity-50"
              >
                Kiểm tra
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDictIdx((i) => i + 1);
                  setDictInput('');
                  setDictChecked(false);
                }}
                className="w-full rounded-xl border-b-3 border-[#1899D6] bg-[#1CB0F6] py-3 text-xs font-extrabold uppercase text-white"
              >
                Câu nghe tiếp theo →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
