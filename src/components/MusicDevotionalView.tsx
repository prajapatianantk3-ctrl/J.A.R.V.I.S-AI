import {
  AlertCircle,
  Clock,
  Disc3,
  ExternalLink,
  Loader2,
  Music,
  Pause,
  Play,
  Search,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AudioHistoryItem, DevotionalTrack } from '../types/jarvis';

interface MusicDevotionalViewProps {
  tracks: DevotionalTrack[];
  currentTrack: DevotionalTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  loading: boolean;
  error: string | null;
  notice: string | null;
  history: AudioHistoryItem[];
  volume: number;
  onLoadCatalog: (query?: string) => Promise<unknown>;
  onPlayTrack: (track: DevotionalTrack) => Promise<void>;
  onTogglePlayPause: () => Promise<void>;
  onStop: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
}

const PRESET_QUERIES = [
  { label: 'All Verified Devotional', q: '' },
  { label: 'Bhajan', q: 'bhajan' },
  { label: 'Classical Kirtan', q: 'kirtan' },
  { label: 'Meditative Flute', q: 'flute meditation' },
  { label: 'Shiva Chant', q: 'shiva' },
  { label: 'Hanuman Chalisa', q: 'Hanuman Chalisa' },
];

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const MusicDevotionalView: React.FC<MusicDevotionalViewProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  loading,
  error,
  notice,
  history,
  volume,
  onLoadCatalog,
  onPlayTrack,
  onTogglePlayPause,
  onStop,
  onSeek,
  onVolumeChange,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (tracks.length === 0) {
      void onLoadCatalog('');
    }
  }, [onLoadCatalog, tracks.length]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void onLoadCatalog(searchQuery);
  };

  return (
    <div className="space-y-4">
      {/* Header & Search */}
      <div className="hud-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
              <Music className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold tracking-wider text-white">
                JARVIS MUSIC & DEVOTIONAL CENTER
              </h2>
              <p className="text-xs font-mono text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                Authorized Creative Commons & Public Domain Internet Archive Audio
              </p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="h-3.5 w-3.5 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search bhajan, kirtan, flute, mantra..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#050E24] border hud-border-subtle text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl hud-btn-primary text-xs font-semibold cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESET_QUERIES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setSearchQuery(preset.q);
                void onLoadCatalog(preset.q);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs text-cyan-200 hover:border-cyan-400 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-400/40 text-xs text-amber-200 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Active Player Deck */}
      <div className="hud-panel-elevated rounded-2xl p-4 sm:p-5 border border-cyan-400/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-11 w-11 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center shrink-0 ${
                isPlaying ? 'animate-spin' : ''
              }`}
              style={{ animationDuration: '6s' }}
            >
              <Disc3 className="h-6 w-6 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono text-cyan-300 uppercase">
                {currentTrack ? (isPlaying ? 'Now Playing · Background Enabled' : 'Track Paused') : 'No Track Loaded'}
              </div>
              <div className="text-sm sm:text-base font-semibold text-white truncate">
                {currentTrack ? currentTrack.title : 'Select any verified devotional track below'}
              </div>
              {currentTrack && (
                <div className="text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                  <span>{currentTrack.artist}</span>
                  <span>·</span>
                  <span className="text-emerald-300">{currentTrack.license}</span>
                  <a
                    href={currentTrack.archiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                  >
                    Source <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onTogglePlayPause()}
              disabled={!currentTrack && tracks.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hud-btn-primary text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={onStop}
              disabled={!currentTrack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs font-semibold text-rose-200 disabled:opacity-40 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
          </div>
        </div>

        {/* Interactive Progress / Seek Bar & Volume */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-9 flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-cyan-300 w-10 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min="0"
              max={duration > 0 ? duration : 100}
              step="1"
              value={duration > 0 ? currentTime : 0}
              disabled={!currentTrack || duration <= 0}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Audio playback progress"
              className="flex-1 accent-cyan-400 cursor-pointer"
            />
            <span className="text-[11px] font-mono text-slate-400 w-10">
              {formatDuration(duration)}
            </span>
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-cyan-300 shrink-0" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Audio player volume"
              className="flex-1 accent-cyan-400"
            />
            <span className="text-[11px] font-mono text-cyan-200 w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Catalog + History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 hud-panel rounded-2xl p-4 space-y-3">
          <div className="text-xs font-mono font-semibold text-cyan-300 tracking-wider">
            VERIFIED AUDIO CATALOG ({tracks.length})
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-cyan-200">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading open-license devotional recordings...
            </div>
          ) : (
            <div className="space-y-2.5">
              {tracks.map((track) => {
                const active = currentTrack?.id === track.id;
                return (
                  <div
                    key={track.id}
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                      active
                        ? 'bg-cyan-500/15 border-cyan-400/60'
                        : 'bg-[#050E24] border-cyan-500/20 hover:border-cyan-400/45'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">
                          {track.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/35 text-[10px] font-mono text-emerald-300">
                          {track.license}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                        <span>{track.artist}</span>
                        <span>·</span>
                        <span>{track.category}</span>
                        <span>·</span>
                        <span>{track.sourceLabel}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={track.archiveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg bg-black/30 border hud-border-subtle text-slate-300 hover:text-white"
                        title="Open Archive Record"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void onPlayTrack(track)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg hud-btn-primary text-xs font-semibold cursor-pointer"
                      >
                        {active && isPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{active && isPlaying ? 'Playing' : 'Play'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Playback History */}
        <div className="xl:col-span-4 hud-panel rounded-2xl p-4 space-y-3 h-fit">
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-cyan-300 tracking-wider">
            <Clock className="h-4 w-4" />
            PLAYBACK HISTORY
          </div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">
              No tracks played yet. Voice commands like "JARVIS, play devotional music" also appear here.
            </p>
          ) : (
            <div className="space-y-2">
              {history.map((item) => (
                <div
                  key={`${item.id}-${item.playedAt}`}
                  className="p-2.5 rounded-xl bg-[#050E24] border border-cyan-500/20 text-xs"
                >
                  <div className="font-medium text-white truncate">{item.title}</div>
                  <div className="text-[10px] font-mono text-slate-400 flex justify-between mt-1">
                    <span className="truncate">{item.artist}</span>
                    <span>{new Date(item.playedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
