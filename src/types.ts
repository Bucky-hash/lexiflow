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

export type ExamType = 'VSTEP' | 'TOEIC';
export type ExamSkill = 'listening' | 'reading' | 'writing' | 'speaking';

export interface ExamMcqQuestion {
  id: string;
  number?: number;
  question: string;
  imageUrl?: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface ExamListeningSection {
  id: string;
  partLabel?: string;
  title: string;
  instruction: string;
  transcript: string;
  audioUrl?: string;
  graphicText?: string;
  questions: ExamMcqQuestion[];
}

export interface ExamReadingPassage {
  id: string;
  partLabel?: string;
  title: string;
  content: string;
  questions: ExamMcqQuestion[];
}

export interface ExamWritingTask {
  id: string;
  title: string;
  minWords: number;
  recommendedMinutes?: number;
  imageUrl?: string;
  prompt: string;
  tips?: string;
}

export interface ExamSpeakingTask {
  id: string;
  title: string;
  prepSeconds: number;
  speakSeconds: number;
  imageUrl?: string;
  referenceText?: string;
  mindmap?: {
    center: string;
    nodes: string[];
  };
  prompt: string;
  bullets?: string[];
}

export interface MockExam {
  id: string;
  title: string;
  type: ExamType;
  year: string;
  description: string;
  isCustom?: boolean;
  listening: {
    durationMinutes: number;
    sections: ExamListeningSection[];
  };
  reading: {
    durationMinutes: number;
    passages: ExamReadingPassage[];
  };
  writing: {
    durationMinutes: number;
    tasks: ExamWritingTask[];
  };
  speaking: {
    durationMinutes: number;
    tasks: ExamSpeakingTask[];
  };
}

export interface AiCriterionScore {
  name: string;
  score: number;
  comment: string;
}

export interface AiCorrectionItem {
  original: string;
  fixed: string;
  reason: string;
}

export interface AiSkillFeedback {
  taskId: string;
  score: number;
  maxScore: number;
  bandLevel: string;
  overallComment: string;
  criteria: AiCriterionScore[];
  strengths: string[];
  improvements: string[];
  corrections: AiCorrectionItem[];
  sampleUpgrade: string;
}

export interface ExamAttemptRecord {
  id: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  skillsTaken: ExamSkill[];
  submittedAt: number;
  durationSeconds: number;
  listeningCorrect: number;
  listeningTotal: number;
  listeningScore: number | null;
  readingCorrect: number;
  readingTotal: number;
  readingScore: number | null;
  writingAvgScore: number | null;
  speakingAvgScore: number | null;
}
