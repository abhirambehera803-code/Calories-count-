import React, { useState } from 'react';
import { Flame, Check } from 'lucide-react';
import { LoggedFood, MacroTargets } from '../types/nutrition';

interface ProgressViewProps {
  activeFriendName: string;
  targets: MacroTargets;
  logsByDate: Record<string, LoggedFood[]>;
  weekDates: { key: string; shortDay: string; dayNum: string }[];
  selectedDateKey: string;
  onUpdateTargets: (targets: MacroTargets) => Promise<void>;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  activeFriendName,
  targets,
  logsByDate,
  weekDates,
  selectedDateKey,
  onUpdateTargets,
}) => {
  const [form, setForm] = useState<MacroTargets>(targets);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const selectedItems = logsByDate[selectedDateKey] || [];
  const todayCals = selectedItems.reduce((acc, x) => acc + x.cal, 0);
  const todayPro = selectedItems.reduce((acc, x) => acc + x.pro, 0);
  const progressPct = Math.min(
    Math.round((todayCals / Math.max(targets.calories, 1)) * 100),
    100
  );

  // Real consecutive logging streak ending at today or yesterday
  const computeRealStreak = () => {
    const todayKey = new Date().toLocaleDateString('en-CA');
    const cursor = new Date(`${todayKey}T12:00:00`);
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const d = new Date(cursor);
      d.setDate(cursor.getDate() - i);
      const k = d.toLocaleDateString('en-CA');
      const dayLog = logsByDate[k];
      if (Array.isArray(dayLog) && dayLog.length > 0) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }
    return streak;
  };

  const streak = computeRealStreak();

  const weekData = weekDates.map((d) => {
    const items = logsByDate[d.key] || [];
    const cals = items.reduce((s, x) => s + x.cal, 0);
    const pro = items.reduce((s, x) => s + x.pro, 0);
    return { ...d, cals, pro };
  });

  const maxWeekCal = Math.max(
    targets.calories,
    ...weekData.map((w) => w.cals),
    100
  );
  const loggedDaysCount = weekData.filter((d) => d.cals > 0).length;
  const avgDailyCal =
    loggedDaysCount > 0
      ? Math.round(
          weekData.reduce((s, d) => s + d.cals, 0) / loggedDaysCount
        )
      : 0;

  async function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateTargets(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Progress Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#dff4b3] border border-[#cde699] rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#2c471b]">
              Daily Goal Progress <span aria-hidden="true">·</span> {activeFriendName}
            </p>
            <div className="flex items-baseline justify-between gap-4 mt-2">
              <h2 className="text-2xl font-bold text-[#14241b] tabular-nums">
                {progressPct}% of {targets.calories.toLocaleString()} kcal
              </h2>
              <span className="text-sm font-semibold text-[#213a12] tabular-nums">
                {todayCals.toLocaleString()} kcal eaten
              </span>
            </div>
          </div>

          <div className="mt-5">
            <div className="w-full h-3 rounded-full bg-white/70 overflow-hidden">
              <div
                className="h-full bg-[#14241b] rounded-full transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-[#2c471b] mt-3">
              {todayCals === 0
                ? 'Log your first meal today to start filling your daily energy target.'
                : `${todayPro.toFixed(1)}g of ${targets.protein}g protein reached on ${selectedDateKey}.`}
            </p>
          </div>
        </div>

        {/* Streak & Weekly Average */}
        <div className="bg-white border border-[#e2ebe3] rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#14241b]">
              Logging Streak
            </span>
            <Flame className="w-5 h-5 text-[#d97724]" />
          </div>
          <div className="my-4">
            <strong className="text-3xl font-bold text-[#14241b] tabular-nums">
              {streak} {streak === 1 ? 'day' : 'days'}
            </strong>
            <p className="text-xs text-[#617168] mt-1">
              Consecutive days with logged meals
            </p>
          </div>
          <div className="pt-3 border-t border-[#e7efe8] flex items-center justify-between text-xs">
            <span className="text-[#617168]">7-day average</span>
            <strong className="text-sm font-semibold text-[#14241b] tabular-nums">
              {avgDailyCal > 0 ? `${avgDailyCal.toLocaleString()} kcal` : 'No logs yet'}
            </strong>
          </div>
        </div>
      </div>

      {/* Weekly Chart + Targets Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#e2ebe3] rounded-2xl p-6">
          <div className="flex items-baseline justify-between mb-6">
            <div>
              <h3 className="text-base font-bold text-[#14241b]">
                Weekly Calorie Trend
              </h3>
              <p className="text-xs text-[#617168] mt-0.5">
                Daily totals compared against your {targets.calories.toLocaleString()} kcal goal
              </p>
            </div>
          </div>

          <div className="relative h-56 flex items-end justify-between gap-2 sm:gap-4 pt-6 pb-2 border-b border-[#e7efe8]">
            {/* Target Line */}
            <div
              className="absolute inset-x-0 border-t border-dashed border-[#18794e]/45 pointer-events-none"
              style={{
                bottom: `${Math.min((targets.calories / maxWeekCal) * 85, 90)}%`,
              }}
            >
              <span className="text-[11px] text-[#18794e] bg-white pr-1.5 -translate-y-1/2 inline-block tabular-nums">
                Goal {targets.calories}
              </span>
            </div>

            {weekData.map((d) => {
              const heightPct =
                d.cals > 0 ? Math.max((d.cals / maxWeekCal) * 85, 6) : 3;
              const isSelected = d.key === selectedDateKey;
              return (
                <div
                  key={d.key}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-2"
                >
                  <span className="text-[11px] font-medium text-[#617168] tabular-nums">
                    {d.cals > 0 ? d.cals : '—'}
                  </span>
                  <div
                    className={`w-full max-w-[38px] rounded-t-lg transition-all duration-300 ${
                      d.cals === 0
                        ? 'bg-[#eef3ee]'
                        : isSelected
                          ? 'bg-[#18794e]'
                          : 'bg-[#9fd5b6]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`${d.shortDay} ${d.dayNum}: ${d.cals} kcal`}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex justify-between gap-2 sm:gap-4 pt-2.5 text-center">
            {weekData.map((d) => (
              <div key={d.key} className="flex-1">
                <span
                  className={`text-xs font-medium block ${
                    d.key === selectedDateKey
                      ? 'text-[#14241b] font-bold'
                      : 'text-[#617168]'
                  }`}
                >
                  {d.shortDay}
                </span>
                <span className="text-[11px] text-[#829087] tabular-nums">
                  {d.dayNum}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Goals Editor */}
        <form
          onSubmit={handleSaveTargets}
          className="lg:col-span-5 bg-white border border-[#e2ebe3] rounded-2xl p-6 space-y-4"
        >
          <div>
            <h3 className="text-base font-bold text-[#14241b]">
              Daily Nutrition Targets
            </h3>
            <p className="text-xs text-[#617168] mt-0.5">
              Adjust calorie and macro targets for {activeFriendName}.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-[#617168] mb-1">
                Calories (kcal)
              </span>
              <input
                type="number"
                min={800}
                max={8000}
                value={form.calories}
                onChange={(e) =>
                  setForm({ ...form, calories: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-[#dce7df] px-3 text-sm tabular-nums focus:outline-none focus:border-[#18794e]"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[#617168] mb-1">
                Protein (g)
              </span>
              <input
                type="number"
                min={20}
                max={500}
                value={form.protein}
                onChange={(e) =>
                  setForm({ ...form, protein: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-[#dce7df] px-3 text-sm tabular-nums focus:outline-none focus:border-[#18794e]"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[#617168] mb-1">
                Carbs (g)
              </span>
              <input
                type="number"
                min={20}
                max={900}
                value={form.carbs}
                onChange={(e) =>
                  setForm({ ...form, carbs: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-[#dce7df] px-3 text-sm tabular-nums focus:outline-none focus:border-[#18794e]"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[#617168] mb-1">
                Fat (g)
              </span>
              <input
                type="number"
                min={15}
                max={350}
                value={form.fat}
                onChange={(e) =>
                  setForm({ ...form, fat: Number(e.target.value) })
                }
                className="w-full min-h-[42px] rounded-xl border border-[#dce7df] px-3 text-sm tabular-nums focus:outline-none focus:border-[#18794e]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-xl bg-[#18794e] text-white text-sm font-semibold hover:bg-[#146541] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {savedNotice ? (
              <>
                <Check className="w-4 h-4" /> Targets Saved
              </>
            ) : saving ? (
              'Saving...'
            ) : (
              'Save Daily Targets'
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
