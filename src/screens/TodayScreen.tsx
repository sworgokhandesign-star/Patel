import React, { useEffect, useState } from 'react';
import {
  Check,
  Droplets,
  Dumbbell,
  Minus,
  Moon,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWellness } from '../context/WellnessContext';
import { ProgressRing } from '../components/ProgressRing';
import { PeriodModal } from '../components/PeriodModal';
import { formatFullDate, formatShortDate, todayKey } from '../lib/dateUtils';
import { MOOD_OPTIONS, PHASE_META, type MoodKey } from '../types';

export const TodayScreen: React.FC = () => {
  const { canEdit } = useAuth();
  const {
    logsByDate,
    goals,
    cycleStats,
    saveDailyLog,
    addPeriod,
    updatePeriod,
    deletePeriod,
  } = useWellness();

  const today = todayKey();
  const log = logsByDate[today];

  const water = log?.waterGlasses ?? 0;
  const sessions = log?.exerciseSessions ?? 0;
  const minutes = log?.exerciseMinutes ?? 0;
  const sleepHours = log?.sleepHours ?? 0;
  const sleepQuality = log?.sleepQuality ?? null;
  const mood = log?.mood ?? null;
  const energy = log?.energy ?? null;

  const [noteDraft, setNoteDraft] = useState(log?.note ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingActive, setEditingActive] = useState(false);

  useEffect(() => {
    setNoteDraft(log?.note ?? '');
  }, [log?.note, today]);

  const phaseMeta = cycleStats.currentPhase ? PHASE_META[cycleStats.currentPhase] : null;

  const handleWater = async (delta: number) => {
    if (!canEdit) return;
    const next = Math.max(0, Math.min(40, water + delta));
    if (next === water) return;
    await saveDailyLog(today, { waterGlasses: next });
  };

  const handleExerciseAdd = async (addMin: number, addSession: number = 0) => {
    if (!canEdit) return;
    const nextMin = Math.max(0, Math.min(600, minutes + addMin));
    const nextSess = Math.max(0, Math.min(20, sessions + addSession));
    await saveDailyLog(today, {
      exerciseMinutes: nextMin,
      exerciseSessions: nextSess > 0 || nextMin === 0 ? nextSess : 1,
    });
  };

  const handleSleepHours = async (delta: number) => {
    if (!canEdit) return;
    const next = Math.max(0, Math.min(24, Number((sleepHours + delta).toFixed(1))));
    if (next === sleepHours) return;
    await saveDailyLog(today, { sleepHours: next });
  };

  const handleMood = async (key: MoodKey) => {
    if (!canEdit) return;
    await saveDailyLog(today, { mood: mood === key ? null : key });
  };

  const handleEnergy = async (val: number) => {
    if (!canEdit) return;
    await saveDailyLog(today, { energy: energy === val ? null : val });
  };

  const handleSleepQuality = async (val: number) => {
    if (!canEdit) return;
    await saveDailyLog(today, { sleepQuality: sleepQuality === val ? null : val });
  };

  const handleSaveNote = async () => {
    if (!canEdit) return;
    await saveDailyLog(today, { note: noteDraft });
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1800);
  };

  const handleEndPeriodToday = async () => {
    if (!canEdit || !cycleStats.activeCycle) return;
    await updatePeriod(cycleStats.activeCycle.id, { endDate: today });
  };

  const waterPct = goals.waterGlassesGoal > 0 ? water / goals.waterGlassesGoal : 0;
  const exercisePct = goals.exerciseMinutesGoal > 0 ? minutes / goals.exerciseMinutesGoal : 0;
  const sleepPct = goals.sleepHoursGoal > 0 ? sleepHours / goals.sleepHoursGoal : 0;

  return (
    <div className="space-y-5 animate-petal-in">
      {/* Header Date */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1 px-1">
        <div>
          <p className="text-xs font-medium text-[#6E5660]">{formatFullDate(today)}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#2C1F24] mt-0.5">
            Today
          </h1>
        </div>
        {!canEdit && (
          <p className="text-xs text-[#6E5660]">View-only mode</p>
        )}
      </div>

      {/* Top Desktop Grid: Cycle Summary + Progress Rings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Cycle Phase Hero Card */}
        <section
          className="petal-card p-6 lg:col-span-7 flex flex-col justify-between gap-5"
          style={
            phaseMeta
              ? { background: `linear-gradient(145deg, #FFFFFF 45%, ${phaseMeta.softBg} 100%)` }
              : undefined
          }
        >
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#6E5660]">
              {phaseMeta
                ? `Cycle Day ${cycleStats.currentCycleDay} · ${
                    cycleStats.activeCycle ? 'Logged period' : 'Estimate'
                  }`
                : 'Cycle tracking'}
            </p>
            <h2
              className="font-display text-3xl font-medium tracking-tight leading-tight"
              style={{ color: phaseMeta ? phaseMeta.color : '#2C1F24' }}
            >
              {phaseMeta ? phaseMeta.label : 'Start your cycle log'}
            </h2>
            <p className="text-sm text-[#6E5660] leading-relaxed max-w-md">
              {phaseMeta
                ? phaseMeta.description
                : 'Add your most recent period start date to see your estimated cycle day, phase, and next predicted period.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6E5660] tabular-nums">
            {cycleStats.nextPeriodStart && (
              <span>
                Next estimated period:{' '}
                <strong className="text-[#2C1F24]">
                  {formatShortDate(cycleStats.nextPeriodStart)}
                </strong>
                {cycleStats.daysUntilNextPeriod !== null &&
                  (cycleStats.daysUntilNextPeriod > 0
                    ? ` (in ${cycleStats.daysUntilNextPeriod} days)`
                    : cycleStats.daysUntilNextPeriod === 0
                      ? ' (today)'
                      : ` (${Math.abs(cycleStats.daysUntilNextPeriod)}d past est.)`)}
              </span>
            )}
            {cycleStats.averageCycleLength > 0 && cycleStats.sortedCycles.length > 0 && (
              <span>
                Est. cycle length: <strong className="text-[#2C1F24]">{cycleStats.averageCycleLength} days</strong>
              </span>
            )}
          </div>

          {canEdit && (
            <div className="flex flex-wrap gap-2.5 pt-1">
              {cycleStats.activeCycle ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleEndPeriodToday()}
                    className="min-h-[48px] px-5 rounded-2xl bg-[#C9456E] text-white text-sm font-semibold hover:bg-[#B53A60] active:scale-[0.98] transition whitespace-nowrap"
                  >
                    End period today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingActive(true);
                      setPeriodModalOpen(true);
                    }}
                    className="min-h-[48px] px-5 rounded-2xl bg-white/90 border border-[#F2DCE3] text-[#2C1F24] text-sm font-medium hover:bg-[#FBEBF0] active:scale-[0.98] transition whitespace-nowrap"
                  >
                    Edit dates
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingActive(false);
                    setPeriodModalOpen(true);
                  }}
                  className="min-h-[48px] px-5 rounded-2xl bg-[#C9456E] text-white text-sm font-semibold hover:bg-[#B53A60] active:scale-[0.98] transition whitespace-nowrap"
                >
                  Log period start
                </button>
              )}
            </div>
          )}

          <p className="text-[11px] text-[#927A84]">
            Estimates only — not for contraception or medical diagnosis.
          </p>
        </section>

        {/* Goal Progress Rings */}
        <section className="petal-card p-6 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[#2C1F24]">Daily goals</h2>
            <span className="text-xs text-[#6E5660] tabular-nums">Today</span>
          </div>
          <div className="grid grid-cols-3 gap-2 py-2">
            <ProgressRing
              size={88}
              strokeWidth={8}
              progress={waterPct}
              color="#3A82B8"
              trackColor="#ECF5FC"
              label="Water"
              sublabel={`${water} / ${goals.waterGlassesGoal} gl`}
            >
              <span className="text-sm font-bold text-[#2C1F24] tabular-nums">
                {Math.min(100, Math.round(waterPct * 100))}%
              </span>
            </ProgressRing>

            <ProgressRing
              size={88}
              strokeWidth={8}
              progress={exercisePct}
              color="#3B876C"
              trackColor="#ECF7F3"
              label="Exercise"
              sublabel={`${minutes} / ${goals.exerciseMinutesGoal}m`}
            >
              <span className="text-sm font-bold text-[#2C1F24] tabular-nums">
                {Math.min(100, Math.round(exercisePct * 100))}%
              </span>
            </ProgressRing>

            <ProgressRing
              size={88}
              strokeWidth={8}
              progress={sleepPct}
              color="#5A62A8"
              trackColor="#EFF0FA"
              label="Sleep"
              sublabel={`${sleepHours} / ${goals.sleepHoursGoal}h`}
            >
              <span className="text-sm font-bold text-[#2C1F24] tabular-nums">
                {Math.min(100, Math.round(sleepPct * 100))}%
              </span>
            </ProgressRing>
          </div>
          <p className="text-xs text-[#927A84] text-center">
            Adjust targets anytime in Settings.
          </p>
        </section>
      </div>

      {/* Quick Logging Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Water Card */}
        <section className="petal-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#ECF5FC] text-[#3A82B8] flex items-center justify-center">
                <Droplets className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#2C1F24]">Water</h3>
                <p className="text-xs text-[#6E5660] tabular-nums">
                  {water} of {goals.waterGlassesGoal} glasses
                </p>
              </div>
            </div>
            <span className="text-2xl font-bold text-[#2C1F24] tabular-nums">{water}</span>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleWater(-1)}
                disabled={water === 0}
                aria-label="Remove one glass of water"
                className="min-w-[48px] min-h-[48px] rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-[#2C1F24] flex items-center justify-center hover:bg-[#FBEBF0] active:scale-[0.96] disabled:opacity-40 transition"
              >
                <Minus className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => void handleWater(1)}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#3A82B8] text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-[#3171A1] active:scale-[0.98] transition"
              >
                <Plus className="w-4 h-4" />
                <span>Add glass</span>
              </button>
            </div>
          )}
        </section>

        {/* Exercise Card */}
        <section className="petal-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#ECF7F3] text-[#3B876C] flex items-center justify-center">
                <Dumbbell className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#2C1F24]">Exercise</h3>
                <p className="text-xs text-[#6E5660] tabular-nums">
                  {sessions} session{sessions === 1 ? '' : 's'} · {minutes} min
                </p>
              </div>
            </div>
            <span className="text-2xl font-bold text-[#2C1F24] tabular-nums">{minutes}m</span>
          </div>

          {canEdit && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#6E5660]">
                <span>Sessions</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void saveDailyLog(today, { exerciseSessions: Math.max(0, sessions - 1) })
                    }
                    disabled={sessions === 0}
                    aria-label="Decrease exercise sessions"
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-[#FDF6F7] border border-[#F2DCE3] flex items-center justify-center disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-5 text-center font-semibold text-[#2C1F24] tabular-nums">
                    {sessions}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void saveDailyLog(today, { exerciseSessions: Math.min(20, sessions + 1) })
                    }
                    aria-label="Increase exercise sessions"
                    className="min-w-[36px] min-h-[36px] rounded-xl bg-[#FDF6F7] border border-[#F2DCE3] flex items-center justify-center"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[10, 15, 30].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => void handleExerciseAdd(m, sessions === 0 ? 1 : 0)}
                    className="min-h-[44px] rounded-xl bg-[#ECF7F3] text-[#2B6852] text-xs font-semibold tabular-nums hover:bg-[#DCF0E8] active:scale-[0.96] transition"
                  >
                    +{m}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleExerciseAdd(-10, 0)}
                  disabled={minutes === 0}
                  className="min-h-[44px] rounded-xl bg-[#FDF6F7] border border-[#F2DCE3] text-[#6E5660] text-xs font-semibold tabular-nums disabled:opacity-40"
                >
                  -10m
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Sleep Card */}
        <section className="petal-card p-5 flex flex-col justify-between gap-4 md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#EFF0FA] text-[#5A62A8] flex items-center justify-center">
                <Moon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#2C1F24]">Sleep</h3>
                <p className="text-xs text-[#6E5660] tabular-nums">
                  Goal: {goals.sleepHoursGoal}h
                  {sleepQuality ? ` · Quality ${sleepQuality}/5` : ''}
                </p>
              </div>
            </div>
            <span className="text-2xl font-bold text-[#2C1F24] tabular-nums">{sleepHours}h</span>
          </div>

          {canEdit && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSleepHours(-0.5)}
                  disabled={sleepHours === 0}
                  aria-label="Subtract half hour of sleep"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#FDF6F7] border border-[#F2DCE3] flex items-center justify-center disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex-1 text-center text-xs font-medium text-[#6E5660] tabular-nums">
                  Tap +/- 0.5 hr
                </div>
                <button
                  type="button"
                  onClick={() => void handleSleepHours(0.5)}
                  aria-label="Add half hour of sleep"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#EFF0FA] text-[#5A62A8] flex items-center justify-center hover:bg-[#E2E4F5]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-[#6E5660]">Quality (1–5)</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleSleepQuality(q)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold tabular-nums transition ${
                        sleepQuality === q
                          ? 'bg-[#5A62A8] text-white shadow-sm'
                          : 'bg-[#FDF6F7] text-[#6E5660] hover:bg-[#EFF0FA]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Mood, Energy & Optional Note */}
      <section className="petal-card p-6 space-y-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#2C1F24]">Mood &amp; energy</h2>
          <span className="text-xs text-[#6E5660]">
            {mood ? MOOD_OPTIONS.find((m) => m.key === mood)?.label : 'Tap to log'}
            {energy ? ` · Energy ${energy}/5` : ''}
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {MOOD_OPTIONS.map((opt) => {
            const active = mood === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={!canEdit}
                onClick={() => void handleMood(opt.key)}
                className={`min-h-[68px] rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-[0.96] disabled:cursor-default ${
                  active
                    ? 'ring-2 ring-[#C9456E] bg-[#FBEBF0]'
                    : 'bg-[#FDF6F7] hover:bg-[#FBEBF0]/60'
                }`}
              >
                <span className="text-2xl leading-none" role="img" aria-label={opt.label}>
                  {opt.emoji}
                </span>
                <span className="text-[11px] font-medium text-[#2C1F24]">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-[#6E5660]">Energy level (1–5)</span>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((lvl) => (
              <button
                key={lvl}
                type="button"
                disabled={!canEdit}
                onClick={() => void handleEnergy(lvl)}
                className={`min-h-[44px] rounded-2xl text-sm font-semibold tabular-nums transition active:scale-[0.96] disabled:cursor-default ${
                  energy === lvl
                    ? 'bg-[#C9456E] text-white shadow-sm'
                    : 'bg-[#FDF6F7] text-[#6E5660] hover:bg-[#FBEBF0]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="daily-note" className="text-xs font-medium text-[#6E5660]">
              Optional note <span className="text-[#927A84]">(stays private, never sent to AI)</span>
            </label>
            {noteSaved && (
              <span className="text-xs text-[#3B876C] font-medium flex items-center gap-1">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Saved
              </span>
            )}
          </div>
          {canEdit ? (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                id="daily-note"
                rows={2}
                maxLength={500}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="How does today feel?"
                className="flex-1 p-3.5 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] placeholder:text-[#927A84] resize-none focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
              />
              <button
                type="button"
                onClick={() => void handleSaveNote()}
                className="min-h-[48px] px-5 rounded-2xl bg-[#FBEBF0] text-[#C9456E] text-sm font-semibold hover:bg-[#F7DCE4] active:scale-[0.98] transition shrink-0 self-end sm:self-stretch"
              >
                Save note
              </button>
            </div>
          ) : (
            <p className="text-sm text-[#2C1F24] bg-[#FDF6F7] rounded-2xl p-3.5 min-h-[48px]">
              {log?.note ? log.note : <span className="text-[#927A84]">No note logged today.</span>}
            </p>
          )}
        </div>
      </section>

      <PeriodModal
        open={periodModalOpen}
        entry={editingActive ? cycleStats.activeCycle : null}
        defaultStartDate={today}
        onClose={() => setPeriodModalOpen(false)}
        onSave={async (startDate, endDate, note) => {
          if (editingActive && cycleStats.activeCycle) {
            await updatePeriod(cycleStats.activeCycle.id, { startDate, endDate, note });
          } else {
            await addPeriod(startDate, endDate, note);
          }
        }}
        onDelete={
          editingActive && cycleStats.activeCycle
            ? async () => {
                if (cycleStats.activeCycle) {
                  await deletePeriod(cycleStats.activeCycle.id);
                }
              }
            : undefined
        }
      />
    </div>
  );
};
