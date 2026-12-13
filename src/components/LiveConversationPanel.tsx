import {
  Check,
  Copy,
  Hand,
  Keyboard,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage, CoreState, VoiceLanguage } from '../types/jarvis';

interface LiveConversationPanelProps {
  messages: ChatMessage[];
  liveUserTranscript: string;
  liveAssistantTranscript: string;
  isStreaming: boolean;
  coreState: CoreState;
  isMicActive: boolean;
  isMuted: boolean;
  isSpeechPaused: boolean;
  voiceLanguage: VoiceLanguage;
  voiceReplyEnabled: boolean;
  gestureEnabled: boolean;
  airKeyboardOpen: boolean;
  voiceError: string | null;
  assistantName: string;
  userName: string;
  inputValue: string;
  onInputChange: (val: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onSubmitCommand: (prompt: string) => Promise<void>;
  onTalkClick: () => void;
  onToggleMute: () => void;
  onRetryMic: () => void;
  onStopSpeaking: () => void;
  onClearConversation: () => void;
  onStopResponse: () => void;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onToggleVoiceReply: () => void;
  onToggleGesture: () => void;
  onToggleAirKeyboard: () => void;
  onSpeakText: (text: string) => void;
}

function getLangBadgeLabel(lang: VoiceLanguage): string {
  if (lang === 'en') return 'EN';
  if (lang === 'hi') return 'HI';
  if (lang === 'gu') return 'GU';
  return 'AUTO · EN/HI/GU';
}

export const LiveConversationPanel: React.FC<LiveConversationPanelProps> = ({
  messages,
  liveUserTranscript,
  liveAssistantTranscript,
  isStreaming,
  coreState,
  isMicActive,
  isMuted,
  isSpeechPaused,
  voiceLanguage,
  voiceReplyEnabled,
  gestureEnabled,
  airKeyboardOpen,
  voiceError,
  assistantName,
  userName,
  inputValue,
  onInputChange,
  inputRef,
  onSubmitCommand,
  onTalkClick,
  onToggleMute,
  onRetryMic,
  onStopSpeaking,
  onClearConversation,
  onStopResponse,
  onPauseSpeech,
  onResumeSpeech,
  onToggleVoiceReply,
  onToggleGesture,
  onToggleAirKeyboard,
  onSpeakText,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, liveUserTranscript, liveAssistantTranscript]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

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

  const showStop = isStreaming || coreState === 'speaking' || coreState === 'thinking';

  return (
    <section
      aria-label="Live Conversation and Transcription"
      className="hud-panel-elevated rounded-2xl p-3.5 sm:p-4 flex flex-col h-[500px] sm:h-[545px] xl:h-[585px]"
    >
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b hud-border-subtle shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-xl bg-white/5 border hud-border-subtle flex items-center justify-center shrink-0">
            <MessageSquare className="h-4 w-4 hud-text-accent" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-xs font-mono font-semibold tracking-wider hud-text-accent truncate">
                LIVE CONVERSATION
              </h2>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30 text-[9px] font-mono text-cyan-200 whitespace-nowrap">
                <Languages className="h-2.5 w-2.5" />
                {getLangBadgeLabel(voiceLanguage)}
              </span>
              {coreState === 'speaking' && (
                <span className="text-[10px] font-mono text-emerald-300 whitespace-nowrap animate-pulse">
                  · {isSpeechPaused ? 'PAUSED' : 'SPEAKING'}
                </span>
              )}
              {coreState === 'listening' && (
                <span className="text-[10px] font-mono text-cyan-300 whitespace-nowrap animate-pulse">
                  · LISTENING
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Instant speech transcription & streaming AI answers
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {coreState === 'speaking' && (
            <>
              <button
                type="button"
                onClick={isSpeechPaused ? onResumeSpeech : onPauseSpeech}
                title={isSpeechPaused ? 'Resume Voice' : 'Pause Voice'}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-[11px] text-cyan-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                {isSpeechPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                <span>{isSpeechPaused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={onStopSpeaking}
                title="Stop Speaking"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/50 text-[11px] font-medium text-rose-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop Speaking</span>
              </button>
            </>
          )}

          {showStop && coreState !== 'speaking' && (
            <button
              type="button"
              onClick={onStopResponse}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-[11px] font-medium text-amber-200 hover:bg-amber-500/30 cursor-pointer whitespace-nowrap"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClearConversation}
            disabled={messages.length === 0 && !liveUserTranscript && !liveAssistantTranscript}
            title="Clear conversation"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-[11px] text-slate-300 hover:text-rose-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      {/* Scrollable Two-Way Conversation History */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto hud-scrollbar py-2.5 space-y-2.5 pr-1 min-h-0"
      >
        {messages.length === 0 && !liveUserTranscript && !liveAssistantTranscript ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 space-y-2.5">
            <div className="h-11 w-11 rounded-2xl bg-white/5 border hud-border-subtle flex items-center justify-center">
              <Mic className="h-5 w-5 hud-text-accent opacity-80" />
            </div>
            <div className="text-sm font-medium text-slate-200">
              Speak or type below to command {assistantName}
            </div>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
              Ask in English, हिन्दी, or ગુજરાતી about weather, India/Gujarat news, PC system health, or open apps like Spotify &amp; Windows Settings.
            </p>
          </div>
        ) : (
          <>
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[94%] rounded-xl px-3 py-2 border text-sm ${
                      isUser
                        ? 'bg-[#0C1E46] border-sky-400/35 text-white'
                        : 'bg-[#050E24] hud-border-subtle text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <span
                        className={`text-[10px] font-mono font-semibold ${
                          isUser ? 'text-sky-300' : 'hud-text-accent'
                        }`}
                      >
                        {isUser
                          ? userName.toUpperCase()
                          : `${assistantName.toUpperCase()}${
                              msg.agentId ? ` · ${msg.agentId.toUpperCase()}` : ''
                            }`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => onSpeakText(msg.content)}
                            title="Replay voice"
                            aria-label="Replay voice"
                            className="text-slate-400 hover:text-cyan-300 cursor-pointer"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          title="Copy message"
                          aria-label="Copy message"
                          className="text-slate-400 hover:text-cyan-300 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <span className="text-[10px] font-mono tabular-nums text-slate-500">
                          {new Date(msg.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed text-[13px]">
                      {msg.content}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Live User Speech Transcription */}
            {liveUserTranscript && (
              <div className="flex flex-col items-end">
                <div className="max-w-[94%] rounded-xl px-3 py-2 border border-cyan-400/50 bg-[#0D2352] text-white text-sm">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="text-[10px] font-mono text-cyan-300">
                      {userName.toUpperCase()} · LIVE TRANSCRIPTION
                    </span>
                    <span className="text-[10px] font-mono text-cyan-300">SPEAKING</span>
                  </div>
                  <div className="text-[13px] leading-relaxed">
                    {liveUserTranscript}
                    <span className="inline-block w-1.5 h-3.5 ml-1 bg-cyan-300 align-middle animate-pulse" />
                  </div>
                </div>
              </div>
            )}

            {/* Live Assistant Streaming Response */}
            {(liveAssistantTranscript || isStreaming || coreState === 'thinking') && (
              <div className="flex flex-col items-start">
                <div className="max-w-[94%] rounded-xl px-3 py-2 border hud-border-subtle bg-[#06112B] text-slate-100 text-sm">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="text-[10px] font-mono hud-text-accent">
                      {assistantName.toUpperCase()} · {isStreaming ? 'STREAMING' : 'SYNTHESIZING'}
                    </span>
                  </div>
                  <div className="text-[13px] leading-relaxed whitespace-pre-wrap">
                    {liveAssistantTranscript || 'Processing request...'}
                    <span className="inline-block w-1.5 h-3.5 ml-1 bg-cyan-300 align-middle animate-pulse" />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Integrated Bottom Input Area Inside Conversation Panel */}
      <div className="pt-2.5 border-t hud-border-subtle shrink-0 space-y-2">
        {voiceError && (
          <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span className="truncate">{voiceError}</span>
            <button
              type="button"
              onClick={onRetryMic}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/30 hover:bg-rose-500/45 text-[11px] font-mono text-white shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry Mic</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[175px] flex items-center">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              placeholder={`Message ${assistantName} (EN / हिन्दी / ગુજરાતી)...`}
              aria-label="Command input bar"
              className="w-full pl-3 pr-8 py-2 rounded-xl bg-black/45 border hud-border-subtle text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => onInputChange('')}
                aria-label="Clear input"
                title="Clear input"
                className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
            aria-label={isMuted ? 'Unmute Mic' : 'Mute Mic'}
            className={`px-2.5 py-2 rounded-xl border text-xs inline-flex items-center gap-1 transition-all cursor-pointer shrink-0 ${
              isMuted
                ? 'bg-rose-950/60 border-rose-400/50 text-rose-200'
                : 'bg-black/40 hud-border-subtle text-slate-300 hover:text-white'
            }`}
          >
            {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isMuted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="submit"
            disabled={!inputValue.trim() || sending}
            aria-label="Send message"
            className="px-3 py-2 rounded-xl hud-btn-primary font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>Send</span>
          </button>

          <button
            type="button"
            onClick={onTalkClick}
            className={`px-3 py-2 rounded-xl font-display font-bold tracking-wider text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap border ${
              isMicActive
                ? 'bg-cyan-400 text-slate-950 border-white shadow-[0_0_18px_rgba(34,211,238,0.55)]'
                : 'bg-[#071637] border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/20'
            }`}
          >
            {isMicActive ? <Square className="h-3 w-3 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
            <span>{isMicActive ? 'Stop Listening' : `Talk to ${assistantName}`}</span>
          </button>
        </form>

        {/* Compact Controls Row inside Conversation Panel */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleVoiceReply}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border cursor-pointer whitespace-nowrap ${
                voiceReplyEnabled
                  ? 'bg-white/10 hud-border-subtle hud-text-accent'
                  : 'bg-black/30 hud-border-subtle text-slate-400'
              }`}
            >
              {voiceReplyEnabled ? (
                <Volume2 className="h-3 w-3" />
              ) : (
                <VolumeX className="h-3 w-3" />
              )}
              <span>Voice: {voiceReplyEnabled ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleGesture}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border cursor-pointer whitespace-nowrap ${
                gestureEnabled
                  ? 'bg-white/10 hud-border-subtle hud-text-accent'
                  : 'bg-black/30 hud-border-subtle text-slate-300'
              }`}
            >
              <Hand className="h-3 w-3" />
              <span>Gestures</span>
            </button>

            <button
              type="button"
              onClick={onToggleAirKeyboard}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border cursor-pointer whitespace-nowrap ${
                airKeyboardOpen
                  ? 'hud-btn-primary border-transparent font-semibold'
                  : 'bg-black/30 hud-border-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Keyboard className="h-3 w-3" />
              <span>Air Keyboard</span>
            </button>
          </div>

          <span className="hidden sm:inline text-[10px] font-mono text-slate-500">
            Ctrl+Space Voice · Ctrl+K Focus · Esc Stop
          </span>
        </div>
      </div>
    </section>
  );
};

