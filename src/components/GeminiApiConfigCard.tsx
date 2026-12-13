import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { jarvisApi } from '../services/api';
import type { ConfigStatusResponse, ConnectionTestResult, GeminiModelId } from '../types/jarvis';

export const GEMINI_MODEL_OPTIONS: Array<{ id: GeminiModelId; label: string; note: string }> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Fast & Capable)',
    note: 'Recommended default for voice, chat, and real-time agents',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Advanced Reasoning)',
    note: 'Best for complex coding, math, and multi-step planning (paid key)',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Deep Architecture)',
    note: 'Deep root-cause reasoning and security analysis (paid key)',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon (Balanced)',
    note: 'High-capability reasoning model (paid key)',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    note: 'Ultra-low latency lightweight text operations',
  },
];

interface GeminiApiConfigCardProps {
  configStatus: ConfigStatusResponse;
  apiVerified: boolean;
  onStatusUpdated: (
    nextStatus: ConfigStatusResponse,
    options?: { verified?: boolean; testResult?: ConnectionTestResult },
  ) => void;
  compact?: boolean;
}

export const GeminiApiConfigCard: React.FC<GeminiApiConfigCardProps> = ({
  configStatus,
  apiVerified,
  onStatusUpdated,
  compact = false,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState<GeminiModelId>(configStatus.model || 'gemini-4-hydrogen');
  const [useServerEnv, setUseServerEnv] = useState(false);
  const [timeoutMs, setTimeoutMs] = useState<number>(25000);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    setModel(configStatus.model || 'gemini-4-hydrogen');
  }, [configStatus.model]);

  const hasTypedKey = apiKey.trim().length > 0;
  const canUseExistingSavedKey = configStatus.configured && !hasTypedKey && !useServerEnv;

  const handleTestConnection = async (forceServerEnv = useServerEnv) => {
    setValidationError(null);
    setStatusNotice(null);

    if (!forceServerEnv && !hasTypedKey && !configStatus.configured) {
      setValidationError('Please enter your Gemini API key before testing the connection.');
      return;
    }

    setTesting(true);
    setTestResult(null);
    const result = await jarvisApi.testConnection({
      apiKey: forceServerEnv ? undefined : hasTypedKey ? apiKey.trim() : undefined,
      model,
      useServerEnv: forceServerEnv,
      useSavedKey: !forceServerEnv && !hasTypedKey && configStatus.configured,
      timeoutMs,
    });
    setTesting(false);
    setTestResult(result);

    if (canUseExistingSavedKey && !hasTypedKey && model === configStatus.model) {
      onStatusUpdated(configStatus, { verified: result.success, testResult: result });
    }
  };

  const handleSaveConfiguration = async () => {
    setValidationError(null);
    setStatusNotice(null);

    if (!useServerEnv && !hasTypedKey && !configStatus.configured) {
      setValidationError('Gemini API key cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      const res = await jarvisApi.saveConfig({
        apiKey: useServerEnv ? undefined : hasTypedKey ? apiKey.trim() : undefined,
        model,
        useServerEnv,
        useSavedKey: !useServerEnv && !hasTypedKey && configStatus.configured,
        timeoutMs,
      });
      setTestResult(res.verification);
      setApiKey('');
      setShowKey(false);
      setStatusNotice('API key encrypted and saved securely on server.');
      onStatusUpdated(res.status, { verified: true, testResult: res.verification });
    } catch (err) {
      const e = err as Error & { likelyCause?: string; errorCode?: string };
      setTestResult({
        success: false,
        model,
        latencyMs: 0,
        message: e.message || 'Unable to verify and save configuration.',
        likelyCause: e.likelyCause,
        errorCode: e.errorCode,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveApiKey = async () => {
    setValidationError(null);
    setStatusNotice(null);
    setTestResult(null);
    setRemoving(true);
    try {
      const cleared = await jarvisApi.resetConfig();
      setApiKey('');
      setUseServerEnv(false);
      setStatusNotice('Stored Gemini API key removed. Enter a new key below to reconnect.');
      onStatusUpdated(cleared, { verified: false });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to remove stored API configuration.',
      );
    } finally {
      setRemoving(false);
    }
  };

  const derivedStatus = (() => {
    if (testing) {
      return { label: 'VERIFYING CONNECTION...', tone: 'text-cyan-300 border-cyan-500/35 bg-cyan-950/30' };
    }
    if (testResult?.success) {
      return { label: 'CONNECTED', tone: 'text-emerald-300 border-emerald-500/45 bg-emerald-950/40' };
    }
    if (testResult && !testResult.success) {
      const codeMap: Record<string, string> = {
        TIMEOUT: 'CONNECTION TIMED OUT',
        API_KEY_INVALID: 'INVALID API KEY',
        PERMISSION_DENIED: 'PERMISSION DENIED',
        RESOURCE_EXHAUSTED: 'RATE LIMIT / QUOTA',
        MODEL_NOT_FOUND: 'MODEL UNAVAILABLE',
        SERVICE_UNAVAILABLE: 'SERVER ERROR',
        NETWORK_ERROR: 'NETWORK ERROR',
      };
      return {
        label: codeMap[testResult.errorCode || ''] || 'CONNECTION FAILED',
        tone: 'text-rose-300 border-rose-500/45 bg-rose-950/40',
      };
    }
    if (configStatus.configured && apiVerified) {
      return { label: 'CONNECTED', tone: 'text-emerald-300 border-emerald-500/45 bg-emerald-950/40' };
    }
    if (configStatus.configured) {
      return { label: 'UNVERIFIED / ATTENTION', tone: 'text-amber-300 border-amber-500/45 bg-amber-950/35' };
    }
    return { label: 'NOT CONFIGURED', tone: 'text-slate-300 border-slate-600/60 bg-slate-900/70' };
  })();

  return (
    <section
      aria-label="Gemini API Configuration"
      className={`rounded-xl bg-[#050E24]/95 border border-cyan-500/30 ${
        compact ? 'p-4 space-y-3.5' : 'p-4 sm:p-5 space-y-4'
      } min-w-0`}
    >
      {/* Header + Connection Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cyan-500/20">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-cyan-300 shrink-0" />
            <h3 className="text-xs sm:text-sm font-mono font-bold tracking-widest text-white">
              GEMINI API CONFIGURATION
            </h3>
          </div>
          <p className="text-[11px] font-mono text-slate-400 mt-1">
            Provider: Google Gemini · Current Model:{' '}
            <span className="text-cyan-200 font-semibold">{configStatus.model}</span>
            {configStatus.configured && configStatus.keyMask
              ? ` · Stored Key: ${configStatus.keyMask}`
              : ' · No API Key Saved'}
          </p>
        </div>

        <div className={`px-3 py-1.5 rounded-lg border text-[11px] font-mono font-semibold shrink-0 ${derivedStatus.tone}`}>
          STATUS: {derivedStatus.label}
        </div>
      </div>

      {/* Model & Timeout Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 min-w-0">
          <label
            htmlFor="gemini-model-select"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Change Model (Current: {configStatus.model})
          </label>
          <select
            id="gemini-model-select"
            value={model}
            onChange={(e) => {
              setModel(e.target.value as GeminiModelId);
              setTestResult(null);
              setStatusNotice(null);
            }}
            className="w-full px-3 py-2.5 rounded-lg bg-[#030816] border border-cyan-500/30 text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-400"
          >
            {GEMINI_MODEL_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-400">
            {GEMINI_MODEL_OPTIONS.find((m) => m.id === model)?.note}
          </p>
        </div>

        <div className="min-w-0">
          <label
            htmlFor="gemini-timeout-select"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Request Timeout
          </label>
          <select
            id="gemini-timeout-select"
            value={timeoutMs}
            onChange={(e) => setTimeoutMs(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-lg bg-[#030816] border border-cyan-500/30 text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-400"
          >
            <option value={15000}>15 seconds</option>
            <option value={25000}>25 seconds (Default)</option>
            <option value={45000}>45 seconds (Slow Network)</option>
          </select>
          <p className="mt-1 text-[11px] text-slate-400">Configurable verification limit</p>
        </div>
      </div>

      {/* API Key Password Input + Show/Hide */}
      <div className="space-y-2 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="gemini-api-key-input" className="block text-xs font-medium text-slate-300">
            {configStatus.configured ? 'Update Gemini API Key' : 'Gemini API Key'}
          </label>
          {configStatus.envAvailable && (
            <button
              type="button"
              onClick={() => {
                const next = !useServerEnv;
                setUseServerEnv(next);
                setValidationError(null);
                setTestResult(null);
                setStatusNotice(null);
              }}
              className="text-xs text-cyan-300 hover:text-cyan-200 underline underline-offset-4 cursor-pointer"
            >
              {useServerEnv ? 'Enter key manually' : 'Use pre-configured server key'}
            </button>
          )}
        </div>

        {!useServerEnv ? (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <KeyRound className="h-4 w-4 text-cyan-400/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setValidationError(null);
                  setTestResult(null);
                  setStatusNotice(null);
                }}
                placeholder={
                  configStatus.configured
                    ? `Saved key (${configStatus.keyMask ?? 'Encrypted'}) — enter new key to replace`
                    : 'Enter your Google Gemini API key (e.g. AIza...)'
                }
                autoComplete="off"
                spellCheck={false}
                className="w-full pl-9 pr-10 py-2.5 rounded-lg bg-[#030816] border border-cyan-500/35 text-xs sm:text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API Key' : 'Show API Key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-cyan-300 cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#030816] border border-cyan-500/30 text-xs font-medium text-slate-200 hover:text-cyan-200 hover:border-cyan-400 cursor-pointer shrink-0 whitespace-nowrap"
            >
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showKey ? 'Hide API Key' : 'Show API Key'}</span>
            </button>
          </div>
        ) : (
          <div className="px-3.5 py-2.5 rounded-lg bg-cyan-950/35 border border-cyan-400/35 text-xs text-cyan-200 flex items-center justify-between gap-2">
            <span>Using secure server-side environment credential (never exposed to browser)</span>
            <span className="font-mono text-[11px] text-cyan-300 shrink-0">SERVER SECRET</span>
          </div>
        )}

        <p className="text-[11px] text-slate-400">
          API keys are encrypted server-side with AES-256-GCM and never stored in browser storage or logged.
        </p>
      </div>

      {/* Feedback Banners */}
      {validationError && (
        <div className="rounded-xl bg-amber-950/40 border border-amber-500/45 p-3 flex items-start gap-2.5 text-xs text-amber-100">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {statusNotice && !testResult?.success && (
        <div className="rounded-xl bg-cyan-950/40 border border-cyan-500/40 p-3 flex items-start gap-2.5 text-xs text-cyan-100">
          <ShieldCheck className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
          <span>{statusNotice}</span>
        </div>
      )}

      {testResult?.success && (
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-400/50 p-3.5 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs sm:text-sm font-mono font-bold tracking-wide text-emerald-300">
              GEMINI CONNECTION SUCCESSFUL
            </div>
            <div className="text-xs font-mono text-emerald-200">
              GEMINI AI BRAIN CONNECTED · JARVIS IS READY
            </div>
            <div className="text-[11px] font-mono text-slate-300">
              Model: {testResult.model} · Response Latency: {testResult.latencyMs} ms
            </div>
          </div>
        </div>
      )}

      {testResult && !testResult.success && (
        <div className="rounded-xl bg-rose-950/45 border border-rose-500/50 p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-rose-200">
                {testResult.message}
              </div>
              {testResult.likelyCause && (
                <p className="text-xs text-rose-200/85 mt-1 leading-relaxed">
                  Likely cause: {testResult.likelyCause}
                </p>
              )}
              {testResult.errorCode && (
                <div className="mt-1 text-[10px] font-mono text-rose-300/80">
                  ERROR CODE: {testResult.errorCode}
                </div>
              )}
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/45 text-xs font-medium text-rose-100 hover:bg-rose-500/30 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
              Retry Connection
            </button>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="pt-2 border-t border-cyan-500/20 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleTestConnection()}
            disabled={testing || saving || removing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#09183B] border border-cyan-400/45 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            Test Connection
          </button>

          <button
            type="button"
            onClick={() => void handleSaveConfiguration()}
            disabled={
              testing || saving || removing || (!useServerEnv && !hasTypedKey && !configStatus.configured)
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
            {hasTypedKey || !configStatus.configured ? 'Save API Key' : 'Save Model & Verify'}
          </button>
        </div>

        {configStatus.configured && (
          <button
            type="button"
            onClick={() => void handleRemoveApiKey()}
            disabled={testing || saving || removing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-950/45 border border-rose-500/45 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
          >
            {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Remove API Key
          </button>
        )}
      </div>
    </section>
  );
};
