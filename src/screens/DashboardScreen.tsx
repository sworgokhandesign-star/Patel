import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWellness } from '../context/WellnessContext';
import { ProgressRing } from '../components/ProgressRing';
import { getDayPhaseInfo } from '../lib/cycleEngine';
import { addDays, formatShortDate, parseDateKey, todayKey } from '../lib/dateUtils';
import { MOOD_OPTIONS, PHASE_META, type CyclePhase } from '../types';

type RangeKey = 'week' | 'month';
type MetricKey = 'water' | 'exercise' | 'sleep';

export const DashboardScreen: React.FC = () => {
  const { canEdit } = useAuth();
  const {
    cycles,
    logsByDate,
    goals,
    insight,
    cycleStats,
    streaks,
    isAnalyzing,
    analysisError,
    runAiAnalysis,
  } = useWellness();

  const [range, setRange] = useState<RangeKey>('week');
  const [metric, setMetric] = useState<MetricKey>('water');

  const today = todayKey();
  const todayLog = logsByDate[today];
  const phaseMeta = cycleStats.currentPhase ? PHASE_META[cycleStats.currentPhase] : null;

  const chartData = useMemo(() => {
    const daysCount = range === 'week' ? 7 : 30;
    const rows = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const key = addDays(today, -i);
      const log = logsByDate[key];
      const dt = parseDateKey(key);
      rows.push({
        dateKey: key,
        label:
          range === 'week'
            ? dt.toLocaleDateString('en-US', { weekday: 'short' })
            : String(dt.getDate()),
        fullLabel: formatShortDate(key),
        water: log?.waterGlasses ?? 0,
        exercise: log?.exerciseMinutes ?? 0,
        sleep: log?.sleepHours ?? 0,
      });
    }
    return rows;
  }, [range, today, logsByDate]);

  const metricConfig: Record<MetricKey, { label: string; color: string; unit: string; goal: number }> = {
    water: { label: 'Water', color: '#3A82B8', unit: 'glasses', goal: goals.waterGlassesGoal },
    exercise: { label: 'Exercise', color: '#3B876C', unit: 'min', goal: goals.exerciseMinutesGoal },
    sleep: { label: 'Sleep', color: '#5A62A8', unit: 'hrs', goal: goals.sleepHoursGoal },
  };

  // Mood patterns grouped by cycle phase
  const moodByPhase = useMemo(() => {
    const phases: CyclePhase[] = ['menstrual', 'follicular', 'ovulation', 'luteal'];
    return phases.map((phase) => {
      const counts: Record<string, number> = {};
      let total = 0;
      for (const log of Object.values(logsByDate)) {
        if (!log.mood) continue;
        const info = getDayPhaseInfo(
          log.date,
          cycles,
          cycleStats.averageCycleLength,
          cycleStats.averagePeriodLength
        );
        if (info.phase === phase) {
          counts[log.mood] = (counts[log.mood] || 0) + 1;
          total++;
        }
      }
      const topMoods = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([key, count]) => ({
          meta: MOOD_OPTIONS.find((m) => m.key === key)!,
          count,
          pct: total > 0 ? Math.round((count / total) * 100) : 0,
        }))
        .filter((x) => Boolean(x.meta));
      return { phase, total, topMoods };
    });
  }, [logsByDate, cycles, cycleStats.averageCycleLength, cycleStats.averagePeriodLength]);

  const activeMetric = metricConfig[metric];
  const waterPct = goals.waterGlassesGoal > 0 ? (todayLog?.waterGlasses ?? 0) / goals.waterGlassesGoal : 0;
  const exercisePct =
    goals.exerciseMinutesGoal > 0 ? (todayLog?.exerciseMinutes ?? 0) / goals.exerciseMinutesGoal : 0;
  const sleepPct = goals.sleepHoursGoal > 0 ? (todayLog?.sleepHours ?? 0) / goals.sleepHoursGoal : 0;

  return (
    <div className="space-y-5 animate-petal-in">
      <div className="px-1">
        <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#2C1F24]">
          Dashboard
        </h1>
        <p className="text-xs text-[#6E5660] mt-0.5">
          Your rhythm, goals, and patterns
        </p>
      </div>

      {/* Row 1: Phase + Progress Rings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="petal-card p-6 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#6E5660]">
              {phaseMeta
                ? `Cycle Day ${cycleStats.currentCycleDay} · ${
                    cycleStats.activeCycle ? 'Logged' : 'Estimated'
                  }`
                : 'Cycle overview'}
            </p>
            <h2
              className="font-display text-2xl font-medium"
              style={{ color: phaseMeta ? phaseMeta.color : '#2C1F24' }}
            >
              {phaseMeta ? phaseMeta.label : 'Add a period to begin'}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm tabular-nums pt-2 border-t border-[#F2DCE3]">
            <div>
              <p className="text-xs text-[#6E5660]">Next period (est.)</p>
              <p className="font-semibold text-[#2C1F24] mt-0.5">
                {cycleStats.nextPeriodStart ? formatShortDate(cycleStats.nextPeriodStart) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6E5660]">Ovulation (est.)</p>
              <p className="font-semibold text-[#2C1F24] mt-0.5">
                {cycleStats.ovulationDate ? formatShortDate(cycleStats.ovulationDate) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6E5660]">Avg. cycle</p>
              <p className="font-semibold text-[#2C1F24] mt-0.5">
                {cycleStats.averageCycleLength} days
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6E5660]">Avg. period</p>
              <p className="font-semibold text-[#2C1F24] mt-0.5">
                {cycleStats.averagePeriodLength} days
              </p>
            </div>
          </div>
        </section>

        <section className="petal-card p-6 lg:col-span-7 flex flex-col justify-between gap-4">
          <h2 className="text-base font-semibold text-[#2C1F24]">Today&apos;s goal progress</h2>
          <div className="grid grid-cols-3 gap-3 py-1">
            <ProgressRing
              size={84}
              progress={waterPct}
              color="#3A82B8"
              trackColor="#ECF5FC"
              label="Water"
              sublabel={`${todayLog?.waterGlasses ?? 0} / ${goals.waterGlassesGoal} gl`}
            >
              <span className="text-sm font-bold text-[#2C1F24] tabular-nums">
                {Math.min(100, Math.round(waterPct * 100))}%
              </span>
            </ProgressRing>
            <ProgressRing
              size={84}
              progress={exercisePct}
              color="#3B876C"
              trackColor="#ECF7F3"
              label="Exercise"
              sublabel={`${todayLog?.exerciseMinutes ?? 0} / ${goals.exerciseMinutesGoal}m`}
            >
              <span className="text-sm font-bold text-[#2C1F24] tabular-nums">
                {Math.min(100, Math.round(exercisePct * 100))}%
              </span>
            </ProgressRing>
            <ProgressRing
              size={84}
              progress={sleepPct}
              color="#5A62A8"
              trackColor="#EFF0FA"
              label="Sleep"
              sublabel={`${todayLog?.sleepHours ?? 0} / ${goals.sleepHoursGoal}h`}
            >
              <span className="text-sm font-bold text-[#2C1F24] tabular-nums">
                {Math.min(100, Math.round(sleepPct * 100))}%
              </span>
            </ProgressRing>
          </div>

          {/* Streaks strip */}
          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[#F2DCE3] text-center">
            {[
              { label: 'Check-ins', val: streaks.loggingStreak, color: '#C9456E' },
              { label: 'Water', val: streaks.waterStreak, color: '#3A82B8' },
              { label: 'Exercise', val: streaks.exerciseStreak, color: '#3B876C' },
              { label: 'Sleep', val: streaks.sleepStreak, color: '#5A62A8' },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-xl font-bold tabular-nums" style={{ color: s.color }}>
                  {s.val}d
                </p>
                <p className="text-[11px] text-[#6E5660]">{s.label} streak</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: Weekly / Monthly Chart */}
      <section className="petal-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#2C1F24]">
              {activeMetric.label} trend
            </h2>
            <p className="text-xs text-[#6E5660] tabular-nums">
              Daily goal: {activeMetric.goal} {activeMetric.unit}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#FDF6F7] rounded-xl">
              {(['water', 'exercise', 'sleep'] as MetricKey[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMetric(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                    metric === m
                      ? 'bg-white text-[#2C1F24] shadow-sm'
                      : 'text-[#6E5660] hover:text-[#2C1F24]'
                  }`}
                >
                  {metricConfig[m].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#FDF6F7] rounded-xl">
              {(['week', 'month'] as RangeKey[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                    range === r
                      ? 'bg-white text-[#2C1F24] shadow-sm'
                      : 'text-[#6E5660] hover:text-[#2C1F24]'
                  }`}
                >
                  {r === 'week' ? 'Weekly' : 'Monthly'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="w-full h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F2DCE3" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#6E5660', fontSize: 11 }}
                interval={range === 'month' ? 4 : 0}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#927A84', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: '#FDF6F7' }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #F2DCE3',
                  borderRadius: '14px',
                  fontSize: '12px',
                  color: '#2C1F24',
                }}
                labelFormatter={(_label, payload) => {
                  const first = payload && payload[0];
                  return first?.payload?.fullLabel ?? '';
                }}
                formatter={(value: unknown) => [
                  `${value} ${activeMetric.unit}`,
                  activeMetric.label,
                ]}
              />
              <Bar
                dataKey={metric}
                fill={activeMetric.color}
                radius={[8, 8, 4, 4]}
                maxBarSize={range === 'week' ? 36 : 14}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Row 3: Mood by Phase + AI Personalization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Mood patterns by phase */}
        <section className="petal-card p-6 lg:col-span-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#2C1F24]">Mood patterns by phase</h2>
            <p className="text-xs text-[#6E5660]">Grouped using your recorded and estimated phases</p>
          </div>
          <div className="space-y-4">
            {moodByPhase.map(({ phase, total, topMoods }) => {
              const meta = PHASE_META[phase];
              return (
                <div key={phase} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold" style={{ color: meta.color }}>
                      {meta.shortLabel}
                    </span>
                    <span className="text-[#927A84] tabular-nums">
                      {total} mood log{total === 1 ? '' : 's'}
                    </span>
                  </div>
                  {topMoods.length === 0 ? (
                    <p className="text-xs text-[#927A84]">No moods logged in this phase yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {topMoods.map(({ meta: m, count, pct }) => (
                        <div key={m.key} className="flex items-center gap-2.5">
                          <span className="text-xs w-24 shrink-0 text-[#2C1F24]">
                            {m.emoji} {m.label}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-[#FDF6F7] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%`, backgroundColor: meta.color }}
                            />
                          </div>
                          <span className="text-[11px] text-[#6E5660] tabular-nums w-8 text-right">
                            {count}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* AI Personalization Card */}
        <section className="petal-card p-6 lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#2C1F24]">Personal pattern notes</h2>
                <p className="text-xs text-[#6E5660]">
                  {insight?.source === 'ai'
                    ? 'AI-refined estimate from anonymized logs'
                    : 'Average-cycle estimate (28-day default)'}
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void runAiAnalysis()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#FBEBF0] text-[#C9456E] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#F7DCE4] active:scale-[0.97] disabled:opacity-60 transition shrink-0 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                  <span>{isAnalyzing ? 'Analyzing...' : 'Refresh'}</span>
                </button>
              )}
            </div>

            {analysisError && (
              <p className="text-xs text-[#A5314E] leading-relaxed" role="alert">
                {analysisError}
              </p>
            )}

            <p className="text-sm text-[#2C1F24] leading-relaxed">
              {insight
                ? insight.summary
                : 'Log at least two periods and a few daily check-ins, then tap Refresh to refine your estimated cycle length and summarize your personal patterns. No names, emails, or free-text notes are ever sent to the AI.'}
            </p>

            {insight && insight.patterns.length > 0 && (
              <ul className="space-y-1.5 text-sm text-[#6E5660] list-disc list-inside leading-relaxed">
                {insight.patterns.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-3 border-t border-[#F2DCE3] space-y-1">
            <p className="text-[11px] text-[#6E5660] leading-relaxed">
              {insight?.confidenceNote ??
                'Predictions use your average cycle length (default 28 days) with ovulation about 14 days before the next period. Estimates only — not for contraception or medical diagnosis.'}
            </p>
            <p className="text-[11px] text-[#927A84]">
              Privacy: only anonymized cycle numbers and phase aggregates are analyzed.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
