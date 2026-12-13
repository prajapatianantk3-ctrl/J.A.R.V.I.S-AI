import {
  Bot,
  Calendar,
  Globe,
  Monitor,
  Music,
  Play,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import React, { useState } from 'react';
import type { CompanionPermissions } from '../types/jarvis';

interface CommandCatalogViewProps {
  companionPermissions: CompanionPermissions;
  onExecuteCommand: (commandText: string, requiresConfirmation: boolean) => void;
}

type CommandCategoryId = 'all' | 'system' | 'browser' | 'ai' | 'productivity' | 'media';

interface CatalogCommand {
  id: string;
  category: Exclude<CommandCategoryId, 'all'>;
  title: string;
  phrase: string;
  description: string;
  requiresConfirmation: boolean;
}

const CATALOG: CatalogCommand[] = [
  {
    id: 'sys-chrome',
    category: 'system',
    title: 'Launch Google Chrome',
    phrase: 'Open Chrome',
    description: 'Opens Google Chrome via the allowlisted Desktop Companion bridge.',
    requiresConfirmation: true,
  },
  {
    id: 'sys-spotify',
    category: 'system',
    title: 'Launch Spotify',
    phrase: 'Open Spotify',
    description: 'Launches the allowlisted Spotify desktop client via Desktop Companion.',
    requiresConfirmation: true,
  },
  {
    id: 'sys-notepad',
    category: 'system',
    title: 'Launch Notepad',
    phrase: 'Open Notepad',
    description: 'Opens Notepad on desktop via Desktop Companion.',
    requiresConfirmation: true,
  },
  {
    id: 'sys-calc',
    category: 'system',
    title: 'Launch Calculator',
    phrase: 'Open Calculator',
    description: 'Launches local Calculator app via Desktop Companion.',
    requiresConfirmation: true,
  },
  {
    id: 'sys-close-notepad',
    category: 'system',
    title: 'Close Notepad',
    phrase: 'Close Notepad',
    description: 'Safely closes allowlisted Notepad window via Desktop Companion.',
    requiresConfirmation: true,
  },
  {
    id: 'sys-win-settings',
    category: 'system',
    title: 'Open Windows Settings',
    phrase: 'Open Windows Settings',
    description: 'Opens Windows System Settings via the local Desktop Companion bridge.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-bt-settings',
    category: 'system',
    title: 'Open Bluetooth Settings',
    phrase: 'Open Bluetooth Settings',
    description: 'Opens Windows Bluetooth & devices Settings via Desktop Companion.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-wifi-settings',
    category: 'system',
    title: 'Open Wi-Fi Settings',
    phrase: 'Open Wi-Fi Settings',
    description: 'Opens Windows Network & Wi-Fi Settings via Desktop Companion.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-win-min',
    category: 'system',
    title: 'Minimize Active Window',
    phrase: 'Minimize window',
    description: 'Minimizes the focused desktop window via Desktop Companion.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-win-max',
    category: 'system',
    title: 'Maximize Active Window',
    phrase: 'Maximize window',
    description: 'Maximizes the focused desktop window via Desktop Companion.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-win-switch',
    category: 'system',
    title: 'Switch Application',
    phrase: 'Switch application',
    description: 'Cycles focus to the next desktop application via Desktop Companion.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-health',
    category: 'system',
    title: 'Check PC System Health',
    phrase: 'Check system health',
    description: 'Opens the live PC Monitor and summarizes real CPU, RAM, Disk, and alert telemetry.',
    requiresConfirmation: false,
  },
  {
    id: 'sys-shutdown',
    category: 'system',
    title: 'Shut Down PC (Confirm Gate)',
    phrase: 'Shut down my PC',
    description: 'Always prompts an explicit shutdown confirmation dialog before power-off.',
    requiresConfirmation: true,
  },
  {
    id: 'br-youtube',
    category: 'browser',
    title: 'Open YouTube',
    phrase: 'Open YouTube',
    description: 'Opens https://www.youtube.com safely in a new browser tab.',
    requiresConfirmation: false,
  },
  {
    id: 'br-search',
    category: 'browser',
    title: 'Search Web via Google',
    phrase: 'Search latest ISRO missions',
    description: 'Opens a clean Google Search query in a new browser tab.',
    requiresConfirmation: false,
  },
  {
    id: 'br-scroll',
    category: 'browser',
    title: 'Scroll Workspace Down',
    phrase: 'Scroll down',
    description: 'Smoothly scrolls the active JARVIS Command Center panel.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-weather-vadodara',
    category: 'ai',
    title: 'Vadodara Live Weather & Rain',
    phrase: "What's the weather in Vadodara?",
    description: 'Queries Open-Meteo for live temperature, rain probability, and speaks the forecast.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-weather-gujarat',
    category: 'ai',
    title: 'Gujarat Weather (Hindi/Hinglish)',
    phrase: 'Gujarat weather batao',
    description: 'Speaks live Gujarat weather conditions, wind speed, and rain chance.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-india-news',
    category: 'ai',
    title: 'India Live Voice Briefing',
    phrase: 'What is happening in India right now?',
    description: 'Fetches today’s India RSS headlines, summarizes them, and reads aloud.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-gujarat-news',
    category: 'ai',
    title: 'Gujarat & Vadodara Briefing',
    phrase: 'Vadodara mein abhi kya ho raha hai?',
    description: 'Fetches Gujarat & Vadodara live intelligence updates and weather.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-tech-news',
    category: 'ai',
    title: 'India Technology News',
    phrase: 'Tell me today’s technology news',
    description: 'Retrieves and speaks today’s technology headlines across India.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-video-studio',
    category: 'ai',
    title: 'Open AI Video Studio',
    phrase: 'Open AI Video Studio',
    description: 'Opens Gemini Omni Flash AI Video Generator for text-to-video, image-to-video, and clip extension.',
    requiresConfirmation: false,
  },
  {
    id: 'ai-video-prompt',
    category: 'ai',
    title: 'Generate AI Video Scene',
    phrase: 'Generate video of a glowing futuristic city over a calm river at sunset',
    description: 'Opens AI Video Studio pre-filled with your video scene prompt.',
    requiresConfirmation: false,
  },
  {
    id: 'prod-wa',
    category: 'productivity',
    title: 'Prepare WhatsApp Draft',
    phrase: 'Send WhatsApp message to Anant: Meeting at 5 PM',
    description: 'Opens the WhatsApp review modal requiring manual confirmation before opening.',
    requiresConfirmation: false,
  },
  {
    id: 'prod-tasks',
    category: 'productivity',
    title: 'Open Task Mission Board',
    phrase: 'Open Tasks',
    description: 'Navigates to the persistent Task Registry.',
    requiresConfirmation: false,
  },
  {
    id: 'prod-calendar',
    category: 'productivity',
    title: 'Open Calendar Schedule',
    phrase: 'Open Calendar',
    description: 'Navigates to the scheduled events and mission reminders view.',
    requiresConfirmation: false,
  },
  {
    id: 'med-play-devotional',
    category: 'media',
    title: 'Play Authorized Devotional Audio',
    phrase: 'Play devotional music',
    description: 'Loads Creative Commons / Public Domain devotional recordings and begins playback.',
    requiresConfirmation: false,
  },
  {
    id: 'med-play-flute',
    category: 'media',
    title: 'Play Meditative Flute',
    phrase: 'Play meditative flute music',
    description: 'Streams peaceful open-license meditative flute music in the background.',
    requiresConfirmation: false,
  },
  {
    id: 'med-pause',
    category: 'media',
    title: 'Pause Music',
    phrase: 'Pause music',
    description: 'Pauses the active audio stream without losing progress.',
    requiresConfirmation: false,
  },
  {
    id: 'med-stop',
    category: 'media',
    title: 'Stop Music',
    phrase: 'Stop music',
    description: 'Stops audio playback immediately.',
    requiresConfirmation: false,
  },
];

export const CommandCatalogView: React.FC<CommandCatalogViewProps> = ({
  companionPermissions,
  onExecuteCommand,
}) => {
  const [category, setCategory] = useState<CommandCategoryId>('all');

  const filtered =
    category === 'all' ? CATALOG : CATALOG.filter((item) => item.category === category);

  const tabs: Array<{
    id: CommandCategoryId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', label: 'All Commands', icon: Terminal },
    { id: 'system', label: 'System', icon: Monitor },
    { id: 'browser', label: 'Browser', icon: Globe },
    { id: 'ai', label: 'AI & Briefings', icon: Bot },
    { id: 'productivity', label: 'Productivity', icon: Calendar },
    { id: 'media', label: 'Media', icon: Music },
  ];

  return (
    <div className="space-y-4 hud-section-enter">
      <div className="hud-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold tracking-wider text-white">
            JARVIS CATEGORIZED COMMAND CATALOG
          </h2>
          <p className="text-xs font-mono text-slate-400">
            Speak, type, or execute categorized System, Browser, AI, Weather, Productivity, and Media directives.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[10px] font-mono">
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              companionPermissions.allowLaunchApps
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-300'
            }`}
          >
            OS Launch: {companionPermissions.allowLaunchApps ? 'PERMITTED' : 'BLOCKED'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              companionPermissions.allowCloseApps
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-300'
            }`}
          >
            OS Close: {companionPermissions.allowCloseApps ? 'PERMITTED' : 'BLOCKED'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              companionPermissions.allowSystemSettings
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-300'
            }`}
          >
            Settings: {companionPermissions.allowSystemSettings ? 'PERMITTED' : 'BLOCKED'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg border ${
              companionPermissions.allowSystemPower
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/35 border-amber-500/40 text-amber-300'
            }`}
          >
            Power Confirm: {companionPermissions.allowSystemPower ? 'GATED' : 'LOCKED'}
          </span>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                active
                  ? 'hud-btn-primary border-transparent font-semibold'
                  : 'bg-[#050E24] hud-border-subtle text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filtered.map((cmd) => (
          <div
            key={cmd.id}
            className="hud-panel rounded-xl p-4 border border-cyan-500/25 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase text-cyan-300">
                  {cmd.category}
                </span>
                {cmd.requiresConfirmation && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300">
                    <ShieldAlert className="h-3 w-3" />
                    Confirm Required
                  </span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-white mt-1">{cmd.title}</h3>
              <p className="text-xs text-slate-400 mt-1">{cmd.description}</p>
              <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-[#030816] border border-cyan-500/20 text-[11px] font-mono text-cyan-200">
                &ldquo;{cmd.phrase}&rdquo;
              </div>
            </div>

            <button
              type="button"
              onClick={() => onExecuteCommand(cmd.phrase, cmd.requiresConfirmation)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg hud-btn-primary text-xs font-semibold cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Execute Command</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
