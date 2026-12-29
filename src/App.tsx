import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BookMarked,
  ClipboardCheck,
  Upload,
  Settings,
  Sun,
  Moon,
  Cloud,
  CloudOff,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AppSettings,
  ExamAttemptRecord,
  ExamSkill,
  ImportBatchRecord,
  MockExam,
  ReviewMode,
  UserStats,
  VocabLevel,
  VocabWord,
} from './types';
import {
  deleteCustomExam,
  loadAllExams,
  loadExamAttempts,
  saveCustomExam,
  saveExamAttempt,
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
  fetchCloudStats,
  fetchCloudVocab,
  getEnvFirebaseConfig,
  initFirebase,
  loginWithGoogle,
  logoutFirebase,
  parseFirebaseConfig,
  saveCloudStats,
  saveCloudWord,
  saveCloudWordsBatch,
  subscribeAuth,
} from './services/firebase';
import { enrichVocabBatch, generateLeechMnemonic } from './services/gemini';
import { applyReviewResult, getTodayKey, isDue, isLeech } from './utils/srs';
import { Dashboard } from './components/Dashboard';
import { Notebook, NotebookFilter } from './components/Notebook';
import { ImportExport } from './components/ImportExport';
import { SettingsView } from './components/SettingsView';
import { ReviewSession } from './components/ReviewSession';
import { MockTestHub } from './components/MockTestHub';
import { MockTestRunner } from './components/MockTestRunner';

type TabId = 'dashboard' | 'notebook' | 'exams' | 'import' | 'settings';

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
  const [activeExam, setActiveExam] = useState<{
    exam: MockExam;
    skills: ExamSkill[];
  } | null>(null);
  const [enrichingProgress, setEnrichingProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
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

  const syncWithCloud = useCallback(
    async (uid: string) => {
      setSyncing(true);
      try {
        const [cloudWords, cloudStats] = await Promise.all([
          fetchCloudVocab(uid),
          fetchCloudStats(uid),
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
        showToast('Đã đồng bộ dữ liệu với Firebase');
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

  const handleEnrichWords = async (targetWords: VocabWord[]) => {
    if (!settings.geminiApiKey) {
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
      showToast(`Gemini AI đã làm giàu ${updatedList.length} từ vựng`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini API');
    } finally {
      setEnrichingProgress(null);
    }
  };

  const handleGenerateMnemonic = async (word: VocabWord) => {
    if (!settings.geminiApiKey) {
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

    if (autoEnrich && settings.geminiApiKey) {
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

  const handleStartReview = (mode: ReviewMode, count: number, onlyLeech = false) => {
    const now = Date.now();
    const active = words.filter((w) => w.status === 'active');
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

  const handleAnswerWord = async (word: VocabWord, isCorrect: boolean): Promise<VocabWord> => {
    const updated = applyReviewResult(word, isCorrect);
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

  const navItems: { id: TabId; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Trang chủ', icon: LayoutDashboard },
    { id: 'notebook', label: 'Sổ tay', icon: BookMarked },
    { id: 'exams', label: 'Thi thử', icon: ClipboardCheck },
    { id: 'import', label: 'Import', icon: Upload },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-6xl">
        <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200/80 bg-white px-4 py-6 md:flex dark:border-slate-800/80 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5 px-2">
            <img src="/favicon.svg" alt="LexiFlow" className="h-9 w-9 rounded-xl" />
            <div>
              <div className="text-lg font-extrabold tracking-tight text-[#58CC02]">LexiFlow</div>
              <div className="text-[11px] font-semibold text-slate-400">Personal Vocab PWA</div>
            </div>
          </div>

          <nav className="mt-8 flex-1 space-y-1.5">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveReview(null);
                  setActiveExam(null);
                  setTab(id);
                }}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-sm font-extrabold uppercase tracking-wide transition ${
                  !activeReview && !activeExam && tab === id
                    ? 'border-[#1CB0F6] bg-[#1CB0F6]/12 text-[#1899D6] dark:bg-[#1CB0F6]/20 dark:text-[#66d1ff]'
                    : 'border-transparent text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </button>
            ))}
          </nav>

          <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between px-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                {user ? (
                  <>
                    <Cloud className="h-3.5 w-3.5 text-emerald-500" />
                    Cloud Sync
                  </>
                ) : (
                  <>
                    <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                    Local Mode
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
              <img src="/favicon.svg" alt="LexiFlow" className="h-7 w-7 rounded-lg" />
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

          <main className="flex-1 px-4 pt-5 pb-24 sm:px-6 md:px-8 md:pb-8">
            {activeReview ? (
              <ReviewSession
                initialWords={activeReview.words}
                allWords={words}
                mode={activeReview.mode}
                accent={settings.voiceAccent}
                hasApiKey={Boolean(settings.geminiApiKey)}
                onAnswerWord={handleAnswerWord}
                onEnrichWords={handleEnrichWords}
                onGenerateMnemonic={handleGenerateMnemonic}
                onExit={() => setActiveReview(null)}
              />
            ) : activeExam ? (
              <MockTestRunner
                exam={activeExam.exam}
                skills={activeExam.skills}
                accent={settings.voiceAccent}
                geminiApiKey={settings.geminiApiKey}
                geminiModel={settings.geminiModel}
                onSaveAttempt={(att) => {
                  const next = saveExamAttempt(att);
                  setExamAttempts(next);
                }}
                onExit={() => setActiveExam(null)}
              />
            ) : (
              <>
                {tab === 'dashboard' && (
                  <Dashboard
                    words={words}
                    stats={stats}
                    defaultSessionSize={settings.sessionSize}
                    onStartReview={handleStartReview}
                    onOpenLevelFilter={(lv: VocabLevel | 'due' | 'leech') => {
                      setNotebookFilter(lv);
                      setTab('notebook');
                    }}
                  />
                )}
                {tab === 'notebook' && (
                  <Notebook
                    words={words}
                    accent={settings.voiceAccent}
                    hasApiKey={Boolean(settings.geminiApiKey)}
                    initialFilter={notebookFilter}
                    onAddWord={handleAddWord}
                    onUpdateWord={handleUpdateWord}
                    onDeleteWord={handleDeleteWord}
                    onEnrichWords={handleEnrichWords}
                    onGenerateMnemonic={handleGenerateMnemonic}
                    enrichingProgress={enrichingProgress}
                  />
                )}
                {tab === 'exams' && (
                  <MockTestHub
                    exams={exams}
                    attempts={examAttempts}
                    onStartExam={(exam, skills) => setActiveExam({ exam, skills })}
                    onImportExams={(newExams) => {
                      for (const ex of newExams) saveCustomExam(ex);
                      loadAllExams().then(setExams);
                      showToast(`Đã thêm ${newExams.length} đề thi mới`);
                    }}
                    onDeleteCustomExam={(id) => {
                      deleteCustomExam(id);
                      loadAllExams().then(setExams);
                      showToast('Đã xóa đề thi tự import');
                    }}
                  />
                )}
                {tab === 'import' && (
                  <ImportExport
                    words={words}
                    hasApiKey={Boolean(settings.geminiApiKey)}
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

      {!activeReview && !activeExam && (
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t-2 border-slate-200/80 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800/80 dark:bg-slate-900/95">
          <div className="grid grid-cols-5">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-extrabold transition ${
                  tab === id
                    ? 'text-[#58CC02]'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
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
