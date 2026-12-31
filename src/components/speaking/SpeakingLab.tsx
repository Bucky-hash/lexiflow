import React, { useState } from 'react';
import {
  SavedSpeakingSession,
  SpeakingDifficulty,
  SpeakingScenario,
  VocabWord,
  VoiceAccent,
} from '../../types';
import { SPEAKING_SCENARIOS } from '../../data/speakingScenarios';
import {
  deleteCustomSpeakingScenario,
  deleteSpeakingSession,
  loadCustomSpeakingScenarios,
  loadSpeakingSessions,
  saveCustomSpeakingScenario,
  saveSpeakingSession,
} from '../../services/speakingStorage';
import { SpeakingHub } from './SpeakingHub';
import { SpeakingStudio } from './SpeakingStudio';
import { SpeakingReportModal } from './SpeakingReportModal';

interface SpeakingLabProps {
  words: VocabWord[];
  accent: VoiceAccent;
  geminiApiKey: string;
  geminiModel: string;
  onQuickAddWord: (rawWord: string, contextSentence?: string) => Promise<void>;
}

interface ActiveRun {
  scenario: SpeakingScenario;
  difficulty: SpeakingDifficulty;
  targetVocab: string[];
}

export const SpeakingLab: React.FC<SpeakingLabProps> = ({
  words,
  accent,
  geminiApiKey,
  geminiModel,
  onQuickAddWord,
}) => {
  const [customScenarios, setCustomScenarios] = useState<SpeakingScenario[]>(() =>
    loadCustomSpeakingScenarios()
  );
  const [sessions, setSessions] = useState<SavedSpeakingSession[]>(() =>
    loadSpeakingSessions()
  );
  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null);
  const [viewingReport, setViewingReport] = useState<SavedSpeakingSession | null>(null);

  if (viewingReport) {
    const matchedScenario =
      [...customScenarios, ...SPEAKING_SCENARIOS].find(
        (s) => s.id === viewingReport.scenarioId
      ) || null;

    return (
      <SpeakingReportModal
        session={viewingReport}
        accent={matchedScenario?.persona.accent || accent}
        onQuickAddWord={onQuickAddWord}
        onRetryScenario={
          matchedScenario
            ? () => {
                setViewingReport(null);
                setActiveRun({
                  scenario: matchedScenario,
                  difficulty: viewingReport.difficulty,
                  targetVocab: viewingReport.targetVocabUsed,
                });
              }
            : undefined
        }
        onClose={() => setViewingReport(null)}
      />
    );
  }

  if (activeRun) {
    return (
      <SpeakingStudio
        scenario={activeRun.scenario}
        difficulty={activeRun.difficulty}
        targetVocab={activeRun.targetVocab}
        defaultAccent={accent}
        geminiApiKey={geminiApiKey}
        geminiModel={geminiModel}
        onQuickAddWord={onQuickAddWord}
        onFinishSession={(saved) => {
          const next = saveSpeakingSession(saved);
          setSessions(next);
          setActiveRun(null);
          setViewingReport(saved);
        }}
        onExit={() => setActiveRun(null)}
      />
    );
  }

  return (
    <SpeakingHub
      words={words}
      customScenarios={customScenarios}
      sessions={sessions}
      defaultAccent={accent}
      geminiApiKey={geminiApiKey}
      geminiModel={geminiModel}
      onStartScenario={(scenario, difficulty, targetVocab) => {
        setActiveRun({ scenario, difficulty, targetVocab });
      }}
      onSaveCustomScenario={(scenario) => {
        setCustomScenarios(saveCustomSpeakingScenario(scenario));
      }}
      onDeleteCustomScenario={(id) => {
        setCustomScenarios(deleteCustomSpeakingScenario(id));
      }}
      onOpenSessionReport={(session) => {
        setViewingReport(session);
      }}
      onDeleteSession={(id) => {
        setSessions(deleteSpeakingSession(id));
      }}
    />
  );
};
