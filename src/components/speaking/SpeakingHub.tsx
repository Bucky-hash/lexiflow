import React, { useMemo, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Briefcase,
  Clock,
  Coffee,
  Compass,
  GraduationCap,
  History,
  Loader2,
  MessageCircle,
  Plane,
  Play,
  Sparkles,
  Target,
  Trash2,
  Wand2,
  AlertCircle,
  CheckCircle2,
  Award,
} from 'lucide-react';
import {
  SavedSpeakingSession,
  SpeakingDifficulty,
  SpeakingScenario,
  SpeakingScenarioCategory,
  VocabWord,
  VoiceAccent,
} from '../../types';
import { SPEAKING_SCENARIOS } from '../../data/speakingScenarios';
import { generateCustomSpeakingScenario, hasUsableAi } from '../../services/gemini';
import { isDue } from '../../utils/srs';

interface SpeakingHubProps {
  words: VocabWord[];
  customScenarios: SpeakingScenario[];
  sessions: SavedSpeakingSession[];
  defaultAccent: VoiceAccent;
  geminiApiKey: string;
  geminiModel: string;
  onStartScenario: (
    scenario: SpeakingScenario,
    difficulty: SpeakingDifficulty,
    targetVocab: string[]
  ) => void;
  onSaveCustomScenario: (scenario: SpeakingScenario) => void;
  onDeleteCustomScenario: (id: string) => void;
  onOpenSessionReport: (session: SavedSpeakingSession) => void;
  onDeleteSession: (id: string) => void;
}

type HubTab =
  | 'all'
  | 'daily-life'
  | 'career'
  | 'travel'
  | 'social-debate'
  | 'vstep-exam'
  | 'custom-builder'
  | 'history';

const DIFFICULTY_OPTIONS: { id: SpeakingDifficulty; label: string; desc: string }[] = [
  { id: 'A2-B1', label: 'A2–B1', desc: 'Rõ ràng, dễ bắt nhịp' },
  { id: 'B1-B2', label: 'B1–B2', desc: 'Tự nhiên hằng ngày' },
  { id: 'B2-C1', label: 'B2–C1', desc: 'Idiom & Phản biện sâu' },
  { id: 'C1-Native', label: 'C1 Bản xứ', desc: 'Tốc độ & sắc thái 100%' },
];

const CUSTOM_IDEAS = [
  'Phỏng vấn vị trí Software Engineer bằng tiếng Anh với Tech Lead',
  'Đặt bàn nhà hàng fine dining ở New York và hỏi món không dị ứng đậu phộng',
  'VSTEP Speaking Part 2: Chọn 1 trong 3 cách giải tỏa căng thẳng cho nhân viên văn phòng',
  'Thuyết phục sếp nước ngoài cho làm việc Hybrid 3 ngày/tuần',
  'Tán gẫu với người bạn Mỹ mới quen trong chuyến du lịch Đà Nẵng',
  'Khám bác sĩ ở Úc vì bị cảm cúm nhẹ và ho vài ngày',
];

function getCategoryBadge(cat: SpeakingScenarioCategory) {
  switch (cat) {
    case 'daily-life':
      return { label: 'Đời thực', cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' };
    case 'career':
      return { label: 'Công việc', cls: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300' };
    case 'travel':
      return { label: 'Du lịch', cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' };
    case 'social-debate':
      return { label: 'Tranh luận & Free Talk', cls: 'bg-purple-500/12 text-purple-700 dark:text-purple-300' };
    case 'vstep-exam':
      return { label: 'VSTEP / Exam', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300' };
    default:
      return { label: 'AI Tự tạo', cls: 'bg-pink-500/12 text-pink-700 dark:text-pink-300' };
  }
}

export const SpeakingHub: React.FC<SpeakingHubProps> = ({
  words,
  customScenarios,
  sessions,
  defaultAccent,
  geminiApiKey,
  geminiModel,
  onStartScenario,
  onSaveCustomScenario,
  onDeleteCustomScenario,
  onOpenSessionReport,
  onDeleteSession,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('all');
  const [difficulty, setDifficulty] = useState<SpeakingDifficulty>('B1-B2');
  const [injectSrsVocab, setInjectSrsVocab] = useState(true);

  // Custom AI Builder state
  const [customTopic, setCustomTopic] = useState('');
  const [customStyle, setCustomStyle] = useState<'native-roleplay' | 'vstep-exam'>('native-roleplay');
  const [customAccent, setCustomAccent] = useState<VoiceAccent>(defaultAccent);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [customError, setCustomError] = useState('');

  // Pull up to 5 active/weak/due words from user's SRS notebook to practice actively in speech
  const srsTargetWords = useMemo(() => {
    const now = Date.now();
    const active = words.filter((w) => w.status === 'active' && w.word.length >= 3);
    const prioritized = [...active].sort((a, b) => {
      const aDue = isDue(a, now) ? 0 : 1;
      const bDue = isDue(b, now) ? 0 : 1;
      return aDue - bDue || a.level - b.level || b.wrongCount - a.wrongCount;
    });
    return prioritized.slice(0, 5).map((w) => w.word);
  }, [words]);

  const allScenarios = useMemo(
    () => [...customScenarios, ...SPEAKING_SCENARIOS],
    [customScenarios]
  );

  const visibleScenarios = useMemo(() => {
    if (activeTab === 'all') return allScenarios;
    if (activeTab === 'custom-builder' || activeTab === 'history') return [];
    return allScenarios.filter((s) => s.category === activeTab);
  }, [activeTab, allScenarios]);

  const speakingStats = useMemo(() => {
    const totalSec = sessions.reduce((sum, s) => sum + s.durationSeconds, 0);
    const scored = sessions.filter((s) => s.report?.overallScore);
    const avgScore =
      scored.length > 0
        ? scored.reduce((sum, s) => sum + (s.report?.overallScore || 0), 0) / scored.length
        : null;
    const wpmSessions = sessions.filter((s) => s.wpm > 0);
    const avgWpm =
      wpmSessions.length > 0
        ? Math.round(wpmSessions.reduce((sum, s) => sum + s.wpm, 0) / wpmSessions.length)
        : 0;
    return {
      count: sessions.length,
      minutes: Math.max(0, Math.round(totalSec / 60)),
      avgScore,
      avgWpm,
    };
  }, [sessions]);

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTopic.trim()) return;
    if (!hasUsableAi(geminiApiKey)) {
      setCustomError('Vui lòng nhập Gemini API Key trong tab Cài đặt trước khi tạo kịch bản AI.');
      return;
    }
    setCreatingCustom(true);
    setCustomError('');
    try {
      const scenario = await generateCustomSpeakingScenario({
        topicOrSituation: customTopic.trim(),
        difficulty,
        accent: customAccent,
        styleMode: customStyle,
        targetVocab: injectSrsVocab ? srsTargetWords : [],
        apiKey: geminiApiKey,
        model: geminiModel,
      });
      onSaveCustomScenario(scenario);
      setCustomTopic('');
      onStartScenario(scenario, difficulty, injectSrsVocab ? srsTargetWords : []);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Không thể tạo kịch bản AI lúc này.');
    } finally {
      setCreatingCustom(false);
    }
  };

  const tabs: { id: HubTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'all', label: 'Tất cả', icon: Compass },
    { id: 'daily-life', label: 'Đời thực', icon: Coffee },
    { id: 'career', label: 'Công việc', icon: Briefcase },
    { id: 'travel', label: 'Du lịch', icon: Plane },
    { id: 'social-debate', label: 'Tranh luận & Free Talk', icon: MessageCircle },
    { id: 'vstep-exam', label: 'Luyện VSTEP 1:1', icon: GraduationCap },
    { id: 'custom-builder', label: 'Tự tạo kịch bản AI', icon: Wand2 },
    { id: 'history', label: `Lịch sử (${sessions.length})`, icon: History },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-indigo-500/20 bg-gradient-to-br from-slate-900 via-[#152442] to-indigo-950 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
              <AudioLines className="h-3.5 w-3.5" />
              AI Native Speaking Studio 1:1
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              Đối thoại 1:1 chân thực như nói với người bản xứ
            </h1>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Gọi thoại rảnh tay (Hands-Free), gợi ý câu mở lời & mẫu câu ăn điểm theo từng lượt,
              sửa lỗi trực tiếp sang cách nói bản xứ kèm luyện nhại (Shadowing) và chấm điểm toàn diện cuối buổi.
            </p>
          </div>

          {/* Quick Speaking Metrics */}
          <div className="grid shrink-0 grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur-xs">
              <div className="text-[10px] font-bold uppercase text-slate-300">Buổi nói</div>
              <div className="mt-1 text-xl font-black text-white">{speakingStats.count}</div>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur-xs">
              <div className="text-[10px] font-bold uppercase text-slate-300">Phút luyện</div>
              <div className="mt-1 text-xl font-black text-emerald-300">{speakingStats.minutes}p</div>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur-xs">
              <div className="text-[10px] font-bold uppercase text-slate-300">Điểm TB</div>
              <div className="mt-1 text-xl font-black text-amber-300">
                {speakingStats.avgScore !== null ? speakingStats.avgScore.toFixed(1) : '—'}
              </div>
            </div>
          </div>
        </div>

        {!hasUsableAi(geminiApiKey) && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              Chưa có Gemini API Key — hãy vào tab <strong>Cài đặt</strong> nhập API Key để AI phản hồi 1:1 và chấm điểm theo thời gian thực.
            </span>
          </div>
        )}
      </div>

      {/* Controls Strip: Difficulty + SRS Vocab Injection */}
      <div className="grid gap-4 rounded-3xl border-2 border-slate-200/80 bg-white p-4 shadow-xs lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
        <div className="lg:col-span-7">
          <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Trình độ phản hồi của người bản xứ
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDifficulty(opt.id)}
                className={`rounded-2xl border-2 px-3 py-2 text-left transition ${
                  difficulty === opt.id
                    ? 'border-[#1CB0F6] bg-[#1CB0F6]/10 dark:bg-[#1CB0F6]/15'
                    : 'border-slate-200/80 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                }`}
              >
                <div
                  className={`text-xs font-extrabold ${
                    difficulty === opt.id
                      ? 'text-[#1899D6] dark:text-[#66d1ff]'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {opt.label}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                <BookOpen className="h-3.5 w-3.5 text-[#58CC02]" />
                Lồng ghép từ vựng Sổ tay SRS
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Tự động chọn từ cần ôn để bạn áp dụng ngay khi nói
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInjectSrsVocab((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                injectSrsVocab ? 'bg-[#58CC02]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              aria-label="Toggle SRS Vocab Injection"
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition ${
                  injectSrsVocab ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          {injectSrsVocab && srsTargetWords.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {srsTargetWords.map((w) => (
                <span
                  key={w}
                  className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-2xs ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                >
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-extrabold transition ${
              activeTab === id
                ? id === 'custom-builder'
                  ? 'border-purple-500 bg-purple-500/12 text-purple-700 dark:text-purple-300'
                  : 'border-[#58CC02] bg-[#58CC02]/12 text-[#46A302] dark:text-[#89e219]'
                : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB: CUSTOM AI SCENARIO BUILDER */}
      {activeTab === 'custom-builder' && (
        <div className="rounded-3xl border-2 border-purple-200/80 bg-white p-6 shadow-xs dark:border-purple-900/50 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                Tự tạo kịch bản đối thoại 1:1 bất kỳ bằng AI
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Nhập bất cứ tình huống thực tế hoặc đề Speaking VSTEP/IELTS nào — AI sẽ tạo nhân vật bản xứ, nhiệm vụ, gợi ý mở lời B1–C1 và bộ mẫu câu riêng cho bạn.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateCustom} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                Tình huống hoặc chủ đề bạn muốn luyện nói
              </label>
              <textarea
                rows={3}
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Ví dụ: Phỏng vấn vị trí Senior Frontend Developer với Hiring Manager người Mỹ, hỏi về React và kinh nghiệm xử lý dự án gấp..."
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-purple-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
              />
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-400">Gợi ý nhanh:</div>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setCustomTopic(idea)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-600 transition hover:border-purple-400 hover:text-purple-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-purple-500"
                  >
                    + {idea}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  Phong cách đối thoại
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomStyle('native-roleplay')}
                    className={`rounded-xl border-2 py-2.5 text-xs font-extrabold transition ${
                      customStyle === 'native-roleplay'
                        ? 'border-purple-500 bg-purple-500/12 text-purple-700 dark:text-purple-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    🗣️ Nhập vai bản xứ
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomStyle('vstep-exam')}
                    className={`rounded-xl border-2 py-2.5 text-xs font-extrabold transition ${
                      customStyle === 'vstep-exam'
                        ? 'border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    🎓 Giám khảo VSTEP/IELTS
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  Giọng người đối thoại
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomAccent('en-US')}
                    className={`rounded-xl border-2 py-2.5 text-xs font-extrabold transition ${
                      customAccent === 'en-US'
                        ? 'border-[#1CB0F6] bg-[#1CB0F6]/12 text-[#1899D6] dark:text-[#66d1ff]'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    🇺🇸 Anh – Mỹ (US)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomAccent('en-GB')}
                    className={`rounded-xl border-2 py-2.5 text-xs font-extrabold transition ${
                      customAccent === 'en-GB'
                        ? 'border-[#1CB0F6] bg-[#1CB0F6]/12 text-[#1899D6] dark:text-[#66d1ff]'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    🇬🇧 Anh – Anh (UK)
                  </button>
                </div>
              </div>
            </div>

            {customError && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                {customError}
              </div>
            )}

            <button
              type="submit"
              disabled={creatingCustom || !customTopic.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-3.5 text-sm font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 sm:w-auto"
            >
              {creatingCustom ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AI đang thiết kế nhân vật & bộ mẫu câu...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Tạo kịch bản & Bắt đầu nói ngay
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* TAB: SESSION HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-3">
          {sessions.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <History className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 text-sm font-extrabold text-slate-800 dark:text-slate-200">
                Chưa có lịch sử luyện nói nào
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Hãy chọn một kịch bản đối thoại 1:1 và hoàn thành buổi nói đầu tiên để xem báo cáo tiến bộ tại đây!
              </p>
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-slate-200/80 bg-white p-4 transition hover:border-[#1CB0F6]/60 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-2xl dark:bg-slate-800">
                    {s.personaAvatar}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {s.scenarioTitle}
                      </h4>
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {s.difficulty}
                      </span>
                      {s.report && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                          <Award className="h-3 w-3" />
                          {s.report.overallScore.toFixed(1)}/10
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{new Date(s.endedAt).toLocaleString('vi-VN')}</span>
                      <span>• {s.userTurnsCount} lượt nói ({s.totalUserWords} từ)</span>
                      <span>
                        • Nhiệm vụ: {s.completedMissionIds.length}/{s.totalMissions}
                      </span>
                      {s.wpm > 0 && <span>• {s.wpm} WPM</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSessionReport(s)}
                    className="rounded-xl bg-[#1CB0F6]/15 px-3.5 py-2 text-xs font-extrabold text-[#1899D6] transition hover:bg-[#1CB0F6]/25 dark:text-[#66d1ff]"
                  >
                    Xem báo cáo & Hội thoại
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(s.id)}
                    className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="Xóa phiên này"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SCENARIO CARDS GRID */}
      {activeTab !== 'custom-builder' && activeTab !== 'history' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleScenarios.map((sc) => {
            const catBadge = getCategoryBadge(sc.category);
            return (
              <div
                key={sc.id}
                className="group flex flex-col justify-between rounded-3xl border-2 border-slate-200/80 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-[#1CB0F6] hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#1CB0F6]/80"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-2xl shadow-inner dark:bg-slate-800">
                        {sc.persona.avatar}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                            {sc.persona.name}
                          </span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {sc.persona.accent === 'en-GB' ? '🇬🇧 UK' : '🇺🇸 US'}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {sc.persona.role} • {sc.persona.location}
                        </div>
                      </div>
                    </div>

                    {sc.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomScenario(sc.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40"
                        title="Xóa kịch bản tự tạo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${catBadge.cls}`}>
                      {sc.vstepPart ? `VSTEP ${sc.vstepPart}` : catBadge.label}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Gợi ý: {sc.difficulty}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Clock className="h-2.5 w-2.5" /> ~{sc.estimatedMinutes}p
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-black leading-snug text-slate-900 dark:text-white">
                    {sc.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {sc.subtitle}
                  </p>

                  {/* Preview opening line */}
                  <div className="mt-3.5 rounded-2xl bg-slate-50 p-3 text-xs italic text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    “{sc.openingLineEn.slice(0, 105)}
                    {sc.openingLineEn.length > 105 ? '...' : ''}”
                  </div>

                  {/* Quick feature pills */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Target className="h-3.5 w-3.5 text-emerald-500" />
                      {sc.missions.length} nhiệm vụ
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#1CB0F6]" />
                      {sc.sentencePatterns.length} mẫu câu + gợi ý B1–C1
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onStartScenario(sc, difficulty, injectSrsVocab ? srsTargetWords : [])
                  }
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#58CC02] py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-[0_3px_0_#46A302] transition active:translate-y-0.5 active:shadow-none hover:brightness-105"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Bắt đầu đối thoại 1:1
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
