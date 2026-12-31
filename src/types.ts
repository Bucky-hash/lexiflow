export type VocabLevel = 1 | 2 | 3 | 4 | 5;
export type VocabStatus = 'active' | 'mastered' | 'ignored';
export type ReviewMode = 'mixed' | 'quiz' | 'listen-quiz' | 'typing' | 'flashcard' | 'sprint';
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';
export type VoiceAccent = 'en-US' | 'en-GB';
export type ThemeMode = 'light' | 'dark' | 'system';
export type VstepBandTarget = 'B1' | 'B2' | 'C1';

export const VSTEP_TOPICS = [
  'Education',
  'Environment',
  'Technology',
  'Health',
  'Work & Economy',
  'Travel & Culture',
  'Society',
  'Linking & Academic',
  'General',
] as const;

export type VstepTopic = (typeof VSTEP_TOPICS)[number];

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
  topic?: string;
  synonyms?: string[];
  collocations?: string[];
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
  topic?: string;
  synonyms?: string[];
  collocations?: string[];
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
  vstepTargetBand: VstepBandTarget;
  examDate: string; // YYYY-MM-DD or ''
  dailyGoalWords: number;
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
  evidenceQuote?: string;
  paraphraseNote?: string;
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
  overallVstepScore?: number | null;
  answers?: Record<string, number>;
  writingTexts?: Record<string, string>;
  speakingTexts?: Record<string, string>;
  writingFeedback?: Record<string, AiSkillFeedback>;
  speakingFeedback?: Record<string, AiSkillFeedback>;
}

export interface WrongQuestionRecord {
  id: string; // `${examId}__${questionId}`
  examId: string;
  examTitle: string;
  examType: ExamType;
  skill: 'listening' | 'reading';
  sectionTitle: string;
  contextSnippet: string;
  question: string;
  options: string[];
  correctAnswer: number;
  lastChosen: number;
  explanation: string;
  wrongCount: number;
  lastMissedAt: number;
  mastered?: boolean;
}

export interface CloudExamBundle {
  attempts: ExamAttemptRecord[];
  customExams: MockExam[];
  wrongQuestions: WrongQuestionRecord[];
  updatedAt: number;
}

export interface GeneratedReadingDrill {
  title: string;
  topic: string;
  passage: string;
  targetWordsUsed: string[];
  questions: ExamMcqQuestion[];
}

export interface GeneratedWritingDrill {
  taskType: 'Task 1 (Email/Letter)' | 'Task 2 (Essay)';
  title: string;
  minWords: number;
  prompt: string;
  targetWords: string[];
  outlineHints: string[];
}

export interface GeneratedSpeakingDrill {
  partLabel: string;
  title: string;
  prepSeconds: number;
  speakSeconds: number;
  prompt: string;
  mindmap?: {
    center: string;
    nodes: string[];
  };
  bullets: string[];
  targetWords: string[];
  modelPhrases: string[];
}

// --- 1:1 AI SPEAKING DIALOGUE COACH ---
export type SpeakingScenarioCategory =
  | 'daily-life'
  | 'career'
  | 'travel'
  | 'social-debate'
  | 'vstep-exam'
  | 'custom';

export type SpeakingDifficulty = 'A2-B1' | 'B1-B2' | 'B2-C1' | 'C1-Native';

export type AiEmotion =
  | 'friendly'
  | 'curious'
  | 'impressed'
  | 'encouraging'
  | 'surprised'
  | 'thoughtful';

export interface SpeakingMission {
  id: string;
  label: string;
  labelEn: string;
}

export interface StarterHint {
  level: 'B1' | 'B2' | 'C1';
  english: string;
  vietnamese: string;
  tip?: string;
}

export interface SentencePattern {
  category: string;
  pattern: string;
  example: string;
  vietnamese: string;
}

export interface SpeakingPersona {
  name: string;
  role: string;
  location: string;
  avatar: string;
  accent: VoiceAccent;
  style: string;
  systemPersonality: string;
}

export interface SpeakingScenario {
  id: string;
  category: SpeakingScenarioCategory;
  title: string;
  titleEn: string;
  subtitle: string;
  difficulty: SpeakingDifficulty;
  estimatedMinutes: number;
  vstepPart?: 'Part 1' | 'Part 2' | 'Part 3';
  persona: SpeakingPersona;
  contextVi: string;
  contextEn: string;
  openingLineEn: string;
  openingLineVi: string;
  missions: SpeakingMission[];
  starterHints: StarterHint[];
  sentencePatterns: SentencePattern[];
  keyVocab: { word: string; meaning: string }[];
  mindmap?: {
    center: string;
    nodes: string[];
  };
  isCustom?: boolean;
}

export interface TurnGrammarFix {
  original: string;
  corrected: string;
  explanationVi: string;
}

export interface TurnFeedback {
  naturalnessScore: number; // 0-100
  quickPraiseVi: string;
  grammarFix?: TurnGrammarFix | null;
  nativeUpgradeEn: string;
  nativeUpgradeNoteVi: string;
  completedMissionIds: string[];
}

export interface DynamicTurnHints {
  replyIdeas: StarterHint[];
  usefulPatterns: SentencePattern[];
}

export interface DialogueTurn {
  id: string;
  role: 'ai' | 'user';
  textEn: string;
  textVi?: string;
  emotion?: AiEmotion;
  timestamp: number;
  durationSec?: number;
  sttConfidence?: number; // 0-1 if spoken via mic
  feedback?: TurnFeedback;
  nextHints?: DynamicTurnHints;
  matchedVocab?: string[];
}

export interface SpeakingReportCriterion {
  name: string;
  score: number; // 0-10
  commentVi: string;
}

export interface SpeakingReportUpgrade {
  userSaid: string;
  nativeVersion: string;
  whyBetterVi: string;
}

export interface SpeakingReportExpression {
  phrase: string;
  meaningVi: string;
  exampleEn: string;
}

export interface SpeakingSessionReport {
  overallScore: number; // 0-10
  cefrBand: string; // e.g. B2 (Upper-Intermediate)
  summaryVi: string;
  criteria: SpeakingReportCriterion[];
  strengthsVi: string[];
  improvementsVi: string[];
  goldenUpgrades: SpeakingReportUpgrade[];
  keyExpressions: SpeakingReportExpression[];
  nextStepVi: string;
}

export interface SavedSpeakingSession {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  scenarioCategory: SpeakingScenarioCategory;
  personaName: string;
  personaAvatar: string;
  difficulty: SpeakingDifficulty;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  userTurnsCount: number;
  totalUserWords: number;
  wpm: number;
  completedMissionIds: string[];
  totalMissions: number;
  targetVocabUsed: string[];
  targetVocabTotal: number;
  turns: DialogueTurn[];
  report?: SpeakingSessionReport;
}
