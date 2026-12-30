import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Edit2, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWellness } from '../context/WellnessContext';
import { PeriodModal } from '../components/PeriodModal';
import { getDayPhaseInfo } from '../lib/cycleEngine';
import {
  formatFullDate,
  formatMonthYear,
  formatShortDate,
  getMonthGrid,
  parseDateKey,
  todayKey,
  diffDays,
} from '../lib/dateUtils';
import { MOOD_OPTIONS, PHASE_META, type CycleEntry, type CyclePhase } from '../types';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarScreen: React.FC = () => {
  const { canEdit } = useAuth();
  const {
    cycles,
    logsByDate,
    cycleStats,
    addPeriod,
    updatePeriod,
    deletePeriod,
  } = useWellness();

  const today = todayKey();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CycleEntry | null>(null);

  const grid = useMemo(() => getMonthGrid(year, month), [year, month]);

  const goMonth = (delta: number) => {
    const dt = new Date(year, month + delta, 1);
    setYear(dt.getFullYear());
    setMonth(dt.getMonth());
  };

  const selectedInfo = useMemo(
    () =>
      getDayPhaseInfo(
        selectedDate,
        cycles,
        cycleStats.averageCycleLength,
        cycleStats.averagePeriodLength
      ),
    [selectedDate, cycles, cycleStats.averageCycleLength, cycleStats.averagePeriodLength]
  );

  const selectedLog = logsByDate[selectedDate] ?? null;
  const selectedMood = selectedLog?.mood
    ? MOOD_OPTIONS.find((m) => m.key === selectedLog.mood) ?? null
    : null;

  return (
    <div className="space-y-5 animate-petal-in">
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#2C1F24]">
            Calendar
          </h1>
          <p className="text-xs text-[#6E5660] mt-0.5">
            Color-coded phases · Estimates only
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setModalOpen(true);
            }}
            className="min-h-[44px] px-4 rounded-2xl bg-[#C9456E] text-white text-sm font-semibold flex items-center gap-1.5 hover:bg-[#B53A60] active:scale-[0.98] transition whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add period</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly Grid Card */}
        <section className="petal-card p-5 lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => goMonth(-1)}
              aria-label="Previous month"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#FDF6F7] text-[#2C1F24] flex items-center justify-center hover:bg-[#FBEBF0] transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="font-display text-xl font-medium text-[#2C1F24]">
              {formatMonthYear(year, month)}
            </h2>
            <button
              type="button"
              onClick={() => goMonth(1)}
              aria-label="Next month"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#FDF6F7] text-[#2C1F24] flex items-center justify-center hover:bg-[#FBEBF0] transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="text-[11px] font-semibold text-[#927A84] py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {grid.map(({ dateKey, inMonth }) => {
              const info = getDayPhaseInfo(
                dateKey,
                cycles,
                cycleStats.averageCycleLength,
                cycleStats.averagePeriodLength
              );
              const dayNum = parseDateKey(dateKey).getDate();
              const isSelected = dateKey === selectedDate;
              const isToday = dateKey === today;
              const dayLog = logsByDate[dateKey];
              const phaseStyle = info.phase ? PHASE_META[info.phase] : null;
              const hasLog =
                Boolean(dayLog) &&
                (Boolean(dayLog!.mood) ||
                  dayLog!.waterGlasses > 0 ||
                  dayLog!.exerciseMinutes > 0 ||
                  dayLog!.sleepHours > 0);

              let bg = 'transparent';
              let textColor = inMonth ? '#2C1F24' : '#B8A3AC';
              let borderStyle = isSelected ? '2px solid #2C1F24' : '1px solid transparent';

              if (info.isLoggedPeriod) {
                bg = '#C9456E';
                textColor = '#FFFFFF';
              } else if (info.isPredictedPeriod) {
                bg = '#FDECEF';
                textColor = '#C9456E';
                borderStyle = isSelected ? '2px solid #2C1F24' : '1px dashed #D97A98';
              } else if (phaseStyle && inMonth) {
                bg = phaseStyle.softBg;
                textColor = phaseStyle.color;
              } else if (phaseStyle && !inMonth) {
                bg = phaseStyle.softBg;
                textColor = '#A58E97';
              }

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  aria-label={`${formatFullDate(dateKey)}${info.phase ? `, ${PHASE_META[info.phase].shortLabel}` : ''}`}
                  className="min-h-[46px] rounded-2xl flex flex-col items-center justify-center relative transition active:scale-[0.94]"
                  style={{
                    backgroundColor: bg,
                    color: textColor,
                    border: borderStyle,
                    opacity: inMonth ? 1 : 0.65,
                  }}
                >
                  <span
                    className={`text-sm tabular-nums leading-none ${
                      isToday ? 'font-bold underline underline-offset-2' : 'font-medium'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {hasLog && (
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-1"
                      style={{ backgroundColor: info.isLoggedPeriod ? '#FFFFFF' : '#C9456E' }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Phase Legend */}
          <div className="pt-3 border-t border-[#F2DCE3] flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#6E5660]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#C9456E]" aria-hidden="true" />
              Period (logged)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-md bg-[#FDECEF] border border-dashed border-[#D97A98]" aria-hidden="true" />
              Period (est.)
            </span>
            {(['follicular', 'ovulation', 'luteal'] as CyclePhase[]).map((ph) => (
              <span key={ph} className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-md"
                  style={{ backgroundColor: PHASE_META[ph].softBg, border: `1px solid ${PHASE_META[ph].color}40` }}
                  aria-hidden="true"
                />
                {PHASE_META[ph].shortLabel} (est.)
              </span>
            ))}
          </div>
        </section>

        {/* Right Column: Selected Day + Period History */}
        <div className="lg:col-span-4 space-y-5">
          {/* Selected Day Summary */}
          <section className="petal-card p-5 space-y-3">
            <div>
              <p className="text-xs font-medium text-[#6E5660]">{formatFullDate(selectedDate)}</p>
              <h3 className="font-display text-xl font-medium text-[#2C1F24] mt-0.5">
                {selectedInfo.phase
                  ? PHASE_META[selectedInfo.phase].label
                  : 'No cycle data yet'}
              </h3>
              {selectedInfo.cycleDay && (
                <p className="text-xs text-[#6E5660] tabular-nums mt-0.5">
                  Cycle Day {selectedInfo.cycleDay} ·{' '}
                  {selectedInfo.isLoggedPeriod ? 'Logged period' : 'Estimate'}
                </p>
              )}
            </div>

            {selectedLog ? (
              <dl className="divide-y divide-[#F2DCE3] text-sm">
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[#6E5660]">Mood</dt>
                  <dd className="font-medium text-[#2C1F24]">
                    {selectedMood ? `${selectedMood.emoji} ${selectedMood.label}` : '—'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[#6E5660]">Energy</dt>
                  <dd className="font-medium text-[#2C1F24] tabular-nums">
                    {selectedLog.energy ? `${selectedLog.energy} / 5` : '—'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[#6E5660]">Water</dt>
                  <dd className="font-medium text-[#2C1F24] tabular-nums">
                    {selectedLog.waterGlasses} glasses
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[#6E5660]">Exercise</dt>
                  <dd className="font-medium text-[#2C1F24] tabular-nums">
                    {selectedLog.exerciseSessions} sess · {selectedLog.exerciseMinutes} min
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-[#6E5660]">Sleep</dt>
                  <dd className="font-medium text-[#2C1F24] tabular-nums">
                    {selectedLog.sleepHours}h
                    {selectedLog.sleepQuality ? ` · Q ${selectedLog.sleepQuality}/5` : ''}
                  </dd>
                </div>
                {selectedLog.note && (
                  <div className="py-2.5 space-y-1">
                    <dt className="text-xs text-[#6E5660]">Note</dt>
                    <dd className="text-sm text-[#2C1F24] leading-relaxed">{selectedLog.note}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-xs text-[#927A84] py-2">No check-in logged on this date.</p>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditingEntry(null);
                  setModalOpen(true);
                }}
                className="w-full min-h-[44px] rounded-2xl bg-[#FBEBF0] text-[#C9456E] text-xs font-semibold hover:bg-[#F7DCE4] transition"
              >
                Log period starting {formatShortDate(selectedDate)}
              </button>
            )}
          </section>

          {/* Recorded Periods History */}
          <section className="petal-card p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#2C1F24]">Recorded periods</h3>
              <span className="text-xs text-[#6E5660] tabular-nums">
                {cycleStats.sortedCycles.length}
              </span>
            </div>

            {cycleStats.sortedCycles.length === 0 ? (
              <p className="text-xs text-[#927A84]">
                No periods logged yet. Start by tapping &ldquo;Add period&rdquo;.
              </p>
            ) : (
              <ul className="divide-y divide-[#F2DCE3]">
                {cycleStats.sortedCycles.slice(0, 8).map((c) => {
                  const lenDays = c.endDate ? diffDays(c.startDate, c.endDate) + 1 : null;
                  return (
                    <li key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#2C1F24] tabular-nums truncate">
                          {formatShortDate(c.startDate)}
                          {c.endDate ? ` – ${formatShortDate(c.endDate)}` : ' · Ongoing'}
                        </p>
                        <p className="text-xs text-[#6E5660] tabular-nums">
                          {lenDays ? `${lenDays} day${lenDays === 1 ? '' : 's'}` : 'End date not set'}
                        </p>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEntry(c);
                            setModalOpen(true);
                          }}
                          aria-label={`Edit period starting ${formatShortDate(c.startDate)}`}
                          className="min-w-[40px] min-h-[40px] rounded-xl text-[#6E5660] hover:bg-[#FBEBF0] hover:text-[#C9456E] flex items-center justify-center shrink-0 transition"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <PeriodModal
        open={modalOpen}
        entry={editingEntry}
        defaultStartDate={selectedDate}
        onClose={() => setModalOpen(false)}
        onSave={async (startDate, endDate, note) => {
          if (editingEntry) {
            await updatePeriod(editingEntry.id, { startDate, endDate, note });
          } else {
            await addPeriod(startDate, endDate, note);
          }
        }}
        onDelete={
          editingEntry
            ? async () => {
                await deletePeriod(editingEntry.id);
              }
            : undefined
        }
      />
    </div>
  );
};
