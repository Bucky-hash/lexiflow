import { SavedSpeakingSession, SpeakingScenario } from '../types';

const SESSIONS_KEY = 'lexiflow_speaking_sessions_v1';
const CUSTOM_SCENARIOS_KEY = 'lexiflow_custom_speaking_scenarios_v1';

export function loadSpeakingSessions(): SavedSpeakingSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSpeakingSession[]) : [];
  } catch {
    return [];
  }
}

export function saveSpeakingSession(session: SavedSpeakingSession): SavedSpeakingSession[] {
  const existing = loadSpeakingSessions();
  const next = [session, ...existing.filter((s) => s.id !== session.id)].slice(0, 40);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  return next;
}

export function deleteSpeakingSession(id: string): SavedSpeakingSession[] {
  const next = loadSpeakingSessions().filter((s) => s.id !== id);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  return next;
}

export function loadCustomSpeakingScenarios(): SpeakingScenario[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SCENARIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SpeakingScenario[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomSpeakingScenario(scenario: SpeakingScenario): SpeakingScenario[] {
  const existing = loadCustomSpeakingScenarios();
  const normalized: SpeakingScenario = { ...scenario, isCustom: true };
  const next = [normalized, ...existing.filter((s) => s.id !== normalized.id)].slice(0, 20);
  localStorage.setItem(CUSTOM_SCENARIOS_KEY, JSON.stringify(next));
  return next;
}

export function deleteCustomSpeakingScenario(id: string): SpeakingScenario[] {
  const next = loadCustomSpeakingScenarios().filter((s) => s.id !== id);
  localStorage.setItem(CUSTOM_SCENARIOS_KEY, JSON.stringify(next));
  return next;
}
