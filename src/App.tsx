import React, { useState } from 'react';
import { BarChart3, CalendarDays, Heart, Settings } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WellnessProvider, useWellness } from './context/WellnessContext';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TodayScreen } from './screens/TodayScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import type { AppTab } from './types';

const NAV_ITEMS: ReadonlyArray<{ id: AppTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'today', label: 'Today', icon: Heart },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const AppShell: React.FC = () => {
  const [tab, setTab] = useState<AppTab>('today');
  const { role } = useAuth();
  const { dataReady, dataError } = useWellness();

  return (
    <div className="min-h-screen bg-[#FDF6F7] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white/80 backdrop-blur-md border-r border-[#F2DCE3] px-5 py-7 justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-3 px-2">
            <img src="/icon.svg" alt="Petal" className="w-9 h-9 rounded-xl shadow-xs" />
            <span className="font-display text-2xl font-medium text-[#2C1F24] tracking-tight">
              Petal
            </span>
          </div>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center gap-3 text-sm font-medium transition whitespace-nowrap ${
                    active
                      ? 'bg-[#FBEBF0] text-[#C9456E] font-semibold'
                      : 'text-[#6E5660] hover:bg-[#FDF6F7] hover:text-[#2C1F24]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 px-2">
          <PWAInstallButton compact />
          <p className="text-[11px] text-[#927A84]">
            {role === 'owner' ? 'Private · Editor' : 'Private · View-only'}
          </p>
        </div>
      </aside>

      {/* Mobile Compact Sticky Header (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] pt-safe bg-[#FDF6F7]/90 backdrop-blur-md border-b border-[#F2DCE3]/70 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <img src="/icon.svg" alt="Petal" className="w-7 h-7 rounded-lg" />
          <span className="font-display text-xl font-medium text-[#2C1F24] tracking-tight whitespace-nowrap">
            Petal
          </span>
        </div>
        <PWAInstallButton compact />
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-28 lg:py-9">
        {dataError && (
          <div
            className="mb-4 rounded-2xl bg-[#FCEEEF] px-4 py-3 text-xs text-[#A5314E]"
            role="alert"
          >
            {dataError}
          </div>
        )}

        {!dataReady ? (
          <div className="py-20 text-center space-y-2">
            <p className="text-sm text-[#6E5660]">Loading your private journal...</p>
          </div>
        ) : (
          <>
            {tab === 'today' && <TodayScreen />}
            {tab === 'calendar' && <CalendarScreen />}
            {tab === 'dashboard' && <DashboardScreen />}
            {tab === 'settings' && <SettingsScreen />}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (64px + safe area — combined sticky height < 15% of 812px) */}
      <nav
        aria-label="Primary tabs"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 backdrop-blur-md border-t border-[#F2DCE3] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center max-w-lg mx-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.95] ${
                  active ? 'text-[#C9456E]' : 'text-[#8B737D]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className={`w-[22px] h-[22px] ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className={`text-[11px] leading-tight whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthGate>
          <WellnessProvider>
            <AppShell />
          </WellnessProvider>
        </AuthGate>
      </AuthProvider>
    </ErrorBoundary>
  );
}
