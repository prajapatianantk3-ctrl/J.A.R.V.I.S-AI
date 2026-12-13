import {
  Activity,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  Hand,
  History,
  Keyboard,
  KeyRound,
  Lock,
  Mic,
  Monitor,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ASSISTANT_PROFILES, FIXED_VOICE_PROFILES } from '../config/profiles';
import { DEFAULT_VISUALIZATION_SETTINGS } from '../config/themes';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  ALLOWLISTED_APPS,
  checkDesktopCompanionHealth,
} from '../services/commandEngine';
import { DEFAULT_GESTURE_SETTINGS } from '../services/gestureEngine';
import type {
  AssistantProfile,
  AssistantProfileId,
  ConfigStatusResponse,
  ConversationThread,
  GestureSettings,
  JarvisTheme,
  UserPreferences,
  VisualizationSettings,
  VoiceLanguage,
  VoiceProfileId,
  VoiceProfileMeta,
} from '../types/jarvis';
import { GeminiApiConfigCard } from './GeminiApiConfigCard';
import { ThemeStudio } from './ThemeStudio';

export type SettingsCategory =
  | 'jarvis-voice'
  | 'jarvis-theme'
  | 'ai-core'
  | 'companion'
  | 'devices-gestures'
  | 'security-history'
  | 'shortcuts-apk';

interface SettingsModalProps {
  open: boolean;
  initialTab: 'settings' | 'profile';
  initialCategory?: SettingsCategory;
  configStatus: ConfigStatusResponse;
  apiVerified: boolean;
  preferences: UserPreferences;
  conversations: ConversationThread[];
  airKeyboardOpen: boolean;
  micDevices: MediaDeviceInfo[];
  micInputLevel: number;
  isMicMuted: boolean;
  voiceError: string | null;
  onClose: () => void;
  onSavePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  onSelectProfile: (profile: AssistantProfile) => Promise<void>;
  onSelectTheme: (theme: JarvisTheme) => Promise<void>;
  onTestVoiceProfile: (profile: VoiceProfileMeta) => Promise<void>;
  onTestMicrophone: () => Promise<{ ok: boolean; label: string; peakLevel: number; message: string }>;
  onRetryMicrophone: () => Promise<void>;
  onToggleMicMute: () => void;
  onClearAllConversations: () => Promise<void>;
  onConfigUpdated: (status: ConfigStatusResponse, verified?: boolean) => void;
  onChangeApiKey: () => void;
  onToggleAirKeyboard: () => void;
  onRecalibrateGestures: () => void;
  onResetGestureSettings: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab,
  initialCategory,
  configStatus,
  apiVerified,
  preferences,
  conversations,
  airKeyboardOpen,
  micDevices,
  micInputLevel,
  isMicMuted,
  voiceError,
  onClose,
  onSavePreferences,
  onSelectProfile,
  onSelectTheme,
  onTestVoiceProfile,
  onTestMicrophone,
  onRetryMicrophone,
  onToggleMicMute,
  onClearAllConversations,
  onConfigUpdated,
  onChangeApiKey,
  onToggleAirKeyboard,
  onRecalibrateGestures,
  onResetGestureSettings,
}) => {
  const [category, setCategory] = useState<SettingsCategory>(
    initialCategory ?? (initialTab === 'profile' ? 'security-history' : 'jarvis-voice'),
  );
  const [userName, setUserName] = useState(preferences.userName);
  const [userEmail, setUserEmail] = useState(preferences.userEmail);
  const [voiceProfileId, setVoiceProfileId] = useState<VoiceProfileId>(preferences.voiceProfileId);
  const [voiceName, setVoiceName] = useState(preferences.voiceName);
  const [preferredMicDeviceId, setPreferredMicDeviceId] = useState<string>(
    preferences.preferredMicDeviceId || '',
  );
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(preferences.voiceLanguage);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(preferences.voiceReplyEnabled);
  const [continuousVoice, setContinuousVoice] = useState(preferences.continuousVoice);
  const [volume, setVolume] = useState(preferences.volume);
  const [voiceSensitivity, setVoiceSensitivity] = useState(preferences.voiceSensitivity ?? 1.0);
  const [vizSettings, setVizSettings] = useState<VisualizationSettings>({
    ...DEFAULT_VISUALIZATION_SETTINGS,
    ...(preferences.visualization ?? {}),
  });

  const [gestureEnabled, setGestureEnabled] = useState(preferences.gestureEnabled);
  const [gestureSettings, setGestureSettings] = useState<GestureSettings>({
    ...DEFAULT_GESTURE_SETTINGS,
    ...(preferences.gestureSettings ?? {}),
    cursorSensitivity:
      preferences.gestureSettings?.cursorSensitivity ?? preferences.gestureSensitivity,
  });

  const [customName, setCustomName] = useState(preferences.customProfileName);
  const [customPersonality, setCustomPersonality] = useState(preferences.customProfilePersonality);
  const [customStyle, setCustomStyle] = useState(preferences.customProfileStyle);

  const [companionUrl, setCompanionUrl] = useState(preferences.companionUrl);
  const [companionPerms, setCompanionPerms] = useState(preferences.companionPermissions);
  const [companionStatus, setCompanionStatus] = useState<{
    checked: boolean;
    connected: boolean;
    appName?: string;
  }>({ checked: false, connected: false });

  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [micTestStatus, setMicTestStatus] = useState<string>('Not tested');
  const [testingDemoId, setTestingDemoId] = useState<string | null>(null);
  const [camTestStatus, setCamTestStatus] = useState<string>('Not tested');
  const [saving, setSaving] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setCategory(
      initialCategory ?? (initialTab === 'profile' ? 'security-history' : 'jarvis-voice'),
    );
  }, [initialCategory, initialTab, open]);

  useEffect(() => {
    setUserName(preferences.userName);
    setUserEmail(preferences.userEmail);
    setVoiceProfileId(preferences.voiceProfileId || 'jarvis-classic');
    setVoiceName(preferences.voiceName);
    setPreferredMicDeviceId(preferences.preferredMicDeviceId || '');
    setVoiceLanguage(preferences.voiceLanguage);
    setVoiceReplyEnabled(preferences.voiceReplyEnabled);
    setContinuousVoice(preferences.continuousVoice);
    setVolume(preferences.volume);
    setVoiceSensitivity(preferences.voiceSensitivity ?? 1.0);
    setVizSettings({
      ...DEFAULT_VISUALIZATION_SETTINGS,
      ...(preferences.visualization ?? {}),
    });
    setGestureEnabled(preferences.gestureEnabled);
    setGestureSettings({
      ...DEFAULT_GESTURE_SETTINGS,
      ...(preferences.gestureSettings ?? {}),
      cursorSensitivity:
        preferences.gestureSettings?.cursorSensitivity ?? preferences.gestureSensitivity,
    });
    setCustomName(preferences.customProfileName);
    setCustomPersonality(preferences.customProfilePersonality);
    setCustomStyle(preferences.customProfileStyle);
    setCompanionUrl(preferences.companionUrl);
    setCompanionPerms(preferences.companionPermissions);
  }, [preferences, open]);

  useEffect(() => {
    if (!open || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    void navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        setVideoInputs(list.filter((d) => d.kind === 'videoinput'));
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleTestMicrophone = async () => {
    setMicTestStatus('Listening for 1.2s test...');
    const res = await onTestMicrophone();
    setMicTestStatus(
      res.ok ? `${res.message} · Peak level ${res.peakLevel}%` : res.message,
    );
  };

  const handleSelectVoiceProfile = async (vp: VoiceProfileMeta) => {
    setVoiceProfileId(vp.id);
    setVoiceName(vp.prebuiltVoice);
    await onSavePreferences({
      voiceProfileId: vp.id,
      voiceName: vp.prebuiltVoice,
    });
  };

  const handlePlayDemo = async (vp: VoiceProfileMeta) => {
    setTestingDemoId(vp.id);
    try {
      await onTestVoiceProfile(vp);
    } finally {
      setTestingDemoId(null);
    }
  };

  const testCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setCamTestStatus('Camera verified & ready for gestures');
    } catch {
      setCamTestStatus('Permission denied or unavailable');
    }
  };

  const checkCompanion = async () => {
    const res = await checkDesktopCompanionHealth(companionUrl);
    setCompanionStatus({ checked: true, connected: res.connected, appName: res.appName });
  };

  const exportConversations = () => {
    const blob = new Blob([JSON.stringify(conversations, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-conversations-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePreferences({
        userName: userName.trim() || preferences.userName,
        userEmail: userEmail.trim() || preferences.userEmail,
        voiceProfileId,
        voiceName,
        preferredMicDeviceId: preferredMicDeviceId || null,
        voiceLanguage,
        voiceReplyEnabled,
        continuousVoice,
        volume,
        voiceSensitivity,
        visualization: vizSettings,
        gestureEnabled,
        gestureSensitivity: gestureSettings.cursorSensitivity,
        gestureSettings,
        customProfileName: customName.trim() || 'JARVIS Custom',
        customProfilePersonality: customPersonality.trim(),
        customProfileStyle: customStyle.trim(),
        companionUrl: companionUrl.trim() || 'http://127.0.0.1:4789',
        companionPermissions: companionPerms,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const categories: Array<{
    id: SettingsCategory;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'jarvis-voice', label: 'JARVIS VOICE', icon: Volume2 },
    { id: 'jarvis-theme', label: 'JARVIS THEME', icon: Palette },
    { id: 'ai-core', label: 'AI Core', icon: Bot },
    { id: 'devices-gestures', label: 'Cam & Gestures', icon: Hand },
    { id: 'companion', label: 'Desktop Companion', icon: Monitor },
    { id: 'security-history', label: 'Privacy & History', icon: ShieldCheck },
    { id: 'shortcuts-apk', label: 'Shortcuts & APK', icon: Keyboard },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 overflow-y-auto overflow-x-hidden flex items-center justify-center p-2 sm:p-5 box-border">
      <div className="w-full max-w-5xl max-h-[94dvh] min-h-0 hud-panel-elevated rounded-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b hud-border-subtle flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-display font-bold tracking-widest text-white">
              J.A.R.V.I.S. CLASSIC — SETTINGS STUDIO
            </h2>
            <p className="text-[11px] font-mono hud-text-accent">
              VOICE PROFILES, THEME & 3D VISUALIZATION, MICROPHONE DEVICES, COMPANION & SECURITY
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="px-5 py-2.5 border-b hud-border-subtle flex items-center gap-2 overflow-x-auto hud-scrollbar shrink-0">
          {categories.map((item) => {
            const Icon = item.icon;
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'hud-btn-primary font-semibold'
                    : 'bg-[#050E24] border hud-border-subtle text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <form
          onSubmit={handleSaveAll}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden hud-scrollbar p-4 sm:p-5 space-y-5"
        >
          {category === 'jarvis-voice' && (
            <div className="space-y-5">
              {/* Fixed 5 Voice Profiles */}
              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Volume2 className="h-4 w-4 hud-text-accent" />
                    <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                      JARVIS VOICE PROFILES (5 FIXED CALIBRATED VOICES)
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Selected automatically saved
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {FIXED_VOICE_PROFILES.map((vp) => {
                    const active = voiceProfileId === vp.id;
                    return (
                      <div
                        key={vp.id}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition-all ${
                          active
                            ? 'bg-white/10 border-cyan-400 shadow-[0_0_20px_-6px_rgba(34,211,238,0.6)]'
                            : 'bg-[#030816] hud-border-subtle'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-display font-bold text-white tracking-wider">
                              {vp.name}
                            </span>
                            {active && (
                              <span className="px-2 py-0.5 rounded-md hud-btn-primary text-[10px] font-mono font-bold">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 mt-1">{vp.description}</p>
                          <div className="mt-1.5 text-[10px] font-mono hud-text-accent">
                            Neural Voice: {vp.prebuiltVoice} · Pitch {vp.pitch.toFixed(2)}x
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSelectVoiceProfile(vp)}
                            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                              active
                                ? 'hud-btn-primary'
                                : 'bg-white/5 border hud-border-subtle text-slate-200 hover:bg-white/10'
                            }`}
                          >
                            {active ? 'Selected' : 'Select'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePlayDemo(vp)}
                            disabled={testingDemoId === vp.id}
                            className="inline-flex items-center gap-1 py-1.5 px-3 rounded-lg bg-[#050E24] border hud-border-subtle text-xs text-cyan-200 hover:border-cyan-400 cursor-pointer"
                          >
                            <Play className="h-3 w-3" />
                            <span>{testingDemoId === vp.id ? 'Playing...' : 'Play Demo'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Microphone Device Selection & Speech Language */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mic className="h-4 w-4 hud-text-accent" />
                      <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                        MICROPHONE INPUT & TEST
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleMicMute}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border hud-border-subtle text-[11px] text-slate-200 cursor-pointer"
                      >
                        {isMicMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                        <span>{isMicMuted ? 'Unmute' : 'Mute'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTestMicrophone()}
                        className="px-2.5 py-1 rounded-md hud-btn-primary text-[11px] font-semibold cursor-pointer"
                      >
                        Test Mic
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      Preferred Microphone (Headphones / Laptop / USB / External)
                    </label>
                    <select
                      value={preferredMicDeviceId}
                      onChange={(e) => setPreferredMicDeviceId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-white"
                    >
                      <option value="">System Default Microphone</option>
                      {micDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Audio Input ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono text-slate-300">
                      <span>Live Mic Input Level</span>
                      <span>{Math.round(micInputLevel * 100)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all"
                        style={{ width: `${Math.round(micInputLevel * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-300">
                      Status: <span className="hud-text-accent">{micTestStatus}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void onRetryMicrophone()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#030816] border hud-border-subtle text-[11px] text-cyan-200 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Retry Microphone</span>
                    </button>
                  </div>

                  {voiceError && (
                    <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
                      {voiceError}
                    </div>
                  )}
                </section>

                <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 hud-text-accent" />
                    <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                      LANGUAGE & VOICE PLAYBACK CONTROLS
                    </h3>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1">
                      Preferred Speech & AI Response Language
                    </label>
                    <select
                      value={voiceLanguage}
                      onChange={(e) => setVoiceLanguage(e.target.value as VoiceLanguage)}
                      className="w-full px-3 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-white"
                    >
                      <option value="auto">Auto-Detect (English, Hindi & Gujarati)</option>
                      <option value="en">English</option>
                      <option value="hi">Hindi (हिन्दी)</option>
                      <option value="gu">Gujarati (ગુજરાતી)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-300 mb-1">
                      <span>Output Volume</span>
                      <span>{Math.round(volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-300 mb-1">
                      <span>Mic Sensitivity</span>
                      <span>{voiceSensitivity.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="2.5"
                      step="0.1"
                      value={voiceSensitivity}
                      onChange={(e) => setVoiceSensitivity(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={voiceReplyEnabled}
                        onChange={(e) => setVoiceReplyEnabled(e.target.checked)}
                        className="accent-cyan-400"
                      />
                      <span>Speak AI Replies Automatically (Voice Sync)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={continuousVoice}
                        onChange={(e) => setContinuousVoice(e.target.checked)}
                        className="accent-cyan-400"
                      />
                      <span>Continuous Voice Conversation Mode</span>
                    </label>
                  </div>
                </section>
              </div>
            </div>
          )}

          {category === 'jarvis-theme' && (
            <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle">
              <ThemeStudio
                activeThemeId={preferences.themeId}
                visualization={vizSettings}
                onSelectTheme={(theme) => void onSelectTheme(theme)}
                onChangeVisualization={(next) => {
                  setVizSettings(next);
                  void onSavePreferences({ visualization: next });
                }}
                onSaveThemeConfig={async (theme, nextViz) => {
                  await onSelectTheme(theme);
                  await onSavePreferences({ visualization: nextViz });
                }}
              />
            </section>
          )}

          {category === 'ai-core' && (
            <div className="space-y-5">
              <GeminiApiConfigCard
                configStatus={configStatus}
                apiVerified={apiVerified}
                onStatusUpdated={(nextStatus, opts) => {
                  onConfigUpdated(nextStatus, opts?.verified);
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#050E24] border hud-border-subtle">
                <span className="text-xs text-slate-300">
                  Prefer the full-screen setup wizard interface?
                </span>
                <button
                  type="button"
                  onClick={onChangeApiKey}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border hud-border-subtle text-xs font-semibold hud-text-accent hover:bg-white/5 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Open Full-Screen Setup Wizard
                </button>
              </div>

              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 hud-text-accent" />
                  <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                    ASSISTANT PERSONALITY PROFILES
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {ASSISTANT_PROFILES.map((profile) => {
                    const active = preferences.assistantProfileId === profile.id;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => void onSelectProfile(profile)}
                        className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-white/5 border-cyan-400'
                            : 'bg-[#030816] hud-border-subtle hover:border-cyan-400/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white">{profile.name}</span>
                          {active && <CheckCircle2 className="h-4 w-4 hud-text-accent shrink-0" />}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{profile.tagline}</p>
                        <div className="mt-2 text-[10px] font-mono hud-text-accent">
                          Voice: {profile.voiceName} · Thinking: {profile.thinkingLevel}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 p-3.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono hud-text-accent">
                      JARVIS CUSTOM PROFILE SETTINGS
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void onSavePreferences({
                          assistantProfileId: 'jarvis-custom' as AssistantProfileId,
                          customProfileName: customName.trim() || 'JARVIS Custom',
                          customProfilePersonality: customPersonality.trim(),
                          customProfileStyle: customStyle.trim(),
                        })
                      }
                      className="px-3 py-1 rounded-md hud-btn-primary text-[11px] font-semibold cursor-pointer"
                    >
                      Activate Custom Profile
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">
                        Custom Assistant Name
                      </label>
                      <input
                        type="text"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">Response Style</label>
                      <input
                        type="text"
                        value={customStyle}
                        onChange={(e) => setCustomStyle(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">
                      Personality System Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={customPersonality}
                      onChange={(e) => setCustomPersonality(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs text-white"
                    />
                  </div>
                </div>
              </section>
            </div>
          )}

          {category === 'devices-gestures' && (
            <div className="space-y-4">
              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 hud-text-accent" />
                    <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                      CAMERA HARDWARE SETTINGS
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void testCamera()}
                    className="px-2.5 py-1 rounded-md border hud-border-subtle text-[11px] hud-text-accent cursor-pointer"
                  >
                    Test Camera
                  </button>
                </div>
                <div className="text-xs text-slate-300">
                  Status: <span className="font-mono hud-text-accent">{camTestStatus}</span>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-slate-400">
                    Detected Video Inputs ({videoInputs.length}):
                  </div>
                  {videoInputs.map((d, i) => (
                    <div
                      key={d.deviceId || i}
                      className="px-2.5 py-1.5 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-slate-200 truncate"
                    >
                      {d.label || `Camera ${i + 1}`}
                    </div>
                  ))}
                </div>
              </section>

              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Hand className="h-4 w-4 hud-text-accent" />
                    <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                      AIR GESTURE MOUSE & VIRTUAL KEYBOARD
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleAirKeyboard}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        airKeyboardOpen
                          ? 'hud-btn-primary border-transparent'
                          : 'bg-[#030816] hud-border-subtle hud-text-accent'
                      }`}
                    >
                      <Keyboard className="h-3.5 w-3.5" />
                      {airKeyboardOpen ? 'Hide Air Keyboard' : 'Open Air Keyboard'}
                    </button>
                    <button
                      type="button"
                      onClick={onRecalibrateGestures}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#030816] border hud-border-subtle text-[11px] text-cyan-200 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Recalibrate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGestureSettings({ ...DEFAULT_GESTURE_SETTINGS });
                        onResetGestureSettings();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#030816] border border-slate-700 text-[11px] text-slate-300 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Defaults
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#030816] border hud-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gestureEnabled}
                      onChange={(e) => setGestureEnabled(e.target.checked)}
                      className="accent-cyan-400"
                    />
                    <span className="text-xs text-slate-200">Enable Camera Gesture Tracking</span>
                  </label>
                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#030816] border hud-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gestureSettings.gestureMouseEnabled}
                      onChange={(e) =>
                        setGestureSettings((s) => ({ ...s, gestureMouseEnabled: e.target.checked }))
                      }
                      className="accent-cyan-400"
                    />
                    <span className="text-xs text-slate-200">Air Mouse Cursor Movement</span>
                  </label>
                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#030816] border hud-border-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gestureSettings.fistClickEnabled}
                      onChange={(e) =>
                        setGestureSettings((s) => ({ ...s, fistClickEnabled: e.target.checked }))
                      }
                      className="accent-cyan-400"
                    />
                    <span className="text-xs text-slate-200">Closed Fist Left Click</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>Cursor Sensitivity</span>
                      <span>{gestureSettings.cursorSensitivity.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.6"
                      max="2.5"
                      step="0.05"
                      value={gestureSettings.cursorSensitivity}
                      onChange={(e) =>
                        setGestureSettings((s) => ({
                          ...s,
                          cursorSensitivity: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>Dwell-to-Type Hold Time</span>
                      <span>{gestureSettings.dwellTimeMs ?? 750} ms</span>
                    </div>
                    <input
                      type="range"
                      min="350"
                      max="1500"
                      step="50"
                      value={gestureSettings.dwellTimeMs ?? 750}
                      onChange={(e) =>
                        setGestureSettings((s) => ({ ...s, dwellTimeMs: Number(e.target.value) }))
                      }
                      className="w-full accent-cyan-400"
                    />
                  </div>
                </div>
              </section>
            </div>
          )}

          {category === 'companion' && (
            <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Monitor className="h-4 w-4 hud-text-accent" />
                    <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                      DESKTOP COMPANION (PERMISSION-CONTROLLED OS BRIDGE)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Run `node desktop-companion/companion-server.mjs` locally to safely control allowlisted apps, window states, Windows Settings, telemetry, and confirmed shutdown.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void checkCompanion()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hud-btn-primary text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Test Companion Bridge
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Local Companion Endpoint
                  </label>
                  <input
                    type="url"
                    value={companionUrl}
                    onChange={(e) => setCompanionUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs font-mono text-white"
                  />
                </div>
                <div className="flex items-end">
                  <div className="w-full px-3 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs font-mono flex items-center justify-between">
                    <span className="text-slate-400">Bridge Status:</span>
                    <span
                      className={
                        !companionStatus.checked
                          ? 'text-slate-400'
                          : companionStatus.connected
                            ? 'text-emerald-400'
                            : 'text-amber-300'
                      }
                    >
                      {!companionStatus.checked
                        ? 'NOT CHECKED'
                        : companionStatus.connected
                          ? `CONNECTED (${companionStatus.appName || 'Local'})`
                          : 'OFFLINE (START LOCAL SERVICE)'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {(
                  [
                    ['allowLaunchApps', 'Allow launching allowlisted desktop apps'],
                    ['allowCloseApps', 'Allow closing allowlisted desktop apps'],
                    ['allowBrowserNav', 'Allow external browser tab navigation'],
                    ['allowWindowControl', 'Allow window minimize/maximize & app switch'],
                    ['allowSystemSettings', 'Allow opening Windows / Bluetooth / Wi-Fi settings'],
                    ['allowSystemPower', 'Allow confirmed PC shutdown commands'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#030816] border hud-border-subtle cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(companionPerms[key])}
                      onChange={(e) =>
                        setCompanionPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-cyan-400"
                    />
                    <span className="text-slate-200">{label}</span>
                  </label>
                ))}
              </div>

              <div className="p-3 rounded-lg bg-[#030816] border hud-border-subtle">
                <div className="text-[11px] font-mono hud-text-accent mb-1.5">
                  ENFORCED APPLICATION ALLOWLIST (NO ARBITRARY SHELL)
                </div>
                <div className="flex flex-wrap gap-2">
                  {ALLOWLISTED_APPS.map((app) => (
                    <span
                      key={app.id}
                      className="px-2.5 py-1 rounded-md bg-white/5 border hud-border-subtle text-[11px] font-mono text-slate-200"
                    >
                      {app.label}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          )}

          {category === 'security-history' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                    PRIVACY, SECURITY & OPERATOR PROFILE
                  </h3>
                </div>
                <div className="p-3 rounded-lg bg-emerald-950/25 border border-emerald-500/30 text-xs text-emerald-200 space-y-1">
                  <div>• Gemini API key encrypted server-side (AES-256-GCM).</div>
                  <div>• Zero credentials exposed in frontend JS or localStorage.</div>
                  <div>• Shutdown & WhatsApp actions always require explicit user confirmation.</div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-lg bg-[#030816] border hud-border-subtle">
                  <User className="h-5 w-5 hud-text-accent shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-white">{userName}</div>
                    <div className="text-[11px] text-slate-400">Anant Media Creative</div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Operator Name</label>
                    <input
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Operator Email</label>
                    <input
                      type="email"
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-white"
                    />
                  </div>
                </div>
              </section>

              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 hud-text-accent" />
                  <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                    CONVERSATION HISTORY MANAGEMENT
                  </h3>
                </div>
                <div className="p-3 rounded-lg bg-[#030816] border hud-border-subtle text-xs text-slate-300 flex items-center justify-between">
                  <span>Saved Conversation Threads</span>
                  <span className="font-mono font-bold text-white">{conversations.length}</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={exportConversations}
                    disabled={conversations.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border hud-border-subtle text-xs text-slate-200 hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export History (JSON)
                  </button>
                  <button
                    type="button"
                    onClick={() => void onClearAllConversations()}
                    disabled={conversations.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 hover:bg-rose-950/60 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear Saved History
                  </button>
                </div>
              </section>
            </div>
          )}

          {category === 'shortcuts-apk' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3">
                <div className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 hud-text-accent" />
                  <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                    KEYBOARD SHORTCUTS
                  </h3>
                </div>
                <div className="space-y-2 text-xs">
                  {[
                    ['Ctrl + Space', 'Toggle Talk to JARVIS Voice Session'],
                    ['Ctrl + K', 'Focus Command Input Bar'],
                    ['Escape', 'Stop Speaking / Cancel Streaming Response'],
                    ['Ctrl + Shift + F', 'Toggle Focus Mode'],
                    ['Ctrl + ,', 'Open Advanced Settings Studio'],
                  ].map(([keys, desc]) => (
                    <div
                      key={keys}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#030816] border hud-border-subtle"
                    >
                      <span className="text-slate-300">{desc}</span>
                      <kbd className="px-2 py-0.5 rounded bg-white/10 border hud-border-subtle font-mono text-[11px] hud-text-accent">
                        {keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>

              <section className="p-4 rounded-xl bg-[#050E24] border hud-border-subtle space-y-3 text-xs text-slate-300">
                <div className="font-mono hud-text-accent flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4" />
                  PWA & CAPACITOR ANDROID APK
                </div>
                <p className="text-slate-400">
                  J.A.R.V.I.S. Classic ships with a PWA manifest, offline Service Worker, and Capacitor Android APK project configuration.
                </p>
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg hud-btn-primary font-semibold cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    Install J.A.R.V.I.S. App
                  </button>
                )}
                {isInstalled && (
                  <div className="text-emerald-400 font-mono flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5" />
                    Running in standalone installed app mode.
                  </div>
                )}
                {isIOS && !isInstalled && (
                  <div className="text-cyan-200">
                    On iPhone/iPad: tap Share in Safari and select "Add to Home Screen".
                  </div>
                )}
                <div className="p-3 rounded-xl bg-[#030816] border hud-border-subtle font-mono text-[11px] text-slate-300 space-y-1">
                  <div>1. npm run build</div>
                  <div>2. npx cap add android</div>
                  <div>3. Copy android-setup/AndroidManifest.xml permissions</div>
                  <div>4. npx cap sync android && npx cap open android</div>
                </div>
              </section>
            </div>
          )}

          {/* Footer Save Bar */}
          <div className="pt-3 border-t hud-border-subtle flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg hud-btn-primary font-semibold text-xs cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
