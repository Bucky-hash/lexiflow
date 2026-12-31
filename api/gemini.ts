const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
]);

const MAX_PROMPT_CHARS = 35000;
const RATE_LIMIT_WINDOW_MIN_MS = 60 * 1000;
const RATE_LIMIT_MAX_PER_MIN = 20;
const RATE_LIMIT_WINDOW_HR_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_PER_HR = 180;

interface RateEntry {
  minTimestamps: number[];
  hrTimestamps: number[];
}

const ipRateStore = new Map<string, RateEntry>();

interface VercelReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
  end: () => void;
  setHeader: (name: string, value: string) => void;
}

function getEnv(name: string): string {
  const proc = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return (proc?.env?.[name] || '').trim();
}

function getHeader(req: VercelReq, name: string): string {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0] || '';
  return val || '';
}

function getClientIp(req: VercelReq): string {
  const forwarded = getHeader(req, 'x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = getHeader(req, 'x-real-ip');
  if (realIp) return realIp.trim();
  return req.socket?.remoteAddress || 'unknown';
}

function isOriginAllowed(origin: string): boolean {
  if (!origin) return true; // Same-origin or non-browser client

  const extra = getEnv('ALLOWED_ORIGINS')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (extra.includes('*') || extra.includes(origin)) return true;

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'vocal-pwa.web.app' || host === 'vocal-pwa.firebaseapp.com') return true;
    if (host.endsWith('.vercel.app')) return true;
    if (host === 'localhost' || host === '127.0.0.1') return true;
    return false;
  } catch {
    return false;
  }
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = ipRateStore.get(ip) || { minTimestamps: [], hrTimestamps: [] };

  entry.minTimestamps = entry.minTimestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MIN_MS);
  entry.hrTimestamps = entry.hrTimestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_HR_MS);

  if (entry.minTimestamps.length >= RATE_LIMIT_MAX_PER_MIN) {
    const oldest = entry.minTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MIN_MS - (now - oldest)) / 1000));
    ipRateStore.set(ip, entry);
    return { allowed: false, retryAfterSec };
  }

  if (entry.hrTimestamps.length >= RATE_LIMIT_MAX_PER_HR) {
    const oldest = entry.hrTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_HR_MS - (now - oldest)) / 1000));
    ipRateStore.set(ip, entry);
    return { allowed: false, retryAfterSec };
  }

  entry.minTimestamps.push(now);
  entry.hrTimestamps.push(now);
  ipRateStore.set(ip, entry);

  // Light cleanup if store grows large
  if (ipRateStore.size > 2000) {
    for (const [key, val] of ipRateStore.entries()) {
      const recent = val.hrTimestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_HR_MS);
      if (recent.length === 0) ipRateStore.delete(key);
    }
  }

  return { allowed: true };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const origin = getHeader(req, 'origin');
  const allowed = isOriginAllowed(origin);

  if (origin && allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    if (origin && !allowed) {
      res.status(403).json({ error: 'Origin không được phép truy cập.' });
      return;
    }
    res.status(204).end();
    return;
  }

  if (origin && !allowed) {
    res.status(403).json({ error: 'Tên miền này không được phép gọi AI proxy.' });
    return;
  }

  const apiKey = getEnv('GEMINI_API_KEY');

  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      sharedAiReady: Boolean(apiKey),
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  if (!apiKey) {
    res.status(503).json({
      error:
        'Backend chưa cấu hình GEMINI_API_KEY. Hãy thêm biến môi trường GEMINI_API_KEY trên Vercel rồi redeploy.',
    });
    return;
  }

  const clientIp = getClientIp(req);
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    if (rate.retryAfterSec) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
    }
    res.status(429).json({
      error:
        'Bạn đang gửi yêu cầu AI quá nhanh. Vui lòng đợi một chút rồi thử lại (hoặc dùng API Key cá nhân trong Cài đặt).',
    });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Payload JSON không hợp lệ.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const requestedModel = typeof body.model === 'string' ? body.model.trim() : DEFAULT_MODEL;
  const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Thiếu nội dung prompt.' });
    return;
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    res.status(400).json({ error: 'Nội dung gửi lên vượt quá giới hạn cho phép.' });
    return;
  }

  const rawTemp = typeof body.temperature === 'number' ? body.temperature : 0.4;
  const temperature = Math.min(1.5, Math.max(0, Number.isFinite(rawTemp) ? rawTemp : 0.4));

  try {
    const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const generationConfig: Record<string, unknown> = {
      responseMimeType: 'application/json',
    };
    if (model === 'gemini-3.5-flash-lite') {
      generationConfig.temperature = temperature;
    }

    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig,
      }),
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      if (upstream.status === 429) {
        res.status(429).json({
          error:
            'Quota AI dùng chung tạm thời đã đầy. Vui lòng thử lại sau ít phút hoặc nhập API Key cá nhân trong Cài đặt.',
        });
        return;
      }
      const safeErr = errText.replaceAll(apiKey, '[REDACTED]').slice(0, 220);
      res.status(upstream.status).json({
        error: `Gemini API lỗi (${upstream.status}): ${safeErr}`,
      });
      return;
    }

    const data = (await upstream.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      res.status(502).json({ error: 'Gemini API không trả về dữ liệu hợp lệ.' });
      return;
    }

    res.status(200).json({ text });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi kết nối tới Gemini API.';
    res.status(502).json({ error: msg.replaceAll(apiKey, '[REDACTED]') });
  }
}
