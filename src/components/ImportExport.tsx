import React, { useRef, useState } from 'react';
import {
  Upload,
  Download,
  Sparkles,
  FileText,
  Loader2,
  CheckCircle2,
  Undo2,
  History,
} from 'lucide-react';
import { ImportBatchRecord, VocabWord } from '../types';
import {
  buildVocabWordsFromImport,
  exportVocabToCsv,
  ParsedImportItem,
  parseVocabCsv,
  parseVocabTxt,
} from '../utils/parser';

interface ImportExportProps {
  words: VocabWord[];
  hasApiKey: boolean;
  enrichingProgress: { done: number; total: number } | null;
  importHistory: ImportBatchRecord[];
  onImportWords: (newWords: VocabWord[], autoEnrich: boolean, fileName: string) => Promise<void>;
  onUndoImportBatch: (batchId: string) => Promise<void>;
}

export const ImportExport: React.FC<ImportExportProps> = ({
  words,
  hasApiKey,
  enrichingProgress,
  importHistory,
  onImportWords,
  onUndoImportBatch,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ParsedImportItem[]>([]);
  const [fileName, setFileName] = useState('');
  const [autoEnrich, setAutoEnrich] = useState(true);
  const [startAtLevel1, setStartAtLevel1] = useState(true);
  const [importing, setImporting] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage('');
    setErrorMsg('');
    setFileName(file.name);
    const content = await file.text();
    const isTxt =
      file.name.toLowerCase().endsWith('.txt') ||
      content.includes('[Cấp độ ') ||
      !content.includes(',');
    const parsed = isTxt ? parseVocabTxt(content) : parseVocabCsv(content);
    setPreview(parsed);
    if (parsed.length === 0) {
      setErrorMsg(
        'Không đọc được từ vựng nào từ file này. Hãy dùng file .txt (mỗi dòng 1 từ, dạng "từ - nghĩa", hoặc định dạng [Cấp độ X]) hay file .csv có cột word.'
      );
    }
  };

  const handleConfirmImport = async () => {
    if (preview.length === 0) return;
    setImporting(true);
    setMessage('');
    try {
      const normalized = startAtLevel1
        ? preview.map((item) => ({ ...item, level: 1 as const }))
        : preview;
      const built = buildVocabWordsFromImport(normalized);
      const currentName = fileName || 'file-import';
      await onImportWords(built, autoEnrich && hasApiKey, currentName);
      setMessage(
        `Đã nhập thành công ${built.length} từ từ "${currentName}"${startAtLevel1 ? ' (bắt đầu ở Cấp 1)' : ''}.`
      );
      setPreview([]);
      setFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setImporting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportVocabToCsv(words);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexiflow-vocab-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadBuiltInTxt = async () => {
    setMessage('');
    setErrorMsg('');
    const res = await fetch('/data/my-vocab.txt');
    if (!res.ok) return;
    const text = await res.text();
    const parsed = parseVocabTxt(text);
    setFileName('my-vocab.txt (Bộ từ đã học đính kèm)');
    setPreview(parsed);
    setAutoEnrich(false);
    setStartAtLevel1(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="rounded-2xl bg-[#58CC02]/15 p-2.5 text-[#46A302] dark:text-[#78e024]">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Import từ vựng (CSV / TXT)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hỗ trợ CSV (chỉ cần cột word) hoặc file TXT (mỗi dòng 1 từ / từ - nghĩa / phân cấp độ)
              </p>
            </div>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition hover:border-[#58CC02] hover:bg-[#58CC02]/5 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-[#58CC02]"
          >
            <Upload className="h-7 w-7 text-[#58CC02]" />
            <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              {fileName || 'Nhấn để chọn file .csv hoặc .txt'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Từ mới nhập vào mặc định bắt đầu ở Cấp 1 rồi lên dần Cấp 5 theo SRS
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/plain,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {errorMsg && (
            <div className="mt-3 rounded-2xl bg-[#FF4B4B]/10 px-3.5 py-2.5 text-xs font-bold text-[#EA2B2B] dark:text-[#ff6b6b]">
              {errorMsg}
            </div>
          )}

          <div className="mt-3 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={startAtLevel1}
                onChange={(e) => setStartAtLevel1(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#58CC02]"
              />
              <span>Đặt tất cả từ mới vào Cấp 1 (học từ đầu theo Spaced Repetition)</span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={autoEnrich && hasApiKey}
                  disabled={!hasApiKey}
                  onChange={(e) => setAutoEnrich(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#58CC02]"
                />
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-[#1CB0F6]" />
                  Tự gọi Gemini AI sinh IPA, ví dụ & bài tập
                </span>
              </label>
              {!hasApiKey && (
                <span className="text-[11px] font-bold text-[#FF9600]">
                  Chưa có Gemini API Key
                </span>
              )}
            </div>
          </div>

          {preview.length > 0 && (
            <div className="mt-4 rounded-2xl border-2 border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  Tìm thấy {preview.length} từ hợp lệ
                </span>
                <button
                  type="button"
                  disabled={importing || Boolean(enrichingProgress)}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-4 py-2 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0 disabled:opacity-50"
                >
                  {importing || enrichingProgress ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {enrichingProgress
                        ? `Đang sinh AI (${enrichingProgress.done}/${enrichingProgress.total})`
                        : 'Đang nhập...'}
                    </>
                  ) : (
                    'Xác nhận Import'
                  )}
                </button>
              </div>

              <div className="mt-3 max-h-40 overflow-y-auto text-xs">
                {preview.slice(0, 8).map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between border-b border-slate-200/70 py-1.5 last:border-0 dark:border-slate-700"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {item.word}
                      </span>{' '}
                      <span className="text-slate-500">{item.meaning || '(AI sẽ bổ sung)'}</span>
                    </div>
                    <span className="rounded-lg bg-[#58CC02]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#46A302] dark:text-[#78e024]">
                      Cấp {startAtLevel1 ? 1 : item.level}
                    </span>
                  </div>
                ))}
                {preview.length > 8 && (
                  <div className="pt-1.5 text-center text-[11px] text-slate-400">
                    ...và {preview.length - 8} từ khác
                  </div>
                )}
              </div>
            </div>
          )}

          {message && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#58CC02]/15 px-3.5 py-2.5 text-xs font-bold text-[#46A302] dark:text-[#89e219]">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {message}
              </span>
              {importHistory[0] && (
                <button
                  type="button"
                  disabled={undoingId === importHistory[0].id}
                  onClick={async () => {
                    const latest = importHistory[0];
                    if (
                      !confirm(
                        `Thu hồi và xóa ${latest.count} từ vừa nhập từ "${latest.fileName}"?`
                      )
                    ) {
                      return;
                    }
                    setUndoingId(latest.id);
                    try {
                      await onUndoImportBatch(latest.id);
                      setMessage('');
                    } finally {
                      setUndoingId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border-b-2 border-[#EA2B2B] bg-[#FF4B4B] px-3 py-1 text-[11px] font-extrabold text-white uppercase hover:brightness-105 disabled:opacity-50"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Thu hồi ngay
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="rounded-2xl bg-[#1CB0F6]/15 p-2.5 text-[#1899D6] dark:text-[#58ccff]">
                <Download className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Xuất & Sao lưu dữ liệu
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Xuất toàn bộ {words.length} từ ra file CSV tương thích Excel
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={words.length === 0}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 py-3 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0 disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Xuất toàn bộ sổ tay ra CSV ({words.length} từ)
            </button>
          </div>

          <div className="rounded-2xl border-2 border-slate-200/80 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              <FileText className="h-4 w-4 text-[#58CC02]" />
              File từ vựng TXT đã đính kèm sẵn
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Bộ 1.859 từ (1.851 từ sau khi khử trùng lặp) đã được nạp sẵn khi khởi chạy lần đầu.
              Bạn có thể xem trước để nạp lại hoặc tải file gốc bất cứ lúc nào.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLoadBuiltInTxt}
                className="rounded-xl border-2 border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Nạp lại từ my-vocab.txt
              </button>
              <a
                href="/data/my-vocab.txt"
                download="my-vocab.txt"
                className="rounded-xl border-2 border-[#1CB0F6]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#1899D6] hover:bg-[#1CB0F6]/10 dark:bg-slate-900 dark:text-[#58ccff]"
              >
                Tải file my-vocab.txt
              </a>
            </div>
          </div>
        </div>
      </div>

      {importHistory.length > 0 && (
        <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-[#1CB0F6]" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Lịch sử Import gần đây (có thể thu hồi)
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {importHistory.map((batch) => (
              <div
                key={batch.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
              >
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {batch.fileName}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {batch.count} từ • {new Date(batch.importedAt).toLocaleString('vi-VN')}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={undoingId === batch.id}
                  onClick={async () => {
                    if (
                      !confirm(
                        `Thu hồi và xóa toàn bộ ${batch.count} từ đã nhập từ "${batch.fileName}"?`
                      )
                    ) {
                      return;
                    }
                    setUndoingId(batch.id);
                    try {
                      await onUndoImportBatch(batch.id);
                    } finally {
                      setUndoingId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-2xl border-b-4 border-[#EA2B2B] bg-[#FF4B4B] px-3.5 py-2 text-xs font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0 disabled:opacity-50"
                >
                  {undoingId === batch.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Undo2 className="h-3.5 w-3.5" />
                  )}
                  Thu hồi
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
