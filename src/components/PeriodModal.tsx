import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { CycleEntry } from '../types';
import { todayKey } from '../lib/dateUtils';

interface PeriodModalProps {
  open: boolean;
  entry?: CycleEntry | null;
  defaultStartDate?: string;
  onClose: () => void;
  onSave: (startDate: string, endDate: string | null, note: string | null) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export const PeriodModal: React.FC<PeriodModalProps> = ({
  open,
  entry,
  defaultStartDate,
  onClose,
  onSave,
  onDelete,
}) => {
  const [startDate, setStartDate] = useState(defaultStartDate || todayKey());
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open) {
      setStartDate(entry?.startDate || defaultStartDate || todayKey());
      setEndDate(entry?.endDate || '');
      setNote(entry?.note || '');
      setError(null);
      setConfirmDelete(false);
    }
  }, [open, entry, defaultStartDate]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!startDate) {
      setError('Please select a start date.');
      return;
    }
    if (endDate && endDate < startDate) {
      setError('End date must be on or after the start date.');
      return;
    }
    setBusy(true);
    try {
      await onSave(startDate, endDate || null, note.trim() || null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save period dates.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setBusy(true);
    setError(null);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete period entry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C1F24]/35 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="period-modal-title"
    >
      <div className="bg-white w-full max-w-md rounded-t-[28px] sm:rounded-[28px] p-6 pb-8 sm:pb-6 shadow-xl space-y-5 animate-petal-in">
        <div className="w-10 h-1 rounded-full bg-[#F2DCE3] mx-auto sm:hidden" />
        <div className="flex items-center justify-between gap-4">
          <h2 id="period-modal-title" className="font-display text-2xl font-medium text-[#2C1F24]">
            {entry ? 'Edit period' : 'Log period'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#FDF6F7] text-[#6E5660] flex items-center justify-center hover:bg-[#FBEBF0] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#2C1F24]">Start date</span>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#2C1F24]">
              End date <span className="font-normal text-[#927A84]">(optional if ongoing)</span>
            </span>
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#2C1F24]">
              Private note <span className="font-normal text-[#927A84]">(optional, never sent to AI)</span>
            </span>
            <textarea
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Any short note for yourself..."
              className="w-full p-3.5 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] placeholder:text-[#927A84] resize-none focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
            />
          </label>

          {error && (
            <p className="text-xs text-[#A5314E]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[50px] rounded-2xl bg-[#C9456E] text-white text-sm font-semibold hover:bg-[#B53A60] active:scale-[0.98] disabled:opacity-60 transition"
          >
            {busy ? 'Saving...' : entry ? 'Save changes' : 'Save period'}
          </button>
        </form>

        {entry && onDelete && (
          <div className="pt-2 border-t border-[#F2DCE3]">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full min-h-[44px] rounded-2xl text-xs font-semibold text-[#A5314E] hover:bg-[#FCEEEF] flex items-center justify-center gap-1.5 transition"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Delete this period entry</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 min-h-[44px] rounded-2xl bg-[#FDF6F7] text-[#6E5660] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete()}
                  className="flex-1 min-h-[44px] rounded-2xl bg-[#B53A60] text-white text-xs font-semibold disabled:opacity-60"
                >
                  Confirm delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
