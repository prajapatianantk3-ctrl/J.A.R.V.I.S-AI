import {
  AlertTriangle,
  Cpu,
  KeyRound,
  Music,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Square,
  WifiOff,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AirKeyboardModal,
  processAirKeyboardKey,
  type AirKeyboardPage,
} from './components/AirKeyboardModal';
import { CommandCatalogView } from './components/CommandCatalogView';
import { CommandCenterDashboard } from './components/CommandCenterDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  GestureControlOverlay,
  type GestureDiagnosticsStatus,
} from './components/GestureControlOverlay';
import { IntelligenceHubView } from './components/IntelligenceHubView';
import { MusicDevotionalView } from './components/MusicDevotionalView';
import { ParticleField } from './components/ParticleField';
import { SectionWorkspaces } from './components/SectionWorkspaces';
import { SettingsModal, type SettingsCategory } from './components/SettingsModal';
import { SetupWizard } from './components/SetupWizard';
import { Sidebar } from './components/Sidebar';
import { StartupSequenceModal } from './components/StartupSequenceModal';
import { SystemMonitorView } from './components/SystemMonitorView';
import { TopHeader } from './components/TopHeader';
import { VideoGeneratorView } from './components/VideoGeneratorView';
import { WeatherIntelligenceView } from './components/WeatherIntelligenceView';
import { WhatsAppReviewModal } from './components/WhatsAppReviewModal';
import { ASSISTANT_PROFILES, DEFAULT_VOICE_PROFILE_ID } from './config/profiles';
import {
  applyJarvisTheme,
  DEFAULT_THEME_ID,
  DEFAULT_VISUALIZATION_SETTINGS,
  loadCustomThemes,
  resolveThemeById,
} from './config/themes';
import { useDevotionalPlayer } from './hooks/useDevotionalPlayer';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { jarvisApi } from './services/api';
import {
  checkDesktopCompanionHealth,
  dispatchToDesktopCompanion,
  isValidHttpUrl,
  parseUniversalCommand,
} from './services/commandEngine';
import { DEFAULT_GESTURE_SETTINGS } from './services/gestureEngine';
import type {
  AgentId,
  AssistantProfile,
  ChatMessage,
  CommandActionResult,
  ConfigStatusResponse,
  GeminiModelId,
  GestureSettings,
  JarvisDataBundle,
  JarvisTheme,
  NavSection,
  NewsArticle,
  SystemMetrics,
  UserPreferences,
  VisualizationMode,
  WhatsAppDraft,
} from './types/jarvis';

const DEFAULT_PREFS: UserPreferences = {
  userName: 'Anant Prajapati',
  userEmail: 'mranantprajapati93@gmail.com',
  voiceLanguage: 'auto',
  voiceName: 'Charon',
  voiceProfileId: DEFAULT_VOICE_PROFILE_ID,
  preferredMicDeviceId: null,
  voiceReplyEnabled: true,
  volume: 0.9,
  voiceSensitivity: 1.0,
  continuousVoice: false,
  gestureEnabled: false,
  gestureSensitivity: 1.35,
  gestureSettings: { ...DEFAULT_GESTURE_SETTINGS },
  assistantProfileId: 'jarvis-classic',
  customProfileName: 'JARVIS Custom',
  customProfilePersonality:
    'You are an adaptive personal AI assistant created by Anant Prajapati.',
  customProfileStyle: 'Concise, intelligent, structured',
  themeId: DEFAULT_THEME_ID,
  visualization: { ...DEFAULT_VISUALIZATION_SETTINGS },
  companionUrl: 'http://127.0.0.1:4789',
  companionPermissions: {
    allowLaunchApps: true,
    allowCloseApps: true,
    allowWindowControl: true,
    allowInputAutomation: false,
    allowBrowserNav: true,
    allowSystemSettings: true,
    allowSystemPower: false,
  },
};

function JarvisAppShell() {
  const [startupDone, setStartupDone] = useState(false);
  const [bootLoading, setBootLoading] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [configStatus, setConfigStatus] = useState<ConfigStatusResponse | null>(null);
  const [apiVerified, setApiVerified] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [reconfigureMode, setReconfigureMode] = useState(false);

  const [data, setData] = useState<JarvisDataBundle | null>(null);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('command-center');
  const [activeAgent, setActiveAgent] = useState<AgentId | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentThreadId, setCurrentThreadId] = useState(() => `conv-${Date.now()}`);
  const [currentThreadTitle, setCurrentThreadTitle] = useState('Command Center Session');
  const [isStreaming, setIsStreaming] = useState(false);

  const [focusMode, setFocusMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    tab: 'settings' | 'profile';
    category?: SettingsCategory;
  }>({
    open: false,
    tab: 'settings',
  });
  const [whatsAppModal, setWhatsAppModal] = useState<{
    open: boolean;
    draft: WhatsAppDraft | null;
    companionConnected: boolean;
  }>({
    open: false,
    draft: null,
    companionConnected: false,
  });
  const [pendingSensitiveAction, setPendingSensitiveAction] = useState<{
    phrase: string;
    summary: string;
    payload: NonNullable<CommandActionResult['companionPayload']>;
    speakConfirmation: boolean;
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [commandInputText, setCommandInputText] = useState('');
  const [pendingVideoPrompt, setPendingVideoPrompt] = useState<string | null>(null);

  // Unified Air Keyboard State (shared across click, pinch, and dwell)
  const [airKeyboardOpen, setAirKeyboardOpen] = useState(false);
  const [airKbPage, setAirKbPage] = useState<AirKeyboardPage>('letters');
  const [airKbShift, setAirKbShift] = useState(false);
  const [airKbCaps, setAirKbCaps] = useState(false);
  const [practiceMode, setPracticeMode] = useState(false);
  const [practiceText, setPracticeText] = useState('');
  const [hoveredAirKeyId, setHoveredAirKeyId] = useState<string | null>(null);
  const [lastPressedAirKeyId, setLastPressedAirKeyId] = useState<string | null>(null);
  const [dwellProgress, setDwellProgress] = useState(0);
  const [recalibrateSignal, setRecalibrateSignal] = useState(0);
  const [gestureDiagnostics, setGestureDiagnostics] = useState<GestureDiagnosticsStatus>({
    leftHandActive: false,
    rightHandActive: false,
    indexFingerDetected: false,
    pinchDetected: false,
    gestureLabel: 'Standby',
    cameraFps: 0,
    calibrationActive: false,
  });

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const streamAbortRef = useRef<AbortController | null>(null);
  const commandInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 5500);
  }, []);

  const refreshData = useCallback(async () => {
    const bundle = await jarvisApi.getData();
    setData(bundle);
  }, []);

  const loadInitialState = useCallback(async () => {
    setBootLoading(true);
    setBootError(null);
    try {
      const status = await jarvisApi.getConfigStatus();
      setConfigStatus(status);
      if (status.configured) {
        const [bundle, metrics] = await Promise.all([
          jarvisApi.getData(),
          jarvisApi.getSystemMetrics(),
        ]);
        setData(bundle);
        setSystemMetrics(metrics);
      }
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to connect to JARVIS server.');
    } finally {
      setBootLoading(false);
    }
  }, []);

  const handleStartupComplete = useCallback(
    async (result: { status: ConfigStatusResponse; verified: boolean; needsSetup: boolean }) => {
      setConfigStatus(result.status);
      setApiVerified(result.verified);
      setOfflineMode(false);
      setStartupDone(true);
      if (result.needsSetup) {
        setReconfigureMode(true);
        return;
      }
      setBootLoading(true);
      setBootError(null);
      try {
        const [bundle, metrics] = await Promise.all([
          jarvisApi.getData(),
          jarvisApi.getSystemMetrics(),
        ]);
        setData(bundle);
        setSystemMetrics(metrics);
      } catch (err) {
        setBootError(err instanceof Error ? err.message : 'Unable to load workspace data.');
      } finally {
        setBootLoading(false);
      }
    },
    [],
  );

  const handleContinueOffline = useCallback(async () => {
    setStartupDone(true);
    setReconfigureMode(false);
    setOfflineMode(true);
    setApiVerified(false);
    setBootLoading(true);
    setBootError(null);
    try {
      const [status, bundle, metrics] = await Promise.all([
        jarvisApi.getConfigStatus().catch(() => ({
          configured: false,
          provider: 'google-gemini' as const,
          model: 'gemini-4-hydrogen' as const,
          keyMask: null,
          envAvailable: false,
          updatedAt: null,
        })),
        jarvisApi.getData(),
        jarvisApi.getSystemMetrics(),
      ]);
      setConfigStatus(status);
      setData(bundle);
      setSystemMetrics(metrics);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to start offline workspace.');
    } finally {
      setBootLoading(false);
    }
  }, []);

  const handleStartupOpenSetup = useCallback(async () => {
    setStartupDone(true);
    setReconfigureMode(true);
    setApiVerified(false);
    try {
      const status = await jarvisApi.getConfigStatus();
      setConfigStatus(status);
    } catch {
      setConfigStatus({
        configured: false,
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        keyMask: null,
        envAvailable: false,
        updatedAt: null,
      });
    }
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!configStatus?.configured || reconfigureMode) return;
    const id = window.setInterval(() => {
      void jarvisApi
        .getSystemMetrics()
        .then(setSystemMetrics)
        .catch(() => {});
    }, 8000);
    return () => window.clearInterval(id);
  }, [configStatus?.configured, reconfigureMode]);

  const navigateTo = useCallback((next: NavSection) => {
    setActiveSection(next);
    if (next !== 'command-center') {
      window.history.pushState({ section: next }, '', `#${next}`);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setActiveSection('command-center');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const prefs: UserPreferences = useMemo(
    () => ({
      ...DEFAULT_PREFS,
      ...(data?.preferences ?? {}),
      voiceProfileId: data?.preferences?.voiceProfileId ?? DEFAULT_VOICE_PROFILE_ID,
      preferredMicDeviceId: data?.preferences?.preferredMicDeviceId ?? null,
      voiceSensitivity: data?.preferences?.voiceSensitivity ?? 1.0,
      visualization: {
        ...DEFAULT_VISUALIZATION_SETTINGS,
        ...(data?.preferences?.visualization ?? {}),
      },
      gestureSettings: {
        ...DEFAULT_GESTURE_SETTINGS,
        ...(data?.preferences?.gestureSettings ?? {}),
        typingMode: data?.preferences?.gestureSettings?.typingMode ?? 'both',
        dwellTimeMs: data?.preferences?.gestureSettings?.dwellTimeMs ?? 750,
        calibration: {
          ...DEFAULT_GESTURE_SETTINGS.calibration,
          ...(data?.preferences?.gestureSettings?.calibration ?? {}),
        },
        cursorSensitivity:
          data?.preferences?.gestureSettings?.cursorSensitivity ??
          data?.preferences?.gestureSensitivity ??
          DEFAULT_GESTURE_SETTINGS.cursorSensitivity,
      },
      companionPermissions: {
        ...DEFAULT_PREFS.companionPermissions,
        ...(data?.preferences?.companionPermissions ?? {}),
      },
    }),
    [data?.preferences],
  );

  // Resolve active AI profile
  const activeProfile = useMemo(
    () =>
      ASSISTANT_PROFILES.find((p) => p.id === prefs.assistantProfileId) ||
      ASSISTANT_PROFILES[0],
    [prefs.assistantProfileId],
  );

  const assistantName =
    activeProfile.id === 'jarvis-custom'
      ? prefs.customProfileName || 'JARVIS Custom'
      : activeProfile.name;

  const profileInstruction =
    activeProfile.id === 'jarvis-custom'
      ? `${prefs.customProfilePersonality} Style: ${prefs.customProfileStyle}`
      : `${activeProfile.personality} Style: ${activeProfile.responseStyle}`;

  // Resolve and apply active Theme Studio preset or custom theme
  const activeTheme: JarvisTheme = useMemo(() => {
    const customList = loadCustomThemes();
    return resolveThemeById(prefs.themeId, customList);
  }, [prefs.themeId]);

  useEffect(() => {
    applyJarvisTheme(activeTheme, prefs.visualization?.glowIntensity);
  }, [activeTheme, prefs.visualization?.glowIntensity]);

  const handleUpdatePreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    const updated = await jarvisApi.updatePreferences(patch);
    setData((prev) => (prev ? { ...prev, preferences: updated } : prev));
  }, []);

  const handleUpdateGestureSettings = useCallback(
    (patch: Partial<GestureSettings>) => {
      void handleUpdatePreferences({
        ...(patch.cursorSensitivity !== undefined
          ? { gestureSensitivity: patch.cursorSensitivity }
          : {}),
        gestureSettings: {
          ...prefs.gestureSettings,
          ...patch,
        },
      });
    },
    [handleUpdatePreferences, prefs.gestureSettings],
  );

  const handleResetGestureSettings = useCallback(() => {
    void handleUpdatePreferences({
      gestureSensitivity: DEFAULT_GESTURE_SETTINGS.cursorSensitivity,
      gestureSettings: { ...DEFAULT_GESTURE_SETTINGS },
    });
    showToast('Gesture Mouse & Air Keyboard settings reset to defaults.');
  }, [handleUpdatePreferences, showToast]);

  const handleRecalibrateGestures = useCallback(() => {
    setRecalibrateSignal((s) => s + 1);
    showToast('Hold your open hand comfortably at center to recalibrate.');
  }, [showToast]);

  const handleToggleAirKeyboard = useCallback((forcedOpen?: boolean) => {
    setAirKeyboardOpen((prev) => (typeof forcedOpen === 'boolean' ? forcedOpen : !prev));
  }, []);

  const handleSelectProfile = useCallback(
    async (profile: AssistantProfile) => {
      await handleUpdatePreferences({
        assistantProfileId: profile.id,
        voiceName: profile.voiceName,
        themeId: profile.defaultThemeId,
      });
      showToast(`Activated ${profile.name} profile.`);
    },
    [handleUpdatePreferences, showToast],
  );

  const handleSelectTheme = useCallback(
    async (theme: JarvisTheme) => {
      applyJarvisTheme(theme);
      await handleUpdatePreferences({ themeId: theme.id });
      showToast(`Applied theme: ${theme.name}`);
    },
    [handleUpdatePreferences, showToast],
  );

  const devotionalPlayer = useDevotionalPlayer(prefs.volume);

  const commandExecutorRef = useRef<
    ((text: string, speakReply: boolean, forceConfirm?: boolean) => Promise<boolean>) | null
  >(null);

  const voice = useVoiceEngine({
    voiceName: prefs.voiceName,
    voiceProfileId: prefs.voiceProfileId,
    preferredMicDeviceId: prefs.preferredMicDeviceId,
    language: prefs.voiceLanguage,
    volume: prefs.volume,
    sensitivity: prefs.voiceSensitivity ?? 1.0,
    continuous: prefs.continuousVoice,
    profileInstruction,
    onTranscriptMessage: (msg) => {
      setMessages((prev) => [...prev, msg]);
    },
    onUserSpokenCommand: async (spoken) => {
      if (commandExecutorRef.current) {
        return commandExecutorRef.current(spoken, prefs.voiceReplyEnabled, true);
      }
      return false;
    },
  });

  const stopAllResponses = useCallback(() => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    setIsStreaming(false);
    voice.setAssistantTranscript('');
    voice.stopSpeaking();
  }, [voice]);

  const executeConfirmedCompanion = useCallback(
    async (
      payload: NonNullable<CommandActionResult['companionPayload']>,
      speakConfirmation: boolean,
    ) => {
      const compRes = await dispatchToDesktopCompanion(
        prefs.companionUrl,
        prefs.companionPermissions,
        payload,
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          content: compRes.message,
          timestamp: new Date().toISOString(),
          model: 'command-engine',
        },
      ]);
      showToast(compRes.message);
      if (speakConfirmation) {
        await voice.speakWithFallback(compRes.message);
      }
    },
    [prefs.companionPermissions, prefs.companionUrl, showToast, voice],
  );

  const executeUniversalCommand = useCallback(
    async (
      rawText: string,
      speakConfirmation: boolean,
      requireConfirmForOS = true,
    ): Promise<boolean> => {
      const action = parseUniversalCommand(rawText);
      if (!action.handled) return false;

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content: rawText,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);

      let assistantReply = action.summary;
      let speechText = action.summary;

      if (
        (action.actionType === 'browser-url' ||
          action.actionType === 'browser-search' ||
          action.actionType === 'browser-new-tab') &&
        action.url &&
        isValidHttpUrl(action.url)
      ) {
        window.open(action.url, '_blank', 'noopener,noreferrer');
      } else if (action.actionType === 'browser-scroll') {
        const scrollEl = document.querySelector('[data-jarvis-scroll="true"]');
        const delta = /up|upar|oopar/i.test(rawText) ? -420 : 420;
        if (scrollEl) {
          scrollEl.scrollBy({ top: delta, behavior: 'smooth' });
        } else {
          window.scrollBy({ top: delta, behavior: 'smooth' });
        }
      } else if (action.actionType === 'browser-back') {
        if (activeSection !== 'command-center') {
          window.history.back();
        } else {
          assistantReply = 'Already on the main Command Center workspace.';
          speechText = assistantReply;
        }
      } else if (action.actionType === 'browser-forward') {
        window.history.forward();
      } else if (action.actionType === 'open-section' && action.targetSection) {
        navigateTo(action.targetSection);
      } else if (action.actionType === 'video-generate') {
        if (action.videoPrompt) {
          setPendingVideoPrompt(action.videoPrompt);
        }
        navigateTo('video-studio');
      } else if (action.actionType === 'open-settings') {
        setSettingsModal({ open: true, tab: 'settings' });
        if (action.companionPayload) {
          const health = await checkDesktopCompanionHealth(prefs.companionUrl);
          if (health.connected) {
            const compRes = await dispatchToDesktopCompanion(
              prefs.companionUrl,
              prefs.companionPermissions,
              action.companionPayload,
            );
            assistantReply = compRes.message;
            speechText = compRes.message;
          }
        }
      } else if (action.actionType === 'whatsapp-review' && action.whatsappDraft) {
        const health = await checkDesktopCompanionHealth(prefs.companionUrl);
        setWhatsAppModal({
          open: true,
          draft: action.whatsappDraft,
          companionConnected: health.connected,
        });
      } else if (
        action.actionType === 'system-shutdown-confirm' &&
        action.companionPayload
      ) {
        setPendingSensitiveAction({
          phrase: rawText,
          summary: 'Are you sure you want to shut down this computer?',
          payload: { action: 'shutdown', target: 'host', confirmed: false },
          speakConfirmation,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now() + 1}`,
            role: 'assistant',
            content: 'Shutdown confirmation requested: Are you sure you want to shut down this computer?',
            timestamp: new Date().toISOString(),
            model: 'command-engine',
          },
        ]);
        if (speakConfirmation) {
          await voice.speakWithFallback('Are you sure you want to shut down this computer?');
        }
        return true;
      } else if (
        (action.actionType === 'companion-app' ||
          action.actionType === 'companion-settings' ||
          action.actionType === 'companion-window' ||
          action.actionType === 'browser-close-tab' ||
          action.actionType === 'browser-tab-limit') &&
        action.companionPayload
      ) {
        if (requireConfirmForOS && action.actionType === 'companion-app') {
          setPendingSensitiveAction({
            phrase: rawText,
            summary: action.summary,
            payload: action.companionPayload,
            speakConfirmation,
          });
          const pendingNote = `Awaiting user confirmation before executing OS command: ${action.summary}`;
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now() + 1}`,
              role: 'assistant',
              content: pendingNote,
              timestamp: new Date().toISOString(),
              model: 'command-engine',
            },
          ]);
          return true;
        }
        const compRes = await dispatchToDesktopCompanion(
          prefs.companionUrl,
          prefs.companionPermissions,
          action.companionPayload,
        );
        assistantReply = compRes.message;
        speechText = compRes.message;
      } else if (action.actionType === 'weather-query' && action.weatherQuery) {
        voice.setCoreState('thinking');
        try {
          const w = await jarvisApi.getWeather({ city: action.weatherQuery.city });
          const rainText =
            w.rainProbabilityPercent !== null && w.rainProbabilityPercent !== undefined
              ? `${w.rainProbabilityPercent}%`
              : 'Not Available';
          const lang =
            action.weatherQuery.language && action.weatherQuery.language !== 'auto'
              ? action.weatherQuery.language
              : prefs.voiceLanguage === 'hi' || prefs.voiceLanguage === 'gu'
                ? prefs.voiceLanguage
                : 'en';
          if (lang === 'hi') {
            assistantReply = `${w.city}, ${w.region} का मौसम: ${w.temperatureC.toFixed(1)}°C (महसूस ${w.apparentTempC.toFixed(1)}°C), ${w.condition}। नमी ${w.humidityPercent}%, हवा ${w.windKmh} km/h, बारिश की संभावना ${rainText}।`;
            speechText = `${w.city} में तापमान ${Math.round(w.temperatureC)} डिग्री सेल्सियस और मौसम ${w.condition} है। बारिश की संभावना ${rainText} है।`;
          } else if (lang === 'gu') {
            assistantReply = `${w.city}, ${w.region} નું હવામાન: ${w.temperatureC.toFixed(1)}°C (અનુભવ ${w.apparentTempC.toFixed(1)}°C), ${w.condition}. ભેજ ${w.humidityPercent}%, પવન ${w.windKmh} km/h, વરસાદની સંભાવના ${rainText}.`;
            speechText = `${w.city} માં હાલનું તાપમાન ${Math.round(w.temperatureC)} ડિગ્રી સેલ્સિયસ છે અને હવામાન ${w.condition} છે.`;
          } else {
            assistantReply = `Live Weather for ${w.city}, ${w.region}:\nTemperature: ${w.temperatureC.toFixed(1)}°C (Feels like ${w.apparentTempC.toFixed(1)}°C)\nCondition: ${w.condition}\nHumidity: ${w.humidityPercent}% · Wind: ${w.windKmh} km/h · Rain Probability: ${rainText}`;
            speechText = `${w.city} is currently ${Math.round(w.temperatureC)} degrees Celsius with ${w.condition}. Rain probability is ${rainText} and humidity is ${w.humidityPercent} percent.`;
          }
        } catch (err) {
          assistantReply =
            err instanceof Error
              ? `Unable to fetch live weather: ${err.message}`
              : 'Unable to fetch live weather right now.';
          speechText = assistantReply;
        }
      } else if (action.actionType === 'system-monitor-check') {
        voice.setCoreState('thinking');
        navigateTo('system-monitor');
        try {
          const fresh = await jarvisApi.getSystemMetrics();
          setSystemMetrics(fresh);
          const cpuStr =
            fresh.serverCpuLoadPercent !== null ? `${fresh.serverCpuLoadPercent}%` : 'Not Available';
          const diskStr = fresh.diskPercent !== null ? `${fresh.diskPercent}%` : 'Not Available';
          const tempStr = fresh.cpuTempC !== null ? `${fresh.cpuTempC}°C` : 'Not Available';
          const batStr = fresh.batteryPercent !== null ? `${fresh.batteryPercent}%` : 'Not Available';
          const alertsText =
            fresh.alerts.length > 0
              ? `\nAlerts:\n${fresh.alerts.map((a) => `- ${a}`).join('\n')}`
              : '\nStatus: Nominal (No threshold alerts)';
          assistantReply = `Live PC System Monitor (${fresh.platform}):\nCPU Load: ${cpuStr} (${fresh.cpuCores} cores)\nRAM Usage: ${fresh.serverRamPercent}%\nDisk Usage: ${diskStr}\nCPU Temperature: ${tempStr}\nBattery: ${batStr}${alertsText}`;
          speechText = `System monitor active. CPU is ${cpuStr}, RAM usage is ${fresh.serverRamPercent} percent, disk usage is ${diskStr}. ${
            fresh.alerts.length > 0 ? fresh.alerts[0] : 'All monitored systems nominal.'
          }`;
        } catch (err) {
          assistantReply =
            err instanceof Error
              ? `Unable to retrieve system metrics: ${err.message}`
              : 'Unable to retrieve system metrics.';
          speechText = assistantReply;
        }
      } else if (action.actionType === 'news-briefing' && action.newsQuery) {
        voice.setCoreState('thinking');
        const effectiveNewsLang: 'en' | 'hi' | 'gu' =
          action.newsQuery.language === 'hi' || action.newsQuery.language === 'gu'
            ? action.newsQuery.language
            : prefs.voiceLanguage === 'hi' || prefs.voiceLanguage === 'gu'
              ? prefs.voiceLanguage
              : 'en';
        try {
          const newsRes =
            action.newsQuery.region === 'india'
              ? await jarvisApi.getIndiaNews(action.newsQuery.filter, effectiveNewsLang)
              : await jarvisApi.getGujaratNews(action.newsQuery.filter, effectiveNewsLang);
          const count = action.newsQuery.limit ?? 6;
          const top = newsRes.articles.slice(0, count);
          if (top.length === 0) {
            assistantReply = 'Live RSS feed returned no headlines at this moment.';
            speechText = assistantReply;
          } else {
            const regionTitle =
              action.newsQuery.region === 'india'
                ? `India Live News (${action.newsQuery.filter.toUpperCase()})`
                : `Gujarat Live News (${action.newsQuery.filter.toUpperCase()})`;
            const lines = top.map(
              (item, i) => `${i + 1}. ${item.title} (${item.source})\n   ${item.link}`,
            );
            assistantReply = `${regionTitle} — ${top.length} Verified Headlines:\n\n${lines.join('\n\n')}`;
            speechText = `${regionTitle}. ${top
              .slice(0, 6)
              .map((a, idx) => `Headline ${idx + 1}: ${a.title}, via ${a.source}.`)
              .join(' ')}`;
          }
        } catch (err) {
          assistantReply =
            err instanceof Error
              ? `Unable to fetch live news: ${err.message}`
              : 'Unable to fetch live news feed right now.';
          speechText = assistantReply;
        }
      } else if (action.actionType === 'music-play') {
        const res = await devotionalPlayer.playByQuery(action.musicQuery || '');
        if (res.started && res.track) {
          assistantReply = `${
            res.notice ? `${res.notice}\n\n` : ''
          }Now playing: "${res.track.title}" by ${res.track.artist} (${res.track.license}).\nSource: ${res.track.archiveUrl}`;
          speechText = res.notice
            ? `${res.notice} Starting ${res.track.title}.`
            : `Playing verified audio: ${res.track.title}.`;
        } else {
          assistantReply = res.notice || 'Unable to start devotional audio playback right now.';
          speechText = assistantReply;
        }
      } else if (action.actionType === 'music-pause') {
        devotionalPlayer.pause();
        assistantReply = 'Audio playback paused.';
        speechText = assistantReply;
      } else if (action.actionType === 'music-resume') {
        await devotionalPlayer.resume();
        assistantReply = devotionalPlayer.currentTrack
          ? `Resumed playback: ${devotionalPlayer.currentTrack.title}.`
          : 'No paused track in queue.';
        speechText = assistantReply;
      } else if (action.actionType === 'music-stop') {
        devotionalPlayer.stop();
        assistantReply = 'Audio playback stopped.';
        speechText = assistantReply;
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: assistantReply,
        timestamp: new Date().toISOString(),
        model: 'command-engine',
      };
      setMessages((prev) => [...prev, assistantMsg]);
      showToast(action.summary);

      if (speakConfirmation) {
        await voice.speakWithFallback(speechText);
      } else {
        voice.setCoreState('idle');
      }
      return true;
    },
    [
      activeSection,
      devotionalPlayer,
      navigateTo,
      prefs.companionPermissions,
      prefs.companionUrl,
      prefs.voiceLanguage,
      showToast,
      voice,
    ],
  );

  useEffect(() => {
    commandExecutorRef.current = executeUniversalCommand;
  }, [executeUniversalCommand]);

  const handleSendPrompt = useCallback(
    async (opts: {
      prompt: string;
      agentId?: AgentId;
      useSearchGrounding?: boolean;
      urls?: string[];
      thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
      model?: GeminiModelId;
      speakReply?: boolean;
    }) => {
      const shouldSpeak = opts.speakReply ?? prefs.voiceReplyEnabled;

      if (!opts.agentId && !opts.useSearchGrounding && (!opts.urls || opts.urls.length === 0)) {
        const handled = await executeUniversalCommand(opts.prompt, shouldSpeak, true);
        if (handled) return;
      }

      if (!configStatus?.configured || offlineMode) {
        const notice = !configStatus?.configured
          ? 'Gemini API key is not configured yet. Open API Setup (Settings -> AI Core -> Gemini API Configuration) to connect your key.'
          : 'JARVIS is currently in Offline Mode. Click "API Setup" in the top bar or Settings -> AI Core to verify and reconnect Gemini.';
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}`,
            role: 'user',
            content: opts.prompt,
            timestamp: new Date().toISOString(),
          },
          {
            id: `msg-${Date.now() + 1}`,
            role: 'assistant',
            content: notice,
            timestamp: new Date().toISOString(),
            model: 'offline-mode',
          },
        ]);
        if (shouldSpeak) {
          void voice.speakWithFallback(notice);
        }
        return;
      }

      if (streamAbortRef.current) {
        streamAbortRef.current.abort();
      }
      const controller = new AbortController();
      streamAbortRef.current = controller;

      const userMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'user',
        content: opts.prompt,
        timestamp: new Date().toISOString(),
        agentId: opts.agentId,
      };
      setMessages((prev) => [...prev, userMsg]);
      voice.setCoreState('thinking');
      voice.setAssistantTranscript('');
      setIsStreaming(true);

      let streamedText = '';

      try {
        const res = await jarvisApi.streamChat(
          {
            prompt: opts.prompt,
            history: messages.slice(-8),
            agentId: opts.agentId,
            language: prefs.voiceLanguage,
            useSearchGrounding: opts.useSearchGrounding,
            urls: opts.urls,
            thinkingLevel: opts.thinkingLevel ?? activeProfile.thinkingLevel,
            model: opts.model,
            profileInstruction,
          },
          {
            signal: controller.signal,
            onChunk: (delta) => {
              streamedText += delta;
              voice.setAssistantTranscript(streamedText);
            },
          },
        );

        const sourcesBlock =
          res.sources.length > 0
            ? `\n\nSources:\n${res.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`
            : '';

        const finalContent = `${res.text}${sourcesBlock}`;
        voice.setAssistantTranscript('');
        setIsStreaming(false);

        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          content: finalContent,
          timestamp: new Date().toISOString(),
          agentId: opts.agentId,
          model: res.model,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        await refreshData();

        if (shouldSpeak) {
          await voice.speakWithFallback(res.text);
        } else {
          voice.setCoreState('idle');
        }
      } catch (err) {
        setIsStreaming(false);
        voice.setAssistantTranscript('');

        if (err instanceof DOMException && err.name === 'AbortError') {
          if (streamedText.trim()) {
            setMessages((prev) => [
              ...prev,
              {
                id: `msg-${Date.now() + 1}`,
                role: 'assistant',
                content: `${streamedText.trim()} [Stopped]`,
                timestamp: new Date().toISOString(),
                agentId: opts.agentId,
              },
            ]);
          }
          voice.setCoreState('idle');
          return;
        }

        voice.setCoreState('error');
        const msg = err instanceof Error ? err.message : 'AI request failed.';
        showToast(msg);
        await refreshData();
      } finally {
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
        }
      }
    },
    [
      activeProfile.thinkingLevel,
      configStatus?.configured,
      executeUniversalCommand,
      messages,
      offlineMode,
      prefs.voiceLanguage,
      prefs.voiceReplyEnabled,
      profileInstruction,
      refreshData,
      showToast,
      voice,
    ],
  );

  // Unified Air Keyboard Handler (identical path for Click, Pinch, and Dwell)
  const airKbRef = useRef({
    commandInputText,
    practiceMode,
    practiceText,
    airKbPage,
    airKbShift,
    airKbCaps,
    activeAgent,
    voiceReplyEnabled: prefs.voiceReplyEnabled,
  });
  airKbRef.current = {
    commandInputText,
    practiceMode,
    practiceText,
    airKbPage,
    airKbShift,
    airKbCaps,
    activeAgent,
    voiceReplyEnabled: prefs.voiceReplyEnabled,
  };

  const handleUnifiedAirKeyPress = useCallback(
    (rawKeyId: string) => {
      const snap = airKbRef.current;
      const activeBuffer = snap.practiceMode ? snap.practiceText : snap.commandInputText;

      const next = processAirKeyboardKey(
        {
          text: activeBuffer,
          page: snap.airKbPage,
          shift: snap.airKbShift,
          capsLock: snap.airKbCaps,
        },
        rawKeyId,
      );

      setLastPressedAirKeyId(next.pressedKeyId);
      window.setTimeout(() => {
        setLastPressedAirKeyId((curr) => (curr === next.pressedKeyId ? null : curr));
      }, 180);

      setAirKbPage(next.nextPage);
      setAirKbShift(next.nextShift);
      setAirKbCaps(next.nextCapsLock);

      if (next.close) {
        setAirKeyboardOpen(false);
        return;
      }

      if (snap.practiceMode) {
        if (next.submit) {
          setPracticeText((t) => `${t} [ENTER] `);
        } else {
          setPracticeText(next.nextText);
        }
        return;
      }

      if (next.submit) {
        const prompt = snap.commandInputText.trim();
        if (prompt) {
          setCommandInputText('');
          void handleSendPrompt({
            prompt,
            agentId: snap.activeAgent ?? undefined,
            speakReply: snap.voiceReplyEnabled,
          });
        }
        return;
      }

      setCommandInputText(next.nextText);
    },
    [handleSendPrompt],
  );

  const handleSpeakNewsBriefing = useCallback(
    async (headlineTitle: string, textToRead: string, articles: NewsArticle[]) => {
      const linksList = articles
        .slice(0, 6)
        .map((a, idx) => `${idx + 1}. ${a.title} (${a.source})\n   ${a.link}`)
        .join('\n\n');
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'assistant',
          content: `${headlineTitle} — Live Briefing\n\n${linksList}`,
          timestamp: new Date().toISOString(),
          model: 'live-news',
        },
      ]);
      await voice.speakWithFallback(textToRead);
    },
    [voice],
  );

  const handleRunDailyBriefing = useCallback(async () => {
    voice.setCoreState('thinking');
    try {
      const [weatherRes, indiaRes, gujaratRes] = await Promise.all([
        jarvisApi.getWeather('vadodara').catch(() => null),
        jarvisApi.getIndiaNews('all').catch(() => ({ articles: [] as NewsArticle[] })),
        jarvisApi.getGujaratNews('all').catch(() => ({ articles: [] as NewsArticle[] })),
      ]);
      const topIndia = indiaRes.articles.slice(0, 3);
      const topGuj = gujaratRes.articles.slice(0, 2);
      const weatherLine = weatherRes
        ? `Vadodara weather is ${Math.round(weatherRes.temperatureC)} degrees Celsius with ${weatherRes.condition}.`
        : 'Vadodara live weather unavailable.';

      const spoken = `Good briefing, ${prefs.userName}. ${weatherLine} Top India headlines: ${topIndia
        .map((a, i) => `${i + 1}. ${a.title}`)
        .join('. ')}. Gujarat update: ${topGuj.map((a) => a.title).join('. ')}.`;

      const textBody = [
        `DAILY INTELLIGENCE BRIEFING`,
        weatherRes
          ? `Weather: ${weatherRes.city} ${Math.round(weatherRes.temperatureC)}°C · ${weatherRes.condition} · Humidity ${weatherRes.humidityPercent}%`
          : '',
        '',
        'INDIA TOP HEADLINES:',
        ...topIndia.map((a, i) => `${i + 1}. ${a.title} (${a.source})\n   ${a.link}`),
        '',
        'GUJARAT UPDATES:',
        ...topGuj.map((a, i) => `${i + 1}. ${a.title} (${a.source})\n   ${a.link}`),
      ]
        .filter(Boolean)
        .join('\n');

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'assistant',
          content: textBody,
          timestamp: new Date().toISOString(),
          model: 'daily-briefing',
        },
      ]);
      await voice.speakWithFallback(spoken);
    } catch (err) {
      voice.setCoreState('idle');
      showToast(err instanceof Error ? err.message : 'Unable to generate daily briefing.');
    }
  }, [prefs.userName, showToast, voice]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        voice.toggleVoiceSession();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        commandInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsModal({ open: true, tab: 'settings' });
      } else if (e.key === 'Escape') {
        if (pendingSensitiveAction) {
          setPendingSensitiveAction(null);
        } else if (airKeyboardOpen) {
          setAirKeyboardOpen(false);
        } else if (settingsModal.open) {
          setSettingsModal((s) => ({ ...s, open: false }));
        } else if (whatsAppModal.open) {
          setWhatsAppModal((w) => ({ ...w, open: false }));
        } else {
          stopAllResponses();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    airKeyboardOpen,
    pendingSensitiveAction,
    settingsModal.open,
    stopAllResponses,
    voice,
    whatsAppModal.open,
  ]);

  if (!startupDone) {
    return (
      <StartupSequenceModal
        onComplete={(result) => void handleStartupComplete(result)}
        onOpenApiSetup={() => void handleStartupOpenSetup()}
        onContinueOffline={() => void handleContinueOffline()}
      />
    );
  }

  if (bootLoading) {
    return (
      <div
        className="min-h-[100dvh] w-full overflow-x-hidden hud-grid-bg flex flex-col items-center justify-center p-6 text-center"
        style={{ backgroundColor: 'var(--j-bg)' }}
      >
        <div className="h-14 w-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center mb-4">
          <Cpu className="h-7 w-7 text-cyan-300 animate-spin" />
        </div>
        <h1 className="text-2xl font-display font-bold tracking-[0.22em] text-white">
          J.A.R.V.I.S. CLASSIC
        </h1>
        <p className="mt-1 text-xs font-mono tracking-widest text-cyan-300">
          LOADING SECURE WORKSPACE...
        </p>
      </div>
    );
  }

  if (bootError || !configStatus) {
    return (
      <div
        className="min-h-[100dvh] w-full overflow-y-auto overflow-x-hidden hud-grid-bg flex flex-col items-center p-6 box-border"
        style={{ backgroundColor: 'var(--j-bg)' }}
      >
        <div className="my-auto max-w-md w-full hud-panel-elevated rounded-2xl p-6 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
          <h1 className="text-lg font-display font-bold text-white">
            Command Center Connection Error
          </h1>
          <p className="text-sm text-slate-300">
            {bootError || 'Unable to verify server configuration status.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadInitialState()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg hud-btn-primary font-semibold text-sm cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => void handleStartupOpenSetup()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-cyan-500/40 text-xs font-semibold text-cyan-200 hover:bg-white/10 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" />
              API Setup
            </button>
          </div>
        </div>
      </div>
    );
  }

  if ((!configStatus.configured && !offlineMode) || reconfigureMode) {
    return (
      <SetupWizard
        initialStatus={configStatus}
        initialVerified={apiVerified}
        isReconfigure={reconfigureMode && (configStatus.configured || offlineMode)}
        onContinueOffline={() => void handleContinueOffline()}
        onCancel={() => setReconfigureMode(false)}
        onConfigured={async (nextStatus) => {
          setConfigStatus(nextStatus);
          setApiVerified(true);
          setOfflineMode(false);
          setReconfigureMode(false);
          const [bundle, metrics] = await Promise.all([
            jarvisApi.getData(),
            jarvisApi.getSystemMetrics(),
          ]);
          setData(bundle);
          setSystemMetrics(metrics);
        }}
      />
    );
  }

  if (!data) {
    return null;
  }

  return (
    <div
      className="relative min-h-[100dvh] w-full max-w-full flex overflow-x-hidden"
      style={{ backgroundColor: 'var(--j-bg)', color: 'var(--j-text)' }}
    >
      <ParticleField />

      <Sidebar
        activeSection={activeSection}
        onSelectSection={navigateTo}
        coreState={voice.coreState}
        audioLevel={voice.audioLevel}
        isMicActive={voice.isMicActive}
        isMuted={voice.isMuted}
        voiceLanguage={prefs.voiceLanguage}
        voiceSensitivity={prefs.voiceSensitivity ?? 1.0}
        volume={prefs.volume}
        onToggleMic={voice.toggleVoiceSession}
        onVoiceLanguageChange={(lang) => void handleUpdatePreferences({ voiceLanguage: lang })}
        onVoiceSensitivityChange={(val) =>
          void handleUpdatePreferences({ voiceSensitivity: val })
        }
        onVolumeChange={(val) => void handleUpdatePreferences({ volume: val })}
        onTestVoice={() =>
          void voice.speakWithFallback(
            `J.A.R.V.I.S. voice system verified for ${prefs.userName}. Audio output nominal.`,
          )
        }
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        assistantName={assistantName}
        accentColor={activeTheme.accentColor}
      />

      <div className="relative z-10 flex-1 min-w-0 min-h-0 flex flex-col min-h-[100dvh]">
        <TopHeader
          configStatus={configStatus}
          apiVerified={apiVerified}
          offlineMode={offlineMode}
          isOnline={isOnline}
          data={data}
          activeProfileName={assistantName}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={navigateTo}
          onMarkFeedRead={async () => {
            const updatedFeed = await jarvisApi.markFeedRead();
            setData((prev) => (prev ? { ...prev, feed: updatedFeed } : prev));
          }}
          onOpenSettings={() =>
            setSettingsModal({ open: true, tab: 'settings', category: 'jarvis-voice' })
          }
          onOpenApiSettings={() =>
            setSettingsModal({ open: true, tab: 'settings', category: 'ai-core' })
          }
          onOpenProfile={() =>
            setSettingsModal({ open: true, tab: 'profile', category: 'security-history' })
          }
        />

        {offlineMode && (
          <div className="bg-amber-950/60 border-b border-amber-500/40 px-4 py-2 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                Offline Workspace Mode active — local monitor, weather, news, music, and command tools are available. Configure Gemini API anytime to enable AI replies.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setSettingsModal({ open: true, tab: 'settings', category: 'ai-core' })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Configure Gemini API
            </button>
          </div>
        )}

        {!isOnline && (
          <div className="bg-amber-950/70 border-b border-amber-500/40 px-4 py-2 text-xs text-amber-200 flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Network disconnected. Offline cached workspace is active; AI requests will resume when connectivity returns.
            </span>
          </div>
        )}

        {toastMessage && (
          <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl hud-panel-elevated text-xs flex items-center justify-between gap-3">
            <span className="hud-text-accent">{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-slate-300 hover:text-white font-mono cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Background Devotional Music Mini Controller Bar when navigating across pages */}
        {devotionalPlayer.currentTrack && activeSection !== 'music-center' && (
          <div className="mx-4 mt-3 px-4 py-2 rounded-xl hud-panel border border-cyan-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigateTo('music-center')}
              className="flex items-center gap-2 text-cyan-200 hover:text-white truncate cursor-pointer"
            >
              <Music className="h-4 w-4 text-cyan-300 shrink-0" />
              <span className="font-mono font-semibold">
                {devotionalPlayer.isPlaying ? 'PLAYING:' : 'PAUSED:'}
              </span>
              <span className="truncate">{devotionalPlayer.currentTrack.title}</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void devotionalPlayer.togglePlayPause()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 cursor-pointer"
              >
                {devotionalPlayer.isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>{devotionalPlayer.isPlaying ? 'Pause' : 'Resume'}</span>
              </button>
              <button
                type="button"
                onClick={devotionalPlayer.stop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop</span>
              </button>
            </div>
          </div>
        )}

        <main
          data-jarvis-scroll="true"
          className="flex-1 min-h-0 p-3 sm:p-5 overflow-y-auto overflow-x-hidden hud-scrollbar"
        >
          {activeSection === 'command-center' ? (
            <CommandCenterDashboard
              configStatus={configStatus}
              data={data}
              systemMetrics={systemMetrics}
              coreState={voice.coreState}
              audioLevel={voice.audioLevel}
              isMicActive={voice.isMicActive}
              isMuted={voice.isMuted}
              isSpeechPaused={voice.isSpeechPaused}
              voiceLanguage={prefs.voiceLanguage}
              isOnline={isOnline}
              focusMode={focusMode}
              activeTheme={activeTheme}
              visualization={prefs.visualization ?? DEFAULT_VISUALIZATION_SETTINGS}
              activeProfileName={assistantName}
              assistantName={assistantName}
              messages={messages}
              liveUserTranscript={voice.liveTranscript}
              liveAssistantTranscript={voice.assistantTranscript}
              isStreaming={isStreaming}
              voiceReplyEnabled={prefs.voiceReplyEnabled}
              gestureEnabled={prefs.gestureEnabled}
              airKeyboardOpen={airKeyboardOpen}
              voiceError={voice.voiceError}
              inputValue={commandInputText}
              onInputChange={setCommandInputText}
              inputRef={commandInputRef}
              onSubmitCommand={async (prompt) => {
                await handleSendPrompt({
                  prompt,
                  agentId: activeAgent ?? undefined,
                  speakReply: prefs.voiceReplyEnabled,
                });
              }}
              onTalkClick={voice.toggleVoiceSession}
              onToggleMute={voice.toggleMute}
              onRetryMic={() => void voice.retryMicrophone()}
              onStopSpeaking={voice.stopSpeaking}
              onVisualizationModeChange={(mode: VisualizationMode) =>
                void handleUpdatePreferences({
                  visualization: {
                    ...(prefs.visualization ?? DEFAULT_VISUALIZATION_SETTINGS),
                    visualizationMode: mode,
                  },
                })
              }
              onClearConversation={() => {
                setMessages([]);
                voice.setLiveTranscript('');
                voice.setAssistantTranscript('');
              }}
              onStopResponse={stopAllResponses}
              onPauseSpeech={voice.pauseSpeaking}
              onResumeSpeech={voice.resumeSpeaking}
              onToggleVoiceReply={() =>
                void handleUpdatePreferences({ voiceReplyEnabled: !prefs.voiceReplyEnabled })
              }
              onToggleGesture={() =>
                void handleUpdatePreferences({ gestureEnabled: !prefs.gestureEnabled })
              }
              onToggleAirKeyboard={() => handleToggleAirKeyboard()}
              onSpeakText={(txt) => void voice.speakWithFallback(txt)}
              onNavigate={navigateTo}
              onDispatchAgent={(agentId) => {
                setActiveAgent(agentId);
                navigateTo('ai-core');
              }}
              onToggleTaskStatus={async (taskId, nextStatus) => {
                await jarvisApi.updateTask(taskId, {
                  status: nextStatus,
                  progress: nextStatus === 'completed' ? 100 : 0,
                });
                await refreshData();
              }}
              onStartNewTask={() => navigateTo('tasks')}
              onStartVoiceChat={() => {
                if (!voice.isMicActive) {
                  voice.toggleVoiceSession();
                }
              }}
              onRunDefaultWorkflow={() => navigateTo('workflows')}
              onRunDailyBriefing={() => void handleRunDailyBriefing()}
            />
          ) : activeSection === 'video-studio' ? (
            <VideoGeneratorView
              configStatus={configStatus}
              offlineMode={offlineMode}
              initialPrompt={pendingVideoPrompt}
              onClearInitialPrompt={() => setPendingVideoPrompt(null)}
              onOpenApiSetup={() =>
                setSettingsModal({ open: true, tab: 'settings', category: 'ai-core' })
              }
              onNotify={showToast}
            />
          ) : activeSection === 'india-news' || activeSection === 'gujarat-news' ? (
            <IntelligenceHubView
              mode={activeSection === 'india-news' ? 'india' : 'gujarat'}
              defaultLanguage={prefs.voiceLanguage}
              isSpeaking={voice.coreState === 'speaking'}
              isSpeechPaused={voice.isSpeechPaused}
              onSpeakBriefing={handleSpeakNewsBriefing}
              onPauseSpeech={voice.pauseSpeaking}
              onResumeSpeech={voice.resumeSpeaking}
              onStopSpeech={stopAllResponses}
              onAnalyzeHeadline={(prompt) => {
                navigateTo('command-center');
                void handleSendPrompt({
                  prompt,
                  speakReply: prefs.voiceReplyEnabled,
                });
              }}
            />
          ) : activeSection === 'weather' ? (
            <WeatherIntelligenceView
              onSpeakWeather={async (spokenSummary) => {
                await voice.speakWithFallback(spokenSummary);
              }}
            />
          ) : activeSection === 'system-monitor' ? (
            <SystemMonitorView
              initialMetrics={systemMetrics}
              companionUrl={prefs.companionUrl}
              accentColor={activeTheme.accentColor}
            />
          ) : activeSection === 'music-center' ? (
            <MusicDevotionalView
              tracks={devotionalPlayer.tracks}
              currentTrack={devotionalPlayer.currentTrack}
              isPlaying={devotionalPlayer.isPlaying}
              currentTime={devotionalPlayer.currentTime}
              duration={devotionalPlayer.duration}
              loading={devotionalPlayer.loading}
              error={devotionalPlayer.error}
              notice={devotionalPlayer.notice}
              history={devotionalPlayer.history}
              volume={prefs.volume}
              onLoadCatalog={devotionalPlayer.loadCatalog}
              onPlayTrack={devotionalPlayer.playTrack}
              onTogglePlayPause={devotionalPlayer.togglePlayPause}
              onStop={devotionalPlayer.stop}
              onSeek={devotionalPlayer.seek}
              onVolumeChange={(val) => void handleUpdatePreferences({ volume: val })}
            />
          ) : activeSection === 'commands' ? (
            <CommandCatalogView
              companionPermissions={prefs.companionPermissions}
              onExecuteCommand={(phrase, reqConfirm) => {
                void executeUniversalCommand(phrase, prefs.voiceReplyEnabled, reqConfirm);
              }}
            />
          ) : (
            <SectionWorkspaces
              section={activeSection}
              configStatus={configStatus}
              data={data}
              messages={messages}
              activeAgent={activeAgent}
              onSelectAgent={(id) => {
                setActiveAgent(id);
                if (id) navigateTo('ai-core');
              }}
              onSendPrompt={handleSendPrompt}
              onSpeakText={(txt) => void voice.speakWithFallback(txt)}
              onSaveConversation={async () => {
                if (messages.length === 0) return;
                const firstUser = messages.find((m) => m.role === 'user')?.content;
                const title = firstUser ? firstUser.slice(0, 48) : currentThreadTitle;
                await jarvisApi.saveConversation({
                  id: currentThreadId,
                  title,
                  messages,
                });
                await refreshData();
                showToast('Conversation thread saved to memory vault.');
              }}
              onLoadConversation={(msgs, title) => {
                setMessages(msgs);
                setCurrentThreadTitle(title);
                setCurrentThreadId(`conv-${Date.now()}`);
                navigateTo('command-center');
              }}
              onDeleteConversation={async (id) => {
                await jarvisApi.deleteConversation(id);
                await refreshData();
              }}
              onCreateTask={async (input) => {
                await jarvisApi.createTask(input);
                await refreshData();
              }}
              onUpdateTask={async (id, status) => {
                await jarvisApi.updateTask(id, {
                  status,
                  progress: status === 'completed' ? 100 : 0,
                });
                await refreshData();
              }}
              onDeleteTask={async (id) => {
                await jarvisApi.deleteTask(id);
                await refreshData();
              }}
              onCreateEvent={async (input) => {
                await jarvisApi.createEvent(input);
                await refreshData();
              }}
              onDeleteEvent={async (id) => {
                await jarvisApi.deleteEvent(id);
                await refreshData();
              }}
              onCreateMemory={async (input) => {
                await jarvisApi.createMemory(input);
                await refreshData();
              }}
              onDeleteMemory={async (id) => {
                await jarvisApi.deleteMemory(id);
                await refreshData();
              }}
              onCreateKnowledge={async (input) => {
                await jarvisApi.createKnowledge(input);
                await refreshData();
              }}
              onDeleteKnowledge={async (id) => {
                await jarvisApi.deleteKnowledge(id);
                await refreshData();
              }}
              onCreateWorkflow={async (input) => {
                await jarvisApi.createWorkflow(input);
                await refreshData();
              }}
              onRunWorkflow={async (id) => {
                await jarvisApi.runWorkflow(id);
                await refreshData();
              }}
              onDeleteWorkflow={async (id) => {
                await jarvisApi.deleteWorkflow(id);
                await refreshData();
              }}
              gestureEnabled={prefs.gestureEnabled}
              gestureSettings={prefs.gestureSettings}
              airKeyboardOpen={airKeyboardOpen}
              gestureRuntimeStatus={gestureDiagnostics}
              onToggleGesture={(val) => void handleUpdatePreferences({ gestureEnabled: val })}
              onUpdateGestureSettings={handleUpdateGestureSettings}
              onToggleAirKeyboard={() => handleToggleAirKeyboard()}
              onRecalibrateGestures={handleRecalibrateGestures}
              onResetGestureSettings={handleResetGestureSettings}
            />
          )}

          <footer className="mt-6 pt-3 border-t hud-border-subtle flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
            <span>J.A.R.V.I.S. CLASSIC — ADVANCED PERSONAL AI ASSISTANT</span>
            <span>POWERED BY ANANT MEDIA CREATIVE · CREATED BY ANANT PRAJAPATI</span>
          </footer>
        </main>
      </div>

      {/* OS / Desktop Companion Confirmation Gate */}
      {pendingSensitiveAction && (
        <div
          role="dialog"
          aria-label={
            pendingSensitiveAction.payload.action === 'shutdown'
              ? 'Confirm Computer Shutdown'
              : 'Confirm System Action'
          }
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            className={`max-w-md w-full hud-panel-elevated rounded-2xl p-5 space-y-4 ${
              pendingSensitiveAction.payload.action === 'shutdown'
                ? 'border border-rose-500/60'
                : 'border border-amber-400/50'
            }`}
          >
            <div
              className={`flex items-center gap-2.5 ${
                pendingSensitiveAction.payload.action === 'shutdown'
                  ? 'text-rose-300'
                  : 'text-amber-300'
              }`}
            >
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <h3 className="text-sm font-display font-bold tracking-wider">
                {pendingSensitiveAction.payload.action === 'shutdown'
                  ? 'CONFIRM COMPUTER SHUTDOWN'
                  : 'CONFIRM SYSTEM COMMAND'}
              </h3>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              {pendingSensitiveAction.payload.action === 'shutdown'
                ? 'Are you sure you want to shut down this computer? Unsaved desktop work may be lost. This action only executes via the allowlisted Desktop Companion when System Power Control is enabled.'
                : 'JARVIS requires your permission before executing this desktop action via the allowlisted Desktop Companion:'}
            </p>
            <div className="p-3 rounded-xl bg-[#030816] border border-cyan-500/25 font-mono text-xs text-cyan-200">
              {pendingSensitiveAction.summary} ({pendingSensitiveAction.phrase})
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSensitiveAction(null)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = pendingSensitiveAction;
                  setPendingSensitiveAction(null);
                  const confirmedPayload =
                    act.payload.action === 'shutdown'
                      ? { ...act.payload, confirmed: true }
                      : act.payload;
                  void executeConfirmedCompanion(confirmedPayload, act.speakConfirmation);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  pendingSensitiveAction.payload.action === 'shutdown'
                    ? 'bg-rose-500 hover:bg-rose-400 text-white'
                    : 'hud-btn-primary'
                }`}
              >
                {pendingSensitiveAction.payload.action === 'shutdown'
                  ? 'Confirm Shutdown'
                  : 'Confirm & Execute'}
              </button>
            </div>
          </div>
        </div>
      )}

      <AirKeyboardModal
        open={airKeyboardOpen}
        textValue={commandInputText}
        page={airKbPage}
        shift={airKbShift}
        capsLock={airKbCaps}
        practiceMode={practiceMode}
        practiceText={practiceText}
        handMode={prefs.gestureSettings.keyboardHandMode}
        typingMode={prefs.gestureSettings.typingMode ?? 'both'}
        dwellProgress={dwellProgress}
        diagnostics={gestureDiagnostics}
        hoveredKeyId={hoveredAirKeyId}
        lastPressedKeyId={lastPressedAirKeyId}
        onKeyPress={handleUnifiedAirKeyPress}
        onTogglePracticeMode={() => setPracticeMode((m) => !m)}
        onClearPracticeText={() => setPracticeText('')}
        onClose={() => handleToggleAirKeyboard(false)}
        onSubmitPrompt={() => handleUnifiedAirKeyPress('ENTER')}
      />

      <GestureControlOverlay
        enabled={prefs.gestureEnabled}
        settings={prefs.gestureSettings}
        airKeyboardOpen={airKeyboardOpen}
        recalibrateSignal={recalibrateSignal}
        onToggleEnabled={(val) => void handleUpdatePreferences({ gestureEnabled: val })}
        onToggleAirKeyboard={(open) => handleToggleAirKeyboard(open)}
        onUpdateSettings={handleUpdateGestureSettings}
        onHoveredAirKeyChange={setHoveredAirKeyId}
        onAirKeyPress={handleUnifiedAirKeyPress}
        onDwellProgressChange={setDwellProgress}
        onGestureStatusChange={setGestureDiagnostics}
      />

      <SettingsModal
        open={settingsModal.open}
        initialTab={settingsModal.tab}
        initialCategory={settingsModal.category}
        configStatus={configStatus}
        apiVerified={apiVerified}
        preferences={prefs}
        conversations={data.conversations}
        airKeyboardOpen={airKeyboardOpen}
        micDevices={voice.micDevices}
        micInputLevel={voice.micInputLevel}
        isMicMuted={voice.isMuted}
        voiceError={voice.voiceError}
        onClose={() => setSettingsModal((s) => ({ ...s, open: false }))}
        onSavePreferences={handleUpdatePreferences}
        onSelectProfile={handleSelectProfile}
        onSelectTheme={handleSelectTheme}
        onTestVoiceProfile={voice.testVoiceProfile}
        onTestMicrophone={voice.testMicrophone}
        onRetryMicrophone={voice.retryMicrophone}
        onToggleMicMute={voice.toggleMute}
        onClearAllConversations={async () => {
          await jarvisApi.clearConversations();
          setMessages([]);
          await refreshData();
          showToast('Saved conversation history cleared.');
        }}
        onConfigUpdated={(nextStatus, verified) => {
          setConfigStatus(nextStatus);
          if (typeof verified === 'boolean') {
            setApiVerified(verified);
            if (nextStatus.configured && verified) {
              setOfflineMode(false);
            }
          } else if (!nextStatus.configured) {
            setApiVerified(false);
          }
          void refreshData();
        }}
        onChangeApiKey={() => {
          setSettingsModal((s) => ({ ...s, open: false }));
          setReconfigureMode(true);
        }}
        onToggleAirKeyboard={() => handleToggleAirKeyboard()}
        onRecalibrateGestures={handleRecalibrateGestures}
        onResetGestureSettings={handleResetGestureSettings}
      />

      <WhatsAppReviewModal
        open={whatsAppModal.open}
        draft={whatsAppModal.draft}
        companionConnected={whatsAppModal.companionConnected}
        onClose={() => setWhatsAppModal((w) => ({ ...w, open: false }))}
        onConfirmSend={async (finalUrl, contactLabel, messageText, useCompanion) => {
          setWhatsAppModal((w) => ({ ...w, open: false }));
          if (useCompanion) {
            const res = await dispatchToDesktopCompanion(
              prefs.companionUrl,
              prefs.companionPermissions,
              { action: 'open-app', target: 'whatsapp' },
            );
            showToast(res.message);
          } else if (isValidHttpUrl(finalUrl)) {
            window.open(finalUrl, '_blank', 'noopener,noreferrer');
            showToast(`Opened WhatsApp for ${contactLabel}.`);
          }
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}`,
              role: 'assistant',
              content: `Confirmed WhatsApp launch for ${contactLabel}${
                messageText ? `: "${messageText}"` : '.'
              }`,
              timestamp: new Date().toISOString(),
              model: 'command-engine',
            },
          ]);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <JarvisAppShell />
    </ErrorBoundary>
  );
}
