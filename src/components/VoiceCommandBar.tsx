import {
  Hand,
  Keyboard,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import type { CoreState } from '../types/jarvis';

interface VoiceCommandBarProps {
  coreState: CoreState;
  isMicActive: boolean;
  isMuted: boolean;
  isStreaming: boolean;
  voiceReplyEnabled: boolean;
  volume: number;
  language: 'auto' | 'en' | 'hi';
  gestureEnabled: boolean;
  airKeyboardOpen: boolean;
  voiceError: string | null;
  assistantName: string;
  inputValue: string;
  onInputChange: (val: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onTalkClick: () => void;
  onToggleMute: () => void;
  onStopSpeaking: () => void;
  onToggleVoiceReply: () => void;
  onVolumeChange: (val: number) => void;
  onLanguageChange: (lang: 'auto' | 'en' | 'hi') => void;
  onToggleGesture: () => void;
  onToggleAirKeyboard: () => void;
  onSubmitCommand: (prompt: string) => Promise<void>;
}

export const VoiceCommandBar: React.FC<VoiceCommandBarProps> = ({
  coreState,
  isMicActive,
  isMuted,
  isStreaming,
  voiceReplyEnabled,
  volume,
  language,
  gestureEnabled,
  airKeyboardOpen,
  voiceError,
  assistantName,
  inputValue,
  onInputChange,
  inputRef,
  onTalkClick,
  onToggleMute,
  onStopSpeaking,
  onToggleVoiceReply,
  onVolumeChange,
  onLanguageChange,
  onToggleGesture,
  onToggleAirKeyboard,
  onSubmitCommand,
}) => {
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || sending) return;
    const prompt = inputValue.trim();
    onInputChange('');
    setSending(true);
    try {
      await onSubmitCommand(prompt);
    } finally {
      setSending(false);
    }
  };

  const statusText = isMicActive
    ? coreState === 'speaking'
      ? `${assistantName.toUpperCase()} IS SPEAKING...`
      : 'I AM LISTENING...'
    : isStreaming || coreState === 'thinking'
      ? 'PROCESSING DIRECTIVE...'
      : coreState === 'speaking'
        ? 'SPEAKING RESPONSE...'
        : 'I AM LISTENING... CLICK TO ACTIVATE VOICE';

  const canStop = isStreaming || coreState === 'speaking' || coreState === 'thinking';

  return (
    <div
      className="sticky bottom-0 z-20 border-t hud-border-subtle px-4 py-3"
      style={{ backgroundColor: 'rgba(var(--j-panel-rgb), 0.95)' }}
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-2.5">
        {voiceError && (
          <div className="px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            {voiceError}
          </div>
        )}

        {/* Primary Large Command Typing Input + Microphone + Send + Stop + Talk to JARVIS */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2">
            <div className="relative flex-1 flex items-center">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => onInputChange(e.target.value)}
                placeholder={`Type or speak a command to ${assistantName} (e.g. "open YouTube and search...", "open calculator", EN / हिंदी)...`}
                aria-label="Command input bar"
                className="w-full pl-4 pr-10 py-3 rounded-xl bg-black/40 border hud-border-subtle text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
              />
              {inputValue && (
                <button
                  type="button"
                  onClick={() => onInputChange('')}
                  aria-label="Clear input"
                  title="Clear input"
                  className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onTalkClick}
              title={isMicActive ? 'Stop Voice Listening' : 'Start Voice Listening'}
              aria-label="Microphone toggle"
              className={`p-3 rounded-xl border transition-all cursor-pointer shrink-0 ${
                isMicActive
                  ? 'hud-btn-primary border-transparent'
                  : 'bg-black/35 hud-border-subtle hud-text-accent hover:bg-white/10'
              }`}
            >
              {isMicActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>

            <button
              type="submit"
              disabled={!inputValue.trim() || sending}
              aria-label="Send command"
              className="px-4 py-3 rounded-xl hud-btn-primary font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">Send</span>
            </button>

            {canStop && (
              <button
                type="button"
                onClick={onStopSpeaking}
                aria-label="Stop response"
                className="px-3.5 py-3 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            )}
          </form>

          {/* TALK TO JARVIS Hero Pill */}
          <div className="flex flex-col items-center shrink-0">
            <button
              type="button"
              onClick={onTalkClick}
              className="px-6 py-2.5 rounded-full font-display font-bold tracking-[0.14em] text-xs sm:text-sm hud-btn-primary transition-all cursor-pointer whitespace-nowrap flex items-center gap-2"
            >
              <Mic className="h-4 w-4" />
              <span>TALK TO {assistantName.toUpperCase()}</span>
            </button>
            <span className="mt-1 text-[10px] font-mono tracking-[0.18em] hud-text-accent">
              {statusText}
            </span>
          </div>
        </div>

        {/* Secondary Audio / Mode Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer whitespace-nowrap ${
                isMuted
                  ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                  : 'bg-black/30 hud-border-subtle text-slate-200'
              }`}
            >
              {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{isMuted ? 'Mic Muted' : 'Mic Ready'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoiceReply}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer whitespace-nowrap ${
                voiceReplyEnabled
                  ? 'bg-white/10 hud-border-subtle hud-text-accent'
                  : 'bg-black/30 hud-border-subtle text-slate-400'
              }`}
            >
              {voiceReplyEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>Voice Sync: {voiceReplyEnabled ? 'On' : 'Off'}</span>
            </button>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/30 border hud-border-subtle">
              <Volume2 className="h-3.5 w-3.5 hud-text-accent" />
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Assistant output volume"
                className="w-16 accent-cyan-400"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onLanguageChange(
                  language === 'auto' ? 'en' : language === 'en' ? 'hi' : 'auto',
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/30 border hud-border-subtle hud-text-accent cursor-pointer whitespace-nowrap"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>
                {language === 'auto' ? 'EN / HI' : language === 'hi' ? 'Hindi' : 'English'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleGesture}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer whitespace-nowrap ${
                gestureEnabled
                  ? 'bg-white/10 hud-border-subtle hud-text-accent'
                  : 'bg-black/30 hud-border-subtle text-slate-300'
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Gestures</span>
            </button>

            <button
              type="button"
              onClick={onToggleAirKeyboard}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer whitespace-nowrap ${
                airKeyboardOpen
                  ? 'hud-btn-primary border-transparent'
                  : 'bg-black/30 hud-border-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Air KB</span>
            </button>
          </div>

          <div className="hidden md:block text-[10px] font-mono text-slate-500">
            Ctrl+Space Voice · Ctrl+K Focus Input · Esc Stop
          </div>
        </div>
      </div>
    </div>
  );
};
