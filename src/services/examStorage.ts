import {
  ExamAttemptRecord,
  MockExam,
  WrongQuestionRecord,
} from '../types';

const CUSTOM_EXAMS_KEY = 'lexiflow_custom_exams_v1';
const EXAM_ATTEMPTS_KEY = 'lexiflow_exam_attempts_v1';
const WRONG_QUESTIONS_KEY = 'lexiflow_wrong_questions_v1';

export async function loadAllExams(): Promise<MockExam[]> {
  let builtIn: MockExam[] = [];
  try {
    const res = await fetch('/data/mock-exams.json');
    if (res.ok) {
      builtIn = (await res.json()) as MockExam[];
    }
  } catch {
  }
  const custom = loadCustomExams();
  return [...custom, ...builtIn];
}

export function loadCustomExams(): MockExam[] {
  try {
    const raw = localStorage.getItem(CUSTOM_EXAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MockExam[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomExam(exam: MockExam): MockExam[] {
  const existing = loadCustomExams();
  const normalized: MockExam = {
    ...exam,
    id: exam.id || `custom-${Date.now()}`,
    isCustom: true,
  };
  const next = [normalized, ...existing.filter((e) => e.id !== normalized.id)];
  localStorage.setItem(CUSTOM_EXAMS_KEY, JSON.stringify(next));
  return next;
}

export function replaceCustomExams(exams: MockExam[]): void {
  localStorage.setItem(CUSTOM_EXAMS_KEY, JSON.stringify(exams));
}

export function deleteCustomExam(id: string): MockExam[] {
  const next = loadCustomExams().filter((e) => e.id !== id);
  localStorage.setItem(CUSTOM_EXAMS_KEY, JSON.stringify(next));
  return next;
}

export function loadExamAttempts(): ExamAttemptRecord[] {
  try {
    const raw = localStorage.getItem(EXAM_ATTEMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExamAttemptRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveExamAttempt(attempt: ExamAttemptRecord): ExamAttemptRecord[] {
  const existing = loadExamAttempts();
  const next = [attempt, ...existing.filter((a) => a.id !== attempt.id)].slice(0, 50);
  localStorage.setItem(EXAM_ATTEMPTS_KEY, JSON.stringify(next));
  return next;
}

export function replaceExamAttempts(attempts: ExamAttemptRecord[]): void {
  localStorage.setItem(EXAM_ATTEMPTS_KEY, JSON.stringify(attempts.slice(0, 50)));
}

export function loadWrongQuestions(): WrongQuestionRecord[] {
  try {
    const raw = localStorage.getItem(WRONG_QUESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WrongQuestionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveWrongQuestions(records: WrongQuestionRecord[]): void {
  localStorage.setItem(WRONG_QUESTIONS_KEY, JSON.stringify(records.slice(0, 200)));
}

export function upsertWrongQuestions(
  incoming: Omit<WrongQuestionRecord, 'wrongCount' | 'lastMissedAt'>[]
): WrongQuestionRecord[] {
  const existing = loadWrongQuestions();
  const map = new Map<string, WrongQuestionRecord>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  const now = Date.now();
  for (const item of incoming) {
    const prev = map.get(item.id);
    map.set(item.id, {
      ...item,
      wrongCount: (prev?.wrongCount || 0) + 1,
      lastMissedAt: now,
      mastered: false,
    });
  }
  const next = Array.from(map.values())
    .sort((a, b) => b.lastMissedAt - a.lastMissedAt)
    .slice(0, 200);
  saveWrongQuestions(next);
  return next;
}

export function markWrongQuestionMastered(id: string, mastered = true): WrongQuestionRecord[] {
  const next = loadWrongQuestions().map((q) => (q.id === id ? { ...q, mastered } : q));
  saveWrongQuestions(next);
  return next;
}

export function deleteWrongQuestion(id: string): WrongQuestionRecord[] {
  const next = loadWrongQuestions().filter((q) => q.id !== id);
  saveWrongQuestions(next);
  return next;
}

export function validateImportedExam(raw: unknown): MockExam[] {
  const list = Array.isArray(raw) ? raw : [raw];
  const valid: MockExam[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<MockExam>;
    if (!obj.title || !obj.type) continue;

    valid.push({
      id: obj.id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(obj.title),
      type: obj.type === 'TOEIC' ? 'TOEIC' : 'VSTEP',
      year: obj.year || String(new Date().getFullYear()),
      description: obj.description || 'Đề thi tự import',
      isCustom: true,
      listening: obj.listening || { durationMinutes: 15, sections: [] },
      reading: obj.reading || { durationMinutes: 20, passages: [] },
      writing: obj.writing || { durationMinutes: 40, tasks: [] },
      speaking: obj.speaking || { durationMinutes: 12, tasks: [] },
    });
  }

  return valid;
}

export function buildExamTemplateJson(): string {
  const sample: MockExam = {
    id: 'custom-vstep-sample',
    title: 'Đề VSTEP tự tạo — Chủ đề Mẫu',
    type: 'VSTEP',
    year: '2026',
    description: 'Mẫu JSON để import đề thi 4 kỹ năng (Nghe, Đọc, Viết, Nói) vào LexiFlow.',
    listening: {
      durationMinutes: 15,
      sections: [
        {
          id: 'l-sec-1',
          title: 'Part 1: Short Announcement',
          instruction: 'Nghe thông báo và chọn đáp án đúng.',
          transcript: 'Good morning passengers. Flight VN210 to Hanoi will board at Gate 5 in fifteen minutes.',
          questions: [
            {
              id: 'lq-1',
              question: 'Which gate will Flight VN210 board from?',
              options: ['Gate 2', 'Gate 5', 'Gate 10', 'Gate 15'],
              answer: 1,
              explanation: 'Thông báo nêu rõ: "board at Gate 5".',
            },
          ],
        },
      ],
    },
    reading: {
      durationMinutes: 20,
      passages: [
        {
          id: 'r-pass-1',
          title: 'Passage 1: Remote Work Benefits',
          content: 'Working remotely saves commuting time and allows employees to maintain a healthier work-life balance.',
          questions: [
            {
              id: 'rq-1',
              question: 'What benefit of remote work is mentioned?',
              options: ['Higher office rent', 'Saving commuting time', 'Longer meetings', 'More paperwork'],
              answer: 1,
              explanation: 'Đoạn văn nêu rõ: "saves commuting time".',
            },
          ],
        },
      ],
    },
    writing: {
      durationMinutes: 40,
      tasks: [
        {
          id: 'w-task-1',
          title: 'Task 1: Email (120+ words)',
          minWords: 120,
          prompt: 'Write an email to your friend about your new study plan.',
          tips: 'Dùng văn phong thân mật và trả lời đủ ý.',
        },
      ],
    },
    speaking: {
      durationMinutes: 12,
      tasks: [
        {
          id: 's-task-1',
          title: 'Part 1: Social Interaction',
          prepSeconds: 15,
          speakSeconds: 90,
          prompt: 'Do you prefer studying in the morning or at night? Why?',
          bullets: ['Đưa lý do rõ ràng kèm ví dụ thực tế'],
        },
      ],
    },
  };
  return JSON.stringify(sample, null, 2);
}
