import { AlertTriangle } from 'lucide-react';
import { AppId } from '../types/phone';

interface BackWarningModalProps {
  open: boolean;
  activeApp: AppId;
  onStay: () => void;
  onGoHome: () => void;
  onConfirmExit: () => void;
}

export function BackWarningModal({
  open,
  activeApp,
  onStay,
  onGoHome,
  onConfirmExit,
}: BackWarningModalProps) {
  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="back-warning-title"
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-[250px] rounded-2xl bg-[#151720] border border-amber-400/30 p-4 shadow-2xl text-white text-center">
        <div className="w-9 h-9 rounded-full bg-amber-400/15 border border-amber-400/35 flex items-center justify-center mx-auto mb-2.5">
          <AlertTriangle className="w-4.5 h-4.5 text-amber-300" />
        </div>

        <h3 id="back-warning-title" className="text-[14px] font-semibold text-white">
          App မှ ထွက်မလား?
        </h3>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onStay}
            className="w-full h-9 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0c0c0f] text-xs font-semibold transition-colors cursor-pointer"
          >
            ဆက်သုံးမည်
          </button>

          {activeApp !== 'home' && (
            <button
              type="button"
              onClick={onGoHome}
              className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Home
            </button>
          )}

          <button
            type="button"
            onClick={onConfirmExit}
            className="w-full h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-300 text-xs font-medium transition-colors cursor-pointer"
          >
            ထွက်မည်
          </button>
        </div>
      </div>
    </div>
  );
}
