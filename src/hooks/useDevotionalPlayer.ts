import { useCallback, useEffect, useRef, useState } from 'react';
import { jarvisApi } from '../services/api';
import type { AudioHistoryItem, DevotionalTrack } from '../types/jarvis';

const HISTORY_STORAGE_KEY = 'jarvis_audio_history';

function loadHistory(): AudioHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AudioHistoryItem[];
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function useDevotionalPlayer(volume: number) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tracks, setTracks] = useState<DevotionalTrack[]>([]);
  const [currentTrack, setCurrentTrack] = useState<DevotionalTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<AudioHistoryItem[]>(loadHistory);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onDurationChange = () =>
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onError = () => {
      setIsPlaying(false);
      setError('Audio stream interrupted or unavailable from Internet Archive.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume));
    }
  }, [volume]);

  const recordHistory = useCallback((track: DevotionalTrack) => {
    const entry: AudioHistoryItem = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      playedAt: new Date().toISOString(),
    };
    setHistory((prev) => {
      const next = [entry, ...prev.filter((h) => h.id !== track.id)].slice(0, 15);
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const loadCatalog = useCallback(async (query = '') => {
    setLoading(true);
    setError(null);
    try {
      const res = await jarvisApi.getDevotionalTracks(query);
      setTracks(res.tracks);
      setNotice(res.notice);
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch devotional catalog.';
      setError(msg);
      return { tracks: [] as DevotionalTrack[], notice: msg };
    } finally {
      setLoading(false);
    }
  }, []);

  const playTrack = useCallback(
    async (track: DevotionalTrack) => {
      const audio = audioRef.current;
      if (!audio) return;
      setError(null);
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSec ?? 0);
      audio.src = track.streamUrl;
      audio.volume = Math.max(0, Math.min(1, volume));
      try {
        await audio.play();
        setIsPlaying(true);
        recordHistory(track);
      } catch (err) {
        setIsPlaying(false);
        setError(
          err instanceof Error
            ? `Playback failed: ${err.message}`
            : 'Browser blocked audio playback. Click Play to start.',
        );
      }
    },
    [recordHistory, volume],
  );

  const playByQuery = useCallback(
    async (query = ''): Promise<{ started: boolean; track: DevotionalTrack | null; notice: string | null }> => {
      const res = await loadCatalog(query);
      if (res.tracks.length === 0) {
        return { started: false, track: null, notice: res.notice || 'No matching tracks found.' };
      }
      const lower = query.toLowerCase();
      const chosen =
        res.tracks.find(
          (t) =>
            lower &&
            (t.title.toLowerCase().includes(lower) ||
              t.category.toLowerCase().includes(lower) ||
              t.artist.toLowerCase().includes(lower)),
        ) || res.tracks[0];
      await playTrack(chosen);
      return { started: true, track: chosen, notice: res.notice };
    },
    [loadCatalog, playTrack],
  );

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const resume = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, [currentTrack]);

  const togglePlayPause = useCallback(async () => {
    if (isPlaying) {
      pause();
    } else if (currentTrack) {
      await resume();
    } else if (tracks[0]) {
      await playTrack(tracks[0]);
    }
  }, [currentTrack, isPlaying, pause, playTrack, resume, tracks]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = Math.max(0, Math.min(seconds, audio.duration || duration || 0));
    audio.currentTime = target;
    setCurrentTime(target);
  }, [duration]);

  return {
    tracks,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    loading,
    error,
    notice,
    history,
    loadCatalog,
    playTrack,
    playByQuery,
    togglePlayPause,
    pause,
    resume,
    stop,
    seek,
  };
}
