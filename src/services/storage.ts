import { AppSettings, ImportBatchRecord, SeedVocabItem, UserStats, VocabWord } from '../types';
import { spreadInitialReviewTime } from '../utils/srs';

const DB_NAME = 'lexiflow_db';
const DB_VERSION = 1;
const STORE_VOCAB = 'vocab';
const SETTINGS_KEY = 'lexiflow_settings_v1';
const LIGHT_DEFAULT_MIGRATED_KEY = 'lexiflow_theme_light_default_v1';
const STATS_KEY = 'lexiflow_stats_v1';
const SEEDED_KEY = 'lexiflow_seeded_v1';
const VSTEP_508_KEY = 'lexiflow_vstep508_lv1_applied';
const IMPORT_HISTORY_KEY = 'lexiflow_import_history_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  voiceAccent: 'en-US',
  theme: 'light',
  sessionSize: 50,
  firebaseConfigJson: '',
  vstepTargetBand: 'B2',
  examDate: '',
  dailyGoalWords: 50,
};

export const DEFAULT_STATS: UserStats = {
  streak: 0,
  longestStreak: 0,
  lastStudyDate: null,
  totalReviews: 0,
  dailyHistory: {},
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_VOCAB)) {
        db.createObjectStore(STORE_VOCAB, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllLocalWords(): Promise<VocabWord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOCAB, 'readonly');
    const store = tx.objectStore(STORE_VOCAB);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as VocabWord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function putLocalWords(words: VocabWord[]): Promise<void> {
  if (words.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOCAB, 'readwrite');
    const store = tx.objectStore(STORE_VOCAB);
    for (const w of words) {
      store.put(w);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLocalWord(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOCAB, 'readwrite');
    tx.objectStore(STORE_VOCAB).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteLocalWordsBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOCAB, 'readwrite');
    const store = tx.objectStore(STORE_VOCAB);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadImportHistory(): ImportBatchRecord[] {
  try {
    const raw = localStorage.getItem(IMPORT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ImportBatchRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveImportHistory(records: ImportBatchRecord[]): void {
  localStorage.setItem(IMPORT_HISTORY_KEY, JSON.stringify(records.slice(0, 10)));
}

export async function replaceAllLocalWords(words: VocabWord[]): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOCAB, 'readwrite');
    const store = tx.objectStore(STORE_VOCAB);
    store.clear();
    for (const w of words) {
      store.put(w);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    let needsSave = false;
    if (!merged.geminiModel || merged.geminiModel.startsWith('gemini-2.')) {
      merged.geminiModel = 'gemini-3.5-flash-lite';
      needsSave = true;
    }
    if (localStorage.getItem(LIGHT_DEFAULT_MIGRATED_KEY) !== '1') {
      if (merged.theme === 'system') {
        merged.theme = 'light';
        needsSave = true;
      }
      localStorage.setItem(LIGHT_DEFAULT_MIGRATED_KEY, '1');
    }
    if (needsSave) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadLocalStats(): UserStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveLocalStats(stats: UserStats): void {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

export async function loadSeedVocabIfEmpty(): Promise<{
  words: VocabWord[];
  vstepUpdated: VocabWord[];
}> {
  let words = await getAllLocalWords();

  if (words.length === 0 && localStorage.getItem(SEEDED_KEY) !== '1') {
    try {
      const res = await fetch('/data/seed-vocab.json');
      if (res.ok) {
        const items = (await res.json()) as SeedVocabItem[];
        const now = Date.now();
        const counters: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

        words = items.map((item) => {
          const idx = counters[item.level] || 0;
          counters[item.level] = idx + 1;
          return {
            id: item.id,
            word: item.word,
            ipa: item.ipa,
            pos: item.pos,
            meaning: item.meaning,
            level: item.level,
            nextReviewAt: spreadInitialReviewTime(item.level, idx, now),
            lastReviewedAt: null,
            correctCount: 0,
            wrongCount: 0,
            status: 'active',
            aiEnriched: false,
            createdAt: now,
          };
        });

        await putLocalWords(words);
        localStorage.setItem(SEEDED_KEY, '1');
      }
    } catch {
    }
  }

  const vstepUpdated: VocabWord[] = [];
  if (localStorage.getItem(VSTEP_508_KEY) !== '1') {
    try {
      const res = await fetch('/data/vstep-toeic-508.json');
      if (res.ok) {
        const vstepItems = (await res.json()) as SeedVocabItem[];
        const now = Date.now();
        const byWord = new Map<string, number>();
        words.forEach((w, i) => byWord.set(w.word.toLowerCase(), i));

        const nextWords = [...words];
        for (const item of vstepItems) {
          const key = item.word.toLowerCase();
          const existingIdx = byWord.get(key);
          if (existingIdx !== undefined) {
            const existing = nextWords[existingIdx];
            const updated: VocabWord = {
              ...existing,
              level: 1,
              nextReviewAt: now,
              status: 'active',
              ipa: existing.ipa || item.ipa,
              pos: existing.pos || item.pos,
              meaning: existing.meaning || item.meaning,
              exampleEn: existing.exampleEn || item.exampleEn,
              fillBlankSentence: existing.fillBlankSentence || item.fillBlankSentence,
            };
            nextWords[existingIdx] = updated;
            vstepUpdated.push(updated);
          } else {
            const created: VocabWord = {
              id: item.id,
              word: item.word,
              ipa: item.ipa,
              pos: item.pos,
              meaning: item.meaning,
              level: 1,
              nextReviewAt: now,
              lastReviewedAt: null,
              correctCount: 0,
              wrongCount: 0,
              status: 'active',
              exampleEn: item.exampleEn,
              fillBlankSentence: item.fillBlankSentence,
              aiEnriched: false,
              createdAt: now,
            };
            nextWords.unshift(created);
            byWord.set(key, 0);
            vstepUpdated.push(created);
          }
        }

        words = nextWords;
        await putLocalWords(vstepUpdated);
        localStorage.setItem(VSTEP_508_KEY, '1');
      }
    } catch {
    }
  }

  return { words, vstepUpdated };
}
