import React, { useState } from 'react';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    authReady,
    accessReady,
    role,
    authError,
    signIn,
    signOut,
    saveAccessConfig,
  } = useAuth();

  const [ownerEmail, setOwnerEmail] = useState('');
  const [viewerEmail, setViewerEmail] = useState(BOOTSTRAP_ADMIN_EMAIL);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!authReady || (user && !accessReady)) {
    return (
      <div className="min-h-screen bg-[#FDF6F7] flex flex-col items-center justify-center p-6 gap-4">
        <img src="/icon.svg" alt="Petal" className="w-16 h-16 rounded-2xl shadow-sm" />
        <p className="text-sm text-[#6E5660]">Opening Petal...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#FDF6F7] flex items-center justify-center p-6">
        <div className="petal-card w-full max-w-sm p-8 text-center space-y-6 animate-petal-in">
          <div className="flex flex-col items-center gap-4">
            <img src="/icon.svg" alt="Petal" className="w-20 h-20 rounded-[22px] shadow-sm" />
            <div className="space-y-2">
              <h1 className="font-display text-4xl font-medium tracking-tight text-[#2C1F24]">
                Petal
              </h1>
              <p className="text-sm text-[#6E5660] leading-relaxed">
                A quiet, private space for cycle tracking and daily check-ins.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signIn()}
            className="w-full min-h-[52px] rounded-2xl bg-[#C9456E] text-white font-semibold text-sm flex items-center justify-center gap-2.5 hover:bg-[#B53A60] active:scale-[0.98] transition shadow-sm"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          {authError && (
            <p className="text-xs text-[#A5314E] leading-relaxed" role="alert">
              {authError}
            </p>
          )}

          <p className="text-xs text-[#927A84] flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Private · Two invited Google accounts only</span>
          </p>
        </div>
      </main>
    );
  }

  if (role === 'setup_needed') {
    const handleSaveSetup = async (e: React.FormEvent) => {
      e.preventDefault();
      setSetupError(null);
      setSaving(true);
      try {
        await saveAccessConfig(ownerEmail, viewerEmail);
      } catch (err) {
        setSetupError(err instanceof Error ? err.message : 'Could not save private access.');
      } finally {
        setSaving(false);
      }
    };

    return (
      <main className="min-h-screen bg-[#FDF6F7] flex items-center justify-center p-6">
        <div className="petal-card w-full max-w-md p-7 space-y-6 animate-petal-in">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FBEBF0] flex items-center justify-center text-[#C9456E] shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-medium text-[#2C1F24]">
                Set up private access
              </h1>
              <p className="text-sm text-[#6E5660] leading-relaxed">
                Choose the only two Google accounts allowed to open Petal. These rules are enforced on the database.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveSetup(e)} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#2C1F24]">
                Her email (can add, edit, and delete)
              </span>
              <input
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="her.email@gmail.com"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] placeholder:text-[#927A84] focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#2C1F24]">
                Your email (view-only access)
              </span>
              <input
                type="email"
                required
                value={viewerEmail}
                onChange={(e) => setViewerEmail(e.target.value)}
                placeholder="your.email@gmail.com"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FDF6F7] border border-[#F2DCE3] text-sm text-[#2C1F24] placeholder:text-[#927A84] focus:outline-none focus:ring-2 focus:ring-[#C9456E]/30 focus:border-[#C9456E]"
              />
            </label>

            {setupError && (
              <p className="text-xs text-[#A5314E]" role="alert">
                {setupError}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[50px] rounded-2xl bg-[#C9456E] text-white font-semibold text-sm hover:bg-[#B53A60] active:scale-[0.98] disabled:opacity-60 transition"
            >
              {saving ? 'Saving...' : 'Lock down and open Petal'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] text-xs font-medium text-[#6E5660] hover:text-[#2C1F24] transition"
          >
            Sign out
          </button>
        </div>
      </main>
    );
  }

  if (role === 'unauthorized') {
    return (
      <main className="min-h-screen bg-[#FDF6F7] flex items-center justify-center p-6">
        <div className="petal-card w-full max-w-sm p-7 text-center space-y-5 animate-petal-in">
          <div className="w-12 h-12 rounded-2xl bg-[#FBEBF0] text-[#C9456E] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-medium text-[#2C1F24]">
              Private app
            </h1>
            <p className="text-sm text-[#6E5660] leading-relaxed">
              This Google account does not have access to Petal. Please sign in with one of the two invited accounts.
            </p>
            {user.email && (
              <p className="text-xs text-[#927A84] truncate pt-1">Signed in as {user.email}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[48px] rounded-2xl bg-[#FBEBF0] text-[#C9456E] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#F7DCE4] active:scale-[0.98] transition"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </main>
    );
  }

  return <>{children}</>;
};
