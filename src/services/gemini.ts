import {
  AiEmotion,
  AiSkillFeedback,
  DialogueTurn,
  DynamicTurnHints,
  ExamSpeakingTask,
  ExamType,
  ExamWritingTask,
  GeneratedReadingDrill,
  GeneratedSpeakingDrill,
  GeneratedWritingDrill,
  SpeakingDifficulty,
  SpeakingScenario,
  SpeakingSessionReport,
  StarterHint,
  TurnFeedback,
  VSTEP_TOPICS,
  VocabWord,
  VoiceAccent,
  VstepBandTarget,
} from '../types';

export interface GeminiEnrichmentResult {
  id: string;
  ipa: string;
  pos: string;
  meaning: string;
  topic: string;
  synonyms: string[];
  collocations: string[];
  exampleEn: string;
  exampleVi: string;
  fillBlankSentence: string;
  fillBlankHint: string;
  emoji: string;
  mnemonic?: string;
}

export interface QuickLookupResult {
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  topic: string;
  synonyms: string[];
  collocations: string[];
  exampleEn: string;
  exampleVi: string;
  fillBlankSentence: string;
  fillBlankHint: string;
  emoji: string;
}

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function normalizeGeminiModel(model?: string): string {
  const m = (model || '').trim();
  if (!m || m.startsWith('gemini-2.')) {
    return DEFAULT_GEMINI_MODEL;
  }
  return m;
}

export function getAiProxyUrl(): string {
  const configured = (import.meta.env.VITE_AI_PROXY_URL as string | undefined)?.trim();
  return configured || '/api/gemini';
}

export function isSharedAiEnabled(): boolean {
  return (import.meta.env.VITE_DISABLE_SHARED_AI as string | undefined) !== 'true';
}

export function hasUsableAi(personalApiKey?: string): boolean {
  return Boolean(personalApiKey?.trim()) || isSharedAiEnabled();
}

async function callGeminiJson<T>(
  apiKey: string,
  model: string,
  prompt: string,
  temperature = 0.4
): Promise<T> {
  const resolvedModel = normalizeGeminiModel(model);
  const trimmedKey = apiKey.trim();
  let text: string | undefined;

  if (trimmedKey) {
    const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(resolvedModel)}:generateContent?key=${encodeURIComponent(trimmedKey)}`;
    const generationConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
    };
    if (resolvedModel === 'gemini-3.5-flash-lite') {
      generationConfig.temperature = temperature;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 200)}`);
    }

    const data = await response.json();
    text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  } else {
    if (!isSharedAiEnabled()) {
      throw new Error('Vui lòng nhập Gemini API Key trong trang Cài đặt.');
    }

    const proxyUrl = getAiProxyUrl();
    const response = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: resolvedModel, prompt, temperature }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        'Backend AI proxy (/api/gemini) chưa sẵn sàng trên tên miền này. Hãy mở bản web trên Vercel hoặc cấu hình VITE_AI_PROXY_URL (hoặc nhập API Key cá nhân trong Cài đặt).'
      );
    }

    const data = (await response.json()) as { text?: string; error?: string };
    if (!response.ok) {
      throw new Error(data.error || `Backend AI lỗi (${response.status})`);
    }
    text = data.text;
  }

  if (!text) {
    throw new Error('Gemini API không trả về dữ liệu hợp lệ.');
  }

  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function enrichVocabBatch(
  words: VocabWord[],
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL,
  onProgress?: (done: number, total: number) => void
): Promise<Map<string, GeminiEnrichmentResult>> {
  const results = new Map<string, GeminiEnrichmentResult>();
  const batchSize = 8;
  let completed = 0;

  for (let i = 0; i < words.length; i += batchSize) {
    const chunk = words.slice(i, i + batchSize);
    const inputPayload = chunk.map((w) => ({
      id: w.id,
      word: w.word,
      existingPos: w.pos || '',
      existingMeaning: w.meaning || '',
      existingIpa: w.ipa || '',
    }));

    const prompt = `Bạn là giáo viên luyện thi VSTEP (B1-B2-C1) cho người Việt.
Hãy tạo dữ liệu học tập cho danh sách từ vựng JSON sau đây.
Giữ nguyên "id" của từng từ. Nếu existingMeaning/existingIpa/existingPos đã có và đúng thì giữ hoặc làm mượt hơn; nếu trống thì điền đầy đủ.

Yêu cầu trả về đúng một mảng JSON các object với các trường:
- "id": string (giữ nguyên từ input)
- "ipa": string (phiên âm chuẩn IPA dạng /.../)
- "pos": string (noun, verb, adjective, adverb, phrasal verb, phrase, preposition, conjunction)
- "meaning": string (nghĩa tiếng Việt ngắn gọn, sát ngữ cảnh thi VSTEP)
- "topic": string (CHỌN ĐÚNG 1 trong các chủ đề: ${VSTEP_TOPICS.join(', ')})
- "synonyms": string[] (2-3 từ đồng nghĩa / paraphrase hay gặp trong VSTEP Reading & Writing)
- "collocations": string[] (2-3 cụm từ đi kèm tự nhiên trình độ B2-C1, ví dụ "play a vital role")
- "exampleEn": string (1 câu ví dụ tiếng Anh tự nhiên, văn phong học thuật/thực tế chuẩn VSTEP)
- "exampleVi": string (bản dịch tiếng Việt tự nhiên của exampleEn)
- "fillBlankSentence": string (1 câu bài tập điền từ vào chỗ trống thực tế, thay đúng từ cần học bằng "___", đảm bảo đáp án chính xác là từ gốc trong "word")
- "fillBlankHint": string (gợi ý tiếng Việt ngắn gọn cho câu điền từ)
- "emoji": string (1 emoji trực quan nhất đại diện cho nghĩa của từ)

Danh sách từ đầu vào:
${JSON.stringify(inputPayload)}`;

    const parsed = await callGeminiJson<GeminiEnrichmentResult[]>(apiKey, model, prompt);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item?.id) {
          results.set(item.id, item);
        }
      }
    }

    completed += chunk.length;
    onProgress?.(completed, words.length);
  }

  return results;
}

export async function quickLookupWord(
  rawWord: string,
  contextSentence: string,
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<QuickLookupResult> {
  const prompt = `Bạn là giáo viên luyện thi VSTEP cho người Việt.
Hãy tra nghĩa và tạo thẻ từ vựng cho từ/cụm từ: "${rawWord}"
Ngữ cảnh gặp trong đề thi: "${contextSentence.slice(0, 350)}"

Trả về đúng 1 JSON object:
{
  "word": "${rawWord}",
  "ipa": "/.../",
  "pos": "noun|verb|adjective|adverb|phrase|phrasal verb",
  "meaning": "nghĩa tiếng Việt ngắn gọn sát ngữ cảnh",
  "topic": "CHỌN ĐÚNG 1 trong: ${VSTEP_TOPICS.join(', ')}",
  "synonyms": ["từ đồng nghĩa 1", "từ đồng nghĩa 2"],
  "collocations": ["cụm từ 1", "cụm từ 2"],
  "exampleEn": "1 câu ví dụ tiếng Anh chuẩn VSTEP",
  "exampleVi": "dịch nghĩa tiếng Việt",
  "fillBlankSentence": "câu điền từ thay từ gốc bằng ___",
  "fillBlankHint": "gợi ý tiếng Việt ngắn",
  "emoji": "1 emoji"
}`;

  return callGeminiJson<QuickLookupResult>(apiKey, model, prompt);
}

export async function generateLeechMnemonic(
  word: VocabWord,
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<string> {
  const prompt = `Người học tiếng Anh Việt Nam đang liên tục quên từ sau:
Từ: "${word.word}" (${word.pos || 'từ vựng'}) - Nghĩa: "${word.meaning}"

Hãy trả về JSON dạng {"mnemonic": "..."} gồm 1 mẹo nhớ ngắn gọn (2-3 câu tiếng Việt): phân tích gốc từ/liên tưởng âm thanh hoặc phân biệt nhanh với từ dễ nhầm để nhớ lâu.`;

  const res = await callGeminiJson<{ mnemonic: string }>(apiKey, model, prompt);
  return res.mnemonic || '';
}

export async function gradeWritingTask(
  examType: ExamType,
  task: ExamWritingTask,
  userText: string,
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<AiSkillFeedback> {
  const maxScore = examType === 'VSTEP' ? 10 : 200;
  const rubric =
    examType === 'VSTEP'
      ? 'Chấm theo thang 10.0 của VSTEP (4 tiêu chí: Task Fulfillment, Organization, Vocabulary, Grammar; quy đổi B1: 4.0-5.5, B2: 6.0-8.0, C1: 8.5-10).'
      : 'Chấm theo thang 200 của TOEIC Writing (4 tiêu chí: Task Completion, Organization & Coherence, Vocabulary, Grammar & Mechanics).';

  const prompt = `Bạn là giám khảo chấm thi ${examType} chuyên nghiệp.
${rubric}

Đề bài (${task.title}, yêu cầu tối thiểu ${task.minWords} từ):
${task.prompt}

Bài làm của thí sinh:
"""
${userText}
"""

Hãy trả về JSON đúng cấu trúc sau (nhận xét bằng tiếng Việt rõ ràng, dễ hiểu, sát thực tế; sampleUpgrade viết bằng tiếng Anh trình độ B2-C1):
{
  "taskId": "${task.id}",
  "score": number (từ 0 đến ${maxScore}),
  "maxScore": ${maxScore},
  "bandLevel": "string (ví dụ: B1, B2, C1 hoặc TOEIC Level 6)",
  "overallComment": "string (nhận xét tổng quan 2-3 câu tiếng Việt)",
  "criteria": [
    {"name": "Task Fulfillment", "score": number, "comment": "string"},
    {"name": "Organization", "score": number, "comment": "string"},
    {"name": "Vocabulary", "score": number, "comment": "string"},
    {"name": "Grammar", "score": number, "comment": "string"}
  ],
  "strengths": ["string", "string"],
  "improvements": ["string", "string"],
  "corrections": [
    {"original": "cụm sai trong bài", "fixed": "cách sửa chuẩn", "reason": "giải thích ngắn tiếng Việt"}
  ],
  "sampleUpgrade": "string (1 đoạn mẫu nâng cấp hay hơn dựa trên ý của thí sinh)"
}`;

  const res = await callGeminiJson<AiSkillFeedback>(apiKey, model, prompt);
  return { ...res, taskId: task.id, maxScore };
}

export async function gradeSpeakingTask(
  examType: ExamType,
  task: ExamSpeakingTask,
  transcript: string,
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<AiSkillFeedback> {
  const maxScore = examType === 'VSTEP' ? 10 : 200;
  const rubric =
    examType === 'VSTEP'
      ? 'Chấm theo thang 10.0 của VSTEP Speaking (4 tiêu chí: Fluency & Coherence, Vocabulary, Grammar, Topic Development / Naturalness; quy đổi B1: 4.0-5.5, B2: 6.0-8.0, C1: 8.5-10).'
      : 'Chấm theo thang 200 của TOEIC Speaking (4 tiêu chí: Delivery & Fluency, Content & Relevance, Vocabulary, Grammar).';

  const prompt = `Bạn là giám khảo chấm thi Speaking ${examType} chuyên nghiệp.
${rubric}

Đề bài (${task.title}):
${task.prompt}

Bản gỡ băng (transcript) câu trả lời nói của thí sinh:
"""
${transcript}
"""

Hãy trả về JSON đúng cấu trúc sau (nhận xét tiếng Việt, sampleUpgrade tiếng Anh tự nhiên trình độ B2-C1):
{
  "taskId": "${task.id}",
  "score": number (từ 0 đến ${maxScore}),
  "maxScore": ${maxScore},
  "bandLevel": "string (ví dụ: B1, B2, C1)",
  "overallComment": "string (nhận xét tổng quan 2-3 câu tiếng Việt)",
  "criteria": [
    {"name": "Fluency & Coherence", "score": number, "comment": "string"},
    {"name": "Content & Ideas", "score": number, "comment": "string"},
    {"name": "Vocabulary", "score": number, "comment": "string"},
    {"name": "Grammar", "score": number, "comment": "string"}
  ],
  "strengths": ["string", "string"],
  "improvements": ["string", "string"],
  "corrections": [
    {"original": "cụm chưa tự nhiên/sai", "fixed": "cách nói tự nhiên hơn", "reason": "giải thích ngắn tiếng Việt"}
  ],
  "sampleUpgrade": "string (bài nói mẫu tự nhiên, mạch lạc trình độ B2-C1)"
}`;

  const res = await callGeminiJson<AiSkillFeedback>(apiKey, model, prompt);
  return { ...res, taskId: task.id, maxScore };
}

export async function generateReadingDrillFromVocab(
  words: VocabWord[],
  targetBand: VstepBandTarget,
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<GeneratedReadingDrill> {
  const wordList = words.map((w) => `${w.word} (${w.meaning})`).join(', ');
  const prompt = `Bạn là chuyên gia ra đề thi VSTEP (${targetBand}).
Hãy tạo 1 bài đọc ngắn (khoảng 180-240 từ tiếng Anh) chuẩn phong cách VSTEP Reading, lồng ghép tự nhiên ít nhất 5 từ trong danh sách sau: ${wordList}.
Tạo 4 câu hỏi trắc nghiệm (1 câu Main Idea, 1 câu Detail có paraphrase, 1 câu Vocabulary in context, 1 câu Inference).

Trả về JSON đúng cấu trúc:
{
  "title": "Tiêu đề bài đọc tiếng Anh",
  "topic": "Chủ đề",
  "passage": "Đoạn văn tiếng Anh chia 2-3 đoạn nhỏ rõ ràng",
  "targetWordsUsed": ["danh sách từ mục tiêu đã lồng vào bài"],
  "questions": [
    {
      "id": "gen-r-1",
      "number": 1,
      "question": "Câu hỏi tiếng Anh",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": 0,
      "explanation": "Giải thích tiếng Việt ngắn gọn, chỉ rõ paraphrase",
      "evidenceQuote": "Trích nguyên văn 1 câu ngắn trong passage chứa đáp án",
      "paraphraseNote": "Cặp từ đồng nghĩa: A (câu hỏi) = B (bài đọc)"
    }
  ]
}`;

  return callGeminiJson<GeneratedReadingDrill>(apiKey, model, prompt);
}

export async function generateWritingDrillFromVocab(
  words: VocabWord[],
  targetBand: VstepBandTarget,
  taskType: 'Task 1 (Email/Letter)' | 'Task 2 (Essay)',
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<GeneratedWritingDrill> {
  const wordList = words.map((w) => `${w.word} (${w.meaning})`).join(', ');
  const minWords = taskType.includes('Task 1') ? 120 : 250;
  const prompt = `Bạn là chuyên gia ra đề thi VSTEP Writing (${targetBand}).
Hãy tạo 1 đề bài ${taskType} chuẩn VSTEP (yêu cầu tối thiểu ${minWords} từ) sao cho thí sinh có thể sử dụng tự nhiên các từ vựng mục tiêu sau: ${wordList}.

Trả về JSON đúng cấu trúc:
{
  "taskType": "${taskType}",
  "title": "Tiêu đề ngắn gọn của đề bài",
  "minWords": ${minWords},
  "prompt": "Đề bài tiếng Anh đầy đủ giống đề thi VSTEP thật",
  "targetWords": ["các từ gợi ý nên dùng"],
  "outlineHints": ["Gợi ý dàn ý 1 (tiếng Việt)", "Gợi ý dàn ý 2", "Gợi ý dàn ý 3"]
}`;

  return callGeminiJson<GeneratedWritingDrill>(apiKey, model, prompt);
}

export async function generateSpeakingDrillFromVocab(
  words: VocabWord[],
  targetBand: VstepBandTarget,
  part: 'Part 2 (Solution Discussion)' | 'Part 3 (Topic Development)',
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL
): Promise<GeneratedSpeakingDrill> {
  const wordList = words.map((w) => `${w.word} (${w.meaning})`).join(', ');
  const isPart2 = part.includes('Part 2');
  const prompt = `Bạn là chuyên gia ra đề thi VSTEP Speaking (${targetBand}).
Hãy tạo 1 đề ${part} chuẩn VSTEP sao cho thí sinh có thể áp dụng tự nhiên các từ sau: ${wordList}.

Trả về JSON đúng cấu trúc:
{
  "partLabel": "${part}",
  "title": "Tiêu đề đề nói",
  "prepSeconds": 60,
  "speakSeconds": ${isPart2 ? 120 : 180},
  "prompt": "Đề bài tiếng Anh chuẩn VSTEP (${isPart2 ? 'Tình huống có 3 lựa chọn rõ ràng' : 'Chủ đề + 3 câu hỏi follow-up'})",
  ${isPart2 ? '' : '"mindmap": {"center": "Chủ đề trung tâm", "nodes": ["Ý 1", "Ý 2", "Ý 3", "Your own ideas"]},'}
  "bullets": ["Gợi ý trả lời 1", "Gợi ý trả lời 2"],
  "targetWords": ["các từ gợi ý nên dùng"],
  "modelPhrases": ["Cụm từ ăn điểm 1", "Cụm từ ăn điểm 2", "Cụm từ ăn điểm 3"]
}`;

  return callGeminiJson<GeneratedSpeakingDrill>(apiKey, model, prompt);
}

// ==================== 1:1 AI SPEAKING DIALOGUE COACH ====================

export interface DialogueTurnResponse {
  aiReplyEn: string;
  aiReplyVi: string;
  emotion: AiEmotion;
  userFeedback: TurnFeedback;
  nextHints: DynamicTurnHints;
}

export async function continueSpeakingDialogue(params: {
  scenario: SpeakingScenario;
  difficulty: SpeakingDifficulty;
  history: DialogueTurn[];
  userMessage: string;
  completedMissionIds: string[];
  targetVocab: string[];
  apiKey: string;
  model?: string;
}): Promise<DialogueTurnResponse> {
  const {
    scenario,
    difficulty,
    history,
    userMessage,
    completedMissionIds,
    targetVocab,
    apiKey,
    model = DEFAULT_GEMINI_MODEL,
  } = params;

  const recentTranscript = history
    .slice(-10)
    .map((t) => `${t.role === 'ai' ? scenario.persona.name : 'User'}: ${t.textEn}`)
    .join('\n');

  const missionList = scenario.missions
    .map(
      (m) =>
        `- [${completedMissionIds.includes(m.id) ? 'DONE' : 'TODO'}] id="${m.id}": ${m.labelEn} (${m.label})`
    )
    .join('\n');

  const difficultyGuide: Record<SpeakingDifficulty, string> = {
    'A2-B1':
      'Speak clearly with everyday vocabulary, simple-to-moderate sentences, gentle pace, and supportive questions.',
    'B1-B2':
      'Speak like an everyday native speaker with common phrasal verbs, contractions, and natural follow-up questions.',
    'B2-C1':
      'Speak with authentic native idioms, subtle nuance, and engaging follow-ups that push the user to elaborate.',
    'C1-Native':
      'Speak completely unfiltered like a fast, witty native speaker using idioms, humor, cultural nuance, and sharp follow-ups.',
  };

  const prompt = `You are acting in TWO synchronized roles:
1) ROLEPLAY PARTNER (for "aiReplyEn"): ${scenario.persona.systemPersonality}
   - Scenario context: ${scenario.contextEn}
   - Difficulty level: ${difficulty} — ${difficultyGuide[difficulty]}
   - CRITICAL RULES FOR REALISM:
     * NEVER sound like a textbook or an AI assistant. NEVER say "Great job!" or correct grammar inside "aiReplyEn". Stay 100% in character!
     * Keep "aiReplyEn" crisp and spoken-style: 2 to 3 natural sentences (25–55 words max).
     * React genuinely to what the user just said (e.g., "Oh, nice!", "Wait, really?", "That totally makes sense."), then naturally move the dialogue forward with ONE engaging question or prompt.
     * Avoid markdown, bullet points, emojis, or stage directions in "aiReplyEn" because it will be read aloud by TTS.

2) PRIVATE SPEAKING COACH (for "userFeedback" and "nextHints"):
   - Analyze the User's latest message kindly and accurately for a Vietnamese English learner.
   - Check which TODO missions the user just fulfilled (return ALL newly or previously completed mission IDs from the list below).
   - Provide a natural "nativeUpgradeEn" showing how a real native speaker would say the User's exact intent more fluently/idiomatically.
   - Only fill "grammarFix" if there is a genuine grammatical, word-choice, or unnatural phrasing error (otherwise set "grammarFix": null).
   - Generate "nextHints" tailored directly to answering YOUR NEW "aiReplyEn" (3 replyIdeas at levels B1, B2, C1 + 2 reusable sentence patterns).
   ${targetVocab.length > 0 ? `- Bonus: Whenever natural, try to weave 1-2 of these target words into "nextHints" replyIdeas: ${targetVocab.join(', ')}` : ''}

MISSIONS:
${missionList}

RECENT CONVERSATION:
${recentTranscript}

USER'S LATEST MESSAGE (spoken transcript — minor punctuation/capitalization from STT should NOT be penalized):
"""
${userMessage}
"""

Return ONLY valid JSON with this exact schema:
{
  "aiReplyEn": "Natural spoken English reply in character (no emojis, no markdown, 2-3 short sentences)",
  "aiReplyVi": "Bản dịch tiếng Việt tự nhiên của aiReplyEn",
  "emotion": "friendly | curious | impressed | encouraging | surprised | thoughtful",
  "userFeedback": {
    "naturalnessScore": 78,
    "quickPraiseVi": "1 câu khen ngắn gọn bằng tiếng Việt về điểm tốt trong câu vừa nói",
    "grammarFix": {
      "original": "cụm sai hoặc chưa tự nhiên (hoặc trả null cho toàn bộ grammarFix nếu câu đã ổn)",
      "corrected": "cụm đã sửa chuẩn",
      "explanationVi": "giải thích siêu ngắn gọn 1 câu tiếng Việt"
    },
    "nativeUpgradeEn": "How a native speaker would express the user's exact idea naturally",
    "nativeUpgradeNoteVi": "Giải thích ngắn tiếng Việt vì sao cụm bản xứ này hay hơn (ví dụ chỉ ra idiom/phrasal verb)",
    "completedMissionIds": ["m1"]
  },
  "nextHints": {
    "replyIdeas": [
      {"level": "B1", "english": "Simple clear response to aiReplyEn", "vietnamese": "Nghĩa tiếng Việt", "tip": "Mẹo ngắn"},
      {"level": "B2", "english": "Natural fluent response to aiReplyEn", "vietnamese": "Nghĩa tiếng Việt", "tip": "Mẹo ngắn"},
      {"level": "C1", "english": "Idiomatic native-like response to aiReplyEn", "vietnamese": "Nghĩa tiếng Việt", "tip": "Mẹo ngắn"}
    ],
    "usefulPatterns": [
      {"category": "Mẫu câu lượt này", "pattern": "Reusable frame with [blank]", "example": "Concrete example", "vietnamese": "Nghĩa tiếng Việt"},
      {"category": "Nối ý / Phản xạ", "pattern": "Second reusable frame", "example": "Concrete example", "vietnamese": "Nghĩa tiếng Việt"}
    ]
  }
}`;

  return callGeminiJson<DialogueTurnResponse>(apiKey, model, prompt, 0.7);
}

export async function generateCustomSpeakingScenario(params: {
  topicOrSituation: string;
  difficulty: SpeakingDifficulty;
  accent: VoiceAccent;
  styleMode: 'native-roleplay' | 'vstep-exam';
  targetVocab?: string[];
  apiKey: string;
  model?: string;
}): Promise<SpeakingScenario> {
  const {
    topicOrSituation,
    difficulty,
    accent,
    styleMode,
    targetVocab = [],
    apiKey,
    model = DEFAULT_GEMINI_MODEL,
  } = params;

  const prompt = `Bạn là chuyên gia thiết kế bài luyện nói tiếng Anh giao tiếp bản xứ & VSTEP cho người Việt.
Hãy tạo một kịch bản đối thoại 1:1 chân thực, cuốn hút từ yêu cầu sau:
- Yêu cầu / Chủ đề người dùng nhập: "${topicOrSituation}"
- Trình độ mục tiêu: ${difficulty}
- Giọng ưu tiên: ${accent === 'en-GB' ? 'British English (en-GB)' : 'American English (en-US)'}
- Chế độ: ${styleMode === 'vstep-exam' ? 'Luyện thi Speaking VSTEP/IELTS 1:1 cùng giám khảo' : 'Đối thoại đời thực nhập vai với người bản xứ'}
${targetVocab.length > 0 ? `- Từ vựng ưu tiên lồng ghép gợi ý: ${targetVocab.join(', ')}` : ''}

Trả về ĐÚNG 1 JSON object theo cấu trúc:
{
  "id": "custom-${Date.now()}",
  "category": "${styleMode === 'vstep-exam' ? 'vstep-exam' : 'custom'}",
  "title": "Tiêu đề tiếng Việt ngắn gọn, hấp dẫn",
  "titleEn": "English Scenario Title",
  "subtitle": "Mô tả 1 câu tiếng Việt về kỹ năng sẽ luyện",
  "difficulty": "${difficulty}",
  "estimatedMinutes": 6,
  "persona": {
    "name": "Tên nhân vật người bản xứ tự nhiên (ví dụ Alex, Hannah, Dr. Martin)",
    "role": "Vai trò tiếng Anh (ví dụ Tech Lead, Café Owner, VSTEP Examiner)",
    "location": "Thành phố / Bối cảnh (ví dụ Seattle, US hoặc London, UK)",
    "avatar": "1 emoji đại diện nhân vật",
    "accent": "${accent}",
    "style": "Mô tả ngắn phong cách nói chuyện tiếng Việt",
    "systemPersonality": "Detailed English persona instructions (3 sentences) telling the AI how to stay strictly in character, speak naturally with contractions/idioms, and keep replies concise (2-3 sentences)."
  },
  "contextVi": "Mô tả bối cảnh rõ ràng bằng tiếng Việt (2-3 câu) để người học nhập vai ngay",
  "contextEn": "Clear English scenario context (2 sentences)",
  "openingLineEn": "Natural spoken English opening line from the persona ending with an engaging question (no emojis, 2 sentences)",
  "openingLineVi": "Bản dịch tiếng Việt tự nhiên của câu mở lời",
  "missions": [
    {"id": "m1", "label": "Nhiệm vụ 1 tiếng Việt", "labelEn": "Mission 1 in English"},
    {"id": "m2", "label": "Nhiệm vụ 2 tiếng Việt", "labelEn": "Mission 2 in English"},
    {"id": "m3", "label": "Nhiệm vụ 3 tiếng Việt", "labelEn": "Mission 3 in English"}
  ],
  "starterHints": [
    {"level": "B1", "english": "B1 starter response", "vietnamese": "Nghĩa tiếng Việt", "tip": "Mẹo ngắn"},
    {"level": "B2", "english": "B2 natural starter response", "vietnamese": "Nghĩa tiếng Việt", "tip": "Mẹo ngắn"},
    {"level": "C1", "english": "C1 native-like starter response", "vietnamese": "Nghĩa tiếng Việt", "tip": "Mẹo ngắn"}
  ],
  "sentencePatterns": [
    {"category": "Mở lời", "pattern": "Pattern with [blank]", "example": "Example sentence", "vietnamese": "Nghĩa tiếng Việt"},
    {"category": "Triển khai ý", "pattern": "Pattern with [blank]", "example": "Example sentence", "vietnamese": "Nghĩa tiếng Việt"},
    {"category": "Phản hồi / Hỏi lại", "pattern": "Pattern with [blank]", "example": "Example sentence", "vietnamese": "Nghĩa tiếng Việt"},
    {"category": "Kết thúc mượt", "pattern": "Pattern with [blank]", "example": "Example sentence", "vietnamese": "Nghĩa tiếng Việt"}
  ],
  "keyVocab": [
    {"word": "useful expression 1", "meaning": "nghĩa tiếng Việt"},
    {"word": "useful expression 2", "meaning": "nghĩa tiếng Việt"},
    {"word": "useful expression 3", "meaning": "nghĩa tiếng Việt"},
    {"word": "useful expression 4", "meaning": "nghĩa tiếng Việt"}
  ]
}`;

  const created = await callGeminiJson<SpeakingScenario>(apiKey, model, prompt, 0.75);
  return {
    ...created,
    id: `custom-${Date.now()}`,
    isCustom: true,
    difficulty,
  };
}

export async function translateIdeaToNativeEnglish(params: {
  vietnameseIdea: string;
  lastAiMessage: string;
  scenarioContext: string;
  apiKey: string;
  model?: string;
}): Promise<{ options: StarterHint[] }> {
  const { vietnameseIdea, lastAiMessage, scenarioContext, apiKey, model = DEFAULT_GEMINI_MODEL } =
    params;

  const prompt = `Người học tiếng Anh Việt Nam đang trong cuộc hội thoại và muốn diễn đạt ý sau sang tiếng Anh tự nhiên:
- Bối cảnh: ${scenarioContext}
- Câu người bản xứ vừa nói: "${lastAiMessage}"
- Ý người học muốn nói: "${vietnameseIdea}"

Hãy chuyển ý đó thành 3 cách nói tiếng Anh tự nhiên (KHÔNG dịch word-by-word cứng nhắc) theo 3 cấp độ B1, B2, C1.
Trả về JSON:
{
  "options": [
    {"level": "B1", "english": "Cách nói dễ nhớ, rõ ý", "vietnamese": "Sắc thái tiếng Việt", "tip": "Ghi chú ngắn cách dùng"},
    {"level": "B2", "english": "Cách nói tự nhiên, lưu loát", "vietnamese": "Sắc thái tiếng Việt", "tip": "Ghi chú ngắn"},
    {"level": "C1", "english": "Cách nói cực kỳ bản xứ, idiomatic", "vietnamese": "Sắc thái tiếng Việt", "tip": "Ghi chú ngắn"}
  ]
}`;

  return callGeminiJson<{ options: StarterHint[] }>(apiKey, model, prompt, 0.6);
}

export async function evaluateSpeakingSession(params: {
  scenario: SpeakingScenario;
  turns: DialogueTurn[];
  durationSeconds: number;
  wpm: number;
  completedMissions: number;
  targetVocabUsed: string[];
  apiKey: string;
  model?: string;
}): Promise<SpeakingSessionReport> {
  const {
    scenario,
    turns,
    durationSeconds,
    wpm,
    completedMissions,
    targetVocabUsed,
    apiKey,
    model = DEFAULT_GEMINI_MODEL,
  } = params;

  const transcript = turns
    .map((t) => `${t.role === 'ai' ? scenario.persona.name : 'Learner'}: ${t.textEn}`)
    .join('\n');

  const prompt = `Bạn là chuyên gia huấn luyện giao tiếp tiếng Anh & giám khảo VSTEP/IELTS hàng đầu cho người Việt.
Hãy đánh giá toàn diện buổi đối thoại 1:1 sau đây:
- Kịch bản: ${scenario.titleEn} (${scenario.difficulty})
- Thời lượng: ${durationSeconds} giây | Tốc độ nói ước tính: ${wpm} từ/phút
- Nhiệm vụ hoàn thành: ${completedMissions}/${scenario.missions.length}
- Từ vựng mục tiêu đã áp dụng: ${targetVocabUsed.length > 0 ? targetVocabUsed.join(', ') : 'Chưa có'}

TOÀN BỘ HỘI THOẠI:
"""
${transcript}
"""

Lưu ý: Transcript được gỡ băng từ giọng nói (STT), nên KHÔNG trừ điểm dấu câu hay viết hoa. Hãy đánh giá công tâm, khích lệ nhưng chỉ ra điểm nâng cấp đắt giá nhất!

Trả về JSON đúng cấu trúc:
{
  "overallScore": 7.5,
  "cefrBand": "B2 (Upper-Intermediate — VSTEP B2)",
  "summaryVi": "Nhận xét tổng quan 2-3 câu bằng tiếng Việt súc tích, chân thực",
  "criteria": [
    {"name": "Fluency & Flow (Độ trôi chảy)", "score": 7.5, "commentVi": "Nhận xét ngắn tiếng Việt"},
    {"name": "Naturalness & Pragmatics (Độ tự nhiên bản xứ)", "score": 7.0, "commentVi": "Nhận xét ngắn tiếng Việt"},
    {"name": "Vocabulary & Expressions (Từ vựng & Cụm từ)", "score": 7.5, "commentVi": "Nhận xét ngắn tiếng Việt"},
    {"name": "Grammar & Clarity (Ngữ pháp & Rõ ý)", "score": 7.5, "commentVi": "Nhận xét ngắn tiếng Việt"}
  ],
  "strengthsVi": ["Điểm mạnh 1 cụ thể từ bài nói", "Điểm mạnh 2"],
  "improvementsVi": ["Điểm cần cải thiện 1 cụ thể", "Điểm cần cải thiện 2"],
  "goldenUpgrades": [
    {
      "userSaid": "Trích 1 câu người học đã nói trong hội thoại",
      "nativeVersion": "Cách người bản xứ sẽ nói câu đó hay hơn 10 lần",
      "whyBetterVi": "Giải thích ngắn tiếng Việt vì sao hay hơn"
    }
  ],
  "keyExpressions": [
    {
      "phrase": "1 cụm từ / phrasal verb / idiom đắt giá nên lưu vào sổ tay",
      "meaningVi": "Nghĩa tiếng Việt ngắn gọn",
      "exampleEn": "1 câu ví dụ thực tế"
    }
  ],
  "nextStepVi": "1 lời khuyên hành động cụ thể cho buổi luyện nói kế tiếp"
}`;

  return callGeminiJson<SpeakingSessionReport>(apiKey, model, prompt, 0.4);
}
