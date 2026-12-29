export type VocabLevel = 1 | 2 | 3 | 4 | 5;
export type VocabStatus = 'active' | 'mastered' | 'ignored';
export type ReviewMode = 'mixed' | 'quiz' | 'listen-quiz' | 'typing' | 'flashcard';
export type VoiceAccent = 'en-US' | 'en-GB';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface VocabWord {
  id: string;
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  level: VocabLevel;
  nextReviewAt: number;
  lastReviewedAt: number | null;
  correctCount: number;
  wrongCount: number;
  status: VocabStatus;
  exampleEn?: string;
  exampleVi?: string;
  fillBlankSentence?: string;
  fillBlankHint?: string;
  mnemonic?: string;
  emoji?: string;
  aiEnriched?: boolean;
  createdAt: number;
}

export interface SeedVocabItem {
  id: string;
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  level: VocabLevel;
  exampleEn?: string;
  fillBlankSentence?: string;
}

export interface UserStats {
  streak: number;
  longestStreak: number;
  lastStudyDate: string | null;
  totalReviews: number;
  dailyHistory: Record<string, number>;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: string;
  voiceAccent: VoiceAccent;
  theme: ThemeMode;
  sessionSize: number;
  firebaseConfigJson: string;
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export interface ImportBatchRecord {
  id: string;
  fileName: string;
  importedAt: number;
  wordIds: string[];
  count: number;
}
