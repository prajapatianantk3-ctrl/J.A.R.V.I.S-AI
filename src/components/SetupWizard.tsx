import { ArrowRight, Cpu, Lock, WifiOff } from 'lucide-react';
import React, { useState } from 'react';
import type { ConfigStatusResponse } from '../types/jarvis';
import { GeminiApiConfigCard } from './GeminiApiConfigCard';
import { ParticleField } from './ParticleField';

interface SetupWizardProps {
  initialStatus: ConfigStatusResponse;
  initialVerified?: boolean;
  onConfigured: (status: ConfigStatusResponse) => void;
  onContinueOffline?: () => void;
  onCancel?: () => void;
  isReconfigure?: boolean;
}

export const SetupWizard: React.FC<SetupWizardProps> = ({
  initialStatus,
  initialVerified = false,
  onConfigured,
  onContinueOffline,
  onCancel,
  isReconfigure = false,
}) => {
  const [status, setStatus] = useState<ConfigStatusResponse>(initialStatus);
  const [verified, setVerified] = useState<boolean>(initialVerified);

  const handleContinue = () => {
    if (status.configured && verified) {
      onConfigured(status);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full max-w-full bg-[#030816] hud-grid-bg overflow-y-auto overflow-x-hidden hud-scrollbar flex flex-col items-center p-3 sm:p-6 box-border">
      <ParticleField />

      <div className="my-auto relative z-10 w-full max-w-2xl min-h-0 hud-panel-elevated rounded-2xl p-4 sm:p-7 border border-cyan-400/35 space-y-5 box-border">
        {/* Header Branding */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-cyan-500/20">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                <Cpu className="h-5 w-5 text-cyan-300" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-wider text-white font-display">
                  J.A.R.V.I.S. CLASSIC
                </h1>
                <p className="text-xs font-mono tracking-widest text-cyan-300">
                  ADVANCED PERSONAL AI ASSISTANT · INITIAL CONFIGURATION
                </p>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] font-mono tracking-widest text-slate-400">
              POWERED BY ANANT MEDIA CREATIVE
            </p>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#050D22] border border-cyan-500/25 self-start sm:self-center shrink-0">
            <Lock className="h-4 w-4 text-cyan-300 shrink-0" />
            <div className="text-left sm:text-right">
              <div className="text-[10px] text-slate-400 font-mono">AI CORE STATUS</div>
              <div
                className={`text-xs font-mono font-semibold ${
                  status.configured && verified
                    ? 'text-emerald-400'
                    : status.configured
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                }`}
              >
                {status.configured && verified
                  ? 'CONNECTED & READY'
                  : status.configured
                    ? 'AWAITING VERIFICATION'
                    : 'SETUP REQUIRED'}
              </div>
            </div>
          </div>
        </div>

        {/* Restored Full Gemini API Configuration Card */}
        <GeminiApiConfigCard
          configStatus={status}
          apiVerified={verified}
          onStatusUpdated={(nextStatus, opts) => {
            setStatus(nextStatus);
            if (typeof opts?.verified === 'boolean') {
              setVerified(opts.verified);
            } else if (!nextStatus.configured) {
              setVerified(false);
            }
          }}
        />

        {/* Navigation / Continue Controls */}
        <div className="pt-3 border-t border-cyan-500/20 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {onContinueOffline && (
              <button
                type="button"
                onClick={onContinueOffline}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-700 bg-[#050D22] text-xs font-medium text-slate-200 hover:text-white hover:border-cyan-400/45 cursor-pointer whitespace-nowrap"
              >
                <WifiOff className="h-3.5 w-3.5 text-amber-300" />
                Continue in Offline Mode
              </button>
            )}

            {isReconfigure && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Back to Dashboard
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleContinue}
            disabled={!status.configured || !verified}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-xs sm:text-sm font-bold text-slate-950 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            Continue to JARVIS
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="text-center text-[10px] font-mono tracking-widest text-slate-500">
          J.A.R.V.I.S. CLASSIC · POWERED BY ANANT MEDIA CREATIVE · CREATED BY ANANT PRAJAPATI
        </div>
      </div>
    </div>
  );
};
