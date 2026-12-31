import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Turtle,
  X,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  Loader2,
  RotateCw,
  Lightbulb,
  Zap,
  Flame,
} from 'lucide-react';
import { ReviewMode, SrsRating, VocabWord, VoiceAccent } from '../types';
import { isLeech, LEVEL_INTERVAL_LABELS } from '../utils/srs';
import { speakText } from '../utils/speech';
import { AnswerMatch, evaluateTypedAnswer } from '../utils/typo';

interface ReviewSessionProps {
  initialWords: VocabWord[];
  allWords: VocabWord[];
  mode: ReviewMode;
  accent: VoiceAccent;
  hasApiKey: boolean;
  onAnswerWord: (word: VocabWord, rating: SrsRating) => Promise<VocabWord>;
  onEnrichWords: (words: VocabWord[]) => Promise<void>;
  onGenerateMnemonic: (word: VocabWord) => Promise<void>;
  onExit: () => void;
}

type ActiveExercise = 'quiz' | 'listen-quiz' | 'typing' | 'flashcard';

function pickExerciseForWord(word: VocabWord, mode: ReviewMode, idx: number): ActiveExercise {
  if (mode === 'sprint') return 'quiz';
  if (mode === 'quiz') return 'quiz';
  if (mode === 'listen-quiz') return 'listen-quiz';
  if (mode === 'typing') return 'typing';
  if (mode === 'flashcard') return 'flashcard';
  const cycle: ActiveExercise[] = ['quiz', 'listen-quiz', 'typing', 'quiz', 'typing'];
  return cycle[(idx + word.level) % cycle.length];
}

function buildOptions(target: VocabWord, allWords: VocabWord[]): VocabWord[] {
  const targetLower = target.word.toLowerCase();
  const samePos = allWords.filter(
    (w) =>
      w.id !== target.id &&
      w.word.toLowerCase() !== targetLower &&
      target.pos &&
      w.pos === target.pos
  );
  const others = allWords.filter(
    (w) => w.id !== target.id && w.word.toLowerCase() !== targetLower
  );

  const picked: VocabWord[] = [];
  const usedWords = new Set<string>([targetLower]);

  const drawFrom = (pool: VocabWord[]) => {
    const copy = [...pool];
    while (picked.length < 3 && copy.length > 0) {
      const r = Math.floor(Math.random() * copy.length);
      const candidate = copy.splice(r, 1)[0];
      const key = candidate.word.toLowerCase();
      if (!usedWords.has(key)) {
        usedWords.add(key);
        picked.push(candidate);
      }
    }
  };

  drawFrom(samePos);
  drawFrom(others);

  const combined = [target, ...picked];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }
  return combined;
}

function buildBlankSentence(word: VocabWord): string | null {
  if (word.fillBlankSentence) return word.fillBlankSentence.replace(/_{2,}/g, '___________');
  if (word.exampleEn) {
    const escaped = word.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const replaced = word.exampleEn.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '___________');
    if (replaced !== word.exampleEn) return replaced;
  }
  return null;
}

const SPRINT_SECONDS = 180;

export const ReviewSession: React.FC<ReviewSessionProps> = ({
  initialWords,
  allWords,
  mode,
  accent,
  hasApiKey,
  onAnswerWord,
  onEnrichWords,
  onGenerateMnemonic,
  onExit,
}) => {
  const isSprint = mode === 'sprint';
  const [queue, setQueue] = useState<VocabWord[]>(initialWords);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [showLetterHints, setShowLetterHints] = useState(false);
  const [checkState, setCheckState] = useState<'idle' | 'correct' | 'wrong' | 'typo'>('idle');
  const [results, setResults] = useState<{ correct: number; wrong: number }>({
    correct: 0,
    wrong: 0,
  });
  const [sprintSecLeft, setSprintSecLeft] = useState<number>(SPRINT_SECONDS);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [enriching, setEnriching] = useState(false);
  const [loadingMnemonic, setLoadingMnemonic] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const currentWord = queue[index];
  const isFinished = index >= queue.length || (isSprint && sprintSecLeft <= 0);

  // Sprint countdown
  useEffect(() => {
    if (!isSprint || isFinished) return;
    const id = window.setInterval(() => {
      setSprintSecLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isSprint, isFinished]);

  const exercise: ActiveExercise = useMemo(() => {
    if (!currentWord) return 'quiz';
    return pickExerciseForWord(currentWord, mode, index);
  }, [currentWord, mode, index]);

  const options: VocabWord[] = useMemo(() => {
    if (!currentWord) return [];
    return buildOptions(currentWord, allWords.length >= 4 ? allWords : queue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWord?.id, index]);

  useEffect(() => {
    setQueue((prev) =>
      prev.map((item) => initialWords.find((w) => w.id === item.id) || item)
    );
  }, [initialWords]);

  useEffect(() => {
    if (!currentWord) return;
    setFlipped(false);
    setSelectedOptionId(null);
    setTyped('');
    setShowLetterHints(false);
    setCheckState('idle');

    if (exercise === 'flashcard') {
      speakText(currentWord.word, accent, 1.0);
    }
    if (exercise === 'typing') {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [index, currentWord?.id, exercise, accent]);

  const recordOutcome = useCallback(
    async (rating: SrsRating) => {
      if (!currentWord) return;
      const isCorrect = rating !== 'again';
      const updated = await onAnswerWord(currentWord, rating);
      setQueue((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setResults((r) => ({
        correct: r.correct + (isCorrect ? 1 : 0),
        wrong: r.wrong + (isCorrect ? 0 : 1),
      }));
      if (isCorrect) {
        setCombo((c) => {
          const next = c + 1;
          setBestCombo((b) => Math.max(b, next));
          return next;
        });
      } else {
        setCombo(0);
      }
    },
    [currentWord, onAnswerWord]
  );

  const goNext = useCallback(() => {
    setIndex((i) => i + 1);
  }, []);

  const handleSprintPick = useCallback(
    async (optId: string) => {
      if (!currentWord || checkState !== 'idle') return;
      setSelectedOptionId(optId);
      const isCorrect = optId === currentWord.id;
      setCheckState(isCorrect ? 'correct' : 'wrong');
      if (isCorrect) speakText(currentWord.word, accent, 1.1);
      await recordOutcome(isCorrect ? 'good' : 'again');
      setTimeout(() => {
        setIndex((i) => i + 1);
      }, isCorrect ? 380 : 950);
    },
    [currentWord, checkState, accent, recordOutcome]
  );

  const handleCheck = useCallback(async () => {
    if (!currentWord || checkState !== 'idle') return;

    if (exercise === 'quiz' || exercise === 'listen-quiz') {
      if (!selectedOptionId) return;
      const isCorrect = selectedOptionId === currentWord.id;
      setCheckState(isCorrect ? 'correct' : 'wrong');
      speakText(currentWord.word, accent, isCorrect ? 1.0 : 0.85);
      await recordOutcome(isCorrect ? 'good' : 'again');
      return;
    }

    if (exercise === 'typing') {
      const outcome: AnswerMatch = evaluateTypedAnswer(typed, currentWord.word);
      if (outcome === 'exact') {
        setCheckState('correct');
        speakText(currentWord.word, accent, 1.0);
        await recordOutcome('good');
      } else if (outcome === 'typo') {
        setCheckState('typo');
      } else {
        setCheckState('wrong');
        speakText(currentWord.word, accent, 0.85);
        await recordOutcome('again');
      }
    }
  }, [currentWord, checkState, exercise, selectedOptionId, typed, accent, recordOutcome]);

  const handleSkip = async () => {
    if (!currentWord || checkState !== 'idle') return;
    setCheckState('wrong');
    speakText(currentWord.word, accent, 0.9);
    await recordOutcome('again');
  };

  const handleFlashcardRate = useCallback(
    async (rating: SrsRating) => {
      await recordOutcome(rating);
      goNext();
    },
    [recordOutcome, goNext]
  );

  const handleTypoRetry = () => {
    setCheckState('idle');
    setTyped('');
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleTypoAccept = async () => {
    if (!currentWord) return;
    speakText(currentWord.word, accent, 1.0);
    await recordOutcome('good');
    goNext();
  };

  const handleTypoMarkWrong = async () => {
    if (!currentWord) return;
    await recordOutcome('again');
    goNext();
  };

  const handleEnrichUpcoming = async () => {
    if (!hasApiKey || enriching) return;
    const upcoming = queue.slice(index, index + 8).filter((w) => !w.aiEnriched);
    if (upcoming.length === 0) return;
    setEnriching(true);
    try {
      await onEnrichWords(upcoming);
    } finally {
      setEnriching(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isFinished || !currentWord) return;
      const target = e.target as HTMLElement | null;
      const isInputFocused = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (exercise === 'flashcard' && flipped && !isInputFocused) {
        if (e.key === '1') {
          e.preventDefault();
          handleFlashcardRate('again');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          handleFlashcardRate('hard');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          handleFlashcardRate('good');
          return;
        }
        if (e.key === '4') {
          e.preventDefault();
          handleFlashcardRate('easy');
          return;
        }
      }

      if ((exercise === 'quiz' || exercise === 'listen-quiz') && checkState === 'idle') {
        const num = Number(e.key);
        if (num >= 1 && num <= options.length) {
          e.preventDefault();
          const chosen = options[num - 1];
          if (isSprint) {
            handleSprintPick(chosen.id);
          } else {
            setSelectedOptionId(chosen.id);
            if (exercise === 'listen-quiz') {
              speakText(chosen.word, accent, 1.0);
            }
          }
        }
      }

      if (e.code === 'Space' && !isInputFocused) {
        e.preventDefault();
        if (exercise === 'flashcard' && !flipped) {
          setFlipped(true);
        }
        speakText(currentWord.word, accent, 1.0);
      }

      if (e.code === 'Enter') {
        if (exercise === 'flashcard' && flipped) {
          e.preventDefault();
          handleFlashcardRate('good');
        } else if (exercise !== 'flashcard' && !isSprint) {
          if (checkState === 'idle') {
            e.preventDefault();
            handleCheck();
          } else if (checkState === 'correct' || checkState === 'wrong') {
            e.preventDefault();
            goNext();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isFinished,
    currentWord,
    exercise,
    flipped,
    checkState,
    options,
    accent,
    isSprint,
    handleCheck,
    handleSprintPick,
    handleFlashcardRate,
    goNext,
  ]);

  if (isFinished) {
    const total = results.correct + results.wrong;
    const accuracy = total > 0 ? Math.round((results.correct / total) * 100) : 100;
    const elapsedMin = Math.max(0.2, (SPRINT_SECONDS - sprintSecLeft) / 60);
    const wpm = Math.round(total / elapsedMin);
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#58CC02]/15 text-4xl">
          {isSprint ? '⚡' : '🏆'}
        </div>
        <h2 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">
          {isSprint ? 'Hoàn thành Sprint tốc độ!' : 'Hoàn thành phiên học!'}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isSprint
            ? `Tốc độ đạt ${wpm} từ/phút • Chuỗi combo cao nhất: ${bestCombo} 🔥`
            : 'Lịch lặp lại ngắt quãng đã được lưu tự động.'}
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-2xl border-2 border-[#58CC02]/30 bg-[#58CC02]/10 p-3">
            <div className="text-2xl font-extrabold text-[#46A302] dark:text-[#78e024]">
              {results.correct}
            </div>
            <div className="text-xs font-bold text-[#46A302]">Chính xác</div>
          </div>
          <div className="rounded-2xl border-2 border-[#FF4B4B]/30 bg-[#FF4B4B]/10 p-3">
            <div className="text-2xl font-extrabold text-[#EA2B2B] dark:text-[#ff6b6b]">
              {results.wrong}
            </div>
            <div className="text-xs font-bold text-[#EA2B2B]">Cần ôn lại</div>
          </div>
          <div className="rounded-2xl border-2 border-[#1CB0F6]/30 bg-[#1CB0F6]/10 p-3">
            <div className="text-2xl font-extrabold text-[#1899D6] dark:text-[#58ccff]">
              {accuracy}%
            </div>
            <div className="text-xs font-bold text-[#1899D6]">Tỷ lệ đúng</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="mt-7 w-full rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] py-3.5 text-sm font-extrabold tracking-wide text-white uppercase transition hover:brightness-105 active:translate-y-[3px] active:border-b-0"
        >
          Tiếp tục về Trang chủ
        </button>
      </div>
    );
  }

  const progressPct = isSprint
    ? Math.round((sprintSecLeft / SPRINT_SECONDS) * 100)
    : Math.max(4, Math.round(((index + 1) / queue.length) * 100));
  const leech = isLeech(currentWord);
  const blankSentence = buildBlankSentence(currentWord);
  const canCheck =
    exercise === 'quiz' || exercise === 'listen-quiz'
      ? Boolean(selectedOptionId)
      : exercise === 'typing'
        ? typed.trim().length > 0
        : false;

  const targetChars = currentWord.word.split('');

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-2xl flex-col justify-between pb-32 md:pb-28">
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Thoát phiên học"
          >
            <X className="h-6 w-6" />
          </button>

          <div className="relative h-4 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              style={{ width: `${progressPct}%` }}
              className={`relative h-full rounded-full transition-all duration-300 ${
                isSprint && sprintSecLeft <= 30 ? 'bg-rose-500' : 'bg-[#58CC02]'
              }`}
            >
              <div className="mx-2 mt-1 h-1 rounded-full bg-white/30" />
            </div>
          </div>

          {isSprint ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1 font-mono text-xs font-black text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <Zap className="h-3.5 w-3.5" />
                {String(Math.floor(sprintSecLeft / 60)).padStart(2, '0')}:
                {String(sprintSecLeft % 60).padStart(2, '0')}
              </span>
              {combo >= 2 && (
                <span className="inline-flex items-center gap-0.5 rounded-xl bg-[#FF9600] px-2 py-1 text-xs font-black text-white">
                  <Flame className="h-3.5 w-3.5 fill-current" />
                  x{combo}
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
              {index + 1}/{queue.length}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-200/80 px-3 py-1 text-[11px] font-extrabold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Cấp {currentWord.level}
            </span>
            {currentWord.topic && (
              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                {currentWord.topic}
              </span>
            )}
            {leech && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF9600]/15 px-3 py-1 text-[11px] font-extrabold text-[#CC7800] dark:text-[#FFA826]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Hay quên ({currentWord.wrongCount})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {hasApiKey && !currentWord.aiEnriched && (
              <button
                type="button"
                disabled={enriching}
                onClick={handleEnrichUpcoming}
                className="inline-flex items-center gap-1 rounded-xl border-2 border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                {enriching ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                Sinh AI (Paraphrase & Ví dụ)
              </button>
            )}
            {exercise !== 'listen-quiz' && (
              <>
                <button
                  type="button"
                  onClick={() => speakText(currentWord.word, accent, 1.0)}
                  className="inline-flex items-center gap-1 rounded-xl border-2 border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-[#1CB0F6] hover:text-[#1CB0F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  title="Phát âm 1.0x"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  1.0x
                </button>
                <button
                  type="button"
                  onClick={() => speakText(currentWord.word, accent, 0.65)}
                  className="inline-flex items-center gap-1 rounded-xl border-2 border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-[#1CB0F6] hover:text-[#1CB0F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  title="Phát âm chậm 0.65x"
                >
                  <Turtle className="h-3.5 w-3.5" />
                  0.65x
                </button>
              </>
            )}
          </div>
        </div>

        {exercise === 'quiz' && (
          <div className="space-y-6">
            <h2 className="text-center text-lg font-extrabold text-slate-800 sm:text-xl dark:text-slate-100">
              {isSprint
                ? '⚡ Chọn đáp án siêu tốc (bấm phím 1–4)'
                : 'Chọn từ thích hợp điền vào chỗ trống'}
            </h2>

            <div className="rounded-3xl border-2 border-[#58CC02] bg-white px-6 py-7 text-center shadow-xs dark:bg-slate-900">
              {!isSprint && blankSentence ? (
                <>
                  <p className="text-lg leading-relaxed font-bold text-slate-900 sm:text-xl dark:text-white">
                    {blankSentence}
                  </p>
                  <p className="mt-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Gợi ý: {currentWord.fillBlankHint || currentWord.meaning}
                    {currentWord.pos ? ` (${currentWord.pos})` : ''}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xl font-extrabold text-slate-900 sm:text-2xl dark:text-white">
                    {currentWord.meaning}
                  </p>
                  {currentWord.pos && (
                    <span className="mt-2 inline-block rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      ({currentWord.pos})
                    </span>
                  )}
                </>
              )}
            </div>

            <div className="space-y-3">
              {options.map((opt, i) => {
                const isSelected = selectedOptionId === opt.id;
                const isAnswer = opt.id === currentWord.id;
                let style =
                  'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
                if (checkState === 'idle' && isSelected) {
                  style =
                    'border-[#1CB0F6] bg-[#1CB0F6]/10 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]';
                } else if (checkState !== 'idle') {
                  if (isAnswer) {
                    style =
                      'border-[#58CC02] bg-[#58CC02]/15 text-[#46A302] dark:bg-[#58CC02]/20 dark:text-[#89e219]';
                  } else if (isSelected && !isAnswer) {
                    style =
                      'border-[#FF4B4B] bg-[#FF4B4B]/15 text-[#EA2B2B] dark:bg-[#FF4B4B]/20 dark:text-[#ff7070]';
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={checkState !== 'idle'}
                    onClick={() =>
                      isSprint ? handleSprintPick(opt.id) : setSelectedOptionId(opt.id)
                    }
                    className={`relative flex w-full items-center justify-center rounded-2xl border-2 border-b-4 px-5 py-4 text-base font-bold transition active:translate-y-[2px] active:border-b-2 ${style}`}
                  >
                    <span className="absolute left-4 flex h-8 w-8 items-center justify-center rounded-full border-2 border-current/30 text-xs font-extrabold opacity-75">
                      {i + 1}
                    </span>
                    <span>{opt.word}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {exercise === 'listen-quiz' && (
          <div className="space-y-6">
            <div className="text-center">
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                Nghe và chọn đáp án đúng
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                {currentWord.meaning}{' '}
                {currentWord.pos && (
                  <span className="font-bold text-slate-500 dark:text-slate-400">
                    ({currentWord.pos})
                  </span>
                )}
              </h2>
            </div>

            <div className="space-y-3">
              {options.map((opt, i) => {
                const isSelected = selectedOptionId === opt.id;
                const isAnswer = opt.id === currentWord.id;
                let style =
                  'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
                if (checkState === 'idle' && isSelected) {
                  style =
                    'border-[#1CB0F6] bg-[#1CB0F6]/10 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]';
                } else if (checkState !== 'idle') {
                  if (isAnswer) {
                    style =
                      'border-[#58CC02] bg-[#58CC02]/15 text-[#46A302] dark:bg-[#58CC02]/20 dark:text-[#89e219]';
                  } else if (isSelected && !isAnswer) {
                    style =
                      'border-[#FF4B4B] bg-[#FF4B4B]/15 text-[#EA2B2B] dark:bg-[#FF4B4B]/20 dark:text-[#ff7070]';
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      speakText(opt.word, accent, 1.0);
                      if (checkState === 'idle') {
                        setSelectedOptionId(opt.id);
                      }
                    }}
                    className={`relative flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-b-4 px-5 py-4 transition active:translate-y-[2px] active:border-b-2 ${style}`}
                  >
                    <span className="absolute left-4 flex h-8 w-8 items-center justify-center rounded-full border-2 border-current/30 text-xs font-extrabold opacity-75">
                      {i + 1}
                    </span>
                    <Volume2 className="h-6 w-6" />
                    {checkState !== 'idle' && (
                      <span className="text-sm font-extrabold">
                        {opt.word}{' '}
                        <span className="font-mono text-xs font-normal opacity-75">{opt.ipa}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {exercise === 'typing' && (
          <div className="space-y-6">
            <div className="text-center">
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">Điền từ</p>
              {blankSentence ? (
                <>
                  <h2 className="mt-3 text-lg leading-relaxed font-extrabold text-slate-900 sm:text-xl dark:text-white">
                    {blankSentence}
                  </h2>
                  <p className="mt-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                    {currentWord.fillBlankHint || currentWord.meaning}
                    {currentWord.pos ? ` (${currentWord.pos})` : ''}
                  </p>
                </>
              ) : (
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                  {currentWord.meaning}{' '}
                  {currentWord.pos && (
                    <span className="font-bold text-slate-500 dark:text-slate-400">
                      ({currentWord.pos})
                    </span>
                  )}
                </h2>
              )}
            </div>

            <div
              onClick={() => inputRef.current?.focus()}
              className={`relative cursor-text rounded-3xl border-2 bg-white px-5 py-8 shadow-xs transition dark:bg-slate-900 ${
                checkState === 'correct'
                  ? 'border-[#58CC02]'
                  : checkState === 'wrong'
                    ? 'border-[#FF4B4B]'
                    : checkState === 'typo'
                      ? 'border-[#FF9600]'
                      : 'border-slate-200 focus-within:border-[#1CB0F6] dark:border-slate-700'
              }`}
            >
              <input
                ref={inputRef}
                type="text"
                value={typed}
                disabled={checkState !== 'idle'}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && checkState === 'idle') {
                    e.preventDefault();
                    handleCheck();
                  }
                }}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className="absolute inset-0 h-full w-full cursor-text opacity-0"
              />

              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-4">
                {targetChars.map((ch, i) => {
                  if (ch === ' ') {
                    return <div key={i} className="w-4" />;
                  }
                  const userChar = typed[i] || '';
                  const isActiveCursor = checkState === 'idle' && i === typed.length;
                  const showHintChar =
                    !userChar &&
                    showLetterHints &&
                    (i === 0 || i === targetChars.length - 1 || i % 3 === 0);

                  return (
                    <div key={i} className="flex flex-col items-center">
                      <span
                        className={`flex h-9 w-6 items-center justify-center font-mono text-2xl font-extrabold sm:w-7 ${
                          userChar
                            ? 'text-slate-900 dark:text-white'
                            : showHintChar
                              ? 'text-slate-300 dark:text-slate-600'
                              : 'text-transparent'
                        }`}
                      >
                        {userChar || (showHintChar ? ch : '_')}
                      </span>
                      <div
                        className={`h-1 w-6 rounded-full transition-colors sm:w-7 ${
                          isActiveCursor
                            ? 'bg-[#FF9600]'
                            : userChar
                              ? 'bg-slate-700 dark:bg-slate-300'
                              : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                      <div className="mt-1 h-2.5">
                        {isActiveCursor && (
                          <div className="h-0 w-0 border-r-[5px] border-b-[7px] border-l-[5px] border-r-transparent border-b-[#FF9600] border-l-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {checkState === 'idle' && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowLetterHints((v) => !v);
                    inputRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-[#FF9600]" />
                  {showLetterHints ? 'Ẩn gợi ý chữ cái' : 'Gợi ý chữ cái'}
                </button>
              </div>
            )}
          </div>
        )}

        {exercise === 'flashcard' && (
          <div className="rounded-3xl border-2 border-slate-200 bg-white p-7 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="py-4">
              {currentWord.emoji && <div className="mb-3 text-5xl">{currentWord.emoji}</div>}
              <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                {currentWord.word}
              </h2>
              <div className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                {currentWord.ipa && <span className="font-mono">{currentWord.ipa}</span>}
                {currentWord.pos && (
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold dark:bg-slate-800">
                    {currentWord.pos}
                  </span>
                )}
              </div>
            </div>

            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="mt-3 inline-flex items-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-7 py-3.5 text-sm font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[3px] active:border-b-0"
              >
                <RotateCw className="h-4 w-4" />
                Lật thẻ (Space)
              </button>
            ) : (
              <div className="mt-4 space-y-4 border-t-2 border-slate-100 pt-5 text-left dark:border-slate-800">
                <div className="text-center text-xl font-extrabold text-[#58CC02]">
                  {currentWord.meaning}
                </div>

                {currentWord.synonyms && currentWord.synonyms.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
                    <span className="font-bold text-slate-400">Paraphrase:</span>
                    {currentWord.synonyms.map((s) => (
                      <span
                        key={s}
                        className="rounded-lg bg-indigo-50 px-2 py-0.5 font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                {currentWord.collocations && currentWord.collocations.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
                    <span className="font-bold text-slate-400">Collocations:</span>
                    {currentWord.collocations.map((c) => (
                      <span
                        key={c}
                        className="rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}

                {currentWord.exampleEn && (
                  <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      “{currentWord.exampleEn}”
                    </div>
                    {currentWord.exampleVi && (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {currentWord.exampleVi}
                      </div>
                    )}
                  </div>
                )}

                {/* 4-Level SRS Rating */}
                <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => handleFlashcardRate('again')}
                    className="rounded-2xl border-b-4 border-[#EA2B2B] bg-[#FF4B4B] py-3 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
                  >
                    <div>1. Quên</div>
                    <div className="mt-0.5 text-[10px] opacity-85">Cấp 1 (10p)</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlashcardRate('hard')}
                    className="rounded-2xl border-b-4 border-[#CC7800] bg-[#FF9600] py-3 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
                  >
                    <div>2. Khó</div>
                    <div className="mt-0.5 text-[10px] opacity-85">Ôn sau 6h</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlashcardRate('good')}
                    className="rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] py-3 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
                  >
                    <div>3. Nhớ</div>
                    <div className="mt-0.5 text-[10px] opacity-85">+1 cấp</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlashcardRate('easy')}
                    className="rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] py-3 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
                  >
                    <div>4. Quá dễ</div>
                    <div className="mt-0.5 text-[10px] opacity-85">Nhảy +2 cấp</div>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {exercise !== 'flashcard' && !isSprint && (
        <div
          className={`fixed inset-x-0 bottom-0 z-40 border-t-2 transition-colors ${
            checkState === 'correct'
              ? 'border-[#58CC02]/40 bg-[#D7FFB8] dark:border-[#58CC02]/30 dark:bg-[#142908]'
              : checkState === 'wrong'
                ? 'border-[#FF4B4B]/40 bg-[#FFDFE0] dark:border-[#FF4B4B]/30 dark:bg-[#2c1113]'
                : checkState === 'typo'
                  ? 'border-[#FF9600]/40 bg-[#FFF3CD] dark:border-[#FF9600]/30 dark:bg-[#2b1f08]'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="safe-bottom mx-auto max-w-2xl px-4 py-4 sm:px-6">
            {checkState === 'idle' && (
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleSkip}
                  className="rounded-2xl border-2 border-b-4 border-slate-200 bg-white px-5 py-3 text-xs font-extrabold tracking-wide text-slate-500 uppercase transition hover:bg-slate-50 active:translate-y-[2px] active:border-b-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Bỏ qua
                </button>
                <button
                  type="button"
                  disabled={!canCheck}
                  onClick={handleCheck}
                  className="min-w-[150px] rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-7 py-3 text-sm font-extrabold tracking-wide text-white uppercase transition hover:brightness-105 active:translate-y-[3px] active:border-b-0 disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:border-slate-700 dark:disabled:bg-slate-800"
                >
                  Kiểm tra
                </button>
              </div>
            )}

            {checkState === 'typo' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#B86E00] dark:text-[#FFA826]">
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  <span>
                    Gần đúng (Typo)! Đáp án chuẩn:{' '}
                    <span className="font-mono underline">{currentWord.word}</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleTypoRetry}
                    className="rounded-2xl border-2 border-b-4 border-amber-300 bg-white px-4 py-2.5 text-xs font-extrabold text-amber-900 uppercase dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
                  >
                    Gõ lại
                  </button>
                  <button
                    type="button"
                    onClick={handleTypoAccept}
                    className="rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-4 py-2.5 text-xs font-extrabold text-white uppercase"
                  >
                    Vẫn tính đúng
                  </button>
                  <button
                    type="button"
                    onClick={handleTypoMarkWrong}
                    className="rounded-2xl border-b-4 border-[#EA2B2B] bg-[#FF4B4B] px-4 py-2.5 text-xs font-extrabold text-white uppercase"
                  >
                    Tính sai
                  </button>
                </div>
              </div>
            )}

            {(checkState === 'correct' || checkState === 'wrong') && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {checkState === 'correct' ? (
                      <CheckCircle2 className="h-6 w-6 shrink-0 text-[#58CC02]" />
                    ) : (
                      <XCircle className="h-6 w-6 shrink-0 text-[#FF4B4B]" />
                    )}
                    <span
                      className={`text-base font-extrabold ${
                        checkState === 'correct'
                          ? 'text-[#46A302] dark:text-[#89e219]'
                          : 'text-[#EA2B2B] dark:text-[#ff6b6b]'
                      }`}
                    >
                      {checkState === 'correct' ? 'Tuyệt vời!' : `Đáp án đúng: ${currentWord.word}`}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {currentWord.word} {currentWord.ipa} — {currentWord.meaning} •{' '}
                    <span className="opacity-75">
                      {checkState === 'correct'
                        ? `Ôn sau ${LEVEL_INTERVAL_LABELS[currentWord.level]}`
                        : 'Lùi về Cấp 1'}
                    </span>
                  </div>
                  {currentWord.synonyms && currentWord.synonyms.length > 0 && (
                    <div className="mt-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      🔁 Paraphrase: {currentWord.synonyms.join(', ')}
                    </div>
                  )}
                  {currentWord.collocations && currentWord.collocations.length > 0 && (
                    <div className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      🧩 Collocations: {currentWord.collocations.join(' • ')}
                    </div>
                  )}
                  {currentWord.mnemonic && (
                    <div className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                      Mẹo nhớ: {currentWord.mnemonic}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {leech && hasApiKey && !currentWord.mnemonic && (
                    <button
                      type="button"
                      disabled={loadingMnemonic}
                      onClick={async () => {
                        setLoadingMnemonic(true);
                        try {
                          await onGenerateMnemonic(currentWord);
                        } finally {
                          setLoadingMnemonic(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-2xl border-2 border-amber-400 bg-white px-3 py-2.5 text-xs font-extrabold text-amber-800 dark:bg-slate-900 dark:text-amber-300"
                    >
                      {loadingMnemonic ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Mẹo AI
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={goNext}
                    className={`min-w-[140px] rounded-2xl border-b-4 px-6 py-3 text-sm font-extrabold tracking-wide text-white uppercase transition hover:brightness-105 active:translate-y-[3px] active:border-b-0 ${
                      checkState === 'correct'
                        ? 'border-[#46A302] bg-[#58CC02]'
                        : 'border-[#EA2B2B] bg-[#FF4B4B]'
                    }`}
                  >
                    Tiếp tục
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
