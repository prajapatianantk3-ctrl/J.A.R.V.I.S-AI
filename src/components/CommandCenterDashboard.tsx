import {
  Activity,
  Bot,
  Brain,
  Calendar,
  CheckCircle2,
  Clock,
  CloudSun,
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  HardDrive,
  MapPin,
  MessageSquare,
  Mic,
  Music,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Video,
  Volume2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { jarvisApi } from '../services/api';
import type {
  AgentId,
  ChatMessage,
  ConfigStatusResponse,
  CoreState,
  JarvisDataBundle,
  JarvisTheme,
  NavSection,
  NewsArticle,
  SystemMetrics,
  VisualizationMode,
  VisualizationSettings,
  VoiceLanguage,
  WeatherSnapshot,
} from '../types/jarvis';
import { JarvisCore3D } from './JarvisCore3D';
import { LiveConversationPanel } from './LiveConversationPanel';

interface CommandCenterDashboardProps {
  configStatus: ConfigStatusResponse;
  data: JarvisDataBundle;
  systemMetrics: SystemMetrics | null;
  coreState: CoreState;
  audioLevel: number;
  isMicActive: boolean;
  isMuted: boolean;
  isSpeechPaused: boolean;
  voiceLanguage: VoiceLanguage;
  isOnline: boolean;
  focusMode: boolean;
  activeTheme: JarvisTheme;
  visualization: VisualizationSettings;
  activeProfileName: string;
  assistantName: string;
  messages: ChatMessage[];
  liveUserTranscript: string;
  liveAssistantTranscript: string;
  isStreaming: boolean;
  voiceReplyEnabled: boolean;
  gestureEnabled: boolean;
  airKeyboardOpen: boolean;
  voiceError: string | null;
  inputValue: string;
  onInputChange: (val: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onSubmitCommand: (prompt: string) => Promise<void>;
  onTalkClick: () => void;
  onToggleMute: () => void;
  onRetryMic: () => void;
  onStopSpeaking: () => void;
  onVisualizationModeChange: (mode: VisualizationMode) => void;
  onClearConversation: () => void;
  onStopResponse: () => void;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onToggleVoiceReply: () => void;
  onToggleGesture: () => void;
  onToggleAirKeyboard: () => void;
  onSpeakText: (text: string) => void;
  onNavigate: (section: NavSection) => void;
  onDispatchAgent: (agentId: AgentId) => void;
  onToggleTaskStatus: (taskId: string, nextStatus: 'pending' | 'in_progress' | 'completed') => void;
  onStartNewTask: () => void;
  onStartVoiceChat: () => void;
  onRunDefaultWorkflow: () => void;
  onRunDailyBriefing: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

export const CommandCenterDashboard: React.FC<CommandCenterDashboardProps> = ({
  configStatus,
  data,
  systemMetrics,
  coreState,
  audioLevel,
  isMicActive,
  isMuted,
  isSpeechPaused,
  voiceLanguage,
  isOnline,
  focusMode,
  activeTheme,
  visualization,
  activeProfileName,
  assistantName,
  messages,
  liveUserTranscript,
  liveAssistantTranscript,
  isStreaming,
  voiceReplyEnabled,
  gestureEnabled,
  airKeyboardOpen,
  voiceError,
  inputValue,
  onInputChange,
  inputRef,
  onSubmitCommand,
  onTalkClick,
  onToggleMute,
  onRetryMic,
  onStopSpeaking,
  onVisualizationModeChange,
  onClearConversation,
  onStopResponse,
  onPauseSpeech,
  onResumeSpeech,
  onToggleVoiceReply,
  onToggleGesture,
  onToggleAirKeyboard,
  onSpeakText,
  onNavigate,
  onDispatchAgent,
  onToggleTaskStatus,
  onStartNewTask,
  onStartVoiceChat,
  onRunDefaultWorkflow,
  onRunDailyBriefing,
}) => {
  const [memoryQuery, setMemoryQuery] = useState('');
  const [storageInfo, setStorageInfo] = useState<{ used: number; quota: number } | null>(null);

  // Connected real weather & news snapshot modules
  const [weatherCity, setWeatherCity] = useState('vadodara');
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherErr, setWeatherErr] = useState<string | null>(null);
  const [indiaHeadlines, setIndiaHeadlines] = useState<NewsArticle[]>([]);
  const [gujaratHeadlines, setGujaratHeadlines] = useState<NewsArticle[]>([]);
  const [techHeadlines, setTechHeadlines] = useState<NewsArticle[]>([]);
  const [intelLoading, setIntelLoading] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      void navigator.storage.estimate().then((est) => {
        setStorageInfo({
          used: est.usage ?? 0,
          quota: est.quota ?? 0,
        });
      });
    }
  }, []);

  const loadWeather = async (city: string) => {
    setWeatherErr(null);
    try {
      const w = await jarvisApi.getWeather(city);
      setWeather(w);
    } catch (err) {
      setWeatherErr(err instanceof Error ? err.message : 'Weather unavailable');
    }
  };

  const loadIntelligenceSnapshots = async () => {
    setIntelLoading(true);
    try {
      const [ind, guj, tech] = await Promise.all([
        jarvisApi.getIndiaNews('all'),
        jarvisApi.getGujaratNews('all'),
        jarvisApi.getIndiaNews('technology'),
      ]);
      setIndiaHeadlines(ind.articles.slice(0, 4));
      setGujaratHeadlines(guj.articles.slice(0, 4));
      setTechHeadlines(tech.articles.slice(0, 4));
    } catch {
      // Leave arrays as-is if offline
    } finally {
      setIntelLoading(false);
    }
  };

  useEffect(() => {
    void loadWeather(weatherCity);
  }, [weatherCity]);

  useEffect(() => {
    void loadIntelligenceSnapshots();
  }, []);

  const filteredMemories = useMemo(() => {
    const q = memoryQuery.trim().toLowerCase();
    if (!q) return data.memories.slice(0, 3);
    return data.memories
      .filter((m) => m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q))
      .slice(0, 4);
  }, [data.memories, memoryQuery]);

  const activeAgentsCount = data.agents.filter((a) => a.status !== 'Error').length;
  const completedTasks = data.tasks.filter((t) => t.status === 'completed').length;

  const statusColor = (status: string) => {
    if (status === 'Active' || status === 'completed')
      return 'text-emerald-400 border-emerald-500/35 bg-emerald-950/35';
    if (status === 'Processing' || status === 'in_progress')
      return 'text-amber-300 border-amber-500/35 bg-amber-950/35';
    if (status === 'Error') return 'text-rose-400 border-rose-500/35 bg-rose-950/35';
    return 'hud-text-accent hud-border-subtle bg-white/5';
  };

  const conversationPanel = (
    <LiveConversationPanel
      messages={messages}
      liveUserTranscript={liveUserTranscript}
      liveAssistantTranscript={liveAssistantTranscript}
      isStreaming={isStreaming}
      coreState={coreState}
      isMicActive={isMicActive}
      isMuted={isMuted}
      isSpeechPaused={isSpeechPaused}
      voiceLanguage={voiceLanguage}
      voiceReplyEnabled={voiceReplyEnabled}
      gestureEnabled={gestureEnabled}
      airKeyboardOpen={airKeyboardOpen}
      voiceError={voiceError}
      assistantName={assistantName}
      userName={data.preferences.userName}
      inputValue={inputValue}
      onInputChange={onInputChange}
      inputRef={inputRef}
      onSubmitCommand={onSubmitCommand}
      onTalkClick={onTalkClick}
      onToggleMute={onToggleMute}
      onRetryMic={onRetryMic}
      onStopSpeaking={onStopSpeaking}
      onClearConversation={onClearConversation}
      onStopResponse={onStopResponse}
      onPauseSpeech={onPauseSpeech}
      onResumeSpeech={onResumeSpeech}
      onToggleVoiceReply={onToggleVoiceReply}
      onToggleGesture={onToggleGesture}
      onToggleAirKeyboard={onToggleAirKeyboard}
      onSpeakText={onSpeakText}
    />
  );

  if (focusMode) {
    return (
      <div className="max-w-7xl mx-auto py-3 space-y-4 hud-section-enter">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-7 hud-panel-elevated rounded-2xl p-4 flex flex-col justify-between overflow-hidden">
            <JarvisCore3D
              coreState={coreState}
              audioLevel={audioLevel}
              visualizationMode={visualization.visualizationMode}
              primaryColor={activeTheme.primaryColor}
              secondaryColor={activeTheme.secondaryColor}
              coreGlowColor={activeTheme.coreGlowColor}
              accentColor={activeTheme.accentColor}
              glowIntensity={visualization.glowIntensity}
              animationIntensity={visualization.animationIntensity}
              animationSpeed={visualization.animationSpeed}
              faceSize={visualization.faceSize}
              orbSize={visualization.orbSize}
              assistantName={assistantName}
              onModeToggle={onVisualizationModeChange}
            />
            <div className="grid grid-cols-3 gap-2 pt-2 border-t hud-border-subtle text-center">
              <div className="p-2 rounded-xl bg-black/30 border hud-border-subtle">
                <div className="text-[10px] font-mono text-slate-400">PROFILE</div>
                <div className="text-xs font-mono hud-text-accent truncate">{activeProfileName}</div>
              </div>
              <div className="p-2 rounded-xl bg-black/30 border hud-border-subtle">
                <div className="text-[10px] font-mono text-slate-400">AGENTS</div>
                <div className="text-xs font-mono text-emerald-400">{activeAgentsCount}/6 Ready</div>
              </div>
              <div className="p-2 rounded-xl bg-black/30 border hud-border-subtle">
                <div className="text-[10px] font-mono text-slate-400">TASKS</div>
                <div className="text-xs font-mono hud-text-accent tabular-nums">
                  {completedTasks}/{data.tasks.length} Done
                </div>
              </div>
            </div>
          </div>
          <div className="xl:col-span-5 min-w-0">{conversationPanel}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 hud-section-enter">
      {/* PRIMARY SPLIT WORKSPACE: Larger Left AI Visualization Core | Slimmer Right Live Conversation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <section className="xl:col-span-7 hud-panel-elevated rounded-2xl p-4 flex flex-col justify-between overflow-hidden">
          <JarvisCore3D
            coreState={coreState}
            audioLevel={audioLevel}
            visualizationMode={visualization.visualizationMode}
            primaryColor={activeTheme.primaryColor}
            secondaryColor={activeTheme.secondaryColor}
            coreGlowColor={activeTheme.coreGlowColor}
            accentColor={activeTheme.accentColor}
            glowIntensity={visualization.glowIntensity}
            animationIntensity={visualization.animationIntensity}
            animationSpeed={visualization.animationSpeed}
            faceSize={visualization.faceSize}
            orbSize={visualization.orbSize}
            assistantName={assistantName}
            onModeToggle={onVisualizationModeChange}
          />

          <div className="grid grid-cols-3 gap-2 pt-2 border-t hud-border-subtle text-center">
            <button
              type="button"
              onClick={() => onNavigate('ai-core')}
              className="p-2 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 cursor-pointer"
            >
              <div className="text-[10px] font-mono text-slate-400">AI PROFILE</div>
              <div className="text-xs font-mono font-semibold hud-text-accent truncate">
                {activeProfileName}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="p-2 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 cursor-pointer"
            >
              <div className="text-[10px] font-mono text-slate-400">AGENTS</div>
              <div className="text-xs font-mono font-semibold text-emerald-400">
                {activeAgentsCount}/6 Ready
              </div>
            </button>
            <div className="p-2 rounded-xl bg-black/30 border hud-border-subtle">
              <div className="text-[10px] font-mono text-slate-400">CORE STATE</div>
              <div className="text-xs font-mono font-semibold hud-text-accent uppercase">
                {coreState}
              </div>
            </div>
          </div>
        </section>

        <div className="xl:col-span-5 min-w-0">{conversationPanel}</div>
      </div>

      {/* CONNECTED LIVE INTELLIGENCE ROW: Weather & Daily Briefing, India Live, Gujarat Live, AI Tech */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {/* Live Weather & Daily Briefing */}
        <section className="hud-panel rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudSun className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                WEATHER & BRIEFING
              </h2>
            </div>
            <select
              value={weatherCity}
              onChange={(e) => setWeatherCity(e.target.value)}
              aria-label="Select weather city"
              className="px-2 py-1 rounded-lg bg-[#050E24] border hud-border-subtle text-[11px] font-mono text-white"
            >
              <option value="vadodara">Vadodara</option>
              <option value="ahmedabad">Ahmedabad</option>
              <option value="surat">Surat</option>
              <option value="rajkot">Rajkot</option>
              <option value="delhi">New Delhi</option>
              <option value="mumbai">Mumbai</option>
            </select>
          </div>

          {weather ? (
            <div className="p-3 rounded-xl bg-black/30 border hud-border-subtle space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-display font-bold text-white tabular-nums">
                  {weather.temperatureC.toFixed(1)}°C
                </span>
                <span className="text-xs font-mono hud-text-accent">{weather.condition}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {weather.city}, {weather.region} · Feels like {weather.apparentTempC.toFixed(1)}°C
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono text-slate-300 pt-1 border-t hud-border-subtle">
                <span>Humidity: {weather.humidityPercent}%</span>
                <span>Wind: {weather.windKmh} km/h</span>
                {weather.rainProbabilityPercent !== null &&
                  weather.rainProbabilityPercent !== undefined && (
                    <span className="text-sky-300">Rain: {weather.rainProbabilityPercent}%</span>
                  )}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-black/30 border hud-border-subtle text-xs text-slate-400">
              {weatherErr || 'Loading live Open-Meteo telemetry...'}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRunDailyBriefing}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl hud-btn-primary text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Daily Briefing</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('weather')}
              className="px-3 py-2 rounded-xl bg-[#050E24] border hud-border-subtle text-xs font-mono hud-text-accent hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              Full Forecast
            </button>
          </div>
        </section>

        {/* India Live News Snapshot */}
        <section className="hud-panel rounded-2xl p-4 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Newspaper className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                INDIA LIVE NEWS
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('india-news')}
              className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer whitespace-nowrap"
            >
              Open All
            </button>
          </div>
          <div className="space-y-2 flex-1">
            {indiaHeadlines.length === 0 ? (
              <div className="text-xs text-slate-400">
                {intelLoading ? 'Retrieving live India feed...' : 'Live headlines will load when online.'}
              </div>
            ) : (
              indiaHeadlines.map((art) => (
                <a
                  key={art.id}
                  href={art.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-2 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 transition-colors"
                >
                  <div className="text-xs font-medium text-white line-clamp-2 flex items-start justify-between gap-1.5">
                    <span>{art.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 mt-0.5" />
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                    <span className="hud-text-accent truncate">{art.source}</span>
                    <span>·</span>
                    <span className="tabular-nums shrink-0">
                      {new Date(art.publishedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </a>
              ))
            )}
          </div>
        </section>

        {/* Gujarat Live News Snapshot */}
        <section className="hud-panel rounded-2xl p-4 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                GUJARAT LIVE NEWS
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('gujarat-news')}
              className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer whitespace-nowrap"
            >
              Cities & Alerts
            </button>
          </div>
          <div className="space-y-2 flex-1">
            {gujaratHeadlines.length === 0 ? (
              <div className="text-xs text-slate-400">
                {intelLoading ? 'Retrieving live Gujarat feed...' : 'Live Gujarat headlines will load when online.'}
              </div>
            ) : (
              gujaratHeadlines.map((art) => (
                <a
                  key={art.id}
                  href={art.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-2 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 transition-colors"
                >
                  <div className="text-xs font-medium text-white line-clamp-2 flex items-start justify-between gap-1.5">
                    <span>{art.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 mt-0.5" />
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                    <span className="hud-text-accent truncate">{art.source}</span>
                    <span>·</span>
                    <span className="tabular-nums shrink-0">
                      {new Date(art.publishedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </a>
              ))
            )}
          </div>
        </section>

        {/* AI & Tech Updates + Refresh */}
        <section className="hud-panel rounded-2xl p-4 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                AI & TECH UPDATES
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadIntelligenceSnapshots()}
              title="Refresh live headlines"
              className="text-[11px] font-mono hud-text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${intelLoading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
          <div className="space-y-2 flex-1">
            {techHeadlines.length === 0 ? (
              <div className="text-xs text-slate-400">
                {intelLoading ? 'Retrieving AI & Tech updates...' : 'Live tech updates will load when online.'}
              </div>
            ) : (
              techHeadlines.map((art) => (
                <a
                  key={art.id}
                  href={art.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-2 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 transition-colors"
                >
                  <div className="text-xs font-medium text-white line-clamp-2 flex items-start justify-between gap-1.5">
                    <span>{art.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 mt-0.5" />
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
                    <span className="hud-text-accent truncate">{art.source}</span>
                    <span>·</span>
                    <span className="tabular-nums shrink-0">
                      {new Date(art.publishedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </a>
              ))
            )}
          </div>
        </section>
      </div>

      {/* SECONDARY ROW: Active Agents, Quick Commands + Upcoming Reminders & Tasks, Recent Conversations + Live Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Active Agents */}
        <section className="xl:col-span-4 hud-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                ACTIVE AGENTS
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer"
            >
              Manage All
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
            {data.agents.map((agent) => (
              <button
                key={agent.id}
                type="button"
                onClick={() => onDispatchAgent(agent.id)}
                className="text-left p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white group-hover:opacity-90">
                    {agent.name}
                  </span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${statusColor(agent.status)}`}>
                    {agent.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">{agent.capability}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Quick Commands + Upcoming Reminders & Mission Timeline */}
        <div className="xl:col-span-4 space-y-4">
          <section className="hud-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 hud-text-accent" />
                <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                  QUICK COMMANDS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('commands')}
                className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer"
              >
                Full Catalog
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onStartNewTask}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 hud-text-accent shrink-0" />
                <span className="truncate">Start New Task</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Calendar className="h-3.5 w-3.5 hud-text-accent shrink-0" />
                <span className="truncate">Open Calendar</span>
              </button>
              <button
                type="button"
                onClick={onStartVoiceChat}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Mic className="h-3.5 w-3.5 hud-text-accent shrink-0" />
                <span className="truncate">Start Voice Chat</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('music-center')}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Music className="h-3.5 w-3.5 hud-text-accent shrink-0" />
                <span className="truncate">Devotional Audio</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('video-studio')}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <Video className="h-3.5 w-3.5 hud-text-accent shrink-0" />
                <span className="truncate">AI Video Studio</span>
              </button>
              <button
                type="button"
                onClick={onRunDefaultWorkflow}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs font-medium text-slate-100 cursor-pointer"
              >
                <GitBranch className="h-3.5 w-3.5 hud-text-accent shrink-0" />
                <span className="truncate">Run Workflow</span>
              </button>
            </div>
          </section>

          <section className="hud-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 hud-text-accent" />
                <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                  REMINDERS & TIMELINE
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer"
              >
                View Tasks
              </button>
            </div>

            <div className="space-y-2">
              {data.events.slice(0, 2).map((evt) => (
                <div
                  key={evt.id}
                  className="p-2.5 rounded-xl bg-black/30 border hud-border-subtle flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-cyan-200 truncate">{evt.title}</div>
                    <div className="text-[11px] text-slate-400 truncate">{evt.notes || evt.category}</div>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums hud-text-accent shrink-0">
                    {evt.startTime}
                  </span>
                </div>
              ))}

              {data.tasks.slice(0, 2).map((task) => (
                <div
                  key={task.id}
                  className="p-2.5 rounded-xl bg-black/30 border hud-border-subtle space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onToggleTaskStatus(
                          task.id,
                          task.status === 'completed' ? 'pending' : 'completed',
                        )
                      }
                      className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          task.status === 'completed' ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      />
                      <span
                        className={`text-xs font-medium truncate ${
                          task.status === 'completed'
                            ? 'text-slate-400 line-through'
                            : 'text-white'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>
                    <span className="text-[10px] font-mono tabular-nums hud-text-accent shrink-0">
                      {task.startTime}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${task.progress}%`,
                          backgroundColor:
                            task.status === 'completed' ? '#34d399' : activeTheme.accentColor,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 w-9 text-right">
                      {task.progress}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Recent Conversations & Live Intelligence Feed */}
        <div className="xl:col-span-4 space-y-4">
          <section className="hud-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 hud-text-accent" />
                <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                  RECENT CONVERSATIONS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('conversations')}
                className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer"
              >
                History ({data.conversations.length})
              </button>
            </div>
            {data.conversations.length === 0 ? (
              <div className="text-xs text-slate-400 p-2.5 rounded-xl bg-black/30 border hud-border-subtle">
                Saved sessions from your Conversations archive will appear here.
              </div>
            ) : (
              <div className="space-y-2">
                {data.conversations.slice(0, 3).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onNavigate('conversations')}
                    className="w-full text-left p-2.5 rounded-xl bg-black/30 border hud-border-subtle hover:bg-white/5 text-xs cursor-pointer"
                  >
                    <div className="font-medium text-white truncate">{c.title}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5 tabular-nums">
                      {c.messages.length} messages · {new Date(c.updatedAt).toLocaleDateString()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="hud-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 hud-text-accent" />
                <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                  LIVE INTELLIGENCE FEED
                </h2>
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {data.feed.length} events
              </span>
            </div>

            <div className="space-y-2 max-h-[210px] overflow-y-auto hud-scrollbar pr-1">
              {data.feed.slice(0, 6).map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-xl bg-black/30 border hud-border-subtle text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white truncate">{ev.title}</span>
                    <span className="text-[10px] font-mono tabular-nums hud-text-accent shrink-0">
                      {new Date(ev.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400 line-clamp-2">{ev.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* BOTTOM ROW: System Health & Connectivity, Memory Insights, LLM Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Server className="h-4 w-4 hud-text-accent shrink-0" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent truncate">
                SYSTEM HEALTH & MONITOR
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {systemMetrics && systemMetrics.alerts.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-[10px] font-mono text-rose-200">
                  {systemMetrics.alerts.length} ALERT
                </span>
              )}
              <span className="text-[10px] font-mono inline-flex items-center gap-1">
                {isOnline ? (
                  <span className="text-emerald-400 inline-flex items-center gap-1">
                    <Wifi className="h-3 w-3" /> ONLINE
                  </span>
                ) : (
                  <span className="text-rose-400 inline-flex items-center gap-1">
                    <WifiOff className="h-3 w-3" /> OFFLINE
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <div className="flex justify-between font-mono mb-1">
                <span className="text-slate-300">Server CPU Load</span>
                <span className="hud-text-accent tabular-nums">
                  {systemMetrics?.serverCpuLoadPercent !== null &&
                  systemMetrics?.serverCpuLoadPercent !== undefined
                    ? `${systemMetrics.serverCpuLoadPercent}% (${systemMetrics.cpuCores} cores)`
                    : 'Not Available'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${systemMetrics?.serverCpuLoadPercent ?? 0}%`,
                    backgroundColor: activeTheme.primaryColor,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-mono mb-1">
                <span className="text-slate-300">Server RAM Usage</span>
                <span className="hud-text-accent tabular-nums">
                  {systemMetrics
                    ? `${formatBytes(systemMetrics.serverRamUsedBytes)} / ${formatBytes(
                        systemMetrics.serverRamTotalBytes,
                      )} (${systemMetrics.serverRamPercent}%)`
                    : 'Not Available'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${systemMetrics?.serverRamPercent ?? 0}%`,
                    backgroundColor: activeTheme.secondaryColor,
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t hud-border-subtle font-mono">
              <span className="text-slate-400 flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5 hud-text-accent" />
                Disk Storage
              </span>
              <span className="text-slate-200 tabular-nums">
                {systemMetrics?.diskPercent !== null && systemMetrics?.diskPercent !== undefined
                  ? `${systemMetrics.diskPercent}% used`
                  : storageInfo
                    ? `${formatBytes(storageInfo.used)} / ${formatBytes(storageInfo.quota)}`
                    : 'Not Available'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('system-monitor')}
              className="w-full py-1.5 px-3 rounded-lg bg-[#050E24] border hud-border-subtle text-[11px] font-mono hud-text-accent hover:bg-white/10 cursor-pointer"
            >
              Open PC Monitor
            </button>
          </div>
        </section>

        <section className="hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                MEMORY INSIGHTS
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="text-[11px] font-mono hud-text-accent hover:underline cursor-pointer"
            >
              Open Vault
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
            <div className="p-2 rounded-lg bg-black/30 border hud-border-subtle">
              <div className="text-base font-bold text-white">{data.memories.length}</div>
              <div className="text-[10px] text-slate-400">Memories</div>
            </div>
            <div className="p-2 rounded-lg bg-black/30 border hud-border-subtle">
              <div className="text-base font-bold text-white">{data.conversations.length}</div>
              <div className="text-[10px] text-slate-400">Chats</div>
            </div>
            <div className="p-2 rounded-lg bg-black/30 border hud-border-subtle">
              <div className="text-base font-bold text-white">{data.knowledge.length}</div>
              <div className="text-[10px] text-slate-400">Knowledge</div>
            </div>
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 hud-text-accent opacity-75 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={memoryQuery}
              onChange={(e) => setMemoryQuery(e.target.value)}
              placeholder="Search memory insights..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/30 border hud-border-subtle text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            {filteredMemories.map((m) => (
              <div key={m.id} className="text-xs text-slate-300 truncate">
                <span className="hud-text-accent font-mono mr-1.5">[{m.category}]</span>
                {m.title}
              </div>
            ))}
          </div>
        </section>

        <section className="hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 hud-text-accent" />
              <h2 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                LLM & SYSTEM STATUS
              </h2>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>

          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-xl bg-black/30 border hud-border-subtle flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-semibold text-white">Google Gemini</div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {configStatus.model} · Key {configStatus.keyMask ?? 'Encrypted'}
                </div>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded border shrink-0 ${
                  configStatus.configured
                    ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/35'
                    : 'text-rose-300 border-rose-500/40 bg-rose-950/35'
                }`}
              >
                {configStatus.configured ? 'CONNECTED' : 'OFFLINE'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-black/30 border hud-border-subtle flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-medium text-slate-200 flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 hud-text-accent" />
                  <span>{activeProfileName}</span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Theme: {activeTheme.name} · {isOnline ? 'Network Nominal' : 'Offline Mode'}
                </div>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded border hud-border-subtle hud-text-accent shrink-0">
                ACTIVE
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
