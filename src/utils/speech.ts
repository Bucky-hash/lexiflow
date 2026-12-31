import { VoiceAccent } from '../types';

let cachedVoices: SpeechSynthesisVoice[] = [];
let activeSpeakSessionId = 0;

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    loadVoices();
  };
  loadVoices();
}

export interface EnglishVoiceOption {
  name: string;
  lang: string;
  isNatural: boolean;
}

const NATURAL_VOICE_REGEX =
  /natural|neural|aria|jenny|guy|sonia|ryan|libby|samantha|daniel|karen|moira|tessa|google us english|google uk english/i;

export function getAvailableEnglishVoices(accent?: VoiceAccent): EnglishVoiceOption[] {
  const voices = loadVoices();
  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const filtered = accent
    ? enVoices.filter((v) => v.lang.toLowerCase().startsWith(accent.toLowerCase()))
    : enVoices;
  const list = filtered.length > 0 ? filtered : enVoices;

  return list
    .map((v) => ({
      name: v.name,
      lang: v.lang,
      isNatural: NATURAL_VOICE_REGEX.test(v.name),
    }))
    .sort((a, b) => Number(b.isNatural) - Number(a.isNatural) || a.name.localeCompare(b.name));
}

function resolveBestVoice(
  accent: VoiceAccent,
  preferredVoiceName?: string
): SpeechSynthesisVoice | undefined {
  const voices = loadVoices();
  if (preferredVoiceName) {
    const exact = voices.find((v) => v.name === preferredVoiceName);
    if (exact) return exact;
  }

  return (
    voices.find((v) => v.lang === accent && /natural|neural/i.test(v.name)) ||
    voices.find((v) => v.lang === accent && NATURAL_VOICE_REGEX.test(v.name)) ||
    voices.find((v) => v.lang === accent) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(accent.toLowerCase().slice(0, 2)))
  );
}

/**
 * Splits long text into natural sentence chunks to avoid Chrome's 15-second
 * Web Speech synthesis stall bug.
 */
function splitIntoChunks(text: string, maxLen = 180): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
  const chunks: string[] = [];
  let current = '';

  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        // Hard-split by commas or spaces if a single sentence is huge
        const parts = s.split(/(?<=,)\s+/);
        let sub = '';
        for (const p of parts) {
          if ((sub + ' ' + p).trim().length <= maxLen) {
            sub = (sub + ' ' + p).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = p;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function stopSpeaking(): void {
  activeSpeakSessionId += 1;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export interface SpeakAsyncOptions {
  accent?: VoiceAccent;
  rate?: number;
  pitch?: number;
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function speakTextAsync(text: string, options: SpeakAsyncOptions = {}): Promise<void> {
  const {
    accent = 'en-US',
    rate = 1.0,
    pitch = 1.0,
    voiceName,
    onStart,
    onEnd,
    onError,
  } = options;

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return Promise.resolve();
  }

  const chunks = splitIntoChunks(text);
  if (chunks.length === 0) {
    onEnd?.();
    return Promise.resolve();
  }

  activeSpeakSessionId += 1;
  const sessionId = activeSpeakSessionId;
  window.speechSynthesis.cancel();

  const voice = resolveBestVoice(accent, voiceName);

  return new Promise<void>((resolve) => {
    let idx = 0;
    let started = false;

    const finish = (errored = false) => {
      if (errored) onError?.();
      onEnd?.();
      resolve();
    };

    const speakNext = () => {
      if (sessionId !== activeSpeakSessionId) {
        resolve();
        return;
      }
      if (idx >= chunks.length) {
        finish(false);
        return;
      }

      const utt = new SpeechSynthesisUtterance(chunks[idx]);
      utt.lang = voice?.lang || accent;
      utt.rate = rate;
      utt.pitch = pitch;
      if (voice) utt.voice = voice;

      utt.onstart = () => {
        if (!started && sessionId === activeSpeakSessionId) {
          started = true;
          onStart?.();
        }
      };

      utt.onend = () => {
        if (sessionId !== activeSpeakSessionId) {
          resolve();
          return;
        }
        idx += 1;
        speakNext();
      };

      utt.onerror = (ev) => {
        if (sessionId !== activeSpeakSessionId) {
          resolve();
          return;
        }
        // 'interrupted' / 'canceled' happens intentionally on barge-in
        const errCode = (ev as SpeechSynthesisErrorEvent).error;
        if (errCode === 'interrupted' || errCode === 'canceled') {
          resolve();
          return;
        }
        finish(true);
      };

      window.speechSynthesis.speak(utt);
    };

    // Tiny delay after cancel() avoids a Chrome bug where immediate speak() is dropped
    setTimeout(speakNext, 35);
  });
}

export function speakText(
  text: string,
  accent: VoiceAccent = 'en-US',
  rate = 1.0
): void {
  void speakTextAsync(text, { accent, rate });
}

// --- Subtle Web Audio UI Chimes (Zero external audio files required) ---
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export type UiToneKind = 'start-listen' | 'stop-listen' | 'send' | 'success' | 'mission';

export function playUiTone(kind: UiToneKind, enabled = true): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playNote = (freq: number, startOffset: number, dur: number, vol = 0.06) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (kind === 'start-listen') {
      playNote(523.25, 0, 0.09, 0.055);
      playNote(659.25, 0.07, 0.11, 0.055);
    } else if (kind === 'stop-listen') {
      playNote(493.88, 0, 0.08, 0.04);
      playNote(392.0, 0.06, 0.1, 0.04);
    } else if (kind === 'send') {
      playNote(587.33, 0, 0.08, 0.045);
    } else if (kind === 'success') {
      playNote(523.25, 0, 0.1, 0.05);
      playNote(659.25, 0.08, 0.1, 0.05);
      playNote(783.99, 0.16, 0.18, 0.055);
    } else if (kind === 'mission') {
      playNote(659.25, 0, 0.09, 0.05);
      playNote(880.0, 0.08, 0.18, 0.055);
    }
  } catch {
    // Ignore audio context autoplay errors
  }
}
