import { addDays, diffDays, todayKey } from './dateUtils';
import type { CycleEntry, CycleInsight, CyclePhase, DailyGoals, DailyLog } from '../types';

export interface CycleStats {
  sortedCycles: CycleEntry[];
  averageCycleLength: number;
  averagePeriodLength: number;
  completedCycleLengths: number[];
  latestCycle: CycleEntry | null;
  activeCycle: CycleEntry | null; // Period currently ongoing (no endDate and started recently)
  nextPeriodStart: string | null;
  ovulationDate: string | null;
  daysUntilNextPeriod: number | null;
  currentCycleDay: number | null;
  currentPhase: CyclePhase | null;
  usingAiRefinement: boolean;
}

export interface DayPhaseInfo {
  phase: CyclePhase | null;
  cycleDay: number | null;
  isLoggedPeriod: boolean;
  isPredictedPeriod: boolean;
  isOvulationDay: boolean;
}

export function sortCyclesDesc(cycles: CycleEntry[]): CycleEntry[] {
  return [...cycles].sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export function sortCyclesAsc(cycles: CycleEntry[]): CycleEntry[] {
  return [...cycles].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function computeCycleStats(
  cycles: CycleEntry[],
  insight: CycleInsight | null,
  referenceDate: string = todayKey()
): CycleStats {
  const asc = sortCyclesAsc(cycles);
  const desc = [...asc].reverse();

  const completedLengths: number[] = [];
  for (let i = 1; i < asc.length; i++) {
    const gap = diffDays(asc[i - 1].startDate, asc[i].startDate);
    if (gap >= 15 && gap <= 65) {
      completedLengths.push(gap);
    }
  }

  const periodLengths: number[] = [];
  for (const c of asc) {
    if (c.endDate) {
      const len = diffDays(c.startDate, c.endDate) + 1;
      if (len >= 1 && len <= 14) {
        periodLengths.push(len);
      }
    }
  }

  const baselineCycleLength =
    completedLengths.length > 0
      ? Math.max(
          21,
          Math.min(
            45,
            Math.round(completedLengths.reduce((sum, n) => sum + n, 0) / completedLengths.length)
          )
        )
      : 28;

  const baselinePeriodLength =
    periodLengths.length > 0
      ? Math.max(
          2,
          Math.min(
            10,
            Math.round(periodLengths.reduce((sum, n) => sum + n, 0) / periodLengths.length)
          )
        )
      : 5;

  const useAi =
    Boolean(insight) &&
    insight?.source === 'ai' &&
    insight.dataCycleCount === cycles.length &&
    insight.predictedCycleLength >= 21 &&
    insight.predictedCycleLength <= 45;

  const averageCycleLength = useAi ? insight!.predictedCycleLength : baselineCycleLength;
  const averagePeriodLength = useAi ? insight!.predictedPeriodLength : baselinePeriodLength;

  const latestCycle = desc.find((c) => c.startDate <= referenceDate) ?? desc[0] ?? null;

  const activeCycle =
    desc.find((c) => {
      if (c.endDate) return false;
      const daysSinceStart = diffDays(c.startDate, referenceDate);
      return daysSinceStart >= 0 && daysSinceStart <= 12;
    }) ?? null;

  if (!latestCycle) {
    return {
      sortedCycles: desc,
      averageCycleLength,
      averagePeriodLength,
      completedCycleLengths: completedLengths,
      latestCycle: null,
      activeCycle: null,
      nextPeriodStart: null,
      ovulationDate: null,
      daysUntilNextPeriod: null,
      currentCycleDay: null,
      currentPhase: null,
      usingAiRefinement: useAi,
    };
  }

  let nextPeriodStart = addDays(latestCycle.startDate, averageCycleLength);
  // If latest logged cycle is far in the past, project forward by whole cycles
  while (diffDays(referenceDate, nextPeriodStart) < -7) {
    nextPeriodStart = addDays(nextPeriodStart, averageCycleLength);
  }
  const ovulationDate = addDays(nextPeriodStart, -14);
  const daysUntilNextPeriod = diffDays(referenceDate, nextPeriodStart);

  const dayInfo = getDayPhaseInfo(referenceDate, asc, averageCycleLength, averagePeriodLength);

  return {
    sortedCycles: desc,
    averageCycleLength,
    averagePeriodLength,
    completedCycleLengths: completedLengths,
    latestCycle,
    activeCycle,
    nextPeriodStart,
    ovulationDate,
    daysUntilNextPeriod,
    currentCycleDay: dayInfo.cycleDay,
    currentPhase: dayInfo.phase,
    usingAiRefinement: useAi,
  };
}

export function getDayPhaseInfo(
  dateKey: string,
  cycles: CycleEntry[],
  cycleLength: number,
  periodLength: number
): DayPhaseInfo {
  const asc = sortCyclesAsc(cycles);
  if (asc.length === 0) {
    return {
      phase: null,
      cycleDay: null,
      isLoggedPeriod: false,
      isPredictedPeriod: false,
      isOvulationDay: false,
    };
  }

  // Check if date falls inside any recorded period
  for (const c of asc) {
    const endKey = c.endDate ?? addDays(c.startDate, periodLength - 1);
    const fromStart = diffDays(c.startDate, dateKey);
    const toEnd = diffDays(dateKey, endKey);
    if (fromStart >= 0 && toEnd >= 0 && (c.endDate || fromStart < periodLength)) {
      return {
        phase: 'menstrual',
        cycleDay: fromStart + 1,
        isLoggedPeriod: true,
        isPredictedPeriod: false,
        isOvulationDay: false,
      };
    }
  }

  // Find most recent cycle start on or before dateKey
  let anchor: CycleEntry | null = null;
  for (const c of asc) {
    if (c.startDate <= dateKey) anchor = c;
    else break;
  }

  if (!anchor) {
    // Before first recorded cycle: project backwards modestly only if within 1 cycle
    const first = asc[0];
    const daysBefore = diffDays(dateKey, first.startDate);
    if (daysBefore > 0 && daysBefore <= cycleLength) {
      const virtualDay = cycleLength - daysBefore + 1;
      const ovDay = Math.max(periodLength + 2, cycleLength - 14);
      let phase: CyclePhase = 'follicular';
      if (virtualDay <= periodLength) phase = 'menstrual';
      else if (virtualDay >= ovDay - 1 && virtualDay <= ovDay + 1) phase = 'ovulation';
      else if (virtualDay > ovDay + 1) phase = 'luteal';
      return {
        phase,
        cycleDay: virtualDay,
        isLoggedPeriod: false,
        isPredictedPeriod: false,
        isOvulationDay: virtualDay === ovDay,
      };
    }
    return {
      phase: null,
      cycleDay: null,
      isLoggedPeriod: false,
      isPredictedPeriod: false,
      isOvulationDay: false,
    };
  }

  // Find next recorded cycle start after anchor (if any) to know exact cycle length
  const anchorIdx = asc.findIndex((c) => c.id === anchor!.id);
  const nextRecorded = anchorIdx >= 0 && anchorIdx < asc.length - 1 ? asc[anchorIdx + 1] : null;
  const effectiveLen =
    nextRecorded && diffDays(anchor.startDate, nextRecorded.startDate) >= 15 && diffDays(anchor.startDate, nextRecorded.startDate) <= 65
      ? diffDays(anchor.startDate, nextRecorded.startDate)
      : cycleLength;

  const rawDay = diffDays(anchor.startDate, dateKey);
  const cycleDay = (rawDay % effectiveLen) + 1;
  const isFutureProjectedCycle = !nextRecorded && rawDay >= effectiveLen;
  const ovDay = Math.max(periodLength + 2, effectiveLen - 14);

  let phase: CyclePhase = 'follicular';
  if (cycleDay <= periodLength) phase = 'menstrual';
  else if (cycleDay >= ovDay - 1 && cycleDay <= ovDay + 1) phase = 'ovulation';
  else if (cycleDay > ovDay + 1) phase = 'luteal';

  return {
    phase,
    cycleDay,
    isLoggedPeriod: false,
    isPredictedPeriod: isFutureProjectedCycle && cycleDay <= periodLength,
    isOvulationDay: cycleDay === ovDay,
  };
}

export interface StreaksSummary {
  loggingStreak: number;
  waterStreak: number;
  exerciseStreak: number;
  sleepStreak: number;
}

export function computeStreaks(
  logsByDate: Record<string, DailyLog>,
  goals: DailyGoals | Omit<DailyGoals, 'ownerUid'>,
  referenceDate: string = todayKey()
): StreaksSummary {
  const countStreak = (predicate: (log: DailyLog | undefined) => boolean): number => {
    let streak = 0;
    let cursor = referenceDate;
    // Allow today to be unlogged yet if yesterday was logged
    if (!predicate(logsByDate[cursor])) {
      cursor = addDays(cursor, -1);
    }
    for (let i = 0; i < 365; i++) {
      if (predicate(logsByDate[cursor])) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  };

  return {
    loggingStreak: countStreak(
      (l) =>
        Boolean(l) &&
        (Boolean(l!.mood) ||
          l!.waterGlasses > 0 ||
          l!.exerciseMinutes > 0 ||
          l!.sleepHours > 0 ||
          Boolean(l!.energy))
    ),
    waterStreak: countStreak((l) => Boolean(l) && l!.waterGlasses >= goals.waterGlassesGoal),
    exerciseStreak: countStreak(
      (l) => Boolean(l) && l!.exerciseMinutes >= goals.exerciseMinutesGoal
    ),
    sleepStreak: countStreak((l) => Boolean(l) && l!.sleepHours >= goals.sleepHoursGoal),
  };
}

export function buildBaselineInsight(
  cycles: CycleEntry[],
  logsCount: number,
  ownerUid: string,
  referenceDate: string = todayKey()
): Omit<CycleInsight, 'updatedAt'> {
  const stats = computeCycleStats(cycles, null, referenceDate);
  const nextStart = stats.nextPeriodStart ?? addDays(referenceDate, 28);
  const ovDate = stats.ovulationDate ?? addDays(nextStart, -14);

  const cycleCount = cycles.length;
  const hasMultiple = stats.completedCycleLengths.length >= 1;

  const summary =
    cycleCount === 0
      ? 'Log your first period start date to unlock cycle day tracking, phase estimates, and upcoming predictions.'
      : hasMultiple
        ? `Based on your average cycle length of ${stats.averageCycleLength} days, your next period is estimated to begin around ${nextStart}, with estimated ovulation around ${ovDate}.`
        : `With one cycle logged so far, estimates use a standard ${stats.averageCycleLength}-day cycle (ovulation about 14 days before the next period).`;

  const patterns: string[] = [];
  if (stats.completedCycleLengths.length >= 2) {
    const min = Math.min(...stats.completedCycleLengths);
    const max = Math.max(...stats.completedCycleLengths);
    patterns.push(`Recent recorded cycle lengths ranged between ${min} and ${max} days.`);
  }
  if (cycleCount > 0) {
    patterns.push(`Typical recorded period duration is around ${stats.averagePeriodLength} days.`);
  }
  if (logsCount > 0) {
    patterns.push(`You have logged ${logsCount} day${logsCount === 1 ? '' : 's'} of wellness check-ins.`);
  }

  return {
    ownerUid,
    source: 'baseline',
    predictedCycleLength: stats.averageCycleLength,
    predictedPeriodLength: stats.averagePeriodLength,
    predictedNextPeriodStart: nextStart,
    predictedOvulationDate: ovDate,
    summary,
    patterns,
    confidenceNote:
      'Calculated from your average cycle length (28-day default). Estimates only — not for contraception or medical diagnosis.',
    dataCycleCount: cycleCount,
    dataLogCount: logsCount,
  };
}
