import {
  Activity,
  AlertTriangle,
  Battery,
  Cpu,
  HardDrive,
  Monitor,
  Network,
  RefreshCw,
  Server,
  Thermometer,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { jarvisApi } from '../services/api';
import { fetchCompanionTelemetry } from '../services/commandEngine';
import type { SystemMetrics } from '../types/jarvis';

interface SystemMonitorViewProps {
  initialMetrics: SystemMetrics | null;
  companionUrl: string;
  accentColor?: string;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes < 0) return 'Not Available';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}h ${m}m ${s}s`;
}

export const SystemMonitorView: React.FC<SystemMonitorViewProps> = ({
  initialMetrics,
  companionUrl,
  accentColor = '#22D3EE',
}) => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(initialMetrics);
  const [companionMetrics, setCompanionMetrics] = useState<SystemMetrics | null>(null);
  const [sourceMode, setSourceMode] = useState<'host-server' | 'desktop-companion'>('host-server');
  const [loading, setLoading] = useState(false);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [hostRes, compRes] = await Promise.all([
        jarvisApi.getSystemMetrics().catch(() => null),
        fetchCompanionTelemetry(companionUrl),
      ]);
      if (hostRes) setMetrics(hostRes);
      setCompanionMetrics(compRes);
    } finally {
      setLoading(false);
    }
  }, [companionUrl]);

  useEffect(() => {
    void refreshAll();
    const timer = window.setInterval(() => {
      void refreshAll();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refreshAll]);

  const active = sourceMode === 'desktop-companion' && companionMetrics ? companionMetrics : metrics;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="hud-panel-elevated rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
            <Activity className="h-5 w-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-display font-bold tracking-wider text-white">
              LIVE PC & SYSTEM MONITOR
            </h2>
            <p className="text-xs font-mono text-slate-400">
              Real-time CPU, RAM, Disk, Network, Temperature, Battery & Running Processes (zero simulated data)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#030816] border hud-border-subtle p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setSourceMode('host-server')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                sourceMode === 'host-server'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Host Server
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('desktop-companion')}
              disabled={!companionMetrics}
              title={
                companionMetrics
                  ? 'View telemetry from Desktop Companion'
                  : 'Start desktop-companion/companion-server.mjs to read local Windows/PC sensors'
              }
              className={`px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-45 ${
                sourceMode === 'desktop-companion'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Desktop Companion {companionMetrics ? '●' : '(Offline)'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#050E24] border hud-border-subtle text-xs text-cyan-200 hover:border-cyan-400 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Automatic Threshold Alerts */}
      {active && active.alerts.length > 0 && (
        <div className="space-y-2">
          {active.alerts.map((alertMsg, i) => (
            <div
              key={i}
              className="hud-panel rounded-xl p-3.5 border border-amber-500/50 bg-amber-950/40 flex items-center gap-2.5 text-xs text-amber-200"
            >
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="font-semibold">{alertMsg}</span>
            </div>
          ))}
        </div>
      )}

      {/* Telemetry Cards */}
      {active ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* CPU */}
            <div className="hud-panel rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 hud-text-accent">
                  <Cpu className="h-4 w-4" />
                  CPU USAGE
                </span>
                <span className="text-slate-400">{active.cpuCores} Cores</span>
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {active.serverCpuLoadPercent !== null
                  ? `${active.serverCpuLoadPercent}%`
                  : 'Not Available'}
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${active.serverCpuLoadPercent ?? 0}%`,
                    backgroundColor:
                      (active.serverCpuLoadPercent ?? 0) >= 85 ? '#f59e0b' : accentColor,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400 truncate">{active.cpuModel}</div>
            </div>

            {/* RAM */}
            <div className="hud-panel rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 hud-text-accent">
                  <Server className="h-4 w-4" />
                  RAM USAGE
                </span>
                <span className="text-slate-400">{active.serverRamPercent}%</span>
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {formatBytes(active.serverRamUsedBytes)}
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${active.serverRamPercent}%`,
                    backgroundColor: active.serverRamPercent >= 85 ? '#f59e0b' : accentColor,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Total Capacity: {formatBytes(active.serverRamTotalBytes)}
              </div>
            </div>

            {/* Disk */}
            <div className="hud-panel rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 hud-text-accent">
                  <HardDrive className="h-4 w-4" />
                  DISK SPACE
                </span>
                <span className="text-slate-400">
                  {active.diskPercent !== null ? `${active.diskPercent}%` : '—'}
                </span>
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {active.diskUsedBytes !== null ? formatBytes(active.diskUsedBytes) : 'Not Available'}
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${active.diskPercent ?? 0}%`,
                    backgroundColor: (active.diskPercent ?? 0) >= 90 ? '#ef4444' : accentColor,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Total Volume: {formatBytes(active.diskTotalBytes)}
              </div>
            </div>

            {/* Network Activity */}
            <div className="hud-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono hud-text-accent">
                <Network className="h-4 w-4" />
                NETWORK ACTIVITY
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle">
                  <div className="text-[10px] text-slate-400">DOWNLOAD (RX)</div>
                  <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                    {active.networkRxKbps !== null ? `${active.networkRxKbps} KB/s` : 'Not Available'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle">
                  <div className="text-[10px] text-slate-400">UPLOAD (TX)</div>
                  <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                    {active.networkTxKbps !== null ? `${active.networkTxKbps} KB/s` : 'Not Available'}
                  </div>
                </div>
              </div>
            </div>

            {/* CPU Temperature */}
            <div className="hud-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono hud-text-accent">
                <Thermometer className="h-4 w-4" />
                CPU TEMPERATURE
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {active.cpuTempC !== null ? `${active.cpuTempC.toFixed(1)} °C` : 'Not Available'}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                {active.cpuTempC !== null
                  ? 'Thermal sensor active'
                  : 'Hardware thermal sensor not exposed in this environment'}
              </div>
            </div>

            {/* Battery Status */}
            <div className="hud-panel rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-mono hud-text-accent">
                <Battery className="h-4 w-4" />
                BATTERY STATUS
              </div>
              <div className="text-2xl font-display font-bold text-white tabular-nums">
                {active.batteryPercent !== null
                  ? `${active.batteryPercent}%${active.batteryCharging ? ' ⚡' : ''}`
                  : 'Not Available'}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Platform: {active.platform} · Uptime: {formatUptime(active.serverUptimeSec)}
              </div>
            </div>
          </div>

          {/* Running Processes */}
          <div className="hud-panel rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-mono hud-text-accent">
                <Monitor className="h-4 w-4" />
                <span>TOP RUNNING PROCESSES</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Source: {active.source} · {new Date(active.timestamp).toLocaleTimeString()}
              </span>
            </div>

            {!active.runningProcesses || active.runningProcesses.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#030816] border hud-border-subtle text-xs text-slate-400 font-mono">
                Not Available (process table not exposed on this OS target)
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="text-slate-400 border-b hud-border-subtle">
                      <th className="py-2 pr-3">PID</th>
                      <th className="py-2 pr-3">PROCESS</th>
                      <th className="py-2 pr-3 text-right">CPU %</th>
                      <th className="py-2 text-right">MEM %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {active.runningProcesses.map((proc) => (
                      <tr key={proc.pid} className="text-slate-200">
                        <td className="py-2 pr-3 text-slate-400 tabular-nums">{proc.pid}</td>
                        <td className="py-2 pr-3 font-medium text-white truncate max-w-[220px]">
                          {proc.name}
                        </td>
                        <td className="py-2 pr-3 text-right hud-text-accent tabular-nums">
                          {proc.cpuPercent !== null ? `${proc.cpuPercent}%` : '—'}
                        </td>
                        <td className="py-2 text-right text-slate-300 tabular-nums">
                          {proc.memPercent !== null ? `${proc.memPercent}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="hud-panel rounded-2xl p-8 text-center text-xs text-slate-400 font-mono">
          Loading real system metrics...
        </div>
      )}
    </div>
  );
};
