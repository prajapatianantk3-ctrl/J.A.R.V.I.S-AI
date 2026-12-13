export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-4-argon'
  | 'gemini-3.5-flash-lite';

export type VoiceLanguage = 'auto' | 'en' | 'hi' | 'gu';

export type VisualizationMode = 'face' | 'orb';

export type VoiceProfileId =
  | 'anant-prime'
  | 'jarvis-classic'
  | 'jarvis-neural'
  | 'jarvis-command'
  | 'jarvis-natural';

export type NavSection =
  | 'command-center'
  | 'video-studio'
  | 'india-news'
  | 'gujarat-news'
  | 'weather'
  | 'system-monitor'
  | 'music-center'
  | 'commands'
  | 'ai-core'
  | 'agents'
  | 'tasks'
  | 'calendar'
  | 'memory'
  | 'conversations'
  | 'knowledge-base'
  | 'tools-skills'
  | 'workflows';

export type CoreState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export type AgentStatus = 'Active' | 'Standby' | 'Processing' | 'Error';

export type AgentId =
  | 'coding'
  | 'research'
  | 'memory'
  | 'browser'
  | 'task'
  | 'system';

export interface AgentInfo {
  id: AgentId;
  name: string;
  role: string;
  capability: string;
  status: AgentStatus;
  lastRunAt?: string;
  lastSummary?: string;
}

export interface ConfigStatusResponse {
  configured: boolean;
  provider: 'google-gemini';
  model: GeminiModelId;
  keyMask: string | null;
  envAvailable: boolean;
  updatedAt: string | null;
}

export interface ConnectionTestResult {
  success: boolean;
  model: GeminiModelId;
  latencyMs: number;
  message: string;
  likelyCause?: string;
  errorCode?: string;
}

export interface JarvisTask {
  id: string;
  title: string;
  description: string;
  startTime: string;
  status: 'pending' | 'in_progress' | 'completed';
  progress: number;
  priority: 'low' | 'medium' | 'high';
  assignedAgent: AgentId;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  category: 'mission' | 'meeting' | 'focus' | 'reminder';
  notes: string;
}

export interface MemoryItem {
  id: string;
  category: 'conversation' | 'preference' | 'task';
  title: string;
  content: string;
  createdAt: string;
}

export interface KnowledgeEntry {
  id: string;
  title: string;
  tags: string[];
  content: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  agentId?: AgentId;
  model?: string;
  language?: VoiceLanguage;
}

export interface ConversationThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface WorkflowStep {
  id: string;
  agentId: AgentId;
  instruction: string;
}

export interface WorkflowPipeline {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  lastRunAt?: string;
  lastOutput?: string;
  status: 'ready' | 'running' | 'completed' | 'error';
}

export interface IntelligenceEvent {
  id: string;
  type: 'ai' | 'task' | 'system' | 'api' | 'alert';
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
}

export type AssistantProfileId =
  | 'jarvis-classic'
  | 'jarvis-advanced'
  | 'jarvis-intelligence'
  | 'jarvis-pro'
  | 'jarvis-custom';

export interface AssistantProfile {
  id: AssistantProfileId;
  name: string;
  tagline: string;
  personality: string;
  responseStyle: string;
  voiceName: string;
  defaultThemeId: string;
  thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  preferredModel: GeminiModelId;
}

export interface VoiceProfileMeta {
  id: VoiceProfileId;
  name: string;
  description: string;
  prebuiltVoice: 'Zephyr' | 'Charon' | 'Puck' | 'Fenrir' | 'Kore';
  speechStyle: string;
  pitch: number;
  rate: number;
  sampleLine: string;
}

export interface JarvisTheme {
  id: string;
  name: string;
  isCustom?: boolean;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  accentColor: string;
  coreGlowColor: string;
  buttonColor: string;
  borderColor: string;
  textColor: string;
  panelTransparency: number; // 0.45 - 0.96
  glowIntensity: number; // 0.2 - 1.6
}

export interface VisualizationSettings {
  visualizationMode: VisualizationMode;
  animationIntensity: number; // 0.25 - 1.8
  orbSize: number; // 0.7 - 1.45
  faceSize: number; // 0.7 - 1.45
  animationSpeed: number; // 0.4 - 2.0
  glowIntensity: number; // 0.25 - 1.6
}

export interface CompanionPermissions {
  allowLaunchApps: boolean;
  allowCloseApps: boolean;
  allowWindowControl: boolean;
  allowInputAutomation: boolean;
  allowBrowserNav: boolean;
  allowSystemSettings: boolean;
  allowSystemPower: boolean;
}

export interface GestureCalibration {
  centerX: number;
  centerY: number;
  scale: number;
  calibratedAt: string | null;
}

export interface GestureSettings {
  gestureMouseEnabled: boolean;
  fistClickEnabled: boolean;
  airKeyboardEnabled: boolean;
  keyboardHandMode: 'two-hand' | 'single-hand';
  typingMode: 'pinch' | 'dwell' | 'both';
  dwellTimeMs: number;
  cursorSensitivity: number;
  gestureSensitivity: number;
  clickDelayMs: number;
  pinchThreshold: number;
  cursorSmoothing: number;
  showCameraPreview: boolean;
  showHandLandmarks: boolean;
  calibration: GestureCalibration;
}

export interface UserPreferences {
  userName: string;
  userEmail: string;
  voiceLanguage: VoiceLanguage;
  voiceName: string;
  voiceProfileId: VoiceProfileId;
  preferredMicDeviceId: string | null;
  voiceReplyEnabled: boolean;
  volume: number;
  voiceSensitivity: number;
  continuousVoice: boolean;
  gestureEnabled: boolean;
  gestureSensitivity: number;
  gestureSettings: GestureSettings;
  assistantProfileId: AssistantProfileId;
  customProfileName: string;
  customProfilePersonality: string;
  customProfileStyle: string;
  themeId: string;
  visualization: VisualizationSettings;
  companionUrl: string;
  companionPermissions: CompanionPermissions;
}

export interface WhatsAppDraft {
  contact: string;
  phone?: string;
  message: string;
}

export type CompanionActionType =
  | 'open-app'
  | 'close-app'
  | 'switch-tab'
  | 'browser-settings'
  | 'windows-settings'
  | 'minimize-window'
  | 'maximize-window'
  | 'switch-app'
  | 'shutdown';

export interface CommandActionResult {
  handled: boolean;
  summary: string;
  actionType:
    | 'browser-url'
    | 'browser-search'
    | 'browser-scroll'
    | 'browser-back'
    | 'browser-forward'
    | 'browser-new-tab'
    | 'browser-close-tab'
    | 'open-settings'
    | 'open-section'
    | 'whatsapp-review'
    | 'companion-app'
    | 'companion-window'
    | 'companion-settings'
    | 'system-shutdown-confirm'
    | 'system-monitor-check'
    | 'browser-tab-limit'
    | 'news-briefing'
    | 'weather-query'
    | 'music-play'
    | 'music-pause'
    | 'music-resume'
    | 'music-stop'
    | 'video-generate'
    | 'none';
  url?: string;
  targetSection?: NavSection;
  videoPrompt?: string;
  newsQuery?: {
    region: 'india' | 'gujarat';
    filter: string;
    language?: VoiceLanguage;
    speakBriefing: boolean;
    limit?: number;
  };
  weatherQuery?: {
    city: string;
    region?: string;
    language?: VoiceLanguage;
  };
  musicQuery?: string;
  whatsappDraft?: WhatsAppDraft;
  companionPayload?: {
    action: CompanionActionType;
    target: string;
    confirmed?: boolean;
  };
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  link: string;
  category: string;
}

export interface WeatherForecastDay {
  date: string;
  maxC: number;
  minC: number;
  rainProb: number;
  condition: string;
}

export interface WeatherHourlyPoint {
  time: string;
  tempC: number;
  rainProb: number;
}

export interface WeatherSnapshot {
  city: string;
  region: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  apparentTempC: number;
  humidityPercent: number;
  windKmh: number;
  rainProbabilityPercent: number | null;
  condition: string;
  observedAt: string;
  hourlyForecast: WeatherHourlyPoint[];
  dailyForecast: WeatherForecastDay[];
}

export interface DevotionalTrack {
  id: string;
  title: string;
  artist: string;
  category: 'Bhajan' | 'Mantra & Chant' | 'Meditative Flute' | 'Classical Kirtan';
  license: string;
  licenseUrl: string;
  sourceLabel: string;
  streamUrl: string;
  fileName: string;
  durationSec?: number;
  archiveUrl: string;
}

export interface AudioHistoryItem {
  id: string;
  title: string;
  artist: string;
  playedAt: string;
}

export interface SystemProcessInfo {
  pid: number;
  name: string;
  cpuPercent: number | null;
  memPercent: number | null;
}

export interface SystemMetrics {
  serverCpuLoadPercent: number | null;
  serverRamUsedBytes: number;
  serverRamTotalBytes: number;
  serverRamPercent: number;
  diskTotalBytes: number | null;
  diskUsedBytes: number | null;
  diskPercent: number | null;
  networkRxKbps: number | null;
  networkTxKbps: number | null;
  batteryPercent: number | null;
  batteryCharging: boolean | null;
  cpuTempC: number | null;
  runningProcesses: SystemProcessInfo[] | null;
  alerts: string[];
  serverUptimeSec: number;
  cpuModel: string;
  cpuCores: number;
  platform: string;
  nodeVersion: string;
  source: 'host-server' | 'desktop-companion';
  timestamp: string;
}

export type VideoAspectRatio = '16:9' | '9:16';

export type VideoResolution = '360p' | '720p' | '1080p' | '4k';

export type VideoGenerationMode = 'text-to-video' | 'image-to-video' | 'edit-extend';

export interface VideoGenerationRequest {
  prompt: string;
  aspectRatio?: VideoAspectRatio;
  duration?: string;
  resolution?: VideoResolution;
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
  previousInteractionId?: string;
  mode?: VideoGenerationMode;
  preferEnvKey?: boolean;
}

export interface VideoGenerationJob {
  jobId: string;
  interactionId: string;
  prompt: string;
  mode: VideoGenerationMode;
  aspectRatio: VideoAspectRatio;
  duration: string;
  resolution: VideoResolution;
  status: 'processing' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;
  videoUrl?: string;
  mimeType?: string;
  error?: string;
  errorCode?: string;
  likelyCause?: string;
  parentInteractionId?: string;
}

export interface JarvisDataBundle {
  tasks: JarvisTask[];
  events: CalendarEvent[];
  memories: MemoryItem[];
  knowledge: KnowledgeEntry[];
  conversations: ConversationThread[];
  workflows: WorkflowPipeline[];
  feed: IntelligenceEvent[];
  preferences: UserPreferences;
  agents: AgentInfo[];
}
