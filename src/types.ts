export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export type MoodKey =
  | 'calm'
  | 'happy'
  | 'energized'
  | 'tender'
  | 'tired'
  | 'low'
  | 'irritable'
  | 'anxious';

export type AppTab = 'today' | 'calendar' | 'dashboard' | 'settings';

export type UserRole = 'owner' | 'viewer' | 'unauthorized' | 'setup_needed';

export interface AccessConfig {
  ownerEmail: string;
  viewerEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CycleEntry {
  id: string;
  ownerUid: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD
  note?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD (also doc ID)
  ownerUid: string;
  mood?: MoodKey | null;
  energy?: number | null; // 1..5
  note?: string | null;
  waterGlasses: number;
  exerciseSessions: number;
  exerciseMinutes: number;
  sleepHours: number;
  sleepQuality?: number | null; // 1..5
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyGoals {
  ownerUid: string;
  waterGlassesGoal: number;
  exerciseMinutesGoal: number;
  sleepHoursGoal: number;
  updatedAt?: unknown;
}

export interface CycleInsight {
  ownerUid: string;
  source: 'ai' | 'baseline';
  predictedCycleLength: number;
  predictedPeriodLength: number;
  predictedNextPeriodStart: string;
  predictedOvulationDate: string;
  summary: string;
  patterns: string[];
  confidenceNote: string;
  dataCycleCount: number;
  dataLogCount: number;
  updatedAt?: unknown;
}

export const MOOD_OPTIONS: ReadonlyArray<{
  key: MoodKey;
  label: string;
  emoji: string;
  color: string;
  bg: string;
}> = [
  { key: 'calm', label: 'Calm', emoji: '😌', color: '#4B7D6E', bg: '#EDF6F3' },
  { key: 'happy', label: 'Happy', emoji: '😊', color: '#C46A4A', bg: '#FDF0EB' },
  { key: 'energized', label: 'Energized', emoji: '✨', color: '#B07B28', bg: '#FCF5E8' },
  { key: 'tender', label: 'Tender', emoji: '🌸', color: '#C9456E', bg: '#FDECEF' },
  { key: 'tired', label: 'Tired', emoji: '😴', color: '#5A62A8', bg: '#EFF0FA' },
  { key: 'low', label: 'Low', emoji: '😔', color: '#6E5660', bg: '#F4EEF1' },
  { key: 'irritable', label: 'Irritable', emoji: '😤', color: '#B84A5A', bg: '#FCEEEF' },
  { key: 'anxious', label: 'Anxious', emoji: '😰', color: '#7C5D8A', bg: '#F2EDF5' },
];

export const PHASE_META: Record<
  CyclePhase,
  {
    label: string;
    shortLabel: string;
    color: string;
    softBg: string;
    description: string;
  }
> = {
  menstrual: {
    label: 'Menstrual Phase',
    shortLabel: 'Menstrual',
    color: '#C9456E',
    softBg: '#FDECEF',
    description: 'Period days — rest, gentle pacing, and cozy routines.',
  },
  follicular: {
    label: 'Follicular Phase',
    shortLabel: 'Follicular',
    color: '#C46A4A',
    softBg: '#FDF0EB',
    description: 'Rising energy and a fresh stretch after your period.',
  },
  ovulation: {
    label: 'Ovulation Window',
    shortLabel: 'Ovulation',
    color: '#9E4A8F',
    softBg: '#F7ECF5',
    description: 'Estimated mid-cycle window, about 14 days before the next period.',
  },
  luteal: {
    label: 'Luteal Phase',
    shortLabel: 'Luteal',
    color: '#7C5D8A',
    softBg: '#F2EDF5',
    description: 'Winding down before your next estimated cycle begins.',
  },
};

export const DEFAULT_GOALS: Omit<DailyGoals, 'ownerUid'> = {
  waterGlassesGoal: 8,
  exerciseMinutesGoal: 30,
  sleepHoursGoal: 8,
};
