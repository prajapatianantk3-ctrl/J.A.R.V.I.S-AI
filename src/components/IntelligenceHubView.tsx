import {
  AlertTriangle,
  CloudRain,
  CloudSun,
  ExternalLink,
  Globe,
  Languages,
  Loader2,
  MapPin,
  Newspaper,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { jarvisApi } from '../services/api';
import type { NewsArticle, VoiceLanguage, WeatherSnapshot } from '../types/jarvis';

interface IntelligenceHubViewProps {
  mode: 'india' | 'gujarat';
  defaultLanguage?: VoiceLanguage;
  isSpeaking: boolean;
  isSpeechPaused: boolean;
  onSpeakBriefing: (headlineTitle: string, textToRead: string, articles: NewsArticle[]) => Promise<void>;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onStopSpeech: () => void;
  onAnalyzeHeadline: (prompt: string) => void;
}

const INDIA_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Top Stories' },
  { id: 'national', label: 'National' },
  { id: 'technology', label: 'Technology' },
  { id: 'business', label: 'Business' },
  { id: 'science', label: 'Science & AI' },
  { id: 'education', label: 'Education' },
  { id: 'government', label: 'Government Announcements' },
];

const GUJARAT_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Gujarat' },
  { id: 'vadodara', label: 'Vadodara' },
  { id: 'ahmedabad', label: 'Ahmedabad' },
  { id: 'surat', label: 'Surat' },
  { id: 'rajkot', label: 'Rajkot' },
  { id: 'education', label: 'Education' },
  { id: 'government', label: 'Government' },
  { id: 'business', label: 'Business & Tech' },
  { id: 'weather', label: 'Weather Alerts' },
];

const FEED_LANGUAGES: Array<{ id: 'en' | 'hi' | 'gu'; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'gu', label: 'ગુજરાતી' },
];

export const IntelligenceHubView: React.FC<IntelligenceHubViewProps> = ({
  mode,
  defaultLanguage,
  isSpeaking,
  isSpeechPaused,
  onSpeakBriefing,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
  onAnalyzeHeadline,
}) => {
  const [filter, setFilter] = useState('all');
  const [feedLang, setFeedLang] = useState<'en' | 'hi' | 'gu'>(() =>
    defaultLanguage === 'hi' || defaultLanguage === 'gu' ? defaultLanguage : 'en',
  );
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [weatherCards, setWeatherCards] = useState<WeatherSnapshot[]>([]);

  useEffect(() => {
    setFilter('all');
  }, [mode]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'india') {
        const res = await jarvisApi.getIndiaNews(filter, feedLang);
        setArticles(res.articles);
        setFetchedAt(res.fetchedAt);
      } else {
        const [newsRes, vadRes, ahdRes, srtRes] = await Promise.all([
          jarvisApi.getGujaratNews(filter, feedLang),
          jarvisApi.getWeather('vadodara').catch(() => null),
          jarvisApi.getWeather('ahmedabad').catch(() => null),
          jarvisApi.getWeather('surat').catch(() => null),
        ]);
        setArticles(newsRes.articles);
        setFetchedAt(newsRes.fetchedAt);
        setWeatherCards(
          [vadRes, ahdRes, srtRes].filter((w): w is WeatherSnapshot => w !== null),
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to retrieve live RSS news feed right now.',
      );
    } finally {
      setLoading(false);
    }
  }, [feedLang, filter, mode]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const handleReadBriefing = async () => {
    if (articles.length === 0) return;
    const top = articles.slice(0, 6);
    const label =
      mode === 'india'
        ? `India Live News (${INDIA_CATEGORIES.find((c) => c.id === filter)?.label || 'Top Stories'})`
        : `Gujarat Live News (${GUJARAT_FILTERS.find((c) => c.id === filter)?.label || 'All Gujarat'})`;

    const spokenLines = top.map((a, idx) => `${idx + 1}. ${a.title}, via ${a.source}.`);
    const summaryText =
      feedLang === 'hi'
        ? `${label} की ताजा खबरें: ${spokenLines.join(' ')}`
        : feedLang === 'gu'
          ? `${label} ના તાજા સમાચાર: ${spokenLines.join(' ')}`
          : `Here is the live voice briefing for ${label}. ${spokenLines.join(' ')}`;
    await onSpeakBriefing(label, summaryText, top);
  };

  const chips = mode === 'india' ? INDIA_CATEGORIES : GUJARAT_FILTERS;

  return (
    <div className="space-y-4 hud-section-enter">
      {/* Header + Briefing Bar */}
      <div className="hud-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
            {mode === 'india' ? (
              <Newspaper className="h-5 w-5 text-cyan-300" />
            ) : (
              <MapPin className="h-5 w-5 text-cyan-300" />
            )}
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-display font-bold tracking-wider text-white">
              {mode === 'india' ? 'INDIA LIVE INTELLIGENCE' : 'GUJARAT LIVE INTELLIGENCE'}
            </h2>
            <p className="text-xs font-mono text-slate-400">
              {mode === 'india'
                ? 'Real-time national, technology, business, education & government RSS feed'
                : 'Real-time regional coverage across Vadodara, Ahmedabad, Surat & Rajkot'}
              {fetchedAt && ` · Updated ${new Date(fetchedAt).toLocaleTimeString()}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-language News Feed Toggle */}
          <div
            role="group"
            aria-label="News edition language"
            className="inline-flex items-center rounded-xl bg-[#050E24] border hud-border-subtle p-0.5"
          >
            <Languages className="h-3.5 w-3.5 text-cyan-300 ml-2 mr-1 hidden sm:block" />
            {FEED_LANGUAGES.map((lang) => {
              const active = feedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setFeedLang(lang.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'hud-btn-primary font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void handleReadBriefing()}
            disabled={loading || articles.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hud-btn-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            <span>Read Voice Briefing</span>
          </button>

          {isSpeaking && (
            <>
              <button
                type="button"
                onClick={isSpeechPaused ? onResumeSpeech : onPauseSpeech}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-semibold cursor-pointer"
              >
                {isSpeechPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{isSpeechPaused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={onStopSpeech}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop Reading</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void loadFeed()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#050E24] border hud-border-subtle text-xs text-cyan-200 hover:border-cyan-400 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Gujarat Live Weather Telemetry Strip */}
      {mode === 'gujarat' && weatherCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {weatherCards.map((w) => (
            <div
              key={w.city}
              className="hud-panel rounded-xl p-3.5 border border-cyan-500/25 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-mono text-cyan-300 flex items-center gap-1.5">
                  <CloudSun className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{w.city.toUpperCase()}</span>
                </div>
                <div className="text-xs text-slate-300 mt-1 truncate">{w.condition}</div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>Humidity {w.humidityPercent}% · Wind {w.windKmh} km/h</span>
                  {w.rainProbabilityPercent !== null && w.rainProbabilityPercent !== undefined && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300">
                      <CloudRain className="h-2.5 w-2.5" />
                      Rain {w.rainProbabilityPercent}%
                    </span>
                  )}
                </div>
              </div>
              <div className="text-2xl font-display font-bold text-white shrink-0">
                {Math.round(w.temperatureC)}°C
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => {
          const active = filter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'hud-btn-primary border-transparent font-semibold'
                  : 'bg-[#050E24] hud-border-subtle text-slate-300 hover:text-white hover:border-cyan-400/50'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Articles Feed */}
      {loading ? (
        <div className="hud-panel rounded-2xl p-10 flex flex-col items-center justify-center gap-2 text-cyan-200">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-xs font-mono">Streaming Live Feed from Verified Sources...</span>
        </div>
      ) : error ? (
        <div className="hud-panel rounded-2xl p-5 border border-rose-500/40 bg-rose-950/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-rose-200">
            <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="px-3 py-1.5 rounded-lg bg-rose-500/30 text-xs text-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : articles.length === 0 ? (
        <div className="hud-panel rounded-2xl p-8 text-center text-sm text-slate-400">
          No live articles returned for this filter right now. Try Refresh or another category.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {articles.map((article) => (
            <article
              key={article.id}
              className="hud-panel rounded-xl p-4 border border-cyan-500/20 flex flex-col justify-between gap-3 hover:border-cyan-400/45 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-cyan-300 mb-1.5">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Globe className="h-3 w-3 shrink-0" />
                    {article.source}
                  </span>
                  <span className="text-slate-400 shrink-0">
                    {new Date(article.publishedAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-white leading-snug">
                  {article.title}
                </h3>
                {article.summary && (
                  <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">
                    {article.summary}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-cyan-500/15">
                <button
                  type="button"
                  onClick={() =>
                    onAnalyzeHeadline(
                      `Analyze this live news headline and give me key takeaways: "${article.title}" (${article.source})`,
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-300 hover:text-cyan-200 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  Analyze with JARVIS
                </button>
                <a
                  href={article.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-300 hover:text-white"
                >
                  Read Source
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
