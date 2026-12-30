import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildBaselineInsight,
  computeCycleStats,
  computeStreaks,
  getDayPhaseInfo,
  sortCyclesAsc,
  type CycleStats,
  type StreaksSummary,
} from '../lib/cycleEngine';
import { addDays, diffDays, isValidDateKey, todayKey } from '../lib/dateUtils';
import {
  DEFAULT_GOALS,
  type CycleEntry,
  type CycleInsight,
  type DailyGoals,
  type DailyLog,
  type MoodKey,
} from '../types';

export interface DailyLogPatch {
  mood?: MoodKey | null;
  energy?: number | null;
  note?: string | null;
  waterGlasses?: number;
  exerciseSessions?: number;
  exerciseMinutes?: number;
  sleepHours?: number;
  sleepQuality?: number | null;
}

interface WellnessContextValue {
  dataReady: boolean;
  dataError: string | null;
  cycles: CycleEntry[];
  logsByDate: Record<string, DailyLog>;
  goals: DailyGoals | Omit<DailyGoals, 'ownerUid'>;
  insight: CycleInsight | null;
  cycleStats: CycleStats;
  streaks: StreaksSummary;
  isAnalyzing: boolean;
  analysisError: string | null;
  getTodayLog: (dateKey?: string) => DailyLog | null;
  saveDailyLog: (dateKey: string, patch: DailyLogPatch) => Promise<void>;
  addPeriod: (startDate: string, endDate?: string | null, note?: string | null) => Promise<void>;
  updatePeriod: (
    cycleId: string,
    patch: { startDate?: string; endDate?: string | null; note?: string | null }
  ) => Promise<void>;
  deletePeriod: (cycleId: string) => Promise<void>;
  saveGoals: (water: number, exerciseMinutes: number, sleepHours: number) => Promise<void>;
  runAiAnalysis: () => Promise<void>;
  exportAllDataJson: () => string;
  deleteAllData: () => Promise<void>;
  clearErrors: () => void;
}

const WellnessContext = createContext<WellnessContextValue | null>(null);

function sanitizeInt(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, Math.round(v)));
}

function sanitizeFloat(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, Number(v.toFixed(1))));
}

export const WellnessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady, accessReady, role, canEdit } = useAuth();
  const isAllowed = role === 'owner' || role === 'viewer';
  const uid = user?.uid ?? '';

  const [cycles, setCycles] = useState<CycleEntry[]>([]);
  const [logsByDate, setLogsByDate] = useState<Record<string, DailyLog>>({});
  const [goalsDoc, setGoalsDoc] = useState<DailyGoals | null>(null);
  const [insight, setInsight] = useState<CycleInsight | null>(null);
  const [cyclesLoaded, setCyclesLoaded] = useState(false);
  const [logsLoaded, setLogsLoaded] = useState(false);
  const [goalsLoaded, setGoalsLoaded] = useState(false);
  const [insightLoaded, setInsightLoaded] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !accessReady || !isAllowed || !uid) {
      setCycles([]);
      setLogsByDate({});
      setGoalsDoc(null);
      setInsight(null);
      setCyclesLoaded(false);
      setLogsLoaded(false);
      setGoalsLoaded(false);
      setInsightLoaded(false);
      return;
    }

    const cyclesQuery = query(
      collection(db, 'cycles'),
      where('startDate', '>=', '1900-01-01'),
      orderBy('startDate', 'desc'),
      limit(120)
    );
    const unsubCycles = onSnapshot(
      cyclesQuery,
      (snap) => {
        const items: CycleEntry[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CycleEntry, 'id'>),
        }));
        setCycles(items);
        setCyclesLoaded(true);
      },
      (error) => {
        setDataError('Could not load cycle records.');
        handleFirestoreError(error, OperationType.LIST, 'cycles');
      }
    );

    const logsQuery = query(
      collection(db, 'dailyLogs'),
      where('date', '>=', '1900-01-01'),
      orderBy('date', 'desc'),
      limit(400)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const map: Record<string, DailyLog> = {};
        for (const d of snap.docs) {
          map[d.id] = d.data() as DailyLog;
        }
        setLogsByDate(map);
        setLogsLoaded(true);
      },
      (error) => {
        setDataError('Could not load daily logs.');
        handleFirestoreError(error, OperationType.LIST, 'dailyLogs');
      }
    );

    const unsubGoals = onSnapshot(
      doc(db, 'goals', 'daily'),
      (snap) => {
        setGoalsDoc(snap.exists() ? (snap.data() as DailyGoals) : null);
        setGoalsLoaded(true);
      },
      (error) => {
        setDataError('Could not load daily goals.');
        handleFirestoreError(error, OperationType.GET, 'goals/daily');
      }
    );

    const unsubInsight = onSnapshot(
      doc(db, 'insights', 'latest'),
      (snap) => {
        setInsight(snap.exists() ? (snap.data() as CycleInsight) : null);
        setInsightLoaded(true);
      },
      (error) => {
        setDataError('Could not load cycle insights.');
        handleFirestoreError(error, OperationType.GET, 'insights/latest');
      }
    );

    return () => {
      unsubCycles();
      unsubLogs();
      unsubGoals();
      unsubInsight();
    };
  }, [authReady, accessReady, isAllowed, uid]);

  const dataReady = cyclesLoaded && logsLoaded && goalsLoaded && insightLoaded;
  const goals = goalsDoc ?? DEFAULT_GOALS;
  const today = todayKey();

  const cycleStats = useMemo(() => computeCycleStats(cycles, insight, today), [cycles, insight, today]);
  const streaks = useMemo(() => computeStreaks(logsByDate, goals, today), [logsByDate, goals, today]);

  const getTodayLog = useCallback(
    (dateKey: string = todayKey()) => logsByDate[dateKey] ?? null,
    [logsByDate]
  );

  const saveDailyLog = useCallback(
    async (dateKey: string, patch: DailyLogPatch) => {
      if (!canEdit || !uid) return;
      if (!isValidDateKey(dateKey)) {
        throw new Error('Invalid date format.');
      }

      const existing = logsByDate[dateKey];
      const path = `dailyLogs/${dateKey}`;

      const cleanPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (patch.mood !== undefined) {
        cleanPatch.mood = patch.mood ?? null;
      }
      if (patch.energy !== undefined) {
        cleanPatch.energy = patch.energy === null ? null : sanitizeInt(patch.energy, 1, 5);
      }
      if (patch.note !== undefined) {
        const trimmed = (patch.note ?? '').trim().slice(0, 500);
        cleanPatch.note = trimmed.length > 0 ? trimmed : null;
      }
      if (patch.waterGlasses !== undefined) {
        cleanPatch.waterGlasses = sanitizeInt(patch.waterGlasses, 0, 40);
      }
      if (patch.exerciseSessions !== undefined) {
        cleanPatch.exerciseSessions = sanitizeInt(patch.exerciseSessions, 0, 20);
      }
      if (patch.exerciseMinutes !== undefined) {
        cleanPatch.exerciseMinutes = sanitizeInt(patch.exerciseMinutes, 0, 600);
      }
      if (patch.sleepHours !== undefined) {
        cleanPatch.sleepHours = sanitizeFloat(patch.sleepHours, 0, 24);
      }
      if (patch.sleepQuality !== undefined) {
        cleanPatch.sleepQuality =
          patch.sleepQuality === null ? null : sanitizeInt(patch.sleepQuality, 1, 5);
      }

      try {
        if (!existing) {
          await setDoc(doc(db, 'dailyLogs', dateKey), {
            ownerUid: uid,
            date: dateKey,
            mood: (cleanPatch.mood as MoodKey | null | undefined) ?? null,
            energy: (cleanPatch.energy as number | null | undefined) ?? null,
            note: (cleanPatch.note as string | null | undefined) ?? null,
            waterGlasses: (cleanPatch.waterGlasses as number | undefined) ?? 0,
            exerciseSessions: (cleanPatch.exerciseSessions as number | undefined) ?? 0,
            exerciseMinutes: (cleanPatch.exerciseMinutes as number | undefined) ?? 0,
            sleepHours: (cleanPatch.sleepHours as number | undefined) ?? 0,
            sleepQuality: (cleanPatch.sleepQuality as number | null | undefined) ?? null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'dailyLogs', dateKey), cleanPatch);
        }
      } catch (error) {
        handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [canEdit, uid, logsByDate]
  );

  const addPeriod = useCallback(
    async (startDate: string, endDate?: string | null, note?: string | null) => {
      if (!canEdit || !uid) return;
      if (!isValidDateKey(startDate)) {
        throw new Error('Please choose a valid start date.');
      }
      if (endDate && !isValidDateKey(endDate)) {
        throw new Error('Please choose a valid end date.');
      }
      if (endDate && endDate < startDate) {
        throw new Error('End date must be on or after the start date.');
      }

      const id = `cyc_${startDate.replace(/-/g, '')}_${Math.random().toString(36).slice(2, 6)}`;
      const trimmedNote = (note ?? '').trim().slice(0, 300);
      try {
        await setDoc(doc(db, 'cycles', id), {
          ownerUid: uid,
          startDate,
          endDate: endDate || null,
          note: trimmedNote || null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `cycles/${id}`);
      }
    },
    [canEdit, uid]
  );

  const updatePeriod = useCallback(
    async (
      cycleId: string,
      patch: { startDate?: string; endDate?: string | null; note?: string | null }
    ) => {
      if (!canEdit || !uid) return;
      const current = cycles.find((c) => c.id === cycleId);
      if (!current) return;

      const nextStart = patch.startDate ?? current.startDate;
      const nextEnd = patch.endDate === undefined ? (current.endDate ?? null) : patch.endDate;
      if (!isValidDateKey(nextStart)) throw new Error('Invalid start date.');
      if (nextEnd && !isValidDateKey(nextEnd)) throw new Error('Invalid end date.');
      if (nextEnd && nextEnd < nextStart) {
        throw new Error('End date must be on or after the start date.');
      }

      const updates: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.startDate !== undefined) updates.startDate = patch.startDate;
      if (patch.endDate !== undefined) updates.endDate = patch.endDate || null;
      if (patch.note !== undefined) {
        const trimmed = (patch.note ?? '').trim().slice(0, 300);
        updates.note = trimmed || null;
      }

      try {
        await updateDoc(doc(db, 'cycles', cycleId), updates);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `cycles/${cycleId}`);
      }
    },
    [canEdit, uid, cycles]
  );

  const deletePeriod = useCallback(
    async (cycleId: string) => {
      if (!canEdit || !uid) return;
      try {
        await deleteDoc(doc(db, 'cycles', cycleId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `cycles/${cycleId}`);
      }
    },
    [canEdit, uid]
  );

  const saveGoals = useCallback(
    async (water: number, exerciseMinutes: number, sleepHours: number) => {
      if (!canEdit || !uid) return;
      const waterGlassesGoal = sanitizeInt(water, 1, 30);
      const exerciseMinutesGoal = sanitizeInt(exerciseMinutes, 5, 300);
      const sleepHoursGoal = sanitizeFloat(sleepHours, 3, 14);
      try {
        if (!goalsDoc) {
          await setDoc(doc(db, 'goals', 'daily'), {
            ownerUid: uid,
            waterGlassesGoal,
            exerciseMinutesGoal,
            sleepHoursGoal,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'goals', 'daily'), {
            waterGlassesGoal,
            exerciseMinutesGoal,
            sleepHoursGoal,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          goalsDoc ? OperationType.UPDATE : OperationType.CREATE,
          'goals/daily'
        );
      }
    },
    [canEdit, uid, goalsDoc]
  );

  const saveInsightDoc = useCallback(
    async (payload: Omit<CycleInsight, 'updatedAt'>) => {
      if (!canEdit || !uid) return;
      try {
        if (!insight) {
          await setDoc(doc(db, 'insights', 'latest'), {
            ...payload,
            ownerUid: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'insights', 'latest'), {
            source: payload.source,
            predictedCycleLength: payload.predictedCycleLength,
            predictedPeriodLength: payload.predictedPeriodLength,
            predictedNextPeriodStart: payload.predictedNextPeriodStart,
            predictedOvulationDate: payload.predictedOvulationDate,
            summary: payload.summary,
            patterns: payload.patterns,
            confidenceNote: payload.confidenceNote,
            dataCycleCount: payload.dataCycleCount,
            dataLogCount: payload.dataLogCount,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          insight ? OperationType.UPDATE : OperationType.CREATE,
          'insights/latest'
        );
      }
    },
    [canEdit, uid, insight]
  );

  const runAiAnalysis = useCallback(async () => {
    if (!canEdit || !uid || !user) return;
    setIsAnalyzing(true);
    setAnalysisError(null);

    const logList = Object.values(logsByDate);
    const baseline = buildBaselineInsight(cycles, logList.length, uid, todayKey());

    // With very little data, use clean average-cycle math immediately (no wasted call)
    if (cycles.length < 2 && logList.length < 5) {
      try {
        await saveInsightDoc(baseline);
      } finally {
        setIsAnalyzing(false);
      }
      return;
    }

    try {
      const idToken = await user.getIdToken();
      const asc = sortCyclesAsc(cycles);
      const anonymizedCycles: Array<{ lengthDays: number; periodDays: number | null }> = [];
      for (let i = 1; i < asc.length; i++) {
        const len = diffDays(asc[i - 1].startDate, asc[i].startDate);
        if (len >= 15 && len <= 90) {
          const prev = asc[i - 1];
          const pDays = prev.endDate ? diffDays(prev.startDate, prev.endDate) + 1 : null;
          anonymizedCycles.push({
            lengthDays: len,
            periodDays: pDays && pDays >= 1 && pDays <= 14 ? pDays : null,
          });
        }
      }

      // Strictly anonymized logs: NO dates, NO notes, NO names, NO emails
      const anonymizedLogs = logList.slice(0, 120).map((l) => {
        const phaseInfo = getDayPhaseInfo(
          l.date,
          cycles,
          baseline.predictedCycleLength,
          baseline.predictedPeriodLength
        );
        return {
          phase: phaseInfo.phase ?? 'follicular',
          mood: l.mood ?? null,
          energy: l.energy ?? null,
          waterGlasses: l.waterGlasses,
          exerciseMinutes: l.exerciseMinutes,
          sleepHours: l.sleepHours,
          sleepQuality: l.sleepQuality ?? null,
        };
      });

      const response = await fetch('/api/insights/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          cycles: anonymizedCycles,
          logs: anonymizedLogs,
          baselineCycleLength: baseline.predictedCycleLength,
          baselinePeriodLength: baseline.predictedPeriodLength,
          lastPeriodStart: cycleStats.latestCycle?.startDate ?? null,
          currentPhase: cycleStats.currentPhase ?? 'follicular',
        }),
      });

      if (!response.ok) {
        const errJson = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || 'Analysis unavailable');
      }

      const data = (await response.json()) as {
        predictedCycleLength: number;
        predictedPeriodLength: number;
        summary: string;
        patterns: string[];
        confidenceNote: string;
      };

      const refinedLen = sanitizeInt(data.predictedCycleLength, 21, 45);
      const refinedPeriodLen = sanitizeInt(data.predictedPeriodLength, 2, 10);
      const latestStart = cycleStats.latestCycle?.startDate;
      let nextPeriod = latestStart
        ? addDays(latestStart, refinedLen)
        : baseline.predictedNextPeriodStart;
      while (latestStart && diffDays(todayKey(), nextPeriod) < -7) {
        nextPeriod = addDays(nextPeriod, refinedLen);
      }
      const nextOv = addDays(nextPeriod, -14);

      await saveInsightDoc({
        ownerUid: uid,
        source: 'ai',
        predictedCycleLength: refinedLen,
        predictedPeriodLength: refinedPeriodLen,
        predictedNextPeriodStart: nextPeriod,
        predictedOvulationDate: nextOv,
        summary: data.summary.slice(0, 950),
        patterns: Array.isArray(data.patterns) ? data.patterns.slice(0, 6) : [],
        confidenceNote: data.confidenceNote.slice(0, 290),
        dataCycleCount: cycles.length,
        dataLogCount: logList.length,
      });
    } catch (error) {
      // Gracefully fall back to baseline average-cycle calculation
      setAnalysisError(
        error instanceof Error
          ? `${error.message} Using your average cycle estimate instead.`
          : 'AI analysis unavailable right now. Using your average cycle estimate instead.'
      );
      await saveInsightDoc(baseline);
    } finally {
      setIsAnalyzing(false);
    }
  }, [canEdit, uid, user, logsByDate, cycles, cycleStats, saveInsightDoc]);

  const exportAllDataJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Petal',
      goals: {
        waterGlassesGoal: goals.waterGlassesGoal,
        exerciseMinutesGoal: goals.exerciseMinutesGoal,
        sleepHoursGoal: goals.sleepHoursGoal,
      },
      cycles: cycles.map((c) => ({
        id: c.id,
        startDate: c.startDate,
        endDate: c.endDate ?? null,
        note: c.note ?? null,
      })),
      dailyLogs: Object.values(logsByDate)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((l) => ({
          date: l.date,
          mood: l.mood ?? null,
          energy: l.energy ?? null,
          note: l.note ?? null,
          waterGlasses: l.waterGlasses,
          exerciseSessions: l.exerciseSessions,
          exerciseMinutes: l.exerciseMinutes,
          sleepHours: l.sleepHours,
          sleepQuality: l.sleepQuality ?? null,
        })),
      insight: insight
        ? {
            source: insight.source,
            predictedCycleLength: insight.predictedCycleLength,
            predictedPeriodLength: insight.predictedPeriodLength,
            predictedNextPeriodStart: insight.predictedNextPeriodStart,
            predictedOvulationDate: insight.predictedOvulationDate,
            summary: insight.summary,
            patterns: insight.patterns,
            confidenceNote: insight.confidenceNote,
          }
        : null,
    };
    return JSON.stringify(payload, null, 2);
  }, [goals, cycles, logsByDate, insight]);

  const deleteAllData = useCallback(async () => {
    if (!canEdit || !uid) return;
    try {
      const cycleSnap = await getDocs(
        query(collection(db, 'cycles'), where('startDate', '>=', '1900-01-01'), limit(400))
      );
      const logSnap = await getDocs(
        query(collection(db, 'dailyLogs'), where('date', '>=', '1900-01-01'), limit(400))
      );
      const refs = [
        ...cycleSnap.docs.map((d) => d.ref),
        ...logSnap.docs.map((d) => d.ref),
        doc(db, 'goals', 'daily'),
        doc(db, 'insights', 'latest'),
      ];
      // Delete in chunks of 400 (Firestore batch limit is 500)
      for (let i = 0; i < refs.length; i += 400) {
        const batch = writeBatch(db);
        for (const r of refs.slice(i, i + 400)) {
          batch.delete(r);
        }
        await batch.commit();
      }
      setAnalysisError(null);
      setDataError(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'all-wellness-data');
    }
  }, [canEdit, uid]);

  const clearErrors = useCallback(() => {
    setDataError(null);
    setAnalysisError(null);
  }, []);

  return (
    <WellnessContext.Provider
      value={{
        dataReady,
        dataError,
        cycles,
        logsByDate,
        goals,
        insight,
        cycleStats,
        streaks,
        isAnalyzing,
        analysisError,
        getTodayLog,
        saveDailyLog,
        addPeriod,
        updatePeriod,
        deletePeriod,
        saveGoals,
        runAiAnalysis,
        exportAllDataJson,
        deleteAllData,
        clearErrors,
      }}
    >
      {children}
    </WellnessContext.Provider>
  );
};

export function useWellness(): WellnessContextValue {
  const ctx = useContext(WellnessContext);
  if (!ctx) {
    throw new Error('useWellness must be used inside WellnessProvider');
  }
  return ctx;
}
