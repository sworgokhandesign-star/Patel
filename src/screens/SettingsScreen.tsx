import React, { useEffect, useState } from 'react';
import { Check, Download, Lock, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWellness } from '../context/WellnessContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { todayKey } from '../lib/dateUtils';

export const SettingsScreen: React.FC = () => {
  const {
    user,
    role,
    canEdit,
    isBootstrapAdmin,
    accessConfig,
    saveAccessConfig,
    signOut,
  } = useAuth();
  const {
    goals,
    saveGoals,
    exportAllDataJson,
    deleteAllData,
    cycles,
    logsByDate,
  } = useWellness();

  // Goals draft state
  const [waterGoal, setWaterGoal] = useState(goals.waterGlassesGoal);
  const [exerciseGoal, setExerciseGoal] = useState(goals.exerciseMinutesGoal);
  const [sleepGoal, setSleepGoal] = useState(goals.sleepHoursGoal);
  const [goalsSaved, setGoalsSaved] = useState(false);

  // Access config draft state (bootstrap admin only)
  const [ownerEmailDraft, setOwnerEmailDraft] = useState(accessConfig?.ownerEmail ?? '');
  const [viewerEmailDraft, setViewerEmailDraft] = useState(accessConfig?.viewerEmail ?? '');
  const [accessMessage, setAccessMessage] = useState<string | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);

  // Delete all confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setWaterGoal(goals.waterGlassesGoal);
    setExerciseGoal(goals.exerciseMinutesGoal);
    setSleepGoal(goals.sleepHoursGoal);
  }, [goals.waterGlassesGoal, goals.exerciseMinutesGoal, goals.sleepHoursGoal]);

  useEffect(() => {
    if (accessConfig) {
      setOwnerEmailDraft(accessConfig.ownerEmail);
      setViewerEmailDraft(accessConfig.viewerEmail);
    }
  }, [accessConfig]);

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    await saveGoals(waterGoal, exerciseGoal, sleepGoal);
    setGoalsSaved(true);
    window.setTimeout(() => setGoalsSaved(false), 2000);
  };

  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccessError(null);
    setAccessMessage(null);
    try {
      await saveAccessConfig(ownerEmailDraft, viewerEmailDraft);
      setAccessMessage('Private access list updated.');
    } catch (err) {
      setAccessError(err instanceof Error ? err.message : 'Could not update access list.');
    }
  };

  const handleExportJson = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `petal-export-${todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const rows = Object.values(logsByDate).sort((a, b) => a.date.localeCompare(b.date));
    const header = [
      'date',
      'mood',
      'energy',
      'water_glasses',
      'exercise_sessions',
      'exercise_minutes',
      'sleep_hours',
      'sleep_quality',
      'note',
    ];
    const escape = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csv = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.date,
          r.mood ?? '',
          r.energy ?? '',
          r.waterGlasses,
          r.exerciseSessions,
          r.exerciseMinutes,
          r.sleepHours,
          r.sleepQuality ?? '',
          r.note ?? '',
        ]
          .map(escape)
          .join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `petal-logs-${todayKey()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAll = async () => {
    if (!canEdit || confirmWord.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    try {
      await deleteAllData();
      setDeleteModalOpen(false);
      setConfirmWord('');
    } finally {
      setDeleting(false);
    }
  };

  const logCount = Object.keys(logsByDate).length;

  return (
    <div className="space-y-5 animate-petal-in">
      <div className="px-1">
        <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#2C1F24]">
          Settings
        </h1>
        <p className="text-xs text-[#6E5660] mt-0.5">
          Goals, privacy, export, and device installation
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Account & Install */}
        <div className="space-y-5">
          <section className="petal-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#2C1F24]">Account</h2>
                <p className="text-xs text-[#6E5660] truncate mt-0.5">{user?.email}</p>
              </div>
              <span className="text-xs font-medium text-[#C9456E] shrink-0">
                {role === 'owner' ? 'Editor' : 'View-only'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full min-h-[48px] rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-[#2C1F24] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#FBEBF0] active:scale-[0.98] transition"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </section>

          <section className="petal-card p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#2C1F24]">Install on phone</h2>
            <p className="text-xs text-[#6E5660] leading-relaxed">
              Add Petal to your Android home screen for full-screen launch and quick daily check-ins.
            </p>
            <PWAInstallButton />
          </section>

          {/* Daily Goals */}
          <section className="petal-card p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#2C1F24]">Daily goals</h2>
              {goalsSaved && (
                <span className="text-xs text-[#3B876C] font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Saved
                </span>
              )}
            </div>
            <form onSubmit={(e) => void handleSaveGoals(e)} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#6E5660]">Water (glasses per day)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  disabled={!canEdit}
                  value={waterGoal}
                  onChange={(e) => setWaterGoal(Number(e.target.value))}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] tabular-nums disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#6E5660]">Exercise (minutes per day)</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  step={5}
                  disabled={!canEdit}
                  value={exerciseGoal}
                  onChange={(e) => setExerciseGoal(Number(e.target.value))}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] tabular-nums disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#6E5660]">Sleep (hours per night)</span>
                <input
                  type="number"
                  min={3}
                  max={14}
                  step={0.5}
                  disabled={!canEdit}
                  value={sleepGoal}
                  onChange={(e) => setSleepGoal(Number(e.target.value))}
                  className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] tabular-nums disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
                />
              </label>

              {canEdit && (
                <button
                  type="submit"
                  className="w-full min-h-[48px] rounded-2xl bg-[#C9456E] text-white text-sm font-semibold hover:bg-[#B53A60] active:scale-[0.98] transition"
                >
                  Save goals
                </button>
              )}
            </form>
          </section>
        </div>

        {/* Access Control, Data Export, Delete All, Privacy */}
        <div className="space-y-5">
          {isBootstrapAdmin && (
            <section className="petal-card p-6 space-y-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#C9456E] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold text-[#2C1F24]">Private access list</h2>
                  <p className="text-xs text-[#6E5660] leading-relaxed">
                    Enforced in Firestore security rules. Only these two verified Google emails can open Petal.
                  </p>
                </div>
              </div>
              <form onSubmit={(e) => void handleSaveAccess(e)} className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6E5660]">Her email (can add, edit, delete)</span>
                  <input
                    type="email"
                    required
                    value={ownerEmailDraft}
                    onChange={(e) => setOwnerEmailDraft(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6E5660]">Your email (view-only)</span>
                  <input
                    type="email"
                    required
                    value={viewerEmailDraft}
                    onChange={(e) => setViewerEmailDraft(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
                  />
                </label>
                {accessError && <p className="text-xs text-[#A5314E]">{accessError}</p>}
                {accessMessage && <p className="text-xs text-[#3B876C] font-medium">{accessMessage}</p>}
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-2xl bg-[#FBEBF0] text-[#C9456E] text-sm font-semibold hover:bg-[#F7DCE4] transition"
                >
                  Update access list
                </button>
              </form>
            </section>
          )}

          {/* Data Export */}
          <section className="petal-card p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#2C1F24]">Export your data</h2>
              <p className="text-xs text-[#6E5660] tabular-nums mt-0.5">
                {cycles.length} cycle record{cycles.length === 1 ? '' : 's'} · {logCount} daily log
                {logCount === 1 ? '' : 's'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportJson}
                className="min-h-[48px] px-4 rounded-2xl bg-[#FBEBF0] text-[#C9456E] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#F7DCE4] active:scale-[0.98] transition"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-[#2C1F24] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#FBEBF0] active:scale-[0.98] transition"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Logs CSV</span>
              </button>
            </div>
          </section>

          {/* Delete All Data (Owner only) */}
          {canEdit && (
            <section className="petal-card p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#2C1F24]">Delete all data</h2>
              <p className="text-xs text-[#6E5660] leading-relaxed">
                Permanently removes all cycle records, daily check-ins, goals, and saved pattern notes from the database.
              </p>
              <button
                type="button"
                onClick={() => {
                  setConfirmWord('');
                  setDeleteModalOpen(true);
                }}
                className="w-full min-h-[48px] rounded-2xl bg-[#FCEEEF] text-[#A5314E] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#F9DDE1] active:scale-[0.98] transition"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Delete all wellness data</span>
              </button>
            </section>
          )}

          {/* Privacy Guarantee */}
          <section className="petal-card p-6 space-y-2.5">
            <div className="flex items-center gap-2 text-[#2C1F24]">
              <Lock className="w-4 h-4 text-[#C9456E]" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Privacy commitments</h2>
            </div>
            <ul className="space-y-1.5 text-xs text-[#6E5660] leading-relaxed list-disc list-inside">
              <li>Only the two invited verified Google accounts can access data.</li>
              <li>No public sharing, ads, analytics, reminders, or partner tips.</li>
              <li>AI analysis receives anonymized numbers and categories only — never names, emails, or notes.</li>
              <li>Cycle predictions are estimates only and not for contraception or medical diagnosis.</li>
            </ul>
          </section>
        </div>
      </div>

      {/* Double-Confirmation Delete All Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C1F24]/40 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-all-title"
        >
          <div className="petal-card w-full max-w-sm p-6 space-y-4 animate-petal-in">
            <h3 id="delete-all-title" className="font-display text-2xl font-medium text-[#2C1F24]">
              Delete everything?
            </h3>
            <p className="text-sm text-[#6E5660] leading-relaxed">
              This action cannot be undone. Consider exporting your data first. Type{' '}
              <strong className="text-[#2C1F24]">DELETE</strong> to confirm.
            </p>
            <input
              type="text"
              value={confirmWord}
              onChange={(e) => setConfirmWord(e.target.value)}
              placeholder="DELETE"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] focus:outline-none focus:ring-2 focus:ring-[#A5314E]/30 focus:border-[#A5314E]"
            />
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#FDF6F7] text-[#6E5660] text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmWord.trim().toUpperCase() !== 'DELETE' || deleting}
                onClick={() => void handleDeleteAll()}
                className="flex-1 min-h-[48px] rounded-2xl bg-[#A5314E] text-white text-sm font-semibold disabled:opacity-40"
              >
                {deleting ? 'Deleting...' : 'Delete all'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
