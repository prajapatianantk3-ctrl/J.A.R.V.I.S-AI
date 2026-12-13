import {
  Activity,
  BookOpen,
  Bot,
  Brain,
  Calendar,
  CheckSquare,
  CloudSun,
  Cpu,
  Eye,
  GitBranch,
  Languages,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Music,
  Newspaper,
  Sliders,
  Terminal,
  Video,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import type { CoreState, NavSection, VoiceLanguage } from '../types/jarvis';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  coreState: CoreState;
  audioLevel: number;
  isMicActive: boolean;
  isMuted: boolean;
  voiceLanguage: VoiceLanguage;
  voiceSensitivity: number;
  volume: number;
  onToggleMic: () => void;
  onVoiceLanguageChange: (lang: VoiceLanguage) => void;
  onVoiceSensitivityChange: (val: number) => void;
  onVolumeChange: (val: number) => void;
  onTestVoice: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  assistantName?: string;
  accentColor?: string;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'command-center', label: 'Command Center', icon: LayoutDashboard },
  { id: 'video-studio', label: 'AI Video Studio', icon: Video },
  { id: 'india-news', label: 'India Live News', icon: Newspaper },
  { id: 'gujarat-news', label: 'Gujarat Live News', icon: MapPin },
  { id: 'weather', label: 'Weather Intel', icon: CloudSun },
  { id: 'system-monitor', label: 'PC Monitor', icon: Activity },
  { id: 'music-center', label: 'Devotional Audio', icon: Music },
  { id: 'commands', label: 'Command Catalog', icon: Terminal },
  { id: 'ai-core', label: 'AI Core', icon: Cpu },
  { id: 'agents', label: 'Agents', icon: Bot },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
  { id: 'knowledge-base', label: 'Knowledge Base', icon: BookOpen },
  { id: 'tools-skills', label: 'Tools & Skills', icon: Wrench },
  { id: 'workflows', label: 'Workflows', icon: GitBranch },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  coreState,
  audioLevel,
  isMicActive,
  isMuted,
  voiceLanguage,
  voiceSensitivity,
  volume,
  onToggleMic,
  onVoiceLanguageChange,
  onVoiceSensitivityChange,
  onVolumeChange,
  onTestVoice,
  focusMode,
  onToggleFocusMode,
  mobileOpen,
  onCloseMobile,
  assistantName = 'J.A.R.V.I.S.',
  accentColor = '#22D3EE',
}) => {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const levelRef = useRef(audioLevel);
  const stateRef = useRef(coreState);
  const accentRef = useRef(accentColor);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    stateRef.current = coreState;
  }, [coreState]);

  useEffect(() => {
    accentRef.current = accentColor;
  }, [accentColor]);

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const renderWave = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const active = stateRef.current === 'listening' || stateRef.current === 'speaking';
      const amp = active
        ? Math.max(0.28, levelRef.current)
        : stateRef.current === 'thinking'
          ? 0.24
          : 0.08;
      phase += active ? 0.19 : 0.05;

      const bars = 32;
      const gap = w / bars;
      for (let i = 0; i < bars; i++) {
        const norm = i / bars;
        const env = Math.sin(norm * Math.PI);
        const val =
          (Math.sin(phase + i * 0.52) * 0.5 + 0.5) * amp * env * (h * 0.86) + 3;
        const barH = Math.min(h - 4, Math.max(3, val));
        const x = i * gap + gap * 0.22;
        const y = (h - barH) / 2;

        ctx.fillStyle =
          stateRef.current === 'thinking'
            ? '#F59E0B'
            : stateRef.current === 'error'
              ? '#F43F5E'
              : stateRef.current === 'speaking'
                ? '#38BDF8'
                : accentRef.current;
        ctx.fillRect(x, y, Math.max(2, gap * 0.48), barH);
      }
      rafId = requestAnimationFrame(renderWave);
    };

    renderWave();
    return () => cancelAnimationFrame(rafId);
  }, []);

  const listeningLabel =
    coreState === 'listening'
      ? 'LISTENING'
      : coreState === 'thinking'
        ? 'THINKING'
        : coreState === 'speaking'
          ? 'SPEAKING'
          : isMuted
            ? 'MIC MUTED'
            : 'STANDBY';

  const content = (
    <aside
      className="flex flex-col h-full w-[268px] border-r hud-border-subtle select-none"
      style={{ backgroundColor: 'rgba(var(--j-panel-rgb), 0.95)' }}
    >
      {/* Brand Lockup */}
      <div className="px-5 py-4 border-b hud-border-subtle flex items-center justify-between shrink-0">
        <div className="min-w-0">
          <div className="text-base font-bold tracking-[0.15em] text-white font-display truncate">
            {assistantName === 'JARVIS Classic' ? 'J.A.R.V.I.S. CLASSIC' : assistantName.toUpperCase()}
          </div>
          <div className="text-[10px] font-mono tracking-wider hud-text-accent opacity-85 whitespace-nowrap">
            ADVANCED AI COMMAND CENTER
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 overflow-y-auto hud-scrollbar px-3 py-2.5 space-y-0.5 min-h-[180px]"
        aria-label="Primary"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'hud-text-accent border hud-border-subtle bg-white/10'
                  : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? 'hud-text-accent' : 'text-slate-400'}`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Enlarged Lower Left VOICE STATUS PANEL */}
      <div className="p-3.5 border-t hud-border-subtle shrink-0">
        <div className="rounded-2xl hud-panel-elevated p-3.5 space-y-3 border border-cyan-400/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-semibold tracking-widest hud-text-accent">
              VOICE STATUS PANEL
            </span>
            <span
              className={`text-[10px] font-mono font-bold ${
                coreState === 'listening'
                  ? 'text-cyan-300'
                  : coreState === 'speaking'
                    ? 'text-emerald-300'
                    : coreState === 'thinking'
                      ? 'text-amber-300'
                      : 'text-slate-400'
              }`}
            >
              {listeningLabel}
            </span>
          </div>

          {/* Large Microphone Indicator + Listening / Speaking Callout */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={isMicActive ? 'Turn microphone off' : 'Turn microphone on'}
              className={`relative h-12 w-12 rounded-2xl border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                isMicActive
                  ? 'bg-cyan-400/20 border-cyan-300 text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.5)]'
                  : coreState === 'speaking'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.45)]'
                    : 'bg-[#030816] hud-border-subtle text-slate-400 hover:text-cyan-200'
              }`}
            >
              {isMicActive && (
                <span className="absolute inset-0 rounded-2xl border border-cyan-300/60 animate-ping" />
              )}
              {isMicActive ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {coreState === 'speaking'
                  ? `${assistantName} Speaking`
                  : isMicActive
                    ? 'Microphone Listening'
                    : 'Voice Engine Ready'}
              </div>
              <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                {isMicActive
                  ? 'Live transcription active'
                  : isMuted
                    ? 'Input muted by operator'
                    : 'Click orb or Ctrl+Space'}
              </div>
            </div>
          </div>

          {/* Taller Cyan Voice Waveform */}
          <canvas
            ref={waveCanvasRef}
            width={220}
            height={54}
            className="w-full h-14 rounded-xl border hud-border-subtle"
            style={{ backgroundColor: 'var(--j-bg)' }}
            aria-label="Live voice waveform"
          />

          {/* Voice Sensitivity & Volume Sliders */}
          <div className="space-y-2 text-[11px] font-mono">
            <div>
              <div className="flex items-center justify-between text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Sliders className="h-3 w-3 hud-text-accent" />
                  Sensitivity
                </span>
                <span className="hud-text-accent tabular-nums">
                  {voiceSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={voiceSensitivity}
                onChange={(e) => onVoiceSensitivityChange(Number(e.target.value))}
                aria-label="Voice sensitivity"
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="h-3 w-3 hud-text-accent" />
                  Volume
                </span>
                <span className="hud-text-accent tabular-nums">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Voice volume"
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          {/* Language + Test Voice Row */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                onVoiceLanguageChange(
                  voiceLanguage === 'auto'
                    ? 'en'
                    : voiceLanguage === 'en'
                      ? 'hi'
                      : voiceLanguage === 'hi'
                        ? 'gu'
                        : 'auto',
                )
              }
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-[#030816] border hud-border-subtle text-[11px] font-mono hud-text-accent hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              <Languages className="h-3 w-3 shrink-0" />
              <span>
                {voiceLanguage === 'auto'
                  ? 'EN/HI/GU'
                  : voiceLanguage === 'hi'
                    ? 'Hindi'
                    : voiceLanguage === 'gu'
                      ? 'Gujarati'
                      : 'English'}
              </span>
            </button>

            <button
              type="button"
              onClick={onTestVoice}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-[#030816] border hud-border-subtle text-[11px] font-mono text-cyan-200 hover:border-cyan-400 cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="h-3 w-3 shrink-0" />
              <span>Voice Test</span>
            </button>
          </div>

          {/* Mic ON/OFF + Focus Mode */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleMic}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isMicActive
                  ? 'hud-btn-primary font-semibold'
                  : 'bg-white/5 border hud-border-subtle hud-text-accent hover:bg-white/10'
              }`}
            >
              {isMicActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>{isMicActive ? 'Mic ON' : 'Mic OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFocusMode}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                focusMode
                  ? 'hud-btn-primary font-semibold'
                  : 'bg-white/5 border hud-border-subtle text-slate-200 hover:bg-white/10'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{focusMode ? 'Exit Focus' : 'Focus Mode'}</span>
            </button>
          </div>
        </div>

        <div className="mt-2.5 text-center text-[10px] tracking-wider text-slate-500">
          POWERED BY ANANT MEDIA CREATIVE
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block shrink-0 h-screen sticky top-0 z-30">{content}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
