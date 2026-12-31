import React, { useState } from 'react';
import {
  KeyRound,
  Volume2,
  Sun,
  Moon,
  Monitor,
  Cloud,
  LogIn,
  LogOut,
  RefreshCw,
  Check,
  Target,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppSettings, ThemeMode, VoiceAccent, VstepBandTarget } from '../types';
import { speakText } from '../utils/speech';
import { isSharedAiEnabled } from '../services/gemini';

interface SettingsViewProps {
  settings: AppSettings;
  user: User | null;
  cloudReady: boolean;
  syncing: boolean;
  onSaveSettings: (next: AppSettings) => void;
  onLoginGoogle: () => Promise<void>;
  onLogout: () => Promise<void>;
  onSyncNow: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  user,
  cloudReady,
  syncing,
  onSaveSettings,
  onLoginGoogle,
  onLogout,
  onSyncNow,
}) => {
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(localSettings);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const updateField = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    const next = { ...localSettings, [key]: value };
    setLocalSettings(next);
    if (
      key === 'theme' ||
      key === 'voiceAccent' ||
      key === 'sessionSize' ||
      key === 'vstepTargetBand' ||
      key === 'dailyGoalWords'
    ) {
      onSaveSettings(next);
    }
  };

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-2xl space-y-5">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <Target className="h-5 w-5 text-amber-500" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Mục tiêu & Lộ trình thi VSTEP
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Đếm ngược ngày thi, mục tiêu band và KPI từ vựng mỗi ngày
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">
              Mục tiêu chứng chỉ
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['B1', 'B2', 'C1'] as VstepBandTarget[]).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => updateField('vstepTargetBand', b)}
                  className={`rounded-xl border-2 py-2 text-xs font-extrabold transition ${
                    localSettings.vstepTargetBand === b
                      ? 'border-[#58CC02] bg-[#58CC02]/15 text-[#46A302] dark:text-[#89e219]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">
              Ngày dự kiến thi
            </label>
            <input
              type="date"
              value={localSettings.examDate || ''}
              onChange={(e) => updateField('examDate', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">
              KPI từ vựng / ngày
            </label>
            <select
              value={localSettings.dailyGoalWords || 50}
              onChange={(e) => updateField('dailyGoalWords', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value={30}>30 lượt / ngày (Nhẹ nhàng)</option>
              <option value={50}>50 lượt / ngày (Tiêu chuẩn)</option>
              <option value={100}>100 lượt / ngày (Tăng tốc)</option>
              <option value={150}>150 lượt / ngày (Cấp tốc)</option>
              <option value={200}>200 lượt / ngày (Nước rút)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-indigo-500" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Gemini AI (Dùng chung & Cá nhân)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isSharedAiEnabled()
                  ? 'Hệ thống đã tích hợp AI dùng chung qua backend — bạn có thể dùng ngay không cần nhập key'
                  : 'Lưu cục bộ trên trình duyệt của bạn, chỉ gửi trực tiếp tới Google Gemini API'}
              </p>
            </div>
          </div>
          {isSharedAiEnabled() && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                localSettings.geminiApiKey.trim()
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {localSettings.geminiApiKey.trim() ? 'Đang ưu tiên Key cá nhân' : 'Đang dùng AI chung'}
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              API Key cá nhân (tùy chọn — để trống để dùng AI chung của hệ thống)
            </label>
            <input
              type="password"
              value={localSettings.geminiApiKey}
              onChange={(e) => updateField('geminiApiKey', e.target.value)}
              placeholder="Để trống để dùng AI chung, hoặc nhập AIzaSy... riêng của bạn"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Model Gemini
            </label>
            <select
              value={localSettings.geminiModel}
              onChange={(e) => updateField('geminiModel', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite (Mặc định — Nhanh, tối ưu quota)</option>
              <option value="gemini-3.5-flash">Gemini 3.5 Flash (Sâu sắc, chấm bài & hội thoại mượt)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <Volume2 className="h-5 w-5 text-sky-500" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Phát âm & Giao diện
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tùy chỉnh giọng đọc US/UK, số từ mỗi phiên và Dark Mode
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">
              Số từ mỗi phiên học mặc định
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[50, 100, 200].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateField('sessionSize', n)}
                  className={`rounded-2xl border-2 border-b-4 py-2 text-xs font-extrabold transition active:translate-y-[2px] active:border-b-2 ${
                    localSettings.sessionSize === n
                      ? 'border-[#58CC02] bg-[#58CC02]/15 text-[#46A302] dark:text-[#89e219]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {n} từ
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">
              Giọng đọc tiếng Anh
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['en-US', 'en-GB'] as VoiceAccent[]).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => updateField('voiceAccent', acc)}
                  className={`rounded-2xl border-2 border-b-4 px-3 py-2 text-xs font-extrabold transition active:translate-y-[2px] active:border-b-2 ${
                    localSettings.voiceAccent === acc
                      ? 'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:text-[#66d1ff]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {acc === 'en-US' ? 'Anh - Mỹ (US)' : 'Anh - Anh (UK)'}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => speakText('Pronunciation practice', localSettings.voiceAccent, 1.0)}
                className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                Nghe thử 1.0x
              </button>
              <button
                type="button"
                onClick={() => speakText('Pronunciation practice', localSettings.voiceAccent, 0.65)}
                className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                Nghe thử 0.65x
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-400">
              Chế độ hiển thị
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'Sáng', icon: Sun },
                  { id: 'dark', label: 'Tối', icon: Moon },
                  { id: 'system', label: 'Hệ thống', icon: Monitor },
                ] as { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[]
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateField('theme', id)}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 border-b-4 py-2.5 text-xs font-extrabold transition active:translate-y-[2px] active:border-b-2 ${
                    localSettings.theme === id
                      ? 'border-[#1CB0F6] bg-[#1CB0F6]/15 text-[#1899D6] dark:text-[#66d1ff]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-emerald-500" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Đồng bộ đám mây (Firebase Auth & Firestore)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Đồng bộ tự động giữa điện thoại và máy tính
              </p>
            </div>
          </div>
          {cloudReady && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Đã cấu hình
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {cloudReady && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
              {user ? (
                <>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {user.displayName || user.email}
                    </div>
                    <div className="text-[11px] text-slate-500">{user.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={onSyncNow}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      Đồng bộ ngay
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Đăng xuất
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Đăng nhập Google để bật tự động đồng bộ Firestore.
                  </div>
                  <button
                    type="button"
                    onClick={onLoginGoogle}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Đăng nhập Google
                  </button>
                </>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Firebase Config JSON (tùy chọn nếu không dùng biến môi trường .env)
            </label>
            <textarea
              rows={4}
              value={localSettings.firebaseConfigJson}
              onChange={(e) => updateField('firebaseConfigJson', e.target.value)}
              placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3">
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#46A302] dark:text-[#89e219]">
            <Check className="h-4 w-4" />
            Đã lưu cài đặt
          </span>
        )}
        <button
          type="submit"
          className="rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-6 py-2.5 text-sm font-extrabold text-white uppercase transition hover:brightness-105 active:translate-y-[2px] active:border-b-0"
        >
          Lưu cấu hình
        </button>
      </div>
    </form>
  );
};
