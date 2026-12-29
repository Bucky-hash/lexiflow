import React, { useMemo } from 'react';
import { getTodayKey } from '../utils/srs';

interface ActivityHeatmapProps {
  dailyHistory: Record<string, number>;
}

export const ActivityHeatmap: React.FC<ActivityHeatmapProps> = ({ dailyHistory }) => {
  const weeks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalWeeks = 16;
    const endDayOfWeek = today.getDay();
    const totalDays = (totalWeeks - 1) * 7 + endDayOfWeek + 1;

    const startDate = new Date(today);
    startDate.setDate(today.getDate() - (totalDays - 1));

    const cols: { dateKey: string; count: number; label: string }[][] = [];
    let currentCol: { dateKey: string; count: number; label: string }[] = [];

    for (let i = 0; i < totalDays; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const key = getTodayKey(d);
      const count = dailyHistory[key] || 0;
      const label = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}: ${count} lượt ôn`;

      currentCol.push({ dateKey: key, count, label });
      if (currentCol.length === 7) {
        cols.push(currentCol);
        currentCol = [];
      }
    }
    if (currentCol.length > 0) cols.push(currentCol);
    return cols;
  }, [dailyHistory]);

  const getCellClass = (count: number) => {
    if (count === 0) return 'bg-slate-100 dark:bg-slate-800/80';
    if (count < 20) return 'bg-[#D7FFB8] dark:bg-[#2a5c05]';
    if (count < 50) return 'bg-[#89E219] dark:bg-[#46A302]';
    if (count < 100) return 'bg-[#58CC02] dark:bg-[#58CC02]';
    return 'bg-[#46A302] dark:bg-[#89E219]';
  };

  const activeDays = Object.values(dailyHistory).filter((v) => v > 0).length;

  return (
    <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            Biểu đồ nhiệt hoạt động
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            16 tuần gần nhất • {activeDays} ngày có ôn tập
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Ít</span>
          <span className="h-3 w-3 rounded-[3px] bg-slate-100 dark:bg-slate-800/80" />
          <span className="h-3 w-3 rounded-[3px] bg-[#D7FFB8] dark:bg-[#2a5c05]" />
          <span className="h-3 w-3 rounded-[3px] bg-[#89E219] dark:bg-[#46A302]" />
          <span className="h-3 w-3 rounded-[3px] bg-[#58CC02]" />
          <span className="h-3 w-3 rounded-[3px] bg-[#46A302] dark:bg-[#89E219]" />
          <span>Nhiều</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1.5">
              {week.map((day) => (
                <div
                  key={day.dateKey}
                  title={day.label}
                  className={`h-3.5 w-3.5 rounded-[3px] transition-transform hover:scale-125 ${getCellClass(day.count)}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
