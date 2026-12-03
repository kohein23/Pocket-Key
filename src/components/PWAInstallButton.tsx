import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  showGuideFallback?: boolean;
}

export function PWAInstallButton({
  compact = false,
  showGuideFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android Chrome install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 hover:bg-amber-400/25 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap'
            : 'w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0c0c0f] text-xs font-semibold transition-colors cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  // iOS Safari or manual Chrome install guide fallback
  if (isIOS || showGuideFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            compact
              ? 'flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/15 text-white/80 hover:text-white hover:bg-white/[0.12] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap'
              : 'w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 text-white/90 text-xs font-semibold transition-colors cursor-pointer'
          }
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isIOS ? 'Install on iOS' : 'Install PWA'}</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-xs rounded-2xl bg-[#14161d] border border-white/15 p-5 text-white shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold">Install PocketKey App</h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <div className="space-y-2 text-xs text-white/75 leading-relaxed">
                  <p className="flex items-center gap-1.5">
                    <span>1. Safari အောက်ခြေက</span>
                    <Share className="w-3.5 h-3.5 text-sky-400 inline" />
                    <strong className="text-white">Share</strong>
                    <span>ကိုနှိပ်ပါ။</span>
                  </p>
                  <p>
                    2. <strong className="text-white">Add to Home Screen</strong> ကိုရွေးပြီး
                    Add နှိပ်ပါ။
                  </p>
                </div>
              ) : (
                <div className="space-y-2 text-xs text-white/75 leading-relaxed">
                  <p>
                    1. ဤ App ကို <strong className="text-white">Chrome</strong> တွင်
                    တိုက်ရိုက်ဖွင့်ပါ (Full tab)။
                  </p>
                  <p>
                    2. Chrome ညာဘက်အပေါ် Menu (<strong className="text-white">⋮</strong>) သို့မဟုတ်
                    Address Bar မှ <strong className="text-white">Install App</strong> /{' '}
                    <strong className="text-white">Add to Home screen</strong> ကိုနှိပ်ပါ။
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full py-2 rounded-xl bg-amber-400 text-[#0b0b0f] text-xs font-semibold hover:bg-amber-300 transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
