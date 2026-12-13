import type {
  NewsArticle,
  WeatherForecastDay,
  WeatherHourlyPoint,
  WeatherSnapshot,
} from '../src/types/jarvis.ts';

export type LiveNewsArticle = NewsArticle;
export type LiveWeatherData = WeatherSnapshot;
export type NewsLanguage = 'en' | 'hi' | 'gu';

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

const NEWS_CACHE = new Map<string, { expiresAt: number; items: LiveNewsArticle[] }>();
const CACHE_TTL_MS = 3 * 60 * 1000;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match?.[1] ? decodeXmlEntities(match[1]) : '';
}

export function parseGoogleNewsRss(xml: string, category: string, limit = 15): LiveNewsArticle[] {
  const items: LiveNewsArticle[] = [];
  const itemMatches = xml.match(/<item>([\s\S]*?)<\/item>/gi) ?? [];

  for (let i = 0; i < Math.min(limit, itemMatches.length); i++) {
    const rawItem = itemMatches[i];
    const rawTitle = extractTag(rawItem, 'title');
    const sourceTag = extractTag(rawItem, 'source');
    const link = extractTag(rawItem, 'link');
    const pubDateRaw = extractTag(rawItem, 'pubDate');
    const descRaw = extractTag(rawItem, 'description');

    if (!rawTitle || !link) continue;

    let cleanTitle = rawTitle;
    let source = sourceTag || 'News Source';
    const dashIdx = rawTitle.lastIndexOf(' - ');
    if (dashIdx > 12) {
      const trailing = rawTitle.slice(dashIdx + 3).trim();
      if (!sourceTag || trailing.toLowerCase() === sourceTag.toLowerCase()) {
        cleanTitle = rawTitle.slice(0, dashIdx).trim();
        source = trailing;
      }
    }

    let summary = descRaw;
    if (!summary || summary === cleanTitle || summary.startsWith(cleanTitle.slice(0, 24))) {
      summary = `${cleanTitle} — ${source}. Open original article for complete coverage.`;
    }

    const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString()
        : new Date().toISOString();

    items.push({
      id: `news-${category}-${i}-${Buffer.from(link).toString('base64').slice(0, 10)}`,
      title: cleanTitle,
      summary: summary.slice(0, 280),
      source,
      publishedAt,
      link,
      category,
    });
  }

  return items;
}

export function getGoogleNewsLocaleParams(lang: NewsLanguage = 'en'): {
  hl: string;
  gl: string;
  ceid: string;
} {
  if (lang === 'hi') return { hl: 'hi', gl: 'IN', ceid: 'IN:hi' };
  if (lang === 'gu') return { hl: 'gu', gl: 'IN', ceid: 'IN:gu' };
  return { hl: 'en-IN', gl: 'IN', ceid: 'IN:en' };
}

const INDIA_TOPIC_MAP: Record<
  string,
  {
    label: string;
    section?: string;
    queries: Record<NewsLanguage, string>;
  }
> = {
  all: {
    label: 'Top India Stories',
    queries: {
      en: 'India news',
      hi: 'भारत ताजा खबरें',
      gu: 'ભારત સમાચાર',
    },
  },
  national: {
    label: 'National',
    section: 'NATION',
    queries: {
      en: 'India national news',
      hi: 'भारत राष्ट्रीय समाचार',
      gu: 'ભારત રાષ્ટ્રીય સમાચાર',
    },
  },
  technology: {
    label: 'Technology',
    section: 'TECHNOLOGY',
    queries: {
      en: 'India technology news',
      hi: 'टेक्नोलॉजी भारत समाचार',
      gu: 'ટેકનોલોજી ભારત સમાચાર',
    },
  },
  business: {
    label: 'Business',
    section: 'BUSINESS',
    queries: {
      en: 'India business economy market news',
      hi: 'व्यापार अर्थव्यवस्था भारत समाचार',
      gu: 'વ્યાપાર અર્થતંત્ર ભારત સમાચાર',
    },
  },
  science: {
    label: 'Science & AI',
    queries: {
      en: 'India (AI OR "artificial intelligence" OR ISRO OR science)',
      hi: 'भारत विज्ञान ISRO आर्टिफिशियल इंटेलिजेंस',
      gu: 'ભારત વિજ્ઞાન ISRO AI સમાચાર',
    },
  },
  government: {
    label: 'Government Announcements',
    queries: {
      en: '("Government of India" OR PIB OR "Union Cabinet" OR Ministry) India',
      hi: 'भारत सरकार केंद्रीय मंत्रिमंडल घोषणा',
      gu: 'ભારત સરકાર જાહેરાત મંત્રાલય',
    },
  },
  education: {
    label: 'Education',
    queries: {
      en: 'India education board university exam CBSE UGC news',
      hi: 'भारत शिक्षा परीक्षा कॉलेज विश्वविद्यालय समाचार',
      gu: 'ભારત શિક્ષણ પરીક્ષા બોર્ડ સમાચાર',
    },
  },
};

const GUJARAT_FILTER_MAP: Record<
  string,
  { label: string; queries: Record<NewsLanguage, string> }
> = {
  all: {
    label: 'Gujarat State',
    queries: {
      en: 'Gujarat news',
      hi: 'गुजरात ताजा समाचार',
      gu: 'ગુજરાત સમાચાર',
    },
  },
  vadodara: {
    label: 'Vadodara',
    queries: {
      en: 'Vadodara Gujarat news',
      hi: 'वडोदरा गुजरात समाचार',
      gu: 'વડોદરા ગુજરાત સમાચાર',
    },
  },
  ahmedabad: {
    label: 'Ahmedabad',
    queries: {
      en: 'Ahmedabad Gujarat news',
      hi: 'अहमदाबाद गुजरात समाचार',
      gu: 'અમદાવાદ ગુજરાત સમાચાર',
    },
  },
  surat: {
    label: 'Surat',
    queries: {
      en: 'Surat Gujarat news',
      hi: 'सूरत गुजरात समाचार',
      gu: 'સુરત ગુજરાત સમાચાર',
    },
  },
  rajkot: {
    label: 'Rajkot',
    queries: {
      en: 'Rajkot Gujarat news',
      hi: 'राजकोट गुजरात समाचार',
      gu: 'રાજકોટ ગુજરાત સમાચાર',
    },
  },
  education: {
    label: 'Education',
    queries: {
      en: 'Gujarat education board GSEB university exam news',
      hi: 'गुजरात शिक्षा बोर्ड परीक्षा समाचार',
      gu: 'ગુજરાત શિક્ષણ GSEB પરીક્ષા સમાચાર',
    },
  },
  government: {
    label: 'Government',
    queries: {
      en: 'Gujarat government CM announcement Gandhinagar',
      hi: 'गुजरात सरकार गांधीनगर घोषणा',
      gu: 'ગુજરાત સરકાર ગાંધીનગર જાહેરાત',
    },
  },
  business: {
    label: 'Business & Tech',
    queries: {
      en: 'Gujarat business GIFT City industry semiconductor tech',
      hi: 'गुजरात उद्योग व्यापार गिफ्ट सिटी समाचार',
      gu: 'ગુજરાત ઉદ્યોગ વ્યાપાર ગિફ્ટ સિટી સમાચાર',
    },
  },
  weather: {
    label: 'Weather Alerts',
    queries: {
      en: 'Gujarat weather alert IMD rain temperature',
      hi: 'गुजरात मौसम अलर्ट बारिश तापमान',
      gu: 'ગુજરાત હવામાન વરસાદ તાપમાન અપડેટ',
    },
  },
};

async function fetchRssFeed(
  cacheKey: string,
  url: string,
  categoryLabel: string,
): Promise<LiveNewsArticle[]> {
  const cached = NEWS_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'JARVIS-Classic-CommandCenter/2.0 (+https://news.google.com)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!res.ok) {
      throw new Error(`Upstream feed returned HTTP ${res.status}`);
    }
    const xml = await res.text();
    const parsed = parseGoogleNewsRss(xml, categoryLabel, 14);
    if (parsed.length > 0) {
      NEWS_CACHE.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, items: parsed });
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchIndiaNews(
  categoryRaw = 'all',
  langRaw: string = 'en',
): Promise<{
  category: string;
  language: NewsLanguage;
  fetchedAt: string;
  articles: LiveNewsArticle[];
}> {
  const key = categoryRaw.toLowerCase().trim();
  const lang: NewsLanguage = langRaw === 'hi' || langRaw === 'gu' ? langRaw : 'en';
  const entry = INDIA_TOPIC_MAP[key] ?? INDIA_TOPIC_MAP.all;
  const loc = getGoogleNewsLocaleParams(lang);

  let url: string;
  if (key === 'all') {
    url = `https://news.google.com/rss?hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  } else if (entry.section) {
    url = `https://news.google.com/rss/headlines/section/TOPIC/${entry.section}?hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  } else {
    const q = entry.queries[lang] || entry.queries.en;
    url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  }

  let articles = await fetchRssFeed(`india:${key}:${lang}`, url, entry.label);
  // Fallback to search URL if regional section feed returns empty for hi/gu
  if (articles.length === 0 && entry.section) {
    const q = entry.queries[lang] || entry.queries.en;
    const searchUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
    articles = await fetchRssFeed(`india:${key}:${lang}:search`, searchUrl, entry.label);
  }

  return {
    category: entry.label,
    language: lang,
    fetchedAt: new Date().toISOString(),
    articles,
  };
}

export async function fetchGujaratNews(
  filterRaw = 'all',
  langRaw: string = 'en',
): Promise<{
  filter: string;
  language: NewsLanguage;
  fetchedAt: string;
  articles: LiveNewsArticle[];
}> {
  const key = filterRaw.toLowerCase().trim();
  const lang: NewsLanguage = langRaw === 'hi' || langRaw === 'gu' ? langRaw : 'en';
  const entry = GUJARAT_FILTER_MAP[key] ?? GUJARAT_FILTER_MAP.all;
  const loc = getGoogleNewsLocaleParams(lang);
  const query = entry.queries[lang] || entry.queries.en;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
  const articles = await fetchRssFeed(`gujarat:${key}:${lang}`, url, entry.label);
  return {
    filter: entry.label,
    language: lang,
    fetchedAt: new Date().toISOString(),
    articles,
  };
}

export const CITY_COORDS: Record<string, { label: string; region: string; lat: number; lon: number }> = {
  vadodara: { label: 'Vadodara', region: 'Gujarat, India', lat: 22.3072, lon: 73.1812 },
  baroda: { label: 'Vadodara', region: 'Gujarat, India', lat: 22.3072, lon: 73.1812 },
  ahmedabad: { label: 'Ahmedabad', region: 'Gujarat, India', lat: 23.0225, lon: 72.5714 },
  surat: { label: 'Surat', region: 'Gujarat, India', lat: 21.1702, lon: 72.8311 },
  rajkot: { label: 'Rajkot', region: 'Gujarat, India', lat: 22.3039, lon: 70.8022 },
  gandhinagar: { label: 'Gandhinagar', region: 'Gujarat, India', lat: 23.2156, lon: 72.6369 },
  bhavnagar: { label: 'Bhavnagar', region: 'Gujarat, India', lat: 21.7645, lon: 72.1519 },
  jamnagar: { label: 'Jamnagar', region: 'Gujarat, India', lat: 22.4707, lon: 70.0577 },
  gujarat: { label: 'Gujarat (Gandhinagar)', region: 'Gujarat, India', lat: 23.2156, lon: 72.6369 },
  delhi: { label: 'New Delhi', region: 'Delhi, India', lat: 28.6139, lon: 77.209 },
  'new delhi': { label: 'New Delhi', region: 'Delhi, India', lat: 28.6139, lon: 77.209 },
  mumbai: { label: 'Mumbai', region: 'Maharashtra, India', lat: 19.076, lon: 72.8777 },
  bengaluru: { label: 'Bengaluru', region: 'Karnataka, India', lat: 12.9716, lon: 77.5946 },
  bangalore: { label: 'Bengaluru', region: 'Karnataka, India', lat: 12.9716, lon: 77.5946 },
};

export function decodeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code === 45 || code === 48) return 'Fog / Mist';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable Conditions';
}

async function geocodeCity(cityRaw: string): Promise<{
  label: string;
  region: string;
  lat: number;
  lon: number;
} | null> {
  const key = cityRaw.toLowerCase().trim();
  if (CITY_COORDS[key]) return CITY_COORDS[key];

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityRaw.trim())}&count=1&language=en&format=json`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>;
    };
    const hit = data.results?.[0];
    if (!hit) return null;
    return {
      label: hit.name,
      region: [hit.admin1, hit.country].filter(Boolean).join(', ') || 'Earth',
      lat: hit.latitude,
      lon: hit.longitude,
    };
  } catch {
    return null;
  }
}

export async function fetchLiveWeather(
  cityOrCoords: string | { city?: string; lat?: number; lon?: number } = 'vadodara',
): Promise<LiveWeatherData> {
  let targetLat: number;
  let targetLon: number;
  let label = 'Current Location';
  let region = 'Detected Coordinates';

  if (
    typeof cityOrCoords === 'object' &&
    typeof cityOrCoords.lat === 'number' &&
    typeof cityOrCoords.lon === 'number' &&
    Number.isFinite(cityOrCoords.lat) &&
    Number.isFinite(cityOrCoords.lon)
  ) {
    targetLat = cityOrCoords.lat;
    targetLon = cityOrCoords.lon;
    if (cityOrCoords.city) {
      label = cityOrCoords.city;
    } else {
      label = `GPS (${targetLat.toFixed(2)}, ${targetLon.toFixed(2)})`;
    }
  } else {
    const cityName = typeof cityOrCoords === 'string' ? cityOrCoords : cityOrCoords.city || 'vadodara';
    const resolved = (await geocodeCity(cityName)) ?? CITY_COORDS.vadodara;
    targetLat = resolved.lat;
    targetLon = resolved.lon;
    label = resolved.label;
    region = resolved.region;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${targetLat}&longitude=${targetLon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
    `&hourly=temperature_2m,precipitation_probability` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
    `&forecast_days=5&timezone=auto`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Weather API HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
        time?: string;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        precipitation_probability?: number[];
      };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        weather_code?: number[];
      };
    };

    const curr = payload.current;
    if (!curr || typeof curr.temperature_2m !== 'number') {
      throw new Error('Weather telemetry unavailable from Open-Meteo.');
    }

    const hourlyTimes = payload.hourly?.time ?? [];
    const hourlyTemps = payload.hourly?.temperature_2m ?? [];
    const hourlyRain = payload.hourly?.precipitation_probability ?? [];

    // Find current/upcoming hour index
    const currHourPrefix = curr.time ? curr.time.slice(0, 13) : '';
    let startIdx = hourlyTimes.findIndex((t) => t.startsWith(currHourPrefix));
    if (startIdx < 0) startIdx = 0;

    const hourlyForecast: WeatherHourlyPoint[] = [];
    for (let i = startIdx; i < Math.min(startIdx + 8, hourlyTimes.length); i++) {
      hourlyForecast.push({
        time: hourlyTimes[i],
        tempC: hourlyTemps[i] ?? curr.temperature_2m,
        rainProb: hourlyRain[i] ?? 0,
      });
    }

    const rainProbabilityPercent =
      typeof hourlyRain[startIdx] === 'number'
        ? hourlyRain[startIdx]
        : typeof payload.daily?.precipitation_probability_max?.[0] === 'number'
          ? payload.daily.precipitation_probability_max[0]
          : null;

    const dailyTimes = payload.daily?.time ?? [];
    const dailyMax = payload.daily?.temperature_2m_max ?? [];
    const dailyMin = payload.daily?.temperature_2m_min ?? [];
    const dailyRain = payload.daily?.precipitation_probability_max ?? [];
    const dailyCodes = payload.daily?.weather_code ?? [];

    const dailyForecast: WeatherForecastDay[] = dailyTimes.map((date, idx) => ({
      date,
      maxC: dailyMax[idx] ?? curr.temperature_2m,
      minC: dailyMin[idx] ?? curr.temperature_2m,
      rainProb: dailyRain[idx] ?? 0,
      condition: decodeWmoCode(dailyCodes[idx] ?? 0),
    }));

    return {
      city: label,
      region,
      latitude: targetLat,
      longitude: targetLon,
      temperatureC: curr.temperature_2m,
      apparentTempC: curr.apparent_temperature ?? curr.temperature_2m,
      humidityPercent: curr.relative_humidity_2m ?? 0,
      windKmh: curr.wind_speed_10m ?? 0,
      rainProbabilityPercent,
      condition: decodeWmoCode(curr.weather_code ?? 0),
      observedAt: curr.time || new Date().toISOString(),
      hourlyForecast,
      dailyForecast,
    };
  } finally {
    clearTimeout(timer);
  }
}

interface VerifiedSeedItem {
  identifier: string;
  category: DevotionalTrack['category'];
  title: string;
  artist: string;
  license: string;
}

const VERIFIED_AUDIO_SEEDS: VerifiedSeedItem[] = [
  {
    identifier: 'tum-khelo-lat-edit',
    category: 'Bhajan',
    title: 'Traditional Folk Bhajan — Tum Khelo Lat',
    artist: 'Shankar Singh Thakur (CC BY-ND 4.0)',
    license: 'Creative Commons BY-ND 4.0',
  },
  {
    identifier: 'sriramanbiharidasbabajikirtan6-8-2018nailsworthuk',
    category: 'Classical Kirtan',
    title: 'Devotional Kirtan Meditation',
    artist: 'Sri Raman Bihari Das Babaji (CC BY-NC-ND 4.0)',
    license: 'Creative Commons BY-NC-ND 4.0',
  },
  {
    identifier: 'jamendo-585047',
    category: 'Meditative Flute',
    title: 'Ancient Temple — Meditative Flute',
    artist: 'MemoryMusic (CC BY-NC-ND 3.0)',
    license: 'Creative Commons BY-NC-ND 3.0',
  },
  {
    identifier: 'jamendo-566407',
    category: 'Meditative Flute',
    title: 'Bamboo Flute Meditation',
    artist: 'E.M.M (CC BY-NC-ND 3.0)',
    license: 'Creative Commons BY-NC-ND 3.0',
  },
  {
    identifier: 'jamendo-488140',
    category: 'Meditative Flute',
    title: 'Serene Ambient Meditation',
    artist: 'Ashot Danielyan (CC BY-NC-ND 3.0)',
    license: 'Creative Commons BY-NC-ND 3.0',
  },
  {
    identifier: 'gciw_401.-sri-shiva-mahapuran',
    category: 'Mantra & Chant',
    title: 'Sri Shiva Mahapuran Chant (CC0 Public Domain)',
    artist: 'Granth-Nidhi Archive',
    license: 'CC0 1.0 Public Domain',
  },
];

const AUDIO_CATALOG_CACHE = new Map<string, { expiresAt: number; tracks: DevotionalTrack[] }>();

async function resolveArchiveAudioFile(
  identifier: string,
): Promise<{ fileName: string; durationSec?: number; licenseUrl: string } | null> {
  if (!/^[a-zA-Z0-9._-]+$/.test(identifier)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const meta = (await res.json()) as {
      metadata?: { licenseurl?: string };
      files?: Array<{ name?: string; length?: string; format?: string }>;
    };
    const licenseUrl = meta.metadata?.licenseurl || '';
    const isLicensed = /creativecommons\.org|publicdomain/i.test(licenseUrl);
    if (!isLicensed) return null;

    const audioFile =
      meta.files?.find((f) => f.name && /\.mp3$/i.test(f.name)) ||
      meta.files?.find((f) => f.name && /\.(ogg|m4a|wav)$/i.test(f.name));
    if (!audioFile?.name) return null;

    const parsedLen = audioFile.length ? Number(audioFile.length) : undefined;
    return {
      fileName: audioFile.name,
      durationSec: parsedLen && Number.isFinite(parsedLen) ? Math.round(parsedLen) : undefined,
      licenseUrl,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchAuthorizedDevotionalAudio(query = ''): Promise<{
  tracks: DevotionalTrack[];
  notice: string | null;
}> {
  const qClean = query.trim().toLowerCase();
  const cacheKey = qClean || '__default__';
  const cached = AUDIO_CATALOG_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      tracks: cached.tracks,
      notice:
        qClean.includes('hanuman') && !cached.tracks.some((t) => t.title.toLowerCase().includes('hanuman'))
          ? 'No public-domain or Creative Commons licensed recording of Hanuman Chalisa was found in the open archive. Playing verified CC-licensed devotional bhajan & meditation tracks instead (copyrighted commercial recordings are not streamed without license).'
          : null,
    };
  }

  let tracks: DevotionalTrack[] = [];
  let notice: string | null = null;

  if (qClean) {
    const safeWords = qClean.replace(/[^a-z0-9\s]/g, ' ').trim();
    if (safeWords) {
      try {
        const searchUrl = `https://archive.org/advancedsearch.php?q=(${encodeURIComponent(safeWords)})+AND+mediatype%3Aaudio+AND+(licenseurl%3A*publicdomain*+OR+licenseurl%3A*creativecommons*)&fl[]=identifier,title,creator,licenseurl&rows=6&output=json`;
        const res = await fetch(searchUrl);
        if (res.ok) {
          const json = (await res.json()) as {
            response?: {
              docs?: Array<{
                identifier: string;
                title?: string | string[];
                creator?: string | string[];
                licenseurl?: string;
              }>;
            };
          };
          const docs = json.response?.docs ?? [];
          const resolved = await Promise.all(
            docs.slice(0, 5).map(async (doc) => {
              const fileInfo = await resolveArchiveAudioFile(doc.identifier);
              if (!fileInfo) return null;
              const titleText = Array.isArray(doc.title) ? doc.title[0] : doc.title || doc.identifier;
              const creatorText = Array.isArray(doc.creator)
                ? doc.creator[0]
                : doc.creator || 'Open Archive Creator';
              return {
                id: doc.identifier,
                title: titleText,
                artist: creatorText,
                category: 'Bhajan' as const,
                license: fileInfo.licenseUrl.includes('zero')
                  ? 'CC0 Public Domain'
                  : 'Creative Commons Licensed',
                licenseUrl: fileInfo.licenseUrl,
                sourceLabel: 'Internet Archive Open License',
                streamUrl: `/api/audio/stream?id=${encodeURIComponent(doc.identifier)}&file=${encodeURIComponent(fileInfo.fileName)}`,
                fileName: fileInfo.fileName,
                durationSec: fileInfo.durationSec,
                archiveUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
              } satisfies DevotionalTrack;
            }),
          );
          tracks = resolved.filter((t): t is NonNullable<typeof t> => t !== null);
        }
      } catch {
        // Fall back to verified open-licensed catalog below
      }
    }
  }

  if (tracks.length === 0) {
    const resolvedSeeds = await Promise.all(
      VERIFIED_AUDIO_SEEDS.map(async (seed) => {
        const fileInfo = await resolveArchiveAudioFile(seed.identifier);
        if (!fileInfo) return null;
        return {
          id: seed.identifier,
          title: seed.title,
          artist: seed.artist,
          category: seed.category,
          license: seed.license,
          licenseUrl: fileInfo.licenseUrl,
          sourceLabel: 'Internet Archive Verified CC/PD',
          streamUrl: `/api/audio/stream?id=${encodeURIComponent(seed.identifier)}&file=${encodeURIComponent(fileInfo.fileName)}`,
          fileName: fileInfo.fileName,
          durationSec: fileInfo.durationSec,
          archiveUrl: `https://archive.org/details/${encodeURIComponent(seed.identifier)}`,
        } satisfies DevotionalTrack;
      }),
    );
    tracks = resolvedSeeds.filter((t): t is NonNullable<typeof t> => t !== null);

    if (qClean) {
      notice = qClean.includes('hanuman')
        ? 'No public-domain or Creative Commons licensed recording of Hanuman Chalisa is available in the open archive. Showing verified Creative Commons devotional bhajans and meditation tracks (copyrighted commercial recordings are excluded).'
        : `No exact public-domain/CC match found for "${query.trim()}". Showing verified Creative Commons & Public Domain devotional tracks.`;
    }
  }

  if (tracks.length > 0) {
    AUDIO_CATALOG_CACHE.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, tracks });
  }

  return { tracks, notice };
}
