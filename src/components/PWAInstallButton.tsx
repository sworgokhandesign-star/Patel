import React, { useState } from 'react';
import { Download, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return compact ? null : (
      <p className="text-xs text-[#6E5660]">Petal is already installed on this device.</p>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#FBEBF0] text-[#C9456E] text-xs font-semibold hover:bg-[#F7DCE4] active:scale-[0.98] transition whitespace-nowrap shrink-0'
            : 'inline-flex items-center justify-center gap-2 w-full min-h-[48px] px-5 rounded-2xl bg-[#C9456E] text-white text-sm font-semibold hover:bg-[#B53A60] active:scale-[0.98] transition whitespace-nowrap'
        }
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Install' : 'Install Petal on Home Screen'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#FBEBF0] text-[#C9456E] text-xs font-semibold hover:bg-[#F7DCE4] active:scale-[0.98] transition whitespace-nowrap shrink-0'
              : 'inline-flex items-center justify-center gap-2 w-full min-h-[48px] px-5 rounded-2xl bg-[#FBEBF0] text-[#C9456E] text-sm font-semibold hover:bg-[#F7DCE4] active:scale-[0.98] transition whitespace-nowrap'
          }
        >
          <Share className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{compact ? 'Install' : 'Add to Home Screen'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C1F24]/35 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="petal-card w-full max-w-sm p-6 space-y-4">
              <div className="w-10 h-1 rounded-full bg-[#F2DCE3] mx-auto sm:hidden" />
              <h3 id="ios-install-title" className="font-display text-xl font-medium text-[#2C1F24]">
                Add Petal to your Home Screen
              </h3>
              <ol className="space-y-2 text-sm text-[#6E5660] list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <strong className="text-[#2C1F24]">Share</strong> icon in your browser toolbar.
                </li>
                <li>
                  Scroll down and choose <strong className="text-[#2C1F24]">Add to Home Screen</strong>.
                </li>
                <li>Tap <strong className="text-[#2C1F24]">Add</strong> to launch Petal like an app.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[48px] rounded-2xl bg-[#C9456E] text-white text-sm font-semibold hover:bg-[#B53A60] active:scale-[0.98] transition"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return compact ? null : (
    <p className="text-xs text-[#6E5660] leading-relaxed">
      On Android Chrome, open the browser menu and tap <strong className="text-[#2C1F24]">Install app</strong> or <strong className="text-[#2C1F24]">Add to Home screen</strong>.
    </p>
  );
};
