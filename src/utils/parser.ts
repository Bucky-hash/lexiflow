import { VocabLevel, VocabWord } from '../types';
import { spreadInitialReviewTime } from './srs';

export interface ParsedImportItem {
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  level: VocabLevel;
  exampleEn?: string;
  exampleVi?: string;
  fillBlankSentence?: string;
  fillBlankHint?: string;
  emoji?: string;
}

function normalizePos(raw: string): string {
  const cleaned = raw.replace(/[()]/g, '').trim().toLowerCase();
  if (!cleaned || cleaned === 'null') return '';
  if (cleaned === 'n') return 'noun';
  if (cleaned === 'v') return 'verb';
  if (cleaned === 'adj' || cleaned === 'a') return 'adjective';
  if (cleaned === 'adv') return 'adverb';
  if (cleaned === 'conj') return 'conjunction';
  if (cleaned === 'prep') return 'preposition';
  return cleaned;
}

function normalizeIpa(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.endsWith('/')) {
    return `${trimmed}/`;
  }
  return trimmed;
}

export function parseVocabTxt(content: string): ParsedImportItem[] {
  const cleaned = content.replace(/^\uFEFF/, '');
  const seen = new Set<string>();
  const results: ParsedImportItem[] = [];

  const pushUnique = (item: ParsedImportItem) => {
    const key = `${item.word.toLowerCase()}|${item.pos}|${item.meaning.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  const mochiRegex =
    /\[Cấp độ (\d)\]\s*#\d+\s*\r?\n(?:check\s*\r?\n)?([^\r\n]+)\r?\n([^\r\n]*)\r?\n+\s*\(([^)]*)\)\s*\r?\n+([^\r\n]+)/g;
  let match: RegExpExecArray | null;
  while ((match = mochiRegex.exec(cleaned)) !== null) {
    const level = Math.min(5, Math.max(1, Number(match[1]) || 1)) as VocabLevel;
    const word = match[2].trim();
    const ipa = normalizeIpa(match[3]);
    const pos = normalizePos(match[4]);
    const meaning = match[5].trim().replace(/\s*-\s*$/, '');
    if (word) pushUnique({ word, ipa, pos, meaning, level });
  }

  if (results.length > 0) return results;

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('===') && !l.startsWith('#'));

  let currentLevel: VocabLevel = 1;
  for (const line of lines) {
    if (line.startsWith('Từ vựng') || line.startsWith('•')) continue;

    if (line.includes('|')) {
      const pipeParts = line.split('|').map((p) => p.trim());
      if (pipeParts.length >= 4) {
        const w = pipeParts[0].replace(/^-\s*/, '').trim();
        const ipa = normalizeIpa(pipeParts[1] || '');
        const pos = normalizePos(pipeParts[2] || '');
        const meaning = pipeParts[3] || '';
        const exampleEn = pipeParts[4] || undefined;
        if (w && meaning) {
          let fillBlankSentence: string | undefined;
          if (exampleEn) {
            const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const rx = new RegExp(`\\b${escaped}(?:s|es|ed|ing)?\\b`, 'i');
            if (rx.test(exampleEn)) {
              fillBlankSentence = exampleEn.replace(rx, '___');
            }
          }
          pushUnique({
            word: w,
            ipa,
            pos,
            meaning,
            level: 1,
            exampleEn,
            fillBlankSentence,
          });
          continue;
        }
      }
    }

    const levelHeader = line.match(/cấp độ\s*(\d)/i) || line.match(/^level\s*(\d)/i);
    if (levelHeader) {
      currentLevel = Math.min(5, Math.max(1, Number(levelHeader[1]) || 1)) as VocabLevel;
      continue;
    }

    const tabParts = line.split('\t').map((p) => p.trim());
    if (tabParts.length >= 2 && tabParts[0]) {
      pushUnique({
        word: tabParts[0],
        meaning: tabParts[1] || '',
        ipa: normalizeIpa(tabParts[2] || ''),
        pos: normalizePos(tabParts[3] || ''),
        level: currentLevel,
      });
      continue;
    }

    const sepMatch = line.match(/^([a-zA-Z][a-zA-Z\s'-]*?)\s*(?:[:–—|-])\s*(.+)$/);
    if (sepMatch) {
      pushUnique({
        word: sepMatch[1].trim(),
        meaning: sepMatch[2].trim(),
        ipa: '',
        pos: '',
        level: currentLevel,
      });
      continue;
    }

    if (/^[a-zA-Z][a-zA-Z\s'-]{0,50}$/.test(line)) {
      pushUnique({
        word: line,
        meaning: '',
        ipa: '',
        pos: '',
        level: currentLevel,
      });
    }
  }

  return results;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

export function parseVocabCsv(content: string): ParsedImportItem[] {
  const cleaned = content.replace(/^\uFEFF/, '');
  const rows = parseCsvRows(cleaned);
  if (rows.length === 0) return [];

  const firstRowLower = rows[0].map((c) => c.toLowerCase().trim());
  const hasHeader =
    firstRowLower.includes('word') ||
    firstRowLower.includes('từ vựng') ||
    firstRowLower.includes('meaning');

  const headers = hasHeader ? firstRowLower : ['word', 'meaning', 'level', 'ipa', 'pos'];
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const colIndex = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const wordIdx = colIndex(['word', 'từ vựng', 'vocabulary', 'term']);
  const meaningIdx = colIndex(['meaning', 'nghĩa', 'definition', 'vietnamese']);
  const levelIdx = colIndex(['level', 'cấp độ', 'lv']);
  const ipaIdx = colIndex(['ipa', 'phonetic', 'pronunciation']);
  const posIdx = colIndex(['pos', 'part_of_speech', 'type', 'từ loại']);
  const exEnIdx = colIndex(['exampleen', 'example_en', 'example']);
  const exViIdx = colIndex(['examplevi', 'example_vi']);
  const blankIdx = colIndex(['fillblanksentence', 'fill_blank']);
  const hintIdx = colIndex(['fillblankhint', 'hint']);
  const emojiIdx = colIndex(['emoji']);

  const items: ParsedImportItem[] = [];
  for (const row of dataRows) {
    const word = (wordIdx >= 0 ? row[wordIdx] : row[0])?.trim();
    if (!word) continue;

    const rawLevel = levelIdx >= 0 ? Number(row[levelIdx]) : 1;
    const level = (rawLevel >= 1 && rawLevel <= 5 ? Math.round(rawLevel) : 1) as VocabLevel;

    items.push({
      word,
      meaning: meaningIdx >= 0 ? row[meaningIdx] || '' : '',
      level,
      ipa: ipaIdx >= 0 ? normalizeIpa(row[ipaIdx] || '') : '',
      pos: posIdx >= 0 ? normalizePos(row[posIdx] || '') : '',
      exampleEn: exEnIdx >= 0 ? row[exEnIdx] || undefined : undefined,
      exampleVi: exViIdx >= 0 ? row[exViIdx] || undefined : undefined,
      fillBlankSentence: blankIdx >= 0 ? row[blankIdx] || undefined : undefined,
      fillBlankHint: hintIdx >= 0 ? row[hintIdx] || undefined : undefined,
      emoji: emojiIdx >= 0 ? row[emojiIdx] || undefined : undefined,
    });
  }
  return items;
}

export function buildVocabWordsFromImport(
  items: ParsedImportItem[],
  now = Date.now()
): VocabWord[] {
  const levelCounters: Record<VocabLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  return items.map((item, idx) => {
    const countInLevel = levelCounters[item.level]++;
    return {
      id: `w-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      word: item.word,
      ipa: item.ipa,
      pos: item.pos,
      meaning: item.meaning,
      level: item.level,
      nextReviewAt: spreadInitialReviewTime(item.level, countInLevel, now),
      lastReviewedAt: null,
      correctCount: 0,
      wrongCount: 0,
      status: 'active',
      exampleEn: item.exampleEn,
      exampleVi: item.exampleVi,
      fillBlankSentence: item.fillBlankSentence,
      fillBlankHint: item.fillBlankHint,
      emoji: item.emoji,
      aiEnriched: Boolean(item.exampleEn && item.fillBlankSentence),
      createdAt: now,
    };
  });
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportVocabToCsv(words: VocabWord[]): string {
  const header = [
    'word',
    'ipa',
    'pos',
    'meaning',
    'level',
    'status',
    'exampleEn',
    'exampleVi',
    'fillBlankSentence',
    'fillBlankHint',
    'emoji',
    'correctCount',
    'wrongCount',
  ];

  const lines = [header.join(',')];
  for (const w of words) {
    lines.push(
      [
        w.word,
        w.ipa,
        w.pos,
        w.meaning,
        w.level,
        w.status,
        w.exampleEn,
        w.exampleVi,
        w.fillBlankSentence,
        w.fillBlankHint,
        w.emoji,
        w.correctCount,
        w.wrongCount,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}
