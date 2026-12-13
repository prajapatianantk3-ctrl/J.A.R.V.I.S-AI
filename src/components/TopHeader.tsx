import {
  Bell,
  CheckCheck,
  Cpu,
  KeyRound,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
  WifiOff,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type {
  ConfigStatusResponse,
  IntelligenceEvent,
  JarvisDataBundle,
  NavSection,
} from '../types/jarvis';

interface TopHeaderProps {
  configStatus: ConfigStatusResponse;
  apiVerified: boolean;
  offlineMode: boolean;
  isOnline: boolean;
  data: JarvisDataBundle;
  activeProfileName: string;
  onOpenMobileMenu: () => void;
  onNavigate: (section: NavSection) => void;
  onMarkFeedRead: () => void;
  onOpenSettings: () => void;
  onOpenApiSettings: () => void;
  onOpenProfile: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  configStatus,
  apiVerified,
  offlineMode,
  isOnline,
  data,
  activeProfileName,
  onOpenMobileMenu,
  onNavigate,
  onMarkFeedRead,
  onOpenSettings,
  onOpenApiSettings,
  onOpenProfile,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const unreadCount = useMemo(
    () => data.feed.filter((item) => !item.read).length,
    [data.feed],
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{ label: string; kind: string; section: NavSection }> = [];

    for (const t of data.tasks) {
      if (t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) {
        items.push({ label: t.title, kind: 'Task', section: 'tasks' });
      }
    }
    for (const m of data.memories) {
      if (m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q)) {
        items.push({ label: m.title, kind: 'Memory', section: 'memory' });
      }
    }
    for (const k of data.knowledge) {
      if (k.title.toLowerCase().includes(q) || k.content.toLowerCase().includes(q)) {
        items.push({ label: k.title, kind: 'Knowledge', section: 'knowledge-base' });
      }
    }
    for (const a of data.agents) {
      if (a.name.toLowerCase().includes(q) || a.capability.toLowerCase().includes(q)) {
        items.push({ label: a.name, kind: 'Agent', section: 'agents' });
      }
    }
    for (const c of data.conversations) {
      if (c.title.toLowerCase().includes(q)) {
        items.push({ label: c.title, kind: 'Conversation', section: 'conversations' });
      }
    }
    return items.slice(0, 7);
  }, [query, data]);

  const systemStatusText =
    !isOnline || offlineMode
      ? 'OFFLINE MODE'
      : configStatus.configured && apiVerified
        ? 'OPTIMAL'
        : configStatus.configured
          ? 'API ATTENTION'
          : 'API SETUP REQUIRED';

  const dateText = now.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeText = now.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <header
      className="sticky top-0 z-20 border-b hud-border-subtle px-3 sm:px-6 py-3"
      style={{ backgroundColor: 'rgba(var(--j-panel-rgb), 0.92)' }}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Mobile Menu + System Status + Date/Time */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg border hud-border-subtle hud-text-accent hover:bg-white/10"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 text-xs font-mono whitespace-nowrap">
            {isOnline && !offlineMode ? (
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  configStatus.configured && apiVerified ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
            ) : (
              <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span className="text-slate-400 hidden sm:inline">System Status:</span>
            <span
              className={`font-semibold ${
                !isOnline || offlineMode
                  ? 'text-amber-400'
                  : configStatus.configured && apiVerified
                    ? 'text-emerald-400'
                    : 'text-amber-400'
              }`}
            >
              {systemStatusText}
            </span>
          </div>

          <span className="hidden md:inline text-slate-600" aria-hidden="true">
            ·
          </span>

          <div className="hidden md:flex items-center gap-2 text-xs font-mono text-slate-300 whitespace-nowrap">
            <span>{dateText}</span>
            <span className="text-slate-600">/</span>
            <span className="hud-text-accent">{timeText}</span>
          </div>
        </div>

        {/* Center/Right: Profile Mode Badge + Search Bar + Notifications + Settings + User Profile */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            title="Switch AI Personality Profile or Theme"
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 border hud-border-subtle text-[11px] font-mono hud-text-accent hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>{activeProfileName}</span>
          </button>

          <div className="relative hidden sm:block w-48 md:w-60">
            <Search className="h-3.5 w-3.5 hud-text-accent opacity-75 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks, memory, agents..."
              aria-label="Search JARVIS workspace"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/30 border hud-border-subtle text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />

            {searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl hud-panel-elevated shadow-2xl overflow-hidden z-50">
                {searchResults.map((res, idx) => (
                  <button
                    key={`${res.section}-${idx}`}
                    type="button"
                    onClick={() => {
                      onNavigate(res.section);
                      setQuery('');
                    }}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-white/10 flex items-center justify-between gap-2 border-b hud-border-subtle last:border-b-0 cursor-pointer"
                  >
                    <span className="text-slate-100 truncate">{res.label}</span>
                    <span className="text-[10px] font-mono hud-text-accent shrink-0">
                      {res.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifs((prev) => !prev)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg bg-black/30 border hud-border-subtle text-slate-200 hover:text-white transition-colors cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full hud-btn-primary text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl hud-panel-elevated shadow-2xl z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b hud-border-subtle flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold hud-text-accent">
                    NOTIFICATIONS ({unreadCount} UNREAD)
                  </span>
                  <button
                    type="button"
                    onClick={onMarkFeedRead}
                    className="inline-flex items-center gap-1 text-[11px] hud-text-accent hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto hud-scrollbar divide-y divide-white/10">
                  {data.feed.slice(0, 8).map((ev: IntelligenceEvent) => (
                    <div key={ev.id} className="px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{ev.title}</span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {new Date(ev.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-slate-400 mt-0.5 line-clamp-2">{ev.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Permanent Gemini API Settings Shortcut */}
          <button
            type="button"
            onClick={onOpenApiSettings}
            aria-label="Open Gemini API Configuration"
            title="Gemini API Configuration (Key, Model, Connection Test)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              configStatus.configured && apiVerified && !offlineMode
                ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/40'
                : 'bg-amber-950/35 border-amber-500/45 text-amber-200 hover:bg-amber-900/40'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {configStatus.configured && apiVerified && !offlineMode ? 'API Ready' : 'API Setup'}
            </span>
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            title="Open Settings Studio"
            className="p-2 rounded-lg bg-black/30 border hud-border-subtle text-slate-200 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>

          {/* User Profile */}
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-lg bg-black/30 border hud-border-subtle hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <div className="h-6 w-6 rounded-md bg-white/10 border hud-border-subtle flex items-center justify-center hud-text-accent">
              <User className="h-3.5 w-3.5" />
            </div>
            <span className="hidden md:inline text-xs font-medium text-slate-200">
              {data.preferences.userName}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
