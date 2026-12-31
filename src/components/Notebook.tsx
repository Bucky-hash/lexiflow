import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Volume2,
  Sparkles,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  RotateCcw,
  Play,
  Tag,
} from 'lucide-react';
import { VSTEP_TOPICS, VocabLevel, VocabStatus, VocabWord, VoiceAccent } from '../types';
import { formatRelativeTime, isDue, isLeech } from '../utils/srs';
import { speakText } from '../utils/speech';

export type NotebookFilter = 'all' | 'due' | 'leech' | 'unenriched' | 'mastered' | VocabLevel;

interface NotebookProps {
  words: VocabWord[];
  accent: VoiceAccent;
  hasApiKey: boolean;
  initialFilter: NotebookFilter;
  onAddWord: (word: Omit<VocabWord, 'id' | 'createdAt' | 'nextReviewAt' | 'lastReviewedAt' | 'correctCount' | 'wrongCount'>) => Promise<void>;
  onUpdateWord: (word: VocabWord) => Promise<void>;
  onDeleteWord: (id: string) => Promise<void>;
  onEnrichWords: (targetWords: VocabWord[]) => Promise<void>;
  onGenerateMnemonic: (word: VocabWord) => Promise<void>;
  onStudySubset: (subset: VocabWord[]) => void;
  enrichingProgress: { done: number; total: number } | null;
}

const PAGE_SIZE = 40;

export const Notebook: React.FC<NotebookProps> = ({
  words,
  accent,
  hasApiKey,
  initialFilter,
  onAddWord,
  onUpdateWord,
  onDeleteWord,
  onEnrichWords,
  onGenerateMnemonic,
  onStudySubset,
  enrichingProgress,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<NotebookFilter>(initialFilter);
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [editingWord, setEditingWord] = useState<VocabWord | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [mnemonicLoadingId, setMnemonicLoadingId] = useState<string | null>(null);

  const [formState, setFormState] = useState({
    word: '',
    ipa: '',
    pos: 'noun',
    meaning: '',
    level: 1 as VocabLevel,
    topic: 'General',
    synonyms: '',
    collocations: '',
    exampleEn: '',
    exampleVi: '',
    fillBlankSentence: '',
    fillBlankHint: '',
  });

  React.useEffect(() => {
    setFilter(initialFilter);
    setPage(1);
  }, [initialFilter]);

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return words.filter((w) => {
      if (q) {
        const hit =
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          w.ipa.toLowerCase().includes(q) ||
          (w.topic || '').toLowerCase().includes(q) ||
          (w.synonyms || []).some((s) => s.toLowerCase().includes(q)) ||
          (w.collocations || []).some((c) => c.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (topicFilter !== 'all' && (w.topic || 'General') !== topicFilter) {
        return false;
      }
      if (filter === 'all') return true;
      if (filter === 'due') return isDue(w, now);
      if (filter === 'leech') return w.status === 'active' && isLeech(w);
      if (filter === 'unenriched') return w.status === 'active' && !w.aiEnriched;
      if (filter === 'mastered') return w.status === 'mastered' || w.status === 'ignored';
      return w.status === 'active' && w.level === filter;
    });
  }, [words, search, filter, topicFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredWords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleWords = filteredWords.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const unenrichedInFilter = useMemo(
    () => filteredWords.filter((w) => !w.aiEnriched).slice(0, 16),
    [filteredWords]
  );

  const openAddModal = () => {
    setEditingWord(null);
    setFormState({
      word: '',
      ipa: '',
      pos: 'noun',
      meaning: '',
      level: 1,
      topic: topicFilter !== 'all' ? topicFilter : 'General',
      synonyms: '',
      collocations: '',
      exampleEn: '',
      exampleVi: '',
      fillBlankSentence: '',
      fillBlankHint: '',
    });
    setIsAddOpen(true);
  };

  const openEditModal = (w: VocabWord) => {
    setEditingWord(w);
    setFormState({
      word: w.word,
      ipa: w.ipa,
      pos: w.pos || '',
      meaning: w.meaning,
      level: w.level,
      topic: w.topic || 'General',
      synonyms: (w.synonyms || []).join(', '),
      collocations: (w.collocations || []).join(', '),
      exampleEn: w.exampleEn || '',
      exampleVi: w.exampleVi || '',
      fillBlankSentence: w.fillBlankSentence || '',
      fillBlankHint: w.fillBlankHint || '',
    });
    setIsAddOpen(true);
  };

  const parseCsvList = (raw: string): string[] | undefined => {
    const arr = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return arr.length > 0 ? arr : undefined;
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.word.trim()) return;

    const common = {
      word: formState.word.trim(),
      ipa: formState.ipa.trim(),
      pos: formState.pos.trim(),
      meaning: formState.meaning.trim(),
      level: formState.level,
      topic: formState.topic || 'General',
      synonyms: parseCsvList(formState.synonyms),
      collocations: parseCsvList(formState.collocations),
      exampleEn: formState.exampleEn.trim() || undefined,
      exampleVi: formState.exampleVi.trim() || undefined,
      fillBlankSentence: formState.fillBlankSentence.trim() || undefined,
      fillBlankHint: formState.fillBlankHint.trim() || undefined,
      aiEnriched: Boolean(formState.exampleEn.trim() && formState.fillBlankSentence.trim()),
    };

    if (editingWord) {
      await onUpdateWord({
        ...editingWord,
        ...common,
      });
    } else {
      await onAddWord({
        ...common,
        status: 'active',
      });
    }
    setIsAddOpen(false);
  };

  const toggleStatus = async (w: VocabWord) => {
    const nextStatus: VocabStatus = w.status === 'active' ? 'mastered' : 'active';
    await onUpdateWord({ ...w, status: nextStatus });
  };

  const changeLevel = async (w: VocabWord, level: VocabLevel) => {
    await onUpdateWord({ ...w, level });
  };

  const handleMnemonic = async (w: VocabWord) => {
    setMnemonicLoadingId(w.id);
    try {
      await onGenerateMnemonic(w);
    } finally {
      setMnemonicLoadingId(null);
    }
  };

  const filterChips: { id: NotebookFilter; label: string }[] = [
    { id: 'all', label: `Tất cả (${words.length})` },
    { id: 'due', label: 'Đến hạn ôn' },
    { id: 'leech', label: 'Từ hay quên' },
    { id: 1, label: 'Cấp 1' },
    { id: 2, label: 'Cấp 2' },
    { id: 3, label: 'Cấp 3' },
    { id: 4, label: 'Cấp 4' },
    { id: 5, label: 'Cấp 5' },
    { id: 'unenriched', label: 'Chưa có AI' },
    { id: 'mastered', label: 'Đã thuộc' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm từ, nghĩa, IPA, paraphrase, collocation..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filteredWords.length > 0 && (
            <button
              type="button"
              onClick={() => onStudySubset(filteredWords.slice(0, 50))}
              className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#58CC02] bg-[#58CC02]/10 px-3.5 py-2 text-xs font-extrabold text-[#46A302] transition hover:bg-[#58CC02]/20 dark:text-[#89e219]"
              title="Ôn tập ngay danh sách đang lọc"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Ôn nhóm này ({Math.min(50, filteredWords.length)})
            </button>
          )}

          {unenrichedInFilter.length > 0 && (
            <button
              type="button"
              disabled={!hasApiKey || Boolean(enrichingProgress)}
              onClick={() => onEnrichWords(unenrichedInFilter)}
              className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 py-2.5 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0 disabled:opacity-50"
              title={hasApiKey ? 'Sinh ví dụ, Paraphrase, Collocations & Chủ đề bằng Gemini' : 'Cần nhập Gemini API Key trong Cài đặt'}
            >
              {enrichingProgress ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Đang sinh AI ({enrichingProgress.done}/{enrichingProgress.total})
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Sinh AI ({unenrichedInFilter.length} từ)
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-4 py-2.5 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
          >
            <Plus className="h-4 w-4" />
            Thêm từ
          </button>
        </div>
      </div>

      {/* Level/Status filter chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {filterChips.map((chip) => (
          <button
            key={String(chip.id)}
            type="button"
            onClick={() => {
              setFilter(chip.id);
              setPage(1);
            }}
            className={`shrink-0 rounded-2xl border-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
              filter === chip.id
                ? 'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* VSTEP Topic Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-slate-400">
          <Tag className="h-3.5 w-3.5" />
          Chủ đề VSTEP:
        </span>
        <button
          type="button"
          onClick={() => {
            setTopicFilter('all');
            setPage(1);
          }}
          className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
            topicFilter === 'all'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          Tất cả
        </button>
        {VSTEP_TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTopicFilter(t);
              setPage(1);
            }}
            className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
              topicFilter === t
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="text-xs text-slate-500 dark:text-slate-400">
        Hiển thị {visibleWords.length} / {filteredWords.length} từ
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {visibleWords.map((w) => {
          const leech = isLeech(w);
          return (
            <div
              key={w.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {w.emoji && <span className="text-lg">{w.emoji}</span>}
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      {w.word}
                    </h4>
                    {w.pos && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {w.pos}
                      </span>
                    )}
                    {w.topic && (
                      <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                        {w.topic}
                      </span>
                    )}
                    {leech && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        Leech
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => speakText(w.word, accent, 1.0)}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                      title="Phát âm"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(w)}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                      title="Chỉnh sửa"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Xóa từ "${w.word}" khỏi sổ tay?`)) onDeleteWord(w.id);
                      }}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      title="Xóa"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {w.ipa && (
                  <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {w.ipa}
                  </div>
                )}

                <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">{w.meaning}</p>

                {w.synonyms && w.synonyms.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px]">
                    <span className="font-bold text-slate-400">Paraphrase:</span>
                    {w.synonyms.map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                {w.collocations && w.collocations.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px]">
                    <span className="font-bold text-slate-400">Collocations:</span>
                    {w.collocations.map((c) => (
                      <span
                        key={c}
                        className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}

                {w.exampleEn && (
                  <div className="mt-2.5 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                    <div className="font-medium text-slate-700 dark:text-slate-200">
                      “{w.exampleEn}”
                    </div>
                    {w.exampleVi && (
                      <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {w.exampleVi}
                      </div>
                    )}
                  </div>
                )}

                {w.mnemonic && (
                  <div className="mt-2 rounded-xl bg-amber-50/70 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <span className="font-semibold">Mẹo nhớ: </span>
                    {w.mnemonic}
                  </div>
                )}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <select
                    value={w.level}
                    onChange={(e) => changeLevel(w, Number(e.target.value) as VocabLevel)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {[1, 2, 3, 4, 5].map((lv) => (
                      <option key={lv} value={lv}>
                        Cấp {lv}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] text-slate-400">
                    {w.status === 'active' ? formatRelativeTime(w.nextReviewAt) : 'Đã bỏ qua'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {leech && hasApiKey && !w.mnemonic && (
                    <button
                      type="button"
                      disabled={mnemonicLoadingId === w.id}
                      onClick={() => handleMnemonic(w)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                    >
                      {mnemonicLoadingId === w.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      Mẹo nhớ
                    </button>
                  )}
                  {!w.aiEnriched && hasApiKey && (
                    <button
                      type="button"
                      disabled={Boolean(enrichingProgress)}
                      onClick={() => onEnrichWords([w])}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300"
                    >
                      <Sparkles className="h-3 w-3" />
                      AI
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleStatus(w)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                      w.status === 'active'
                        ? 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-slate-800 dark:text-slate-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {w.status === 'active' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        Đã thuộc
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3 w-3" />
                        Học lại
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900"
          >
            Trước
          </button>
          <span className="text-xs text-slate-500">
            Trang {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900"
          >
            Sau
          </button>
        </div>
      )}

      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingWord ? 'Chỉnh sửa từ vựng' : 'Thêm từ vựng mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Từ vựng *
                  </label>
                  <input
                    required
                    value={formState.word}
                    onChange={(e) => setFormState({ ...formState, word: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Phiên âm IPA
                  </label>
                  <input
                    value={formState.ipa}
                    onChange={(e) => setFormState({ ...formState, ipa: e.target.value })}
                    placeholder="/.../"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Từ loại
                  </label>
                  <input
                    value={formState.pos}
                    onChange={(e) => setFormState({ ...formState, pos: e.target.value })}
                    placeholder="noun, verb..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Chủ đề VSTEP
                  </label>
                  <select
                    value={formState.topic}
                    onChange={(e) => setFormState({ ...formState, topic: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {VSTEP_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Cấp độ (1–5)
                  </label>
                  <select
                    value={formState.level}
                    onChange={(e) =>
                      setFormState({ ...formState, level: Number(e.target.value) as VocabLevel })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {[1, 2, 3, 4, 5].map((lv) => (
                      <option key={lv} value={lv}>
                        Cấp {lv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nghĩa tiếng Việt
                </label>
                <input
                  value={formState.meaning}
                  onChange={(e) => setFormState({ ...formState, meaning: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Từ đồng nghĩa / Paraphrase (cách nhau bằng dấu phẩy)
                  </label>
                  <input
                    value={formState.synonyms}
                    onChange={(e) => setFormState({ ...formState, synonyms: e.target.value })}
                    placeholder="crucial, essential, vital"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Collocations (cách nhau bằng dấu phẩy)
                  </label>
                  <input
                    value={formState.collocations}
                    onChange={(e) => setFormState({ ...formState, collocations: e.target.value })}
                    placeholder="play a vital role, take measures"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Câu ví dụ tiếng Anh
                </label>
                <input
                  value={formState.exampleEn}
                  onChange={(e) => setFormState({ ...formState, exampleEn: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Dịch nghĩa câu ví dụ
                </label>
                <input
                  value={formState.exampleVi}
                  onChange={(e) => setFormState({ ...formState, exampleVi: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Câu bài tập điền từ (dùng ___ cho chỗ trống)
                </label>
                <input
                  value={formState.fillBlankSentence}
                  onChange={(e) => setFormState({ ...formState, fillBlankSentence: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-5 py-2 text-xs font-extrabold text-white uppercase hover:brightness-105 active:translate-y-[2px] active:border-b-0"
                >
                  Lưu lại
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
