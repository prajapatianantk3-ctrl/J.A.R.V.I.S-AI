import {
  CloudDrizzle,
  CloudSun,
  Crosshair,
  Droplets,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Thermometer,
  Volume2,
  Wind,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { jarvisApi } from '../services/api';
import type { WeatherSnapshot } from '../types/jarvis';

interface WeatherIntelligenceViewProps {
  onSpeakWeather: (spokenSummary: string) => Promise<void>;
}

const QUICK_CITIES = [
  { id: 'vadodara', label: 'Vadodara' },
  { id: 'ahmedabad', label: 'Ahmedabad' },
  { id: 'surat', label: 'Surat' },
  { id: 'rajkot', label: 'Rajkot' },
  { id: 'gandhinagar', label: 'Gandhinagar' },
  { id: 'mumbai', label: 'Mumbai' },
  { id: 'delhi', label: 'New Delhi' },
  { id: 'bengaluru', label: 'Bengaluru' },
];

export const WeatherIntelligenceView: React.FC<WeatherIntelligenceViewProps> = ({
  onSpeakWeather,
}) => {
  const [cityInput, setCityInput] = useState('vadodara');
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [geoLoading, setGeoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadByCity = useCallback(async (city: string) => {
    setLoading(true);
    setError(null);
    try {
      const snap = await jarvisApi.getWeather({ city });
      setWeather(snap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch live weather telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadByCity('vadodara');
  }, [loadByCity]);

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported in this browser. Please select or type a city.');
      return;
    }
    setGeoLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const snap = await jarvisApi.getWeather({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            city: 'Current Location',
          });
          setWeather(snap);
          setCityInput(snap.city);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to fetch weather for your coordinates.');
        } finally {
          setGeoLoading(false);
        }
      },
      (geoErr) => {
        setGeoLoading(false);
        setError(
          geoErr.code === 1
            ? 'Location permission denied. Enable location access or select a city manually.'
            : 'Unable to determine device location.',
        );
      },
      { timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityInput.trim()) return;
    void loadByCity(cityInput.trim());
  };

  const handleSpeakUpdate = async () => {
    if (!weather) return;
    const rainText =
      weather.rainProbabilityPercent !== null
        ? `Rain probability is ${weather.rainProbabilityPercent} percent.`
        : '';
    const line = `Live weather for ${weather.city}, ${weather.region}. Current temperature is ${weather.temperatureC.toFixed(
      1,
    )} degrees Celsius, feels like ${weather.apparentTempC.toFixed(1)} degrees, with ${
      weather.condition
    }. Humidity is ${weather.humidityPercent} percent and wind speed is ${
      weather.windKmh
    } kilometers per hour. ${rainText}`;
    await onSpeakWeather(line);
  };

  return (
    <div className="space-y-4">
      {/* Header & City Selector */}
      <div className="hud-panel-elevated rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
            <CloudSun className="h-5 w-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-display font-bold tracking-wider text-white">
              LIVE WEATHER INTELLIGENCE
            </h2>
            <p className="text-xs font-mono text-slate-400">
              Real-time meteorological telemetry, rain probability, hourly & 5-day forecast (Open-Meteo)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={geoLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#050E24] border hud-border-subtle text-xs text-cyan-200 hover:border-cyan-400 cursor-pointer"
          >
            {geoLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            <span>Use My Location</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSpeakUpdate()}
            disabled={!weather}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hud-btn-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Speak Weather</span>
          </button>

          <button
            type="button"
            onClick={() => void loadByCity(weather?.city || cityInput || 'vadodara')}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#050E24] border hud-border-subtle text-xs text-slate-200 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Search Bar & Quick Gujarat/India City Pills */}
      <div className="hud-panel rounded-2xl p-4 space-y-3">
        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 hud-text-accent opacity-80 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Enter any city name (e.g., Vadodara, Ahmedabad, Surat, London, Tokyo)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#030816] border hud-border-subtle text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl hud-btn-primary text-xs font-semibold cursor-pointer"
          >
            Check Weather
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_CITIES.map((c) => {
            const active = weather?.city.toLowerCase().includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCityInput(c.label);
                  void loadByCity(c.id);
                }}
                className={`px-3 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                  active
                    ? 'hud-btn-primary border-transparent font-semibold'
                    : 'bg-[#030816] hud-border-subtle text-slate-300 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="hud-panel rounded-xl p-4 border border-rose-500/40 bg-rose-950/35 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading && !weather ? (
        <div className="hud-panel rounded-2xl p-12 flex flex-col items-center justify-center gap-2 text-cyan-200">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-xs font-mono">Loading Live Weather Telemetry...</span>
        </div>
      ) : (
        weather && (
          <div className="space-y-4">
            {/* Primary Weather Metrics */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 hud-panel-elevated rounded-2xl p-5 flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono hud-text-accent">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>
                        {weather.city}, {weather.region}
                      </span>
                    </div>
                    <div className="text-5xl font-display font-bold text-white tabular-nums mt-2">
                      {weather.temperatureC.toFixed(1)}°C
                    </div>
                    <div className="text-sm font-medium text-cyan-200 mt-1">{weather.condition}</div>
                  </div>
                  <div className="text-right text-[11px] font-mono text-slate-400">
                    <div>Updated</div>
                    <div>
                      {new Date(weather.observedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#030816] border hud-border-subtle">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Thermometer className="h-3.5 w-3.5 hud-text-accent" />
                      <span>Feels Like</span>
                    </div>
                    <div className="text-base font-mono font-bold text-white mt-1 tabular-nums">
                      {weather.apparentTempC.toFixed(1)}°C
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#030816] border hud-border-subtle">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <CloudDrizzle className="h-3.5 w-3.5 hud-text-accent" />
                      <span>Rain Probability</span>
                    </div>
                    <div className="text-base font-mono font-bold text-white mt-1 tabular-nums">
                      {weather.rainProbabilityPercent !== null
                        ? `${weather.rainProbabilityPercent}%`
                        : 'Not Available'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#030816] border hud-border-subtle">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Droplets className="h-3.5 w-3.5 hud-text-accent" />
                      <span>Humidity</span>
                    </div>
                    <div className="text-base font-mono font-bold text-white mt-1 tabular-nums">
                      {weather.humidityPercent}%
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#030816] border hud-border-subtle">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Wind className="h-3.5 w-3.5 hud-text-accent" />
                      <span>Wind Speed</span>
                    </div>
                    <div className="text-base font-mono font-bold text-white mt-1 tabular-nums">
                      {weather.windKmh} km/h
                    </div>
                  </div>
                </div>
              </div>

              {/* Hourly Forecast Timeline */}
              <div className="lg:col-span-7 hud-panel rounded-2xl p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent mb-3">
                    UPCOMING HOURLY FORECAST
                  </h3>
                  {weather.hourlyForecast.length === 0 ? (
                    <div className="text-xs text-slate-400">Hourly forecast data unavailable.</div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {weather.hourlyForecast.map((pt) => (
                        <div
                          key={pt.time}
                          className="p-3 rounded-xl bg-[#030816] border hud-border-subtle text-center space-y-1"
                        >
                          <div className="text-[11px] font-mono text-slate-400">
                            {new Date(pt.time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                          <div className="text-lg font-display font-bold text-white tabular-nums">
                            {pt.tempC.toFixed(0)}°C
                          </div>
                          <div className="text-[10px] font-mono text-cyan-300">
                            Rain {pt.rainProb}%
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 5-Day Forecast */}
                <div>
                  <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent mb-2.5">
                    5-DAY FORECAST
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {weather.dailyForecast.map((day) => (
                      <div
                        key={day.date}
                        className="p-2.5 rounded-xl bg-[#030816] border hud-border-subtle space-y-1"
                      >
                        <div className="text-[11px] font-mono hud-text-accent">
                          {new Date(day.date).toLocaleDateString([], {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </div>
                        <div className="text-xs font-medium text-white truncate">{day.condition}</div>
                        <div className="text-xs font-mono text-slate-300 tabular-nums">
                          {Math.round(day.maxC)}° / {Math.round(day.minC)}°
                        </div>
                        <div className="text-[10px] font-mono text-cyan-300">
                          Rain {day.rainProb}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};
