import { VocabWord } from '../types';

export interface GeminiEnrichmentResult {
  id: string;
  ipa: string;
  pos: string;
  meaning: string;
  exampleEn: string;
  exampleVi: string;
  fillBlankSentence: string;
  fillBlankHint: string;
  emoji: string;
  mnemonic?: string;
}

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

async function callGeminiJson<T>(
  apiKey: string,
  model: string,
  prompt: string
): Promise<T> {
  if (!apiKey.trim()) {
    throw new Error('Vui lòng nhập Gemini API Key trong trang Cài đặt.');
  }

  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.4,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API không trả về dữ liệu hợp lệ.');
  }

  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function enrichVocabBatch(
  words: VocabWord[],
  apiKey: string,
  model = 'gemini-2.5-flash',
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

    const prompt = `Bạn là giáo viên tiếng Anh bản ngữ giàu kinh nghiệm cho người Việt.
Hãy tạo dữ liệu học tập cho danh sách từ vựng JSON sau đây.
Giữ nguyên "id" của từng từ. Nếu existingMeaning/existingIpa/existingPos đã có và đúng thì giữ hoặc làm mượt hơn; nếu trống thì điền đầy đủ.

Yêu cầu trả về đúng một mảng JSON các object với các trường:
- "id": string (giữ nguyên từ input)
- "ipa": string (phiên âm chuẩn IPA dạng /.../)
- "pos": string (noun, verb, adjective, adverb, phrasal verb, phrase, preposition, conjunction)
- "meaning": string (nghĩa tiếng Việt ngắn gọn, sát ngữ cảnh)
- "exampleEn": string (1 câu ví dụ tiếng Anh tự nhiên, thực tế dùng đúng từ đó)
- "exampleVi": string (bản dịch tiếng Việt tự nhiên của exampleEn)
- "fillBlankSentence": string (1 câu bài tập điền từ vào chỗ trống thực tế khác hoặc biến thể từ ví dụ, thay đúng từ cần học bằng "___", đảm bảo đáp án chính xác là từ gốc trong "word")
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

export async function generateLeechMnemonic(
  word: VocabWord,
  apiKey: string,
  model = 'gemini-2.5-flash'
): Promise<string> {
  const prompt = `Người học tiếng Anh Việt Nam đang liên tục quên từ sau:
Từ: "${word.word}" (${word.pos || 'từ vựng'}) - Nghĩa: "${word.meaning}"

Hãy trả về JSON dạng {"mnemonic": "..."} gồm 1 mẹo nhớ ngắn gọn (2-3 câu tiếng Việt): phân tích gốc từ/liên tưởng âm thanh hoặc phân biệt nhanh với từ dễ nhầm để nhớ lâu.`;

  const res = await callGeminiJson<{ mnemonic: string }>(apiKey, model, prompt);
  return res.mnemonic || '';
}
