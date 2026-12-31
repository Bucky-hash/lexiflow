import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BookMarked,
  ClipboardCheck,
  Zap,
  AudioLines,
  Upload,
  Settings,
  Sun,
  Moon,
  Cloud,
  CloudOff,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AppSettings,
  ExamAttemptRecord,
  ExamSkill,
  ImportBatchRecord,
  MockExam,
  ReviewMode,
  SrsRating,
  UserStats,
  VocabLevel,
  VocabWord,
  WrongQuestionRecord,
} from './types';
import {
  deleteCustomExam,
  deleteWrongQuestion,
  loadAllExams,
  loadCustomExams,
  loadExamAttempts,
  loadWrongQuestions,
  markWrongQuestionMastered,
  replaceCustomExams,
  replaceExamAttempts,
  saveCustomExam,
  saveExamAttempt,
  saveWrongQuestions,
  upsertWrongQuestions,
} from './services/examStorage';
import {
  deleteLocalWord,
  deleteLocalWordsBatch,
  loadImportHistory,
  loadLocalStats,
  loadSeedVocabIfEmpty,
  loadSettings,
  putLocalWords,
  replaceAllLocalWords,
  saveImportHistory,
  saveLocalStats,
  saveSettings,
} from './services/storage';
import {
  deleteCloudWord,
  deleteCloudWordsBatch,
  fetchCloudExamBundle,
  fetchCloudStats,
  fetchCloudVocab,
  getEnvFirebaseConfig,
  initFirebase,
  loginWithGoogle,
  logoutFirebase,
  parseFirebaseConfig,
  saveCloudExamBundle,
  saveCloudStats,
  saveCloudWord,
  saveCloudWordsBatch,
  subscribeAuth,
} from './services/firebase';
import {
  enrichVocabBatch,
  generateLeechMnemonic,
  hasUsableAi,
  quickLookupWord,
} from './services/gemini';
import { applyReviewRating, getTodayKey, isDue, isLeech } from './utils/srs';
import { Dashboard } from './components/Dashboard';
import { Notebook, NotebookFilter } from './components/Notebook';
import { ImportExport } from './components/ImportExport';
import { SettingsView } from './components/SettingsView';
import { ReviewSession } from './components/ReviewSession';
import { MockTestHub } from './components/MockTestHub';
import { MockTestRunner } from './components/MockTestRunner';
import { VstepAccelerator } from './components/VstepAccelerator';
import { SpeakingLab } from './components/speaking/SpeakingLab';

type TabId = 'dashboard' | 'speaking' | 'vstep' | 'notebook' | 'exams' | 'import' | 'settings';

export function App() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [words, setWords] = useState<VocabWord[]>([]);
  const [stats, setStats] = useState<UserStats>(() => loadLocalStats());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [importHistory, setImportHistory] = useState<ImportBatchRecord[]>(() =>
    loadImportHistory()
  );
  const [notebookFilter, setNotebookFilter] = useState<NotebookFilter>('all');
  const [activeReview, setActiveReview] = useState<{
    words: VocabWord[];
    mode: ReviewMode;
  } | null>(null);
  const [exams, setExams] = useState<MockExam[]>([]);
  const [examAttempts, setExamAttempts] = useState<ExamAttemptRecord[]>(() => loadExamAttempts());
  const [wrongQuestions, setWrongQuestions] = useState<WrongQuestionRecord[]>(() =>
    loadWrongQuestions()
  );
  const [activeExam, setActiveExam] = useState<{
    exam: MockExam;
    skills: ExamSkill[];
    initialAttempt?: ExamAttemptRecord;
  } | null>(null);
  const [enrichingProgress, setEnrichingProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3400);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldDark =
      settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', shouldDark);
  }, [settings.theme]);

  const [pendingVstepSync, setPendingVstepSync] = useState<VocabWord[]>([]);

  useEffect(() => {
    loadAllExams().then(setExams);
  }, []);

  useEffect(() => {
    loadSeedVocabIfEmpty().then(({ words: loaded, vstepUpdated }) => {
      setWords(loaded);
      if (vstepUpdated.length > 0) {
        setPendingVstepSync(vstepUpdated);
        showToast(`Đã nạp ${vstepUpdated.length} từ VSTEP/TOEIC vào Cấp 1`);
      }
    });
  }, [showToast]);

  useEffect(() => {
    const cfg = parseFirebaseConfig(settings.firebaseConfigJson) || getEnvFirebaseConfig();
    if (!cfg) {
      setCloudReady(false);
      return;
    }

    let unsubscribe = () => {};
    initFirebase(cfg)
      .then(() => {
        setCloudReady(true);
        unsubscribe = subscribeAuth((authUser) => {
          setUser(authUser);
        });
      })
      .catch(() => {
        setCloudReady(false);
      });

    return () => unsubscribe();
  }, [settings.firebaseConfigJson]);

  const pushExamBundleToCloud = useCallback(
    async (
      uid: string,
      nextAttempts: ExamAttemptRecord[],
      nextWrong: WrongQuestionRecord[]
    ) => {
      try {
        await saveCloudExamBundle(uid, {
          attempts: nextAttempts,
          customExams: loadCustomExams(),
          wrongQuestions: nextWrong,
          updatedAt: Date.now(),
        });
      } catch {
      }
    },
    []
  );

  const syncWithCloud = useCallback(
    async (uid: string) => {
      setSyncing(true);
      try {
        const [cloudWords, cloudStats, cloudExam] = await Promise.all([
          fetchCloudVocab(uid),
          fetchCloudStats(uid),
          fetchCloudExamBundle(uid),
        ]);

        if (cloudWords.length === 0 && words.length > 0) {
          await saveCloudWordsBatch(uid, words);
        } else if (cloudWords.length > 0) {
          const vstepMap = new Map<string, VocabWord>();
          for (const vw of pendingVstepSync) vstepMap.set(vw.id, vw);

          const mergedMap = new Map<string, VocabWord>();
          for (const lw of words) mergedMap.set(lw.id, lw);
          for (const cw of cloudWords) {
            if (vstepMap.has(cw.id)) continue;
            const existing = mergedMap.get(cw.id);
            if (!existing || (cw.lastReviewedAt || 0) >= (existing.lastReviewedAt || 0)) {
              mergedMap.set(cw.id, cw);
            }
          }
          if (pendingVstepSync.length > 0) {
            await saveCloudWordsBatch(uid, pendingVstepSync);
            setPendingVstepSync([]);
          }
          const merged = Array.from(mergedMap.values());
          setWords(merged);
          await replaceAllLocalWords(merged);
        }

        if (cloudStats) {
          const mergedHistory = { ...stats.dailyHistory, ...cloudStats.dailyHistory };
          const mergedStats: UserStats = {
            streak: Math.max(stats.streak, cloudStats.streak),
            longestStreak: Math.max(stats.longestStreak, cloudStats.longestStreak),
            lastStudyDate:
              (cloudStats.lastStudyDate || '') > (stats.lastStudyDate || '')
                ? cloudStats.lastStudyDate
                : stats.lastStudyDate,
            totalReviews: Math.max(stats.totalReviews, cloudStats.totalReviews),
            dailyHistory: mergedHistory,
          };
          setStats(mergedStats);
          saveLocalStats(mergedStats);
          await saveCloudStats(uid, mergedStats);
        } else {
          await saveCloudStats(uid, stats);
        }

        // Sync Exam History, Custom Exams & Mistake Bank
        const localAttempts = loadExamAttempts();
        const localCustom = loadCustomExams();
        const localWrong = loadWrongQuestions();

        if (cloudExam) {
          const attMap = new Map<string, ExamAttemptRecord>();
          for (const a of [...cloudExam.attempts, ...localAttempts]) {
            const prev = attMap.get(a.id);
            if (!prev || a.submittedAt >= prev.submittedAt) attMap.set(a.id, a);
          }
          const mergedAttempts = Array.from(attMap.values())
            .sort((a, b) => b.submittedAt - a.submittedAt)
            .slice(0, 50);

          const customMap = new Map<string, MockExam>();
          for (const c of [...cloudExam.customExams, ...localCustom]) {
            customMap.set(c.id, c);
          }
          const mergedCustom = Array.from(customMap.values());

          const wrongMap = new Map<string, WrongQuestionRecord>();
          for (const wq of [...cloudExam.wrongQuestions, ...localWrong]) {
            const prev = wrongMap.get(wq.id);
            if (!prev || wq.lastMissedAt >= prev.lastMissedAt) wrongMap.set(wq.id, wq);
          }
          const mergedWrong = Array.from(wrongMap.values())
            .sort((a, b) => b.lastMissedAt - a.lastMissedAt)
            .slice(0, 200);

          replaceExamAttempts(mergedAttempts);
          replaceCustomExams(mergedCustom);
          saveWrongQuestions(mergedWrong);
          setExamAttempts(mergedAttempts);
          setWrongQuestions(mergedWrong);
          loadAllExams().then(setExams);

          await saveCloudExamBundle(uid, {
            attempts: mergedAttempts,
            customExams: mergedCustom,
            wrongQuestions: mergedWrong,
            updatedAt: Date.now(),
          });
        } else if (localAttempts.length > 0 || localCustom.length > 0 || localWrong.length > 0) {
          await saveCloudExamBundle(uid, {
            attempts: localAttempts,
            customExams: localCustom,
            wrongQuestions: localWrong,
            updatedAt: Date.now(),
          });
        }

        showToast('Đã đồng bộ Từ vựng, Lịch sử thi & Câu sai với Firebase');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Lỗi đồng bộ Firebase');
      } finally {
        setSyncing(false);
      }
    },
    [words, stats, pendingVstepSync, showToast]
  );

  useEffect(() => {
    if (user && cloudReady) {
      syncWithCloud(user.uid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, cloudReady]);

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const toggleQuickTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    handleSaveSettings({ ...settings, theme: isDark ? 'light' : 'dark' });
  };

  const handleAddWord = async (
    partial: Omit<
      VocabWord,
      'id' | 'createdAt' | 'nextReviewAt' | 'lastReviewedAt' | 'correctCount' | 'wrongCount'
    >
  ) => {
    const now = Date.now();
    const newWord: VocabWord = {
      ...partial,
      id: `w-${now}-${Math.random().toString(36).slice(2, 7)}`,
      nextReviewAt: now,
      lastReviewedAt: null,
      correctCount: 0,
      wrongCount: 0,
      createdAt: now,
    };
    setWords((prev) => [newWord, ...prev]);
    await putLocalWords([newWord]);
    if (user) await saveCloudWord(user.uid, newWord);
    showToast(`Đã thêm "${newWord.word}"`);
  };

  const handleUpdateWord = async (updated: VocabWord) => {
    setWords((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
    await putLocalWords([updated]);
    if (user) await saveCloudWord(user.uid, updated);
  };

  const handleDeleteWord = async (id: string) => {
    setWords((prev) => prev.filter((w) => w.id !== id));
    await deleteLocalWord(id);
    if (user) await deleteCloudWord(user.uid, id);
  };

  const handleQuickAddWord = async (rawWord: string, contextSentence = '') => {
    const clean = rawWord.trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
    if (!clean) return;

    const existing = words.find((w) => w.word.toLowerCase() === clean.toLowerCase());
    if (existing) {
      const bumped: VocabWord = {
        ...existing,
        level: 1,
        status: 'active',
        nextReviewAt: Date.now(),
      };
      await handleUpdateWord(bumped);
      showToast(`"${clean}" đã có trong sổ tay → đưa lên Cấp 1 ôn ngay!`);
      return;
    }

    if (hasUsableAi(settings.geminiApiKey)) {
      try {
        const looked = await quickLookupWord(
          clean,
          contextSentence,
          settings.geminiApiKey,
          settings.geminiModel
        );
        await handleAddWord({
          word: looked.word || clean,
          ipa: looked.ipa || '',
          pos: looked.pos || '',
          meaning: looked.meaning || 'Từ mới từ bài thi VSTEP',
          level: 1,
          status: 'active',
          topic: looked.topic || 'General',
          synonyms: looked.synonyms,
          collocations: looked.collocations,
          exampleEn: looked.exampleEn || contextSentence || undefined,
          exampleVi: looked.exampleVi,
          fillBlankSentence: looked.fillBlankSentence,
          fillBlankHint: looked.fillBlankHint,
          emoji: looked.emoji,
          aiEnriched: true,
        });
        showToast(`✨ Đã tra & lưu "${clean}" (${looked.meaning}) vào Sổ tay SRS`);
        return;
      } catch {
      }
    }

    await handleAddWord({
      word: clean,
      ipa: '',
      pos: '',
      meaning: 'Từ mới lưu từ bài thi (bấm Sinh AI trong Sổ tay để điền nghĩa)',
      level: 1,
      status: 'active',
      topic: 'General',
      exampleEn: contextSentence || undefined,
      aiEnriched: false,
    });
    showToast(`Đã lưu "${clean}" vào Cấp 1 Sổ tay SRS`);
  };

  const handleEnrichWords = async (targetWords: VocabWord[]) => {
    if (!hasUsableAi(settings.geminiApiKey)) {
      showToast('Hãy nhập Gemini API Key trong Cài đặt trước.');
      return;
    }
    setEnrichingProgress({ done: 0, total: targetWords.length });
    try {
      const enrichedMap = await enrichVocabBatch(
        targetWords,
        settings.geminiApiKey,
        settings.geminiModel,
        (done, total) => setEnrichingProgress({ done, total })
      );

      const updatedList: VocabWord[] = [];
      setWords((prev) =>
        prev.map((w) => {
          const res = enrichedMap.get(w.id);
          if (!res) return w;
          const merged: VocabWord = {
            ...w,
            ipa: res.ipa || w.ipa,
            pos: res.pos || w.pos,
            meaning: res.meaning || w.meaning,
            topic: res.topic || w.topic || 'General',
            synonyms: res.synonyms?.length ? res.synonyms : w.synonyms,
            collocations: res.collocations?.length ? res.collocations : w.collocations,
            exampleEn: res.exampleEn,
            exampleVi: res.exampleVi,
            fillBlankSentence: res.fillBlankSentence,
            fillBlankHint: res.fillBlankHint,
            emoji: res.emoji || w.emoji,
            aiEnriched: true,
          };
          updatedList.push(merged);
          return merged;
        })
      );

      await putLocalWords(updatedList);
      if (user && updatedList.length > 0) {
        await saveCloudWordsBatch(user.uid, updatedList);
      }
      showToast(`Gemini AI đã làm giàu ${updatedList.length} từ (kèm Paraphrase & Collocations)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini API');
    } finally {
      setEnrichingProgress(null);
    }
  };

  const handleGenerateMnemonic = async (word: VocabWord) => {
    if (!hasUsableAi(settings.geminiApiKey)) {
      showToast('Hãy nhập Gemini API Key trong Cài đặt trước.');
      return;
    }
    try {
      const mnemonic = await generateLeechMnemonic(
        word,
        settings.geminiApiKey,
        settings.geminiModel
      );
      if (mnemonic) {
        await handleUpdateWord({ ...word, mnemonic });
        showToast(`Đã tạo mẹo nhớ cho "${word.word}"`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tạo mẹo nhớ AI');
    }
  };

  const handleImportWords = async (
    newWords: VocabWord[],
    autoEnrich: boolean,
    fileName = 'file-import'
  ) => {
    setWords((prev) => [...newWords, ...prev]);
    await putLocalWords(newWords);
    if (user) await saveCloudWordsBatch(user.uid, newWords);

    const record: ImportBatchRecord = {
      id: `imp-${Date.now()}`,
      fileName,
      importedAt: Date.now(),
      wordIds: newWords.map((w) => w.id),
      count: newWords.length,
    };
    setImportHistory((prev) => {
      const next = [record, ...prev].slice(0, 10);
      saveImportHistory(next);
      return next;
    });

    if (autoEnrich && hasUsableAi(settings.geminiApiKey)) {
      await handleEnrichWords(newWords);
    }
  };

  const handleUndoImportBatch = async (batchId: string) => {
    const target = importHistory.find((b) => b.id === batchId);
    if (!target) return;

    const idSet = new Set(target.wordIds);
    setWords((prev) => prev.filter((w) => !idSet.has(w.id)));
    await deleteLocalWordsBatch(target.wordIds);
    if (user) await deleteCloudWordsBatch(user.uid, target.wordIds);

    setImportHistory((prev) => {
      const next = prev.filter((b) => b.id !== batchId);
      saveImportHistory(next);
      return next;
    });

    showToast(`Đã thu hồi ${target.count} từ từ "${target.fileName}"`);
  };

  const handleStartReview = (
    mode: ReviewMode,
    count: number,
    onlyLeech = false,
    topic?: string
  ) => {
    const now = Date.now();
    const active = words.filter(
      (w) => w.status === 'active' && (!topic || (w.topic || 'General') === topic)
    );
    let pool: VocabWord[] = [];

    if (onlyLeech) {
      pool = active.filter((w) => isLeech(w));
    } else {
      const due = active
        .filter((w) => isDue(w, now))
        .sort((a, b) => a.level - b.level || a.nextReviewAt - b.nextReviewAt);
      const notDue = active
        .filter((w) => !isDue(w, now))
        .sort((a, b) => a.level - b.level || a.nextReviewAt - b.nextReviewAt);
      pool = [...due, ...notDue];
    }

    const selected = pool.slice(0, count);
    if (selected.length === 0) {
      showToast('Không có từ nào phù hợp để ôn tập.');
      return;
    }
    setActiveReview({ words: selected, mode });
  };

  const handleAnswerWord = async (word: VocabWord, rating: SrsRating): Promise<VocabWord> => {
    const updated = applyReviewRating(word, rating);
    await handleUpdateWord(updated);

    const today = getTodayKey();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = getTodayKey(yesterdayDate);

    setStats((prev) => {
      let nextStreak = prev.streak;
      if (prev.lastStudyDate === today) {
        nextStreak = Math.max(1, prev.streak);
      } else if (prev.lastStudyDate === yesterday) {
        nextStreak = prev.streak + 1;
      } else {
        nextStreak = 1;
      }

      const nextStats: UserStats = {
        streak: nextStreak,
        longestStreak: Math.max(prev.longestStreak, nextStreak),
        lastStudyDate: today,
        totalReviews: prev.totalReviews + 1,
        dailyHistory: {
          ...prev.dailyHistory,
          [today]: (prev.dailyHistory[today] || 0) + 1,
        },
      };
      saveLocalStats(nextStats);
      if (user) saveCloudStats(user.uid, nextStats);
      return nextStats;
    });

    return updated;
  };

  const handleReviewAttempt = (att: ExamAttemptRecord) => {
    const foundExam = exams.find((e) => e.id === att.examId);
    if (!foundExam) {
      showToast('Không tìm thấy đề thi gốc để mở lại.');
      return;
    }
    setActiveExam({
      exam: foundExam,
      skills: att.skillsTaken.length > 0 ? att.skillsTaken : ['listening', 'reading'],
      initialAttempt: att,
    });
  };

  const activeWrongCount = wrongQuestions.filter((q) => !q.mastered).length;

  const navItems: { id: TabId; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Trang chủ', shortLabel: 'Trang chủ', icon: LayoutDashboard },
    { id: 'speaking', label: 'Luyện nói 1:1', shortLabel: 'Nói AI', icon: AudioLines },
    { id: 'vstep', label: 'Cấp tốc VSTEP', shortLabel: 'Cấp tốc', icon: Zap },
    { id: 'notebook', label: 'Sổ tay', shortLabel: 'Sổ tay', icon: BookMarked },
    { id: 'exams', label: 'Thi thử', shortLabel: 'Thi thử', icon: ClipboardCheck },
    { id: 'import', label: 'Import', shortLabel: 'Import', icon: Upload },
    { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {activeExam ? (
        <MockTestRunner
          exam={activeExam.exam}
          skills={activeExam.skills}
          accent={settings.voiceAccent}
          geminiApiKey={settings.geminiApiKey}
          geminiModel={settings.geminiModel}
          initialAttempt={activeExam.initialAttempt}
          onSaveAttempt={(att) => {
            const next = saveExamAttempt(att);
            setExamAttempts(next);
            if (user) pushExamBundleToCloud(user.uid, next, wrongQuestions);
          }}
          onRecordWrongQuestions={(wrongItems) => {
            const nextWrong = upsertWrongQuestions(wrongItems);
            setWrongQuestions(nextWrong);
            if (user) pushExamBundleToCloud(user.uid, loadExamAttempts(), nextWrong);
          }}
          onQuickAddWord={handleQuickAddWord}
          onExit={() => setActiveExam(null)}
        />
      ) : (
        <div className="flex min-h-screen w-full">
          <aside
            className={`hidden shrink-0 flex-col border-r border-slate-200/80 bg-white py-5 transition-all duration-200 md:flex dark:border-slate-800/80 dark:bg-slate-900/60 ${
              sidebarCollapsed ? 'w-18 px-2.5' : 'w-56 px-3.5'
            }`}
          >
            <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between'} px-1`}>
              <div className="flex items-center gap-2.5 overflow-hidden">
                <img src="/icons/icon-192.png?v=2" alt="LexiFlow" className="h-8 w-8 shrink-0 rounded-xl" />
                {!sidebarCollapsed && (
                  <div className="truncate">
                    <div className="text-base font-extrabold tracking-tight text-[#58CC02]">LexiFlow</div>
                    <div className="text-[10px] font-semibold text-slate-400">VSTEP PWA</div>
                  </div>
                )}
              </div>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  title="Thu gọn thanh bên để tập trung"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              )}
            </div>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="mx-auto mt-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Mở rộng thanh bên"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            <nav className="mt-6 flex-1 space-y-1">
              {navItems.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() => {
                    setActiveReview(null);
                    setActiveExam(null);
                    setTab(id);
                  }}
                  className={`relative flex w-full items-center rounded-xl border-2 py-2.5 text-xs font-extrabold uppercase tracking-wide transition ${
                    sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
                  } ${
                    !activeReview && !activeExam && tab === id
                      ? 'border-[#1CB0F6] bg-[#1CB0F6]/12 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]'
                      : 'border-transparent text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    {!sidebarCollapsed && <span>{label}</span>}
                  </span>
                  {id === 'vstep' && activeWrongCount > 0 && !sidebarCollapsed && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                      {activeWrongCount}
                    </span>
                  )}
                  {id === 'vstep' && activeWrongCount > 0 && sidebarCollapsed && (
                    <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-rose-500" />
                  )}
                </button>
              ))}
            </nav>

            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className={`flex items-center ${sidebarCollapsed ? 'flex-col gap-2' : 'justify-between px-1.5'} text-xs text-slate-500`}>
                <span className="inline-flex items-center gap-1.5" title={user ? 'Cloud Sync' : 'Local Mode'}>
                  {user ? (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-emerald-500" />
                      {!sidebarCollapsed && 'Cloud Sync'}
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                      {!sidebarCollapsed && 'Local Mode'}
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={toggleQuickTheme}
                  className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Đổi giao diện Sáng/Tối"
                >
                  <Sun className="hidden h-4 w-4 dark:block" />
                  <Moon className="block h-4 w-4 dark:hidden" />
                </button>
              </div>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md md:hidden dark:border-slate-800/80 dark:bg-slate-900/90">
              <div className="flex items-center gap-2">
                <img src="/icons/icon-192.png?v=2" alt="LexiFlow" className="h-7 w-7 rounded-lg" />
                <span className="text-base font-extrabold tracking-tight text-[#58CC02]">
                  LexiFlow
                </span>
              </div>
              <div className="flex items-center gap-2">
                {user && <Cloud className="h-4 w-4 text-emerald-500" />}
                <button
                  type="button"
                  onClick={toggleQuickTheme}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Sun className="hidden h-4 w-4 dark:block" />
                  <Moon className="block h-4 w-4 dark:hidden" />
                </button>
              </div>
            </header>

            <main className="flex-1 px-3 pt-4 pb-24 sm:px-5 md:px-6 md:pb-6">
              {activeReview ? (
                <ReviewSession
                  initialWords={activeReview.words}
                  allWords={words}
                  mode={activeReview.mode}
                  accent={settings.voiceAccent}
                  hasApiKey={hasUsableAi(settings.geminiApiKey)}
                  onAnswerWord={handleAnswerWord}
                  onEnrichWords={handleEnrichWords}
                  onGenerateMnemonic={handleGenerateMnemonic}
                  onExit={() => setActiveReview(null)}
                />
              ) : (
                <>
                  {tab === 'dashboard' && (
                    <Dashboard
                      words={words}
                      stats={stats}
                      settings={settings}
                      examAttempts={examAttempts}
                      activeWrongCount={activeWrongCount}
                      onUpdateGoalSettings={(patch) =>
                        handleSaveSettings({ ...settings, ...patch })
                      }
                      onStartReview={handleStartReview}
                      onOpenLevelFilter={(lv: VocabLevel | 'due' | 'leech') => {
                        setNotebookFilter(lv);
                        setTab('notebook');
                      }}
                      onOpenVstepLab={() => setTab('vstep')}
                      onOpenSpeakingLab={() => setTab('speaking')}
                    />
                  )}
                  {tab === 'speaking' && (
                    <SpeakingLab
                      words={words}
                      accent={settings.voiceAccent}
                      geminiApiKey={settings.geminiApiKey}
                      geminiModel={settings.geminiModel}
                      onQuickAddWord={handleQuickAddWord}
                    />
                  )}
                  {tab === 'vstep' && (
                    <VstepAccelerator
                      words={words}
                      exams={exams}
                      wrongQuestions={wrongQuestions}
                      accent={settings.voiceAccent}
                      targetBand={settings.vstepTargetBand || 'B2'}
                      geminiApiKey={settings.geminiApiKey}
                      geminiModel={settings.geminiModel}
                      onMarkWrongMastered={(id, mastered) => {
                        const next = markWrongQuestionMastered(id, mastered);
                        setWrongQuestions(next);
                        if (user) pushExamBundleToCloud(user.uid, examAttempts, next);
                      }}
                      onDeleteWrong={(id) => {
                        const next = deleteWrongQuestion(id);
                        setWrongQuestions(next);
                        if (user) pushExamBundleToCloud(user.uid, examAttempts, next);
                      }}
                      onQuickAddWord={handleQuickAddWord}
                    />
                  )}
                  {tab === 'notebook' && (
                    <Notebook
                      words={words}
                      accent={settings.voiceAccent}
                      hasApiKey={hasUsableAi(settings.geminiApiKey)}
                      initialFilter={notebookFilter}
                      onAddWord={handleAddWord}
                      onUpdateWord={handleUpdateWord}
                      onDeleteWord={handleDeleteWord}
                      onEnrichWords={handleEnrichWords}
                      onGenerateMnemonic={handleGenerateMnemonic}
                      onStudySubset={(subset) => {
                        if (subset.length > 0) {
                          setActiveReview({ words: subset, mode: 'mixed' });
                        }
                      }}
                      enrichingProgress={enrichingProgress}
                    />
                  )}
                  {tab === 'exams' && (
                    <MockTestHub
                      exams={exams}
                      attempts={examAttempts}
                      onStartExam={(exam, skills) => setActiveExam({ exam, skills })}
                      onReviewAttempt={handleReviewAttempt}
                      onImportExams={(newExams) => {
                        for (const ex of newExams) saveCustomExam(ex);
                        loadAllExams().then(setExams);
                        if (user) pushExamBundleToCloud(user.uid, examAttempts, wrongQuestions);
                        showToast(`Đã thêm ${newExams.length} đề thi mới`);
                      }}
                      onDeleteCustomExam={(id) => {
                        deleteCustomExam(id);
                        loadAllExams().then(setExams);
                        if (user) pushExamBundleToCloud(user.uid, examAttempts, wrongQuestions);
                        showToast('Đã xóa đề thi tự import');
                      }}
                    />
                  )}
                  {tab === 'import' && (
                    <ImportExport
                      words={words}
                      hasApiKey={hasUsableAi(settings.geminiApiKey)}
                      enrichingProgress={enrichingProgress}
                      importHistory={importHistory}
                      onImportWords={handleImportWords}
                      onUndoImportBatch={handleUndoImportBatch}
                    />
                  )}
                  {tab === 'settings' && (
                    <SettingsView
                      settings={settings}
                      user={user}
                      cloudReady={cloudReady}
                      syncing={syncing}
                      onSaveSettings={handleSaveSettings}
                      onLoginGoogle={async () => {
                        try {
                          await loginWithGoogle();
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Lỗi đăng nhập Google');
                        }
                      }}
                      onLogout={async () => {
                        await logoutFirebase();
                        showToast('Đã đăng xuất');
                      }}
                      onSyncNow={async () => {
                        if (user) await syncWithCloud(user.uid);
                      }}
                    />
                  )}
                </>
              )}
            </main>
          </div>
        </div>
      )}

      {!activeReview && !activeExam && (
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t-2 border-slate-200/80 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800/80 dark:bg-slate-900/95">
          <div className="grid grid-cols-7">
            {navItems.map(({ id, shortLabel, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex flex-col items-center gap-1 px-0.5 py-2.5 text-[9.5px] font-extrabold transition ${
                  tab === id ? 'text-[#58CC02]' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span className="truncate">{shortLabel}</span>
                {id === 'vstep' && activeWrongCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500" />
                )}
              </button>
            ))}
          </div>
        </nav>
      )}

      {toast && (
        <div className="fixed right-4 bottom-20 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-6 dark:bg-white dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
