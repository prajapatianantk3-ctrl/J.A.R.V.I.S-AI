import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { jarvisApi } from '../services/api';
import type { ConfigStatusResponse, ConnectionTestResult } from '../types/jarvis';

export interface StartupStepState {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'success' | 'error';
  detail?: string;
}

interface StartupSequenceModalProps {
  onComplete: (result: {
    status: ConfigStatusResponse;
    verified: boolean;
    needsSetup: boolean;
  }) => void;
  onOpenApiSetup: () => void;
  onContinueOffline: () => void;
}

export const StartupSequenceModal: React.FC<StartupSequenceModalProps> = ({
  onComplete,
  onOpenApiSetup,
  onContinueOffline,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);

  const [phase, setPhase] = useState<'particles' | 'logo' | 'checks' | 'error' | 'ready'>('particles');
  const [progress, setProgress] = useState(12);
  const [steps, setSteps] = useState<StartupStepState[]>([
    { id: 'server', label: 'Connecting to Command Center Core', status: 'pending' },
    { id: 'api', label: 'Verifying Gemini AI Brain Connection', status: 'pending' },
    { id: 'voice', label: 'Checking Voice & Audio Subsystem', status: 'pending' },
    { id: 'core', label: 'Initializing 3D Holographic Core', status: 'pending' },
  ]);
  const [geminiSummary, setGeminiSummary] = useState<string>('Checking API credentials...');
  const [fatalError, setFatalError] = useState<{
    title: string;
    detail: string;
    errorCode?: string;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
    };
  }, []);

  const updateStep = useCallback(
    (id: string, status: StartupStepState['status'], detail?: string) => {
      setSteps((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status, detail } : s)),
      );
    },
    [],
  );

  // Ambient cyan particle background pinned behind scrollable card
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const total = 68;
    const particles = Array.from({ length: total }, (_, i) => {
      const angle = (i / total) * Math.PI * 2;
      const ringRadius = i % 3 === 0 ? 110 : i % 3 === 1 ? 165 : 220;
      return {
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        angle,
        ringRadius,
        speed: (i % 2 === 0 ? 1 : -1) * (0.004 + (i % 5) * 0.0015),
        size: 1.3 + (i % 3) * 0.6,
      };
    });

    const startedAt = performance.now();

    const draw = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;
      const t = (now - startedAt) / 1000;

      ctx.fillStyle = 'rgba(2, 5, 14, 0.36)';
      ctx.fillRect(0, 0, w, h);

      const converge = Math.min(1, t / 1.2);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.angle += p.speed;
        const tx = cx + Math.cos(p.angle) * p.ringRadius;
        const ty = cy + Math.sin(p.angle) * p.ringRadius;
        p.x += (tx - p.x) * (0.035 + converge * 0.07);
        p.y += (ty - p.y) * (0.035 + converge * 0.07);

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = i % 4 === 0 ? 'rgba(103, 232, 249, 0.85)' : 'rgba(14, 165, 233, 0.65)';
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const runStartupChecks = useCallback(async () => {
    const myRunId = ++runIdRef.current;
    const isStale = () => !mountedRef.current || runIdRef.current !== myRunId;

    setFatalError(null);
    setProgress(15);
    setGeminiSummary('Checking backend configuration...');
    setSteps([
      { id: 'server', label: 'Connecting to Command Center Core', status: 'pending' },
      { id: 'api', label: 'Verifying Gemini AI Brain Connection', status: 'pending' },
      { id: 'voice', label: 'Checking Voice & Audio Subsystem', status: 'pending' },
      { id: 'core', label: 'Initializing 3D Holographic Core', status: 'pending' },
    ]);

    setPhase('particles');
    await new Promise((r) => setTimeout(r, 380));
    if (isStale()) return;

    setPhase('logo');
    setProgress(28);
    await new Promise((r) => setTimeout(r, 320));
    if (isStale()) return;
    setPhase('checks');

    // Step 1: Check backend configuration status
    updateStep('server', 'running', 'Contacting backend server...');
    let status: ConfigStatusResponse;
    try {
      status = await jarvisApi.getConfigStatus();
      if (isStale()) return;
      updateStep('server', 'success', `Server online · Provider ${status.provider}`);
      setProgress(48);
    } catch (err) {
      if (isStale()) return;
      const msg = err instanceof Error ? err.message : 'Unable to reach JARVIS backend.';
      updateStep('server', 'error', msg);
      setGeminiSummary('Server unreachable');
      setPhase('error');
      setFatalError({
        title: 'Backend Connection Failed',
        detail: msg,
        errorCode: 'BACKEND_OFFLINE',
      });
      return;
    }

    // Step 2: If no API key is configured, automatically open Gemini API Setup
    if (!status.configured) {
      setGeminiSummary('No Gemini API key configured — opening API Setup');
      updateStep('api', 'success', 'API setup required — opening configuration screen');
      setProgress(100);
      await new Promise((r) => setTimeout(r, 320));
      if (isStale()) return;
      onComplete({ status, verified: false, needsSetup: true });
      return;
    }

    // Step 3: Verify stored Gemini credentials against official Gemini API
    setGeminiSummary(`Testing ${status.model}...`);
    updateStep('api', 'running', `Testing active model (${status.model})...`);
    let apiRes: ConnectionTestResult;
    try {
      apiRes = await jarvisApi.verifyActiveConnection(25000);
      if (isStale()) return;
      if (!apiRes.success) {
        updateStep('api', 'error', apiRes.message);
        setGeminiSummary(apiRes.message);
        setPhase('error');
        setFatalError({
          title: 'Gemini API Verification Failed',
          detail: `${apiRes.message}${apiRes.likelyCause ? ` (${apiRes.likelyCause})` : ''}`,
          errorCode: apiRes.errorCode,
        });
        return;
      }
      setGeminiSummary(`Connected (${apiRes.model} · ${apiRes.latencyMs} ms)`);
      updateStep('api', 'success', `Connected (${apiRes.model} · ${apiRes.latencyMs} ms)`);
      setProgress(76);
    } catch (err) {
      if (isStale()) return;
      const msg = err instanceof Error ? err.message : 'Failed to verify Gemini API connection.';
      updateStep('api', 'error', msg);
      setGeminiSummary(msg);
      setPhase('error');
      setFatalError({
        title: 'Gemini API Verification Failed',
        detail: msg,
        errorCode: 'VERIFICATION_ERROR',
      });
      return;
    }

    // Step 4: Audio & Speech Subsystem check
    updateStep('voice', 'running', 'Inspecting audio & microphone interfaces...');
    const hasAudioCtx =
      typeof window !== 'undefined' &&
      ('AudioContext' in window || 'webkitAudioContext' in window);
    const hasMedia =
      typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.enumerateDevices);
    let audioDetail = hasAudioCtx ? 'Web Audio ready' : 'Limited audio output';
    if (hasMedia) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const micCount = devices.filter((d) => d.kind === 'audioinput').length;
        audioDetail = `${micCount} microphone input${micCount === 1 ? '' : 's'} detected`;
      } catch {
        audioDetail = 'Audio subsystem ready (grant mic access when speaking)';
      }
    }
    if (isStale()) return;
    updateStep('voice', 'success', audioDetail);
    setProgress(90);

    // Step 5: WebGL 3D Core readiness check
    updateStep('core', 'running', 'Validating WebGL 3D holographic pipeline...');
    let webglOk = false;
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      webglOk = Boolean(gl);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webglOk = false;
    }
    if (isStale()) return;
    updateStep(
      'core',
      'success',
      webglOk ? 'WebGL 3D AI Face & Particle Orb ready' : 'Software canvas mode ready',
    );
    setProgress(100);
    setPhase('ready');

    await new Promise((r) => setTimeout(r, 340));
    if (isStale()) return;
    onComplete({ status, verified: true, needsSetup: false });
  }, [onComplete, updateStep]);

  useEffect(() => {
    void runStartupChecks();
  }, [runStartupChecks]);

  return (
    <div
      className="fixed inset-0 z-50 min-h-[100dvh] w-full max-w-full bg-[#02050E] overflow-y-auto overflow-x-hidden hud-scrollbar select-none box-border"
      role="dialog"
      aria-label="JARVIS Classic Startup Sequence"
    >
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />

      <div className="relative z-10 min-h-[100dvh] w-full flex flex-col items-center p-3 sm:p-6 box-border">
        <div className="my-auto w-full max-w-xl min-h-0 rounded-2xl bg-[#040B1D]/92 border border-cyan-500/30 p-4 sm:p-6 shadow-2xl flex flex-col gap-3.5 sm:gap-4 box-border">
          {/* Compact Inline Holographic Logo & Branding */}
          <div className="flex flex-col sm:flex-row items-center gap-3.5 text-center sm:text-left pb-3 border-b border-cyan-500/20">
            <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0 flex items-center justify-center rounded-2xl bg-cyan-500/10 border border-cyan-400/45 shadow-[0_0_24px_rgba(34,211,238,0.28)]">
              <div className="absolute inset-1.5 rounded-xl border border-dashed border-cyan-300/50 animate-[spin_10s_linear_infinite]" />
              <Cpu className="h-7 w-7 text-cyan-300 relative z-10" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-mono tracking-[0.26em] text-cyan-300">
                SYSTEM INITIALIZATION
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-bold tracking-[0.16em] text-white">
                J.A.R.V.I.S. CLASSIC
              </h1>
              <p className="text-[11px] font-mono tracking-[0.18em] text-cyan-200">
                ADVANCED PERSONAL AI ASSISTANT
              </p>
              <p className="text-[10px] font-mono tracking-[0.22em] text-slate-400 mt-0.5">
                POWERED BY ANANT MEDIA CREATIVE
              </p>
            </div>
          </div>

          {/* System Initialization Progress + Gemini API Status Readout */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className={phase === 'error' ? 'text-rose-300 font-semibold' : 'text-cyan-300'}>
                {phase === 'error'
                  ? 'INITIALIZATION HALTED'
                  : phase === 'ready'
                    ? 'ALL SYSTEMS ONLINE'
                    : 'INITIALIZING MODULES'}
              </span>
              <span className="tabular-nums text-cyan-200 font-semibold">{progress}%</span>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-900 border border-cyan-500/30 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  phase === 'error'
                    ? 'bg-rose-500'
                    : 'bg-gradient-to-r from-sky-500 via-cyan-400 to-teal-300'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#030816] border border-cyan-500/20 text-[11px] font-mono">
              <span className="text-slate-400">Gemini API Status:</span>
              <span
                className={`font-semibold break-words ${
                  phase === 'error'
                    ? 'text-rose-300'
                    : phase === 'ready' || progress >= 76
                      ? 'text-emerald-300'
                      : 'text-cyan-200'
                }`}
              >
                {geminiSummary}
              </span>
            </div>
          </div>

          {/* Step Diagnostics */}
          <div className="rounded-xl bg-[#030816]/90 border border-cyan-500/25 p-3 sm:p-3.5 space-y-2 text-left">
            {steps.map((step) => (
              <div key={step.id} className="flex items-start gap-2.5 text-xs min-w-0">
                {step.status === 'running' ? (
                  <Loader2 className="h-4 w-4 text-cyan-300 animate-spin shrink-0 mt-0.5" />
                ) : step.status === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : step.status === 'error' ? (
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <span className="h-2 w-2 rounded-full bg-slate-600 shrink-0 mt-1.5 ml-1 mr-1" />
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={`font-medium ${
                      step.status === 'error'
                        ? 'text-rose-200'
                        : step.status === 'success'
                          ? 'text-slate-100'
                          : 'text-slate-300'
                    }`}
                  >
                    {step.label}
                  </div>
                  {step.detail && (
                    <div className="text-[11px] font-mono text-slate-400 break-words mt-0.5">
                      {step.detail}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Error Recovery Panel */}
          {fatalError && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-500/50 p-3.5 text-left space-y-2.5">
              <div className="flex items-start gap-2.5 text-rose-100">
                <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-semibold">{fatalError.title}</div>
                  <p className="text-xs text-rose-200/90 leading-relaxed break-words">
                    {fatalError.detail}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Always-Accessible Quick Actions Inside Visible Screen Area */}
          <div className="pt-2 border-t border-cyan-500/20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenApiSetup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>API Setup</span>
              </button>

              <button
                type="button"
                onClick={() => void runStartupChecks()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  phase === 'error'
                    ? 'bg-rose-500 hover:bg-rose-400 text-slate-950'
                    : 'bg-[#09183B] border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/20'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry Connection</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onContinueOffline}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-[#030816] text-xs font-medium text-slate-200 hover:text-white hover:border-cyan-400/45 cursor-pointer whitespace-nowrap"
            >
              <WifiOff className="h-3.5 w-3.5 text-amber-300" />
              <span>Continue in Offline Mode</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
