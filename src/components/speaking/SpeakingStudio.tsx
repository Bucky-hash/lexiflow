import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Flag,
  HelpCircle,
  Keyboard,
  Languages,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  Square,
  Target,
  Turtle,
  Volume2,
  VolumeX,
  X,
  BookOpen,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AiEmotion,
  DialogueTurn,
  DynamicTurnHints,
  SavedSpeakingSession,
  SentencePattern,
  SpeakingDifficulty,
  SpeakingScenario,
  StarterHint,
  VoiceAccent,
} from '../../types';
import { NATIVE_SURVIVAL_PATTERNS } from '../../data/speakingScenarios';
import {
  continueSpeakingDialogue,
  evaluateSpeakingSession,
  hasUsableAi,
  translateIdeaToNativeEnglish,
} from '../../services/gemini';
import {
  EnglishVoiceOption,
  getAvailableEnglishVoices,
  playUiTone,
  speakTextAsync,
  stopSpeaking,
} from '../../utils/speech';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function normalizeWord(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9']/g, '');
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function matchTargetVocab(text: string, vocabList: string[]): string[] {
  const lower = text.toLowerCase();
  const matched: string[] = [];
  for (const term of vocabList) {
    const clean = term.trim().toLowerCase();
    if (!clean) continue;
    // Match exact phrase or inflected stem (e.g., mitigate -> mitigating/mitigated)
    const stem = clean.length >= 5 ? clean.slice(0, -1) : clean;
    if (lower.includes(clean) || (stem.length >= 4 && lower.includes(stem))) {
      matched.push(term);
    }
  }
  return matched;
}

function compareShadowing(target: string, spoken: string) {
  const targetTokens = target.split(/\s+/).filter(Boolean);
  const spokenSet = new Set(spoken.split(/\s+/).map(normalizeWord).filter(Boolean));
  let hits = 0;
  const items = targetTokens.map((raw) => {
    const norm = normalizeWord(raw);
    const ok = !norm || spokenSet.has(norm);
    if (ok && norm) hits += 1;
    return { raw, ok };
  });
  const totalNorm = targetTokens.filter((t) => normalizeWord(t).length > 0).length || 1;
  const pct = Math.min(100, Math.round((hits / totalNorm) * 100));
  return { items, pct };
}

const EMOTION_META: Record<AiEmotion, { emoji: string; label: string; badgeCls: string }> = {
  friendly: {
    emoji: '😊',
    label: 'Thân thiện',
    badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  curious: {
    emoji: '🤔',
    label: 'Tò mò',
    badgeCls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  impressed: {
    emoji: '🤩',
    label: 'Ấn tượng',
    badgeCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  encouraging: {
    emoji: '🙌',
    label: 'Khích lệ',
    badgeCls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
  surprised: {
    emoji: '😮',
    label: 'Ngạc nhiên',
    badgeCls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  },
  thoughtful: {
    emoji: '💭',
    label: 'Suy ngẫm',
    badgeCls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
};

const LEVEL_PILL: Record<'B1' | 'B2' | 'C1', string> = {
  B1: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  B2: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  C1: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
};

interface SpeakingStudioProps {
  scenario: SpeakingScenario;
  difficulty: SpeakingDifficulty;
  targetVocab: string[];
  defaultAccent: VoiceAccent;
  geminiApiKey: string;
  geminiModel: string;
  onQuickAddWord: (rawWord: string, contextSentence?: string) => Promise<void>;
  onFinishSession: (session: SavedSpeakingSession) => void;
  onExit: () => void;
}

export const SpeakingStudio: React.FC<SpeakingStudioProps> = ({
  scenario,
  difficulty,
  targetVocab,
  defaultAccent,
  geminiApiKey,
  geminiModel,
  onQuickAddWord,
  onFinishSession,
  onExit,
}) => {
  const accent: VoiceAccent = scenario.persona.accent || defaultAccent;
  const sttSupported = Boolean(getSpeechRecognitionCtor());

  // --- Core Call & Conversation State ---
  const [hasStartedCall, setHasStartedCall] = useState(false);
  const [turns, setTurns] = useState<DialogueTurn[]>(() => [
    {
      id: 'turn-opening',
      role: 'ai',
      textEn: scenario.openingLineEn,
      textVi: scenario.openingLineVi,
      emotion: 'friendly',
      timestamp: Date.now(),
      nextHints: {
        replyIdeas: scenario.starterHints,
        usefulPatterns: scenario.sentencePatterns.slice(0, 2),
      },
    },
  ]);

  const [completedMissions, setCompletedMissions] = useState<string[]>([]);
  const [usedTargetVocab, setUsedTargetVocab] = useState<string[]>([]);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [liveDraft, setLiveDraft] = useState('');
  const [interimText, setInterimText] = useState('');
  const [lastSttConfidence, setLastSttConfidence] = useState<number | undefined>(undefined);
  const [showKeyboard, setShowKeyboard] = useState(!sttSupported);
  const [errorMsg, setErrorMsg] = useState('');
  const [finishingReport, setFinishingReport] = useState(false);

  // --- Studio Settings ---
  const [handsFree, setHandsFree] = useState(sttSupported);
  const [blindMode, setBlindMode] = useState(false);
  const [soundEffects, setSoundEffects] = useState(true);
  const [speechRate, setSpeechRate] = useState<number>(
    difficulty === 'A2-B1' ? 0.88 : difficulty === 'C1-Native' ? 1.08 : 0.98
  );
  const [voices, setVoices] = useState<EnglishVoiceOption[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>('');
  const [showAudioPopover, setShowAudioPopover] = useState(false);

  // --- Interactive UI helpers ---
  const [revealedTurns, setRevealedTurns] = useState<Record<string, boolean>>({});
  const [translatedTurns, setTranslatedTurns] = useState<Record<string, boolean>>({});
  const [expandedFeedback, setExpandedFeedback] = useState<Record<string, boolean>>({});
  const [mobilePane, setMobilePane] = useState<'chat' | 'hints' | 'missions'>('chat');
  const [desktopCoachTab, setDesktopCoachTab] = useState<'hints' | 'missions'>('hints');
  const [showSurvivalPatterns, setShowSurvivalPatterns] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micLevels, setMicLevels] = useState<number[]>([15, 22, 30, 20, 35, 24, 18, 28, 16]);

  // --- Click-a-word SRS lookup popup ---
  const [pickedWord, setPickedWord] = useState<{ word: string; sentence: string } | null>(null);
  const [savingWord, setSavingWord] = useState(false);

  // --- Vietnamese Idea -> Native English Helper ---
  const [showIdeaHelper, setShowIdeaHelper] = useState(false);
  const [ideaInput, setIdeaInput] = useState('');
  const [ideaLoading, setIdeaLoading] = useState(false);
  const [ideaOptions, setIdeaOptions] = useState<StarterHint[]>([]);

  // --- Inline Shadowing Recorder ---
  const [shadowTarget, setShadowTarget] = useState<{ turnId: string; text: string } | null>(null);
  const [shadowRecording, setShadowRecording] = useState(false);
  const [shadowSpoken, setShadowSpoken] = useState('');

  // --- Refs for safe async voice control ---
  const startedAtRef = useRef<number>(Date.now());
  const userSpeakStartRef = useRef<number | null>(null);
  const totalUserSpeakSecRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shadowRecRef = useRef<SpeechRecognitionLike | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const handsFreeRef = useRef(handsFree);
  const soundEffectsRef = useRef(soundEffects);
  const isUnmountedRef = useRef(false);
  const latestFinalTranscriptRef = useRef('');
  const turnsRef = useRef(turns);
  const completedMissionsRef = useRef(completedMissions);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Web Audio Visualizer refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const visualizerRafRef = useRef<number | null>(null);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    soundEffectsRef.current = soundEffects;
  }, [soundEffects]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    completedMissionsRef.current = completedMissions;
  }, [completedMissions]);

  // Load voices list
  useEffect(() => {
    const syncVoices = () => {
      const list = getAvailableEnglishVoices(accent);
      setVoices(list);
      if (!selectedVoiceName && list.length > 0) {
        setSelectedVoiceName(list[0].name);
      }
    };
    syncVoices();
    const timer = window.setTimeout(syncVoices, 400);
    return () => window.clearTimeout(timer);
  }, [accent, selectedVoiceName]);

  // Call timer
  useEffect(() => {
    if (!hasStartedCall) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasStartedCall]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, isAiThinking]);

  // Cleanup everything on unmount
  const stopVisualizer = useCallback(() => {
    if (visualizerRafRef.current) {
      cancelAnimationFrame(visualizerRafRef.current);
      visualizerRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (analyserCtxRef.current) {
      analyserCtxRef.current.close().catch(() => {});
      analyserCtxRef.current = null;
    }
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      clearSilenceTimer();
      stopSpeaking();
      try {
        recognitionRef.current?.abort?.();
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        shadowRecRef.current?.abort?.();
        shadowRecRef.current?.stop();
      } catch {
        // ignore
      }
      stopVisualizer();
    };
  }, [clearSilenceTimer, stopVisualizer]);

  const startVisualizer = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (isUnmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      analyserCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (isUnmountedRef.current || !analyserCtxRef.current) return;
        analyser.getByteFrequencyData(data);
        const bars: number[] = [];
        for (let i = 0; i < 9; i++) {
          const val = data[i % data.length] || 0;
          bars.push(Math.max(14, Math.min(100, Math.round((val / 220) * 100))));
        }
        setMicLevels(bars);
        visualizerRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Fallback: animated bars still work via CSS
    }
  }, []);

  // Forward ref for sendUserTurn so STT silence auto-send can invoke latest version
  const sendUserTurnRef = useRef<(text: string, confidence?: number) => Promise<void>>(
    async () => {}
  );

  const stopListening = useCallback(
    (shouldAutoSend = false) => {
      clearSilenceTimer();
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        try {
          rec.onend = null;
          rec.stop();
        } catch {
          // ignore
        }
      }
      stopVisualizer();
      setIsListening(false);
      if (userSpeakStartRef.current) {
        totalUserSpeakSecRef.current += Math.max(
          1,
          Math.round((Date.now() - userSpeakStartRef.current) / 1000)
        );
        userSpeakStartRef.current = null;
      }

      if (shouldAutoSend) {
        const finalText = latestFinalTranscriptRef.current.trim();
        if (finalText) {
          void sendUserTurnRef.current(finalText, lastSttConfidence);
        }
      } else {
        playUiTone('stop-listen', soundEffectsRef.current);
      }
    },
    [clearSilenceTimer, lastSttConfidence, stopVisualizer]
  );

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setShowKeyboard(true);
      setErrorMsg('Trình duyệt hiện tại chưa hỗ trợ Web Speech API. Bạn hãy gõ câu trả lời bên dưới (hoặc dùng Chrome / Edge).');
      return;
    }

    // Barge-in: immediately interrupt AI speech when user starts speaking!
    stopSpeaking();
    setIsAiSpeaking(false);
    clearSilenceTimer();
    setErrorMsg('');

    try {
      recognitionRef.current?.abort?.();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.lang = accent;
    rec.continuous = true;
    rec.interimResults = true;

    const existingPrefix = liveDraft.trim();
    latestFinalTranscriptRef.current = existingPrefix;

    rec.onresult = (e: SpeechRecognitionEventLike) => {
      let finals = '';
      let interims = '';
      let confSum = 0;
      let confCount = 0;

      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        const piece = r[0]?.transcript || '';
        if (r.isFinal) {
          finals += (finals ? ' ' : '') + piece.trim();
          if (typeof r[0]?.confidence === 'number' && r[0].confidence > 0) {
            confSum += r[0].confidence;
            confCount += 1;
          }
        } else {
          interims += (interims ? ' ' : '') + piece.trim();
        }
      }

      const mergedFinal = [existingPrefix, finals].filter(Boolean).join(' ').trim();
      latestFinalTranscriptRef.current = [mergedFinal, interims].filter(Boolean).join(' ').trim();
      setLiveDraft(mergedFinal);
      setInterimText(interims);
      if (confCount > 0) {
        setLastSttConfidence(confSum / confCount);
      }

      // Hands-free silence auto-send timer (2.2s after user finishes speaking)
      if (handsFreeRef.current && latestFinalTranscriptRef.current.length >= 2) {
        clearSilenceTimer();
        silenceTimerRef.current = window.setTimeout(() => {
          if (!isUnmountedRef.current && recognitionRef.current) {
            stopListening(true);
          }
        }, 2200);
      }
    };

    rec.onerror = (ev) => {
      if (ev?.error === 'not-allowed') {
        setErrorMsg('Chưa cấp quyền Micro. Hãy cho phép Micro trên trình duyệt hoặc dùng bàn phím để nhập.');
        setShowKeyboard(true);
      }
      stopVisualizer();
      setIsListening(false);
    };

    rec.onend = () => {
      stopVisualizer();
      setIsListening(false);
      // If browser auto-ended STT while Hands-Free captured speech, send it smoothly
      if (
        !isUnmountedRef.current &&
        handsFreeRef.current &&
        recognitionRef.current === rec &&
        latestFinalTranscriptRef.current.trim().length >= 2
      ) {
        recognitionRef.current = null;
        clearSilenceTimer();
        void sendUserTurnRef.current(latestFinalTranscriptRef.current.trim());
      }
    };

    recognitionRef.current = rec;
    userSpeakStartRef.current = Date.now();
    setIsListening(true);
    playUiTone('start-listen', soundEffectsRef.current);
    void startVisualizer();
    try {
      rec.start();
    } catch {
      setIsListening(false);
      stopVisualizer();
    }
  }, [accent, clearSilenceTimer, liveDraft, startVisualizer, stopListening, stopVisualizer]);

  const speakAiLine = useCallback(
    async (text: string, rateOverride?: number, autoListenAfter = false) => {
      setIsAiSpeaking(true);
      await speakTextAsync(text, {
        accent,
        rate: rateOverride ?? speechRate,
        voiceName: selectedVoiceName || undefined,
        onStart: () => {
          if (!isUnmountedRef.current) setIsAiSpeaking(true);
        },
        onEnd: () => {
          if (!isUnmountedRef.current) setIsAiSpeaking(false);
        },
      });
      if (!isUnmountedRef.current && autoListenAfter && handsFreeRef.current && sttSupported) {
        window.setTimeout(() => {
          if (!isUnmountedRef.current && !recognitionRef.current) {
            startListening();
          }
        }, 320);
      }
    },
    [accent, selectedVoiceName, speechRate, startListening, sttSupported]
  );

  // Start call button (user gesture unlocks TTS cleanly across all browsers)
  const handleStartCall = () => {
    startedAtRef.current = Date.now();
    setHasStartedCall(true);
    void speakAiLine(scenario.openingLineEn, undefined, true);
  };

  // Send user turn to Gemini AI
  const sendUserTurn = useCallback(
    async (rawText: string, confidence?: number) => {
      const cleaned = rawText.trim();
      if (!cleaned || isAiThinking) return;

      if (!hasUsableAi(geminiApiKey)) {
        setErrorMsg('Chưa có Gemini API Key. Hãy vào Cài đặt nhập API Key để AI trò chuyện 1:1.');
        return;
      }

      if (isListening) {
        stopListening(false);
      }
      stopSpeaking();
      setIsAiSpeaking(false);
      playUiTone('send', soundEffectsRef.current);

      const allTrackableVocab = [
        ...targetVocab,
        ...scenario.keyVocab.map((k) => k.word),
      ];
      const matched = matchTargetVocab(cleaned, allTrackableVocab);

      const userTurnId = `user-${Date.now()}`;
      const newUserTurn: DialogueTurn = {
        id: userTurnId,
        role: 'user',
        textEn: cleaned,
        timestamp: Date.now(),
        sttConfidence: confidence,
        matchedVocab: matched,
      };

      const nextHistory = [...turnsRef.current, newUserTurn];
      setTurns(nextHistory);
      setLiveDraft('');
      setInterimText('');
      latestFinalTranscriptRef.current = '';
      setIdeaOptions([]);
      setShowIdeaHelper(false);
      setErrorMsg('');

      if (matched.length > 0) {
        setUsedTargetVocab((prev) => Array.from(new Set([...prev, ...matched])));
      }

      setIsAiThinking(true);
      try {
        const res = await continueSpeakingDialogue({
          scenario,
          difficulty,
          history: turnsRef.current,
          userMessage: cleaned,
          completedMissionIds: completedMissionsRef.current,
          targetVocab,
          apiKey: geminiApiKey,
          model: geminiModel,
        });

        if (isUnmountedRef.current) return;

        // Check newly completed missions
        const validMissionIds = new Set(scenario.missions.map((m) => m.id));
        const incomingDone = (res.userFeedback?.completedMissionIds || []).filter((id) =>
          validMissionIds.has(id)
        );
        const prevDoneSet = new Set(completedMissionsRef.current);
        const hasNewMission = incomingDone.some((id) => !prevDoneSet.has(id));
        const mergedMissions = Array.from(new Set([...completedMissionsRef.current, ...incomingDone]));
        setCompletedMissions(mergedMissions);
        if (hasNewMission) {
          playUiTone('mission', soundEffectsRef.current);
        }

        const aiTurn: DialogueTurn = {
          id: `ai-${Date.now()}`,
          role: 'ai',
          textEn: res.aiReplyEn,
          textVi: res.aiReplyVi,
          emotion: res.emotion || 'friendly',
          timestamp: Date.now(),
          nextHints: res.nextHints,
        };

        // Attach feedback to the user's turn & append AI reply
        setTurns((prev) => [
          ...prev.map((t) => (t.id === userTurnId ? { ...t, feedback: res.userFeedback } : t)),
          aiTurn,
        ]);
        // Auto-expand feedback card for latest user turn if there's a grammar fix or upgrade
        setExpandedFeedback((prev) => ({ ...prev, [userTurnId]: true }));

        setIsAiThinking(false);
        void speakAiLine(res.aiReplyEn, undefined, true);
      } catch (err) {
        if (!isUnmountedRef.current) {
          setIsAiThinking(false);
          setErrorMsg(
            err instanceof Error ? err.message : 'Lỗi kết nối Gemini AI. Hãy thử gửi lại.'
          );
        }
      }
    },
    [
      difficulty,
      geminiApiKey,
      geminiModel,
      isAiThinking,
      isListening,
      scenario,
      speakAiLine,
      stopListening,
      targetVocab,
    ]
  );

  useEffect(() => {
    sendUserTurnRef.current = sendUserTurn;
  }, [sendUserTurn]);

  // Spacebar shortcut for Push-to-Talk / Barge-in (when not typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !hasStartedCall) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      if (isListening) {
        stopListening(true);
      } else if (!isAiThinking) {
        startListening();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasStartedCall, isAiThinking, isListening, startListening, stopListening]);

  // Shadowing Mini-Drill Recorder
  const toggleShadowRecording = (turnId: string, text: string) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (shadowRecording) {
      try {
        shadowRecRef.current?.stop();
      } catch {
        // ignore
      }
      setShadowRecording(false);
      return;
    }

    if (isListening) stopListening(false);
    stopSpeaking();
    setShadowTarget({ turnId, text });
    setShadowSpoken('');

    const rec = new Ctor();
    rec.lang = accent;
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (e: SpeechRecognitionEventLike) => {
      let full = '';
      for (let i = 0; i < e.results.length; i++) {
        full += (full ? ' ' : '') + (e.results[i][0]?.transcript || '').trim();
      }
      setShadowSpoken(full.trim());
    };
    rec.onend = () => {
      setShadowRecording(false);
    };
    rec.onerror = () => {
      setShadowRecording(false);
    };
    shadowRecRef.current = rec;
    setShadowRecording(true);
    playUiTone('start-listen', soundEffectsRef.current);
    rec.start();
  };

  // Vietnamese Idea -> Native English Translator
  const handleTranslateIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaInput.trim() || !hasUsableAi(geminiApiKey)) return;
    setIdeaLoading(true);
    try {
      const lastAi = [...turns].reverse().find((t) => t.role === 'ai')?.textEn || scenario.openingLineEn;
      const res = await translateIdeaToNativeEnglish({
        vietnameseIdea: ideaInput.trim(),
        lastAiMessage: lastAi,
        scenarioContext: scenario.contextEn,
        apiKey: geminiApiKey,
        model: geminiModel,
      });
      setIdeaOptions(res.options || []);
    } catch {
      setErrorMsg('Không thể dịch ý lúc này. Hãy thử lại.');
    } finally {
      setIdeaLoading(false);
    }
  };

  // Finish session & generate comprehensive report
  const handleEndAndGrade = async () => {
    if (isListening) stopListening(false);
    stopSpeaking();
    setIsAiSpeaking(false);

    const userTurns = turns.filter((t) => t.role === 'user');
    const totalUserWords = userTurns.reduce((sum, t) => sum + countWords(t.textEn), 0);
    const speakMinutes = Math.max(0.25, totalUserSpeakSecRef.current / 60);
    const estimatedWpm = totalUserWords > 0 ? Math.min(210, Math.round(totalUserWords / speakMinutes)) : 0;

    const baseSession: SavedSpeakingSession = {
      id: `spk-${Date.now()}`,
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      scenarioCategory: scenario.category,
      personaName: scenario.persona.name,
      personaAvatar: scenario.persona.avatar,
      difficulty,
      startedAt: startedAtRef.current,
      endedAt: Date.now(),
      durationSeconds: Math.max(1, elapsedSec),
      userTurnsCount: userTurns.length,
      totalUserWords,
      wpm: estimatedWpm,
      completedMissionIds: completedMissions,
      totalMissions: scenario.missions.length,
      targetVocabUsed: usedTargetVocab,
      targetVocabTotal: targetVocab.length,
      turns,
    };

    if (userTurns.length === 0 || !hasUsableAi(geminiApiKey)) {
      onFinishSession(baseSession);
      return;
    }

    setFinishingReport(true);
    try {
      const report = await evaluateSpeakingSession({
        scenario,
        turns,
        durationSeconds: Math.max(1, elapsedSec),
        wpm: estimatedWpm,
        completedMissions: completedMissions.length,
        targetVocabUsed: usedTargetVocab,
        apiKey: geminiApiKey,
        model: geminiModel,
      });
      playUiTone('success', soundEffectsRef.current);
      onFinishSession({ ...baseSession, report });
    } catch {
      onFinishSession(baseSession);
    } finally {
      setFinishingReport(false);
    }
  };

  // Current dynamic hints & emotion from latest AI turn
  const latestAiTurn = useMemo(
    () => [...turns].reverse().find((t) => t.role === 'ai'),
    [turns]
  );

  const activeHints: DynamicTurnHints = useMemo(() => {
    if (latestAiTurn?.nextHints?.replyIdeas?.length) {
      return latestAiTurn.nextHints;
    }
    return {
      replyIdeas: scenario.starterHints,
      usefulPatterns: scenario.sentencePatterns.slice(0, 2),
    };
  }, [latestAiTurn, scenario]);

  const currentEmotion: AiEmotion = latestAiTurn?.emotion || 'friendly';
  const emotionInfo = EMOTION_META[currentEmotion] || EMOTION_META.friendly;
  const userTurnCount = turns.filter((t) => t.role === 'user').length;
  const missionPct = Math.round(
    (completedMissions.length / Math.max(1, scenario.missions.length)) * 100
  );

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const renderClickableEnglish = (text: string) => {
    const tokens = text.split(/(\s+)/);
    return tokens.map((tok, i) => {
      if (/^\s+$/.test(tok)) return <span key={i}>{tok}</span>;
      const clean = tok.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '');
      if (clean.length < 2) return <span key={i}>{tok}</span>;
      return (
        <button
          key={i}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPickedWord({ word: clean, sentence: text });
            void speakTextAsync(clean, { accent, rate: 0.92, voiceName: selectedVoiceName || undefined });
          }}
          className="inline rounded px-0.5 transition hover:bg-[#1CB0F6]/20 hover:text-[#1899D6] dark:hover:text-[#66d1ff]"
          title="Bấm để nghe phát âm hoặc lưu vào Sổ tay SRS"
        >
          {tok}
        </button>
      );
    });
  };

  const handleSavePickedWord = async () => {
    if (!pickedWord || savingWord) return;
    setSavingWord(true);
    try {
      await onQuickAddWord(pickedWord.word, pickedWord.sentence);
      setPickedWord(null);
    } finally {
      setSavingWord(false);
    }
  };

  const insertPhraseToDraft = (text: string) => {
    setShowKeyboard(true);
    setLiveDraft((prev) => (prev ? `${prev} ${text}` : text));
  };

  // ==================== COACHING PANEL CONTENT ====================
  const renderHintsPanel = () => (
    <div className="space-y-4">
      {/* Live Suggested Replies */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-amber-600 dark:text-amber-400">
            <Lightbulb className="h-4 w-4" />
            {userTurnCount === 0 ? 'Gợi ý mở lời ban đầu' : 'Gợi ý trả lời lượt này'}
          </h3>
          <span className="text-[10px] font-bold text-slate-400">B1 → C1</span>
        </div>

        <div className="mt-2.5 space-y-2.5">
          {activeHints.replyIdeas.map((hint, idx) => (
            <div
              key={`${hint.level}-${idx}`}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 transition hover:border-[#1CB0F6]/60 dark:border-slate-800 dark:bg-slate-800/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`rounded-md px-2 py-0.5 text-[10px] font-black ${LEVEL_PILL[hint.level] || LEVEL_PILL.B2}`}>
                  Mức {hint.level}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      speakTextAsync(hint.english, {
                        accent,
                        rate: 0.92,
                        voiceName: selectedVoiceName || undefined,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200 hover:text-[#1899D6] dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                    title="Nghe cách đọc mẫu"
                  >
                    <Volume2 className="h-3 w-3" /> Nghe
                  </button>
                  <button
                    type="button"
                    onClick={() => insertPhraseToDraft(hint.english)}
                    className="rounded-lg bg-[#1CB0F6]/15 px-2 py-1 text-[10px] font-extrabold text-[#1899D6] hover:bg-[#1CB0F6]/25 dark:text-[#66d1ff]"
                  >
                    Chèn mẫu
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs font-semibold leading-relaxed text-slate-800 dark:text-slate-100">
                “{hint.english}”
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {hint.vietnamese}
              </p>
              {hint.tip && (
                <p className="mt-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                  💡 {hint.tip}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Usable Sentence Patterns */}
      <div>
        <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
          <Sparkles className="h-4 w-4" />
          Mẫu câu có thể sử dụng ngay
        </h3>

        <div className="mt-2.5 space-y-2">
          {[...(activeHints.usefulPatterns || []), ...scenario.sentencePatterns]
            .filter((p, idx, arr) => arr.findIndex((x) => x.pattern === p.pattern) === idx)
            .slice(0, 6)
            .map((pat: SentencePattern, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase text-indigo-500">
                    {pat.category}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        speakTextAsync(pat.example, {
                          accent,
                          rate: 0.94,
                          voiceName: selectedVoiceName || undefined,
                        })
                      }
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                      title="Nghe ví dụ"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertPhraseToDraft(pat.pattern.replace(/\[[^\]]+\]/g, '').trim())}
                      className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-300"
                    >
                      + Dùng
                    </button>
                  </div>
                </div>
                <div className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
                  {pat.pattern}
                </div>
                <div className="mt-1 text-[11px] italic text-slate-600 dark:text-slate-400">
                  VD: {pat.example}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">{pat.vietnamese}</div>
              </div>
            ))}
        </div>

        {/* Collapsible Native Survival Fillers */}
        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40">
          <button
            type="button"
            onClick={() => setShowSurvivalPatterns((v) => !v)}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-[11px] font-extrabold text-slate-700 dark:text-slate-200"
          >
            <span className="flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5 text-emerald-500" />
              Cụm câu giờ & Phản xạ tự nhiên (Chống đứng hình!)
            </span>
            {showSurvivalPatterns ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          {showSurvivalPatterns && (
            <div className="space-y-2 border-t border-slate-200/60 p-3 dark:border-slate-700/60">
              {NATIVE_SURVIVAL_PATTERNS.map((p, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-2 rounded-xl bg-white p-2.5 text-xs dark:bg-slate-900"
                >
                  <div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">{p.pattern}</div>
                    <div className="text-[11px] text-slate-500">{p.vietnamese}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakTextAsync(p.pattern, { accent })}
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderMissionsPanel = () => (
    <div className="space-y-4">
      {/* Scenario Context Brief */}
      <div className="rounded-2xl border border-indigo-200/70 bg-indigo-50/50 p-3.5 dark:border-indigo-900/40 dark:bg-indigo-950/20">
        <div className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
          Bối cảnh nhập vai
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          {scenario.contextVi}
        </p>
        <div className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          🎭 Phong cách {scenario.persona.name}: {scenario.persona.style}
        </div>
      </div>

      {/* VSTEP Part 3 Mindmap if present */}
      {scenario.mindmap && (
        <div className="rounded-2xl border-2 border-amber-200/80 bg-amber-50/60 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="text-[10px] font-extrabold uppercase text-amber-700 dark:text-amber-300">
            Mindmap VSTEP Part 3
          </div>
          <div className="mt-2 rounded-xl bg-amber-500 px-3 py-2 text-center text-xs font-black text-white">
            {scenario.mindmap.center}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {scenario.mindmap.nodes.map((node, i) => (
              <div
                key={i}
                className="rounded-xl bg-white px-2.5 py-2 text-center text-[11px] font-bold text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-200"
              >
                {i + 1}. {node}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missions Checklist */}
      <div>
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
            <Target className="h-4 w-4 text-emerald-500" />
            Nhiệm vụ hội thoại ({completedMissions.length}/{scenario.missions.length})
          </h3>
          <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">
            {missionPct}%
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            style={{ width: `${missionPct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-emerald-400 transition-all duration-500"
          />
        </div>

        <div className="mt-2.5 space-y-2">
          {scenario.missions.map((m) => {
            const done = completedMissions.includes(m.id);
            return (
              <div
                key={m.id}
                className={`flex items-start gap-2.5 rounded-2xl border p-3 transition ${
                  done
                    ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                    : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    done ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'
                  }`}
                />
                <div>
                  <div
                    className={`text-xs font-bold ${
                      done
                        ? 'text-emerald-800 line-through dark:text-emerald-300'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {m.label}
                  </div>
                  <div className="text-[10px] text-slate-400">{m.labelEn}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SRS Target Vocab + Scenario Key Vocab */}
      <div>
        <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          <BookOpen className="h-4 w-4 text-[#1CB0F6]" />
          Từ vựng khuyến khích dùng khi nói
        </h3>
        {targetVocab.length > 0 && (
          <div className="mt-2">
            <div className="mb-1.5 text-[10px] font-bold text-slate-400">
              Từ Sổ tay SRS của bạn (tự sáng xanh khi nói trúng!):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {targetVocab.map((w) => {
                const hit = usedTargetVocab.includes(w);
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => speakTextAsync(w, { accent })}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold transition ${
                      hit
                        ? 'bg-[#58CC02] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-[#1CB0F6]/15 hover:text-[#1899D6] dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {hit && <Check className="h-3 w-3" />}
                    {w}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-3 space-y-1.5">
          <div className="text-[10px] font-bold text-slate-400">Cụm từ đặc trưng của chủ đề:</div>
          {scenario.keyVocab.map((kv, i) => {
            const hit = usedTargetVocab.includes(kv.word);
            return (
              <div
                key={i}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                  hit
                    ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                    : 'border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div>
                  <span className="font-extrabold text-slate-900 dark:text-white">{kv.word}</span>
                  <span className="ml-1.5 text-[11px] text-slate-500">— {kv.meaning}</span>
                </div>
                <button
                  type="button"
                  onClick={() => speakTextAsync(kv.word, { accent })}
                  className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3">
      {/* TOP STUDIO HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-slate-200/80 bg-white px-3.5 py-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              if (isListening) stopListening(false);
              onExit();
            }}
            className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"
            title="Quay lại danh sách kịch bản"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-xl dark:bg-slate-800">
              {scenario.persona.avatar}
              <span
                className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${
                  isAiSpeaking
                    ? 'animate-ping bg-[#58CC02]'
                    : isListening
                      ? 'bg-rose-500'
                      : 'bg-emerald-500'
                }`}
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  {scenario.persona.name}
                </h2>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {difficulty}
                </span>
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${emotionInfo.badgeCls}`}>
                  {emotionInfo.emoji} {emotionInfo.label}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {scenario.title}
              </div>
            </div>
          </div>
        </div>

        {/* Studio Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Hands-Free Call Mode */}
          <button
            type="button"
            onClick={() => setHandsFree((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
              handsFree
                ? 'border-emerald-400/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
            }`}
            title="Tự động bật mic sau khi AI nói xong & tự gửi sau 2 giây im lặng"
          >
            {handsFree ? <PhoneCall className="h-3.5 w-3.5" /> : <PhoneOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{handsFree ? 'Gọi rảnh tay' : 'Thủ công'}</span>
          </button>

          {/* Blind Listening / Immersion Mode */}
          <button
            type="button"
            onClick={() => setBlindMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition ${
              blindMode
                ? 'border-indigo-400/60 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
            }`}
            title="Làm mờ chữ tiếng Anh của AI để luyện nghe phản xạ như ngoài đời"
          >
            {blindMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{blindMode ? 'Đang ẩn chữ' : 'Hiện chữ'}</span>
          </button>

          {/* Audio Settings Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowAudioPopover((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Tốc độ & giọng nói AI"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{speechRate.toFixed(2).replace(/\.00$/, '')}x</span>
            </button>

            {showAudioPopover && (
              <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                    Cài đặt giọng nói AI
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAudioPopover(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3">
                  <label className="text-[11px] font-bold text-slate-500">Tốc độ nói</label>
                  <div className="mt-1.5 grid grid-cols-4 gap-1">
                    {[0.8, 0.95, 1.05, 1.15].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSpeechRate(r)}
                        className={`rounded-lg py-1 text-[11px] font-extrabold ${
                          Math.abs(speechRate - r) < 0.04
                            ? 'bg-[#1CB0F6] text-white'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                </div>

                {voices.length > 0 && (
                  <div className="mt-3">
                    <label className="text-[11px] font-bold text-slate-500">
                      Giọng đọc ({accent})
                    </label>
                    <select
                      value={selectedVoiceName}
                      onChange={(e) => setSelectedVoiceName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                    >
                      {voices.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.isNatural ? '⭐ ' : ''}
                          {v.name.slice(0, 32)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <span className="text-[11px] font-bold text-slate-500">Âm thanh hiệu ứng</span>
                  <button
                    type="button"
                    onClick={() => setSoundEffects((v) => !v)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {soundEffects ? <Volume2 className="h-4 w-4 text-emerald-500" /> : <VolumeX className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Timer */}
          <div className="hidden items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-600 sm:inline-flex dark:bg-slate-800 dark:text-slate-300">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {formatTimer(elapsedSec)}
          </div>

          {/* Finish & Grade Button */}
          <button
            type="button"
            disabled={finishingReport}
            onClick={handleEndAndGrade}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-rose-600 disabled:opacity-60"
          >
            {finishingReport ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang chấm điểm...
              </>
            ) : (
              <>
                <Flag className="h-3.5 w-3.5" />
                Kết thúc & Chấm
              </>
            )}
          </button>
        </div>
      </div>

      {/* MOBILE PANE SWITCHER */}
      <div className="grid grid-cols-3 gap-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('chat')}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            mobilePane === 'chat'
              ? 'bg-[#1CB0F6] text-white'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
          }`}
        >
          🎙️ Đối thoại
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('hints')}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            mobilePane === 'hints'
              ? 'bg-amber-500 text-white'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
          }`}
        >
          💡 Gợi ý & Mẫu câu
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('missions')}
          className={`rounded-xl py-2 text-xs font-extrabold transition ${
            mobilePane === 'missions'
              ? 'bg-emerald-500 text-white'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
          }`}
        >
          🎯 Nhiệm vụ ({completedMissions.length}/{scenario.missions.length})
        </button>
      </div>

      {/* MAIN STUDIO SPLIT GRID */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* LEFT / MAIN VOICE CALL STAGE (7 cols) */}
        <div
          className={`flex flex-col overflow-hidden rounded-3xl border-2 border-slate-200/80 bg-white shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900 ${
            mobilePane !== 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
          style={{ minHeight: '72vh', maxHeight: 'calc(100vh - 145px)' }}
        >
          {/* Live Voice Presence Strip */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-[#152442] to-indigo-950 px-4 py-3 text-white dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div
                className={`relative flex h-11 w-11 items-center justify-center rounded-full text-2xl transition ${
                  isAiSpeaking
                    ? 'bg-[#58CC02]/25 ring-4 ring-[#58CC02]/40'
                    : isListening
                      ? 'bg-rose-500/25 ring-4 ring-rose-500/40'
                      : 'bg-white/10'
                }`}
              >
                {scenario.persona.avatar}
              </div>
              <div>
                <div className="text-xs font-extrabold">
                  {isAiSpeaking
                    ? `${scenario.persona.name} đang nói...`
                    : isAiThinking
                      ? `${scenario.persona.name} đang suy nghĩ phản hồi...`
                      : isListening
                        ? 'Đang nghe giọng nói của bạn...'
                        : hasStartedCall
                          ? `Đến lượt bạn nói với ${scenario.persona.name}`
                          : `Sẵn sàng kết nối với ${scenario.persona.name}`}
                </div>
                <div className="text-[10px] text-slate-300">
                  {isAiSpeaking
                    ? 'Bấm Mic hoặc phím Space bất cứ lúc nào để ngắt lời tự nhiên'
                    : isListening
                      ? handsFree
                        ? 'Ngừng nói 2 giây để tự động gửi — hoặc bấm Gửi ngay'
                        : 'Bấm nút Dừng hoặc Space khi bạn nói xong'
                      : `${scenario.persona.role} • ${scenario.persona.location}`}
                </div>
              </div>
            </div>

            {/* Animated Audio Bars */}
            <div className="flex h-8 items-center gap-1">
              {micLevels.map((lvl, idx) => {
                const heightPct = isListening
                  ? lvl
                  : isAiSpeaking
                    ? 25 + ((idx * 19 + elapsedSec * 31) % 65)
                    : 18;
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={`w-1 rounded-full transition-all duration-100 ${
                      isListening
                        ? 'bg-rose-400'
                        : isAiSpeaking
                          ? 'bg-[#58CC02]'
                          : 'bg-white/25'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Pre-Start Call Overlay Banner (Unlocks Browser TTS cleanly!) */}
          {!hasStartedCall && (
            <div className="border-b border-sky-200/70 bg-sky-50/90 px-4 py-3.5 dark:border-sky-900/50 dark:bg-sky-950/30">
              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                    🎧 Đọc nhanh bối cảnh & gợi ý mở lời bên cạnh, rồi bấm Bắt đầu!
                  </div>
                  <p className="mt-0.5 text-[11px] text-sky-700 dark:text-sky-300/80">
                    {scenario.contextVi}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartCall}
                  className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-[#58CC02] px-4 py-2.5 text-xs font-black text-white shadow-[0_3px_0_#46A302] transition active:translate-y-0.5 hover:brightness-105"
                >
                  <AudioLines className="h-4 w-4" />
                  Bắt đầu cuộc gọi
                </button>
              </div>
            </div>
          )}

          {/* Click-a-word Floating SRS Lookup Bar */}
          {pickedWord && (
            <div className="flex items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/40">
              <div className="flex items-center gap-2">
                <span className="font-black text-indigo-700 dark:text-indigo-300">
                  “{pickedWord.word}”
                </span>
                <button
                  type="button"
                  onClick={() => speakTextAsync(pickedWord.word, { accent, rate: 0.88 })}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-2xs dark:bg-slate-800 dark:text-slate-200"
                >
                  <Volume2 className="h-3 w-3" /> Nghe
                </button>
                <button
                  type="button"
                  disabled={savingWord}
                  onClick={handleSavePickedWord}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1CB0F6] px-2.5 py-0.5 text-[11px] font-extrabold text-white hover:brightness-105"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  {savingWord ? 'Đang lưu...' : 'Lưu vào Sổ tay SRS'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPickedWord(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* CONVERSATION MESSAGES SCROLL AREA */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {turns.map((turn) => {
              if (turn.role === 'ai') {
                const isBlurred = blindMode && !revealedTurns[turn.id];
                const showVi = Boolean(translatedTurns[turn.id]);

                return (
                  <div key={turn.id} className="flex items-start gap-2.5">
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-base dark:bg-slate-800">
                      {scenario.persona.avatar}
                    </div>
                    <div className="max-w-[88%] space-y-1.5">
                      <div className="rounded-2xl rounded-tl-md border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-100">
                        <div
                          onClick={() => {
                            if (isBlurred) {
                              setRevealedTurns((prev) => ({ ...prev, [turn.id]: true }));
                            }
                          }}
                          className={
                            isBlurred
                              ? 'cursor-pointer select-none blur-sm transition hover:blur-xs'
                              : ''
                          }
                          title={isBlurred ? 'Bấm để hiện chữ tiếng Anh' : undefined}
                        >
                          {renderClickableEnglish(turn.textEn)}
                        </div>

                        {isBlurred && (
                          <div className="mt-1 text-[10px] font-bold text-indigo-500">
                            👁️ Chế độ nghe chủ động — bấm vào đoạn chữ để hiện
                          </div>
                        )}

                        {showVi && turn.textVi && (
                          <div className="mt-2 border-t border-slate-200/70 pt-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                            🇻🇳 {turn.textVi}
                          </div>
                        )}
                      </div>

                      {/* AI Bubble Mini Action Bar */}
                      <div className="flex flex-wrap items-center gap-1.5 pl-1">
                        <button
                          type="button"
                          onClick={() => void speakAiLine(turn.textEn, speechRate, false)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Volume2 className="h-3 w-3" /> Nghe lại
                        </button>
                        <button
                          type="button"
                          onClick={() => void speakAiLine(turn.textEn, 0.72, false)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Turtle className="h-3 w-3" /> Chậm
                        </button>
                        {turn.textVi && (
                          <button
                            type="button"
                            onClick={() =>
                              setTranslatedTurns((prev) => ({ ...prev, [turn.id]: !prev[turn.id] }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Languages className="h-3 w-3" /> {showVi ? 'Ẩn dịch' : 'Dịch Việt'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }

              // USER TURN + LIVE NATIVE RECAST COACH
              const fb = turn.feedback;
              const isFbOpen = expandedFeedback[turn.id] ?? false;
              const isShadowingThis = shadowTarget?.turnId === turn.id;
              const shadowResult =
                isShadowingThis && shadowSpoken && fb?.nativeUpgradeEn
                  ? compareShadowing(fb.nativeUpgradeEn, shadowSpoken)
                  : null;

              return (
                <div key={turn.id} className="flex flex-col items-end space-y-2">
                  <div className="max-w-[88%] rounded-2xl rounded-tr-md bg-gradient-to-br from-[#1CB0F6] to-[#1899D6] px-4 py-3 text-sm leading-relaxed text-white shadow-xs">
                    <p>{turn.textEn}</p>
                    {turn.matchedVocab && turn.matchedVocab.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {turn.matchedVocab.map((w) => (
                          <span
                            key={w}
                            className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold text-white"
                          >
                            <Sparkles className="h-2.5 w-2.5" /> Đã dùng: {w}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Inline Private Coach Recast Pill */}
                  {fb && (
                    <div className="w-full max-w-[92%] rounded-2xl border border-emerald-200/80 bg-emerald-50/50 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFeedback((prev) => ({ ...prev, [turn.id]: !isFbOpen }))
                        }
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[10px] font-black ${
                              fb.naturalnessScore >= 80
                                ? 'bg-emerald-500 text-white'
                                : fb.naturalnessScore >= 60
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-rose-500 text-white'
                            }`}
                          >
                            {fb.naturalnessScore}% Tự nhiên
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            {fb.quickPraiseVi}
                          </span>
                        </div>
                        {isFbOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                      </button>

                      {isFbOpen && (
                        <div className="space-y-2.5 border-t border-emerald-200/60 px-3.5 py-3 dark:border-emerald-900/40">
                          {fb.grammarFix?.original && fb.grammarFix?.corrected && (
                            <div className="rounded-xl bg-rose-50/90 p-2.5 dark:bg-rose-950/30">
                              <div className="text-[10px] font-extrabold uppercase text-rose-600 dark:text-rose-400">
                                Sửa nhanh ngữ pháp / cách diễn đạt
                              </div>
                              <div className="mt-1 text-xs">
                                <span className="text-rose-600 line-through dark:text-rose-400">
                                  {fb.grammarFix.original}
                                </span>{' '}
                                →{' '}
                                <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                                  {fb.grammarFix.corrected}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                {fb.grammarFix.explanationVi}
                              </div>
                            </div>
                          )}

                          {fb.nativeUpgradeEn && (
                            <div className="rounded-xl bg-white p-2.5 shadow-2xs dark:bg-slate-900/80">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-400">
                                  ✨ Người bản xứ sẽ nói
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      speakTextAsync(fb.nativeUpgradeEn, {
                                        accent,
                                        rate: 0.94,
                                        voiceName: selectedVoiceName || undefined,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white hover:brightness-110"
                                  >
                                    <Volume2 className="h-3 w-3" /> Nghe mẫu
                                  </button>
                                  {sttSupported && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleShadowRecording(turn.id, fb.nativeUpgradeEn)
                                      }
                                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-extrabold transition ${
                                        isShadowingThis && shadowRecording
                                          ? 'animate-pulse bg-rose-500 text-white'
                                          : 'bg-indigo-500/15 text-indigo-700 hover:bg-indigo-500/25 dark:text-indigo-300'
                                      }`}
                                    >
                                      <Mic className="h-3 w-3" />
                                      {isShadowingThis && shadowRecording
                                        ? 'Đang nghe...'
                                        : 'Đọc nhại'}
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="mt-1.5 text-xs font-bold leading-relaxed text-slate-900 dark:text-white">
                                “{renderClickableEnglish(fb.nativeUpgradeEn)}”
                              </p>
                              {fb.nativeUpgradeNoteVi && (
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                  💡 {fb.nativeUpgradeNoteVi}
                                </p>
                              )}

                              {/* Shadowing comparison result */}
                              {isShadowingThis && shadowResult && (
                                <div className="mt-2 rounded-lg border border-indigo-200/70 bg-indigo-50/70 p-2 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                                  <div className="flex items-center justify-between text-[10px] font-extrabold">
                                    <span className="text-indigo-700 dark:text-indigo-300">
                                      Kết quả đọc nhại (Shadowing)
                                    </span>
                                    <span
                                      className={
                                        shadowResult.pct >= 80
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-amber-600'
                                      }
                                    >
                                      {shadowResult.pct}% Khớp!
                                    </span>
                                  </div>
                                  <div className="mt-1 flex flex-wrap gap-1 text-xs font-semibold">
                                    {shadowResult.items.map((item, idx) => (
                                      <span
                                        key={idx}
                                        className={
                                          item.ok
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-rose-500 underline decoration-dotted'
                                        }
                                      >
                                        {item.raw}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isAiThinking && (
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-base dark:bg-slate-800">
                  {scenario.persona.avatar}
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1CB0F6]" />
                  {scenario.persona.name} đang phản hồi...
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* ERROR BANNER */}
          {errorMsg && (
            <div className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg('')}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* VIETNAMESE IDEA -> NATIVE ENGLISH POPOVER */}
          {showIdeaHelper && (
            <div className="mx-4 mb-2 rounded-2xl border-2 border-amber-200 bg-amber-50/90 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  💡 Bí từ? Nhập ý tiếng Việt → AI chuyển sang tiếng Anh bản xứ
                </span>
                <button
                  type="button"
                  onClick={() => setShowIdeaHelper(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleTranslateIdea} className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={ideaInput}
                  onChange={(e) => setIdeaInput(e.target.value)}
                  placeholder="VD: Mình muốn xin đổi sang ly ít ngọt và hỏi chỗ ngồi có ổ cắm..."
                  className="flex-1 rounded-xl border border-amber-300/70 bg-white px-3 py-1.5 text-xs outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={ideaLoading || !ideaInput.trim()}
                  className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  {ideaLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Chuyển'}
                </button>
              </form>

              {ideaOptions.length > 0 && (
                <div className="mt-2.5 space-y-1.5">
                  {ideaOptions.map((opt, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 rounded-xl bg-white p-2.5 text-xs dark:bg-slate-900"
                    >
                      <div>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-black ${LEVEL_PILL[opt.level] || LEVEL_PILL.B2}`}>
                          {opt.level}
                        </span>
                        <span className="ml-1.5 font-bold text-slate-900 dark:text-white">
                          {opt.english}
                        </span>
                        <div className="mt-0.5 text-[10px] text-slate-500">{opt.tip || opt.vietnamese}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => speakTextAsync(opt.english, { accent, rate: 0.92 })}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            insertPhraseToDraft(opt.english);
                            setShowIdeaHelper(false);
                          }}
                          className="rounded-lg bg-[#58CC02] px-2 py-1 text-[10px] font-extrabold text-white"
                        >
                          Dùng
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* BOTTOM VOICE & INPUT CONTROL DOCK */}
          <div className="border-t border-slate-100 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            {/* Live Transcript / Manual Text Input */}
            {(isListening || liveDraft || interimText || showKeyboard) && (
              <div className="mb-3 flex items-end gap-2">
                <textarea
                  rows={2}
                  value={isListening ? [liveDraft, interimText].filter(Boolean).join(' ') : liveDraft}
                  onChange={(e) => {
                    if (!isListening) setLiveDraft(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendUserTurn(liveDraft);
                    }
                  }}
                  placeholder={
                    isListening
                      ? 'Đang nghe giọng nói của bạn...'
                      : 'Nói vào Micro hoặc gõ câu trả lời tiếng Anh của bạn...'
                  }
                  className="flex-1 resize-none rounded-2xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1CB0F6] dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={
                    isAiThinking ||
                    ![liveDraft, interimText].filter(Boolean).join(' ').trim()
                  }
                  onClick={() => {
                    const combined = [liveDraft, interimText].filter(Boolean).join(' ').trim();
                    if (isListening) stopListening(false);
                    void sendUserTurn(combined, lastSttConfidence);
                  }}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#1CB0F6] px-4 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Gửi</span>
                </button>
              </div>
            )}

            {/* Central Voice Controls Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowIdeaHelper((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    showIdeaHelper
                      ? 'border-amber-400 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                  title="Chuyển ý tiếng Việt sang câu tiếng Anh bản xứ"
                >
                  <Languages className="h-4 w-4 text-amber-500" />
                  <span className="hidden sm:inline">Ý Việt → Anh</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowKeyboard((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    showKeyboard
                      ? 'border-[#1CB0F6] bg-[#1CB0F6]/10 text-[#1899D6] dark:text-[#66d1ff]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                  title="Bật/tắt khung gõ bàn phím"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
              </div>

              {/* MAIN PULSING MIC BUTTON */}
              <div className="flex items-center gap-2">
                {isAiSpeaking && (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setIsAiSpeaking(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-200 px-3 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" /> Dừng AI
                  </button>
                )}

                <button
                  type="button"
                  disabled={isAiThinking}
                  onClick={() => {
                    if (!hasStartedCall) setHasStartedCall(true);
                    if (isListening) {
                      stopListening(true);
                    } else {
                      startListening();
                    }
                  }}
                  className={`relative inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-black uppercase tracking-wide text-white shadow-md transition active:scale-95 disabled:opacity-50 ${
                    isListening
                      ? 'bg-rose-500 ring-4 ring-rose-500/30 hover:bg-rose-600'
                      : 'bg-gradient-to-r from-[#58CC02] to-emerald-500 hover:brightness-105'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="h-4.5 w-4.5" />
                      Dừng & Gửi
                    </>
                  ) : (
                    <>
                      <Mic className="h-4.5 w-4.5" />
                      {isAiSpeaking ? 'Ngắt lời & Nói' : 'Bấm để Nói'}
                    </>
                  )}
                </button>
              </div>

              <div className="hidden text-right text-[10px] font-semibold text-slate-400 sm:block">
                Phím <kbd className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-slate-700 dark:bg-slate-800 dark:text-slate-300">Space</kbd> để nói
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COACHING SIDEBAR (5 cols on desktop) */}
        <div
          className={`flex flex-col overflow-hidden rounded-3xl border-2 border-slate-200/80 bg-white shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900 ${
            mobilePane === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
          style={{ minHeight: '72vh', maxHeight: 'calc(100vh - 145px)' }}
        >
          {/* Desktop Coach Tabs */}
          <div className="hidden grid-cols-2 border-b border-slate-100 p-2 lg:grid dark:border-slate-800">
            <button
              type="button"
              onClick={() => setDesktopCoachTab('hints')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                desktopCoachTab === 'hints'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Lightbulb className="h-4 w-4" />
              Gợi ý & Mẫu câu
            </button>
            <button
              type="button"
              onClick={() => setDesktopCoachTab('missions')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                desktopCoachTab === 'missions'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Target className="h-4 w-4" />
              Nhiệm vụ ({completedMissions.length}/{scenario.missions.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {/* On desktop respect desktopCoachTab; on mobile respect mobilePane */}
            <div className="hidden lg:block">
              {desktopCoachTab === 'hints' ? renderHintsPanel() : renderMissionsPanel()}
            </div>
            <div className="lg:hidden">
              {mobilePane === 'hints' ? renderHintsPanel() : renderMissionsPanel()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
