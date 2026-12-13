import type {
  CommandActionResult,
  CompanionPermissions,
  SystemMetrics,
  VoiceLanguage,
} from '../types/jarvis';

export const ALLOWLISTED_APPS = [
  { id: 'chrome', label: 'Google Chrome', aliases: ['google chrome', 'chrome', 'browser'] },
  { id: 'spotify', label: 'Spotify', aliases: ['spotify', 'spotify music'] },
  { id: 'notepad', label: 'Notepad', aliases: ['notepad', 'notes editor'] },
  { id: 'calculator', label: 'Calculator', aliases: ['calculator', 'calc'] },
  { id: 'whatsapp', label: 'WhatsApp', aliases: ['whatsapp', 'whats app'] },
  { id: 'explorer', label: 'File Explorer', aliases: ['file explorer', 'explorer'] },
  { id: 'vscode', label: 'VS Code', aliases: ['vs code', 'vscode', 'code'] },
] as const;

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function detectCommandLanguage(text: string): VoiceLanguage {
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

export function parseUniversalCommand(rawInput: string): CommandActionResult {
  const cleaned = rawInput
    .trim()
    .replace(/^(hey\s+|ok\s+|okay\s+|please\s+)?j\.?a\.?r\.?v\.?i\.?s\.?[,:\s]*/i, '')
    .replace(/[.!?।]+$/g, '')
    .trim();

  if (!cleaned) {
    return { handled: false, summary: '', actionType: 'none' };
  }

  const lower = cleaned.toLowerCase();
  const detectedLang = detectCommandLanguage(cleaned);

  // 0a. Music & Devotional Audio Voice Commands
  if (/^(?:stop\s+(?:the\s+)?(?:music|audio|song|bhajan|playback)|music\s+band\s+karo)$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'music-stop',
      summary: 'Stopping devotional audio playback.',
    };
  }
  if (/^(?:pause(?:\s+(?:the\s+)?(?:music|audio|song|bhajan|news))?|roko)$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'music-pause',
      summary: 'Pausing active audio playback.',
    };
  }
  if (/^(?:resume|continue)(?:\s+(?:the\s+)?(?:music|audio|song|bhajan|playback))?$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'music-resume',
      summary: 'Resuming audio playback.',
    };
  }
  const playMusicMatch = cleaned.match(
    /^(?:play|chala(?:o)?|sunao)\s+(?:some\s+)?(.+)/i,
  );
  if (
    playMusicMatch?.[1] &&
    /(hanuman|chalisa|devotional|bhajan|music|aarti|gayatri|shiva|kirtan|flute|meditation|mantra)/i.test(
      playMusicMatch[1],
    )
  ) {
    const musicQuery = playMusicMatch[1]
      .replace(/^(?:some|the)\s+/i, '')
      .replace(/\s+music$/i, '')
      .trim();
    return {
      handled: true,
      actionType: 'music-play',
      musicQuery: musicQuery || 'devotional bhajan',
      summary: `Searching authorized open-licensed audio archive for "${musicQuery || 'devotional music'}".`,
    };
  }

  // 0a2. AI Video Generator Voice & Chat Commands (English, Hindi, Hinglish, Gujarati)
  if (
    /^(?:open|show|launch|go\s+to)\s+(?:the\s+)?(?:ai\s+)?video\s*(?:generator|studio|maker|creator)?$/i.test(
      lower,
    ) ||
    /^(?:ai\s+)?video\s+(?:generator|studio)\s+(?:kholo|chalu\s+karo|lagao|lagaav)$/i.test(lower)
  ) {
    return {
      handled: true,
      actionType: 'open-section',
      targetSection: 'video-studio',
      summary: 'Opening AI Video Studio workspace.',
    };
  }

  const videoGenMatch =
    cleaned.match(
      /^(?:generate|create|make)\s+(?:an?\s+)?(?:ai\s+)?video\s+(?:of|about|for|showing)?\s*(.+)$/i,
    ) ||
    cleaned.match(/^(.+?)\s+(?:ka|ki|nu)?\s*(?:ai\s+)?video\s+(?:banao|banavo|generate\s+karo)$/i);
  if (videoGenMatch?.[1]) {
    const videoPrompt = videoGenMatch[1].trim();
    return {
      handled: true,
      actionType: 'video-generate',
      targetSection: 'video-studio',
      videoPrompt,
      summary: `Opening AI Video Studio with prompt: "${videoPrompt}".`,
    };
  }

  // 0b. PC Shutdown Command (Always requires explicit confirmation modal)
  if (
    /(?:shut\s*down|shutdown|power\s*off|turn\s*off)\s+(?:my\s+|the\s+)?(?:pc|computer|laptop|system)/i.test(
      lower,
    ) ||
    /(?:pc|computer|laptop|system)\s+band\s+kar(?:o|do)/i.test(lower)
  ) {
    return {
      handled: true,
      actionType: 'system-shutdown-confirm',
      companionPayload: { action: 'shutdown', target: 'host', confirmed: false },
      summary: 'Are you sure you want to shut down this computer?',
    };
  }

  // 0c. Live Weather Voice Commands (English, Hindi & Gujarati)
  if (
    /(weather|temperature|taapman|taapmaan|mausam|barish|rain|હવામાન|તાપમાન|વરસાદ)/i.test(
      cleaned,
    )
  ) {
    let city = 'vadodara';
    if (/ahmedabad|અમદાવાદ/i.test(cleaned)) city = 'ahmedabad';
    else if (/surat|સુરત/i.test(cleaned)) city = 'surat';
    else if (/rajkot|રાજકોટ/i.test(cleaned)) city = 'rajkot';
    else if (/gandhinagar|ગાંધીનગર/i.test(cleaned)) city = 'gandhinagar';
    else if (/mumbai|મુંબઈ/i.test(cleaned)) city = 'mumbai';
    else if (/delhi|દિલ્હી/i.test(cleaned)) city = 'delhi';
    else if (/gujarat|ગુજરાત/i.test(cleaned)) city = 'ahmedabad';

    const region = /gujarat|vadodara|baroda|ahmedabad|surat|rajkot|gandhinagar/i.test(cleaned)
      ? 'Gujarat'
      : undefined;

    return {
      handled: true,
      actionType: 'weather-query',
      weatherQuery: {
        city,
        region,
        language: detectedLang,
      },
      summary: `Fetching live weather intelligence for ${region === 'Gujarat' && !/vadodara|ahmedabad|surat|rajkot/i.test(cleaned) ? 'Gujarat' : city.toUpperCase()}.`,
    };
  }

  // 0d. PC System Monitoring / Health Commands
  if (
    /(?:system\s+(?:health|monitor|metrics|status)|check\s+(?:cpu|ram|memory|disk|pc\s+status|system)|pc\s+(?:health|monitor|status))/i.test(
      lower,
    )
  ) {
    return {
      handled: true,
      actionType: 'system-monitor-check',
      targetSection: 'system-monitor',
      summary: 'Inspecting real-time host CPU, RAM, Disk, Network, and sensor telemetry.',
    };
  }

  // 0e. Gujarat & City Live News Commands (English, Hindi, Gujarati)
  if (
    /(gujarat|vadodara|ahmedabad|surat|rajkot|baroda|ગુજરાત|વડોદરા|અમદાવાદ|સુરત|રાજકોટ)/i.test(
      cleaned,
    ) &&
    /(news|khabar|headlines|ho\s+raha|kya\s+chal|batao|briefing|alert|સમાચાર|ખબર)/i.test(cleaned)
  ) {
    const filter = /vadodara|baroda|વડોદરા/i.test(cleaned)
      ? 'vadodara'
      : /ahmedabad|અમદાવાદ/i.test(cleaned)
        ? 'ahmedabad'
        : /surat|સુરત/i.test(cleaned)
          ? 'surat'
          : /rajkot|રાજકોટ/i.test(cleaned)
            ? 'rajkot'
            : /education|શિક્ષણ/i.test(cleaned)
              ? 'education'
              : 'all';
    return {
      handled: true,
      actionType: 'news-briefing',
      newsQuery: {
        region: 'gujarat',
        filter,
        language: detectedLang,
        speakBriefing: true,
        limit: 6,
      },
      summary: `Fetching live ${filter === 'all' ? 'Gujarat' : filter.toUpperCase()} intelligence headlines.`,
    };
  }

  // 0f. India Live News & Voice Briefing Commands
  if (
    /(?:what\s+is\s+happening\s+in\s+india|india.*?(?:news|headlines|briefing)|top\s+\d*\s*news|breaking\s+news\s+in\s+india|today'?s?\s+(?:technology|education|business|india)\s+news|ભારત.*?(?:સમાચાર|ખબર)|bharat.*?(?:news|khabar))/i.test(
      cleaned,
    )
  ) {
    const category = /tech|technology|ai\b/i.test(lower)
      ? 'technology'
      : /education|exam|school|university/i.test(lower)
        ? 'education'
        : /business|market|economy/i.test(lower)
          ? 'business'
          : /science|isro/i.test(lower)
            ? 'science'
            : /government|cabinet|policy/i.test(lower)
              ? 'government'
              : /national|india/i.test(lower)
                ? 'national'
                : 'all';
    const limitMatch = lower.match(/top\s+(\d+)/);
    const limit = limitMatch ? Math.min(12, Math.max(3, Number(limitMatch[1]))) : 6;
    return {
      handled: true,
      actionType: 'news-briefing',
      newsQuery: {
        region: 'india',
        filter: category,
        language: detectedLang,
        speakBriefing: true,
        limit,
      },
      summary: `Retrieving live India (${category}) news briefing.`,
    };
  }

  // 0g. Windows & OS Settings (Main, Bluetooth, Wi-Fi, Sound, Display)
  const winSettingsMatch = lower.match(
    /^(?:open|show|launch)\s+(?:windows\s+|pc\s+|system\s+)?(bluetooth|wi-?fi|sound|audio|display|screen)?\s*settings$/i,
  );
  if (winSettingsMatch) {
    const sub = (winSettingsMatch[1] || 'main').toLowerCase();
    const target = sub.includes('bluetooth')
      ? 'bluetooth'
      : sub.includes('wi')
        ? 'wifi'
        : sub === 'sound' || sub === 'audio'
          ? 'sound'
          : sub === 'display' || sub === 'screen'
            ? 'display'
            : 'main';
    return {
      handled: true,
      actionType: 'companion-settings',
      companionPayload: { action: 'windows-settings', target },
      summary: `Requesting Desktop Companion to open Windows ${target === 'main' ? 'Settings' : `${target.toUpperCase()} Settings`}.`,
    };
  }

  // 0h. Window Controls (Minimize, Maximize, Switch Application)
  if (/^(?:minimize|minimise)\s+(?:the\s+|this\s+)?window$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'companion-window',
      companionPayload: { action: 'minimize-window', target: 'active-window' },
      summary: 'Requesting Desktop Companion to minimize the active desktop window.',
    };
  }
  if (/^(?:maximize|maximise)\s+(?:the\s+|this\s+)?window$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'companion-window',
      companionPayload: { action: 'maximize-window', target: 'active-window' },
      summary: 'Requesting Desktop Companion to maximize the active desktop window.',
    };
  }
  if (/^switch\s+(?:to\s+)?(?:next\s+)?(?:app|application|window)$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'companion-window',
      companionPayload: { action: 'switch-app', target: 'next-app' },
      summary: 'Requesting Desktop Companion to switch the active desktop application.',
    };
  }

  // 0i. Internal Dashboard Section Navigation
  if (
    /^(?:open|show|go\s+to)\s+(?:the\s+)?(calendar|tasks?|memory|workflows?|weather|system\s+monitor|pc\s+monitor|india\s+news|gujarat\s+news|music(?:\s+center)?|devotional(?:\s+center)?|video(?:\s+(?:studio|generator))?|commands?)$/i.test(
      lower,
    )
  ) {
    const secWord = lower.replace(/^(?:open|show|go\s+to)\s+(?:the\s+)?/, '').trim();
    const targetSection = secWord.startsWith('task')
      ? 'tasks'
      : secWord === 'calendar'
        ? 'calendar'
        : secWord === 'memory'
          ? 'memory'
          : secWord === 'weather'
            ? 'weather'
            : secWord.includes('monitor')
              ? 'system-monitor'
              : secWord.startsWith('workflow')
                ? 'workflows'
                : secWord.includes('india')
                  ? 'india-news'
                  : secWord.includes('gujarat')
                    ? 'gujarat-news'
                    : secWord.includes('music') || secWord.includes('devotional')
                      ? 'music-center'
                      : secWord.includes('video')
                        ? 'video-studio'
                        : 'commands';
    return {
      handled: true,
      actionType: 'open-section',
      targetSection,
      summary: `Opening ${targetSection.replace('-', ' ')} workspace.`,
    };
  }

  // 1. Scroll commands (English & Hindi)
  if (/(scroll\s+down|niche\s+scroll|neeche\s+scroll|niche\s+jao)/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-scroll',
      summary: 'Scrolling down the active command workspace.',
    };
  }
  if (/(scroll\s+up|upar\s+scroll|oopar\s+scroll|upar\s+jao)/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-scroll',
      summary: 'Scrolling up the active command workspace.',
    };
  }

  // 2. Back / Forward Navigation
  if (/^(go\s+back|back|wapas\s+jao|peeche\s+jao)$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-back',
      summary: 'Navigating back to previous view.',
    };
  }
  if (/^(go\s+forward|forward|aage\s+jao)$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-forward',
      summary: 'Navigating forward in workspace history.',
    };
  }

  // 2b. New / Close Browser Tab
  if (/^(?:open\s+)?new\s+(?:browser\s+)?tab$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-new-tab',
      url: 'https://www.google.com',
      summary: 'Opening a new browser tab.',
    };
  }
  if (/^close\s+(?:this\s+|current\s+)?(?:browser\s+)?tab$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-close-tab',
      companionPayload: { action: 'switch-tab', target: 'close-tab' },
      summary:
        'Browser security blocks web scripts from closing tabs they did not open. Routing request to Desktop Companion if active.',
    };
  }

  // 3. Open YouTube + Search
  const ytSearchMatch =
    cleaned.match(/(?:open|go\s+to)?\s*youtube\s+(?:and\s+)?search\s+(?:for\s+)?(.+)/i) ||
    cleaned.match(/youtube\s+(?:par|pe)\s+(.+?)\s+(?:search|kholo|chalao|dikhao)/i);
  if (ytSearchMatch?.[1]) {
    const query = ytSearchMatch[1].trim();
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    return {
      handled: true,
      actionType: 'browser-search',
      url,
      summary: `Opening YouTube search for "${query}".`,
    };
  }

  // 4. Open / Go to YouTube
  if (/^(?:open|go\s+to|launch|visit)\s+youtube$|^youtube\s+kholo$/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-url',
      url: 'https://www.youtube.com',
      summary: 'Opening YouTube in a validated browser tab.',
    };
  }

  // 5. WhatsApp workflow (Always requires explicit user review & confirmation)
  const waMessageMatch = cleaned.match(
    /(?:send|write)\s+(?:a\s+)?whatsapp\s+(?:message\s+)?(?:to\s+)?([^\s:]+)(?:\s*(?:saying|message|:)\s*(.+))?/i,
  );
  if (waMessageMatch || /\bwhatsapp\b/i.test(lower)) {
    const contact = waMessageMatch?.[1]?.trim() || '';
    const message = waMessageMatch?.[2]?.trim() || '';
    return {
      handled: true,
      actionType: 'whatsapp-review',
      whatsappDraft: { contact, message },
      summary:
        'Prepared WhatsApp assistant panel. Please review contact and message before confirming send.',
    };
  }

  // 6. Browser Settings
  if (/(open\s+)?browser\s+settings/i.test(lower)) {
    return {
      handled: true,
      actionType: 'open-settings',
      companionPayload: { action: 'browser-settings', target: 'browser-settings' },
      summary:
        'Browsers block web apps from opening internal browser settings directly. Opening JARVIS Settings (and forwarding to Desktop Companion if active).',
    };
  }

  // 7. Switch browser tab
  if (/switch\s+(?:to\s+)?(?:another|next|previous)\s+(?:browser\s+)?tab/i.test(lower)) {
    return {
      handled: true,
      actionType: 'browser-tab-limit',
      companionPayload: { action: 'switch-tab', target: 'next-tab' },
      summary:
        'Browser sandboxing prevents websites from switching external tabs directly. Routing request to Desktop Companion if connected.',
    };
  }

  // 8. Close allowlisted OS app
  const closeMatch = cleaned.match(/^(?:close|quit|exit|band\s+karo)\s+(.+)/i);
  if (closeMatch?.[1]) {
    const targetRaw = closeMatch[1].trim().toLowerCase();
    const matchedApp = ALLOWLISTED_APPS.find((a) =>
      a.aliases.some((alias) => targetRaw.includes(alias)),
    );
    if (matchedApp) {
      return {
        handled: true,
        actionType: 'companion-app',
        companionPayload: { action: 'close-app', target: matchedApp.id },
        summary: `Requesting Desktop Companion to close allowlisted application: ${matchedApp.label}.`,
      };
    }
  }

  // 9. Open allowlisted OS app (Chrome, Spotify, Notepad, Calculator, Explorer, VS Code) or known website
  const openAppMatch = cleaned.match(/^(?:open|launch|start|kholo)\s+(.+)/i);
  if (openAppMatch?.[1]) {
    const targetRaw = openAppMatch[1].trim().toLowerCase();
    const matchedApp = ALLOWLISTED_APPS.find((a) =>
      a.aliases.some((alias) => targetRaw === alias || targetRaw.includes(alias)),
    );
    if (matchedApp) {
      return {
        handled: true,
        actionType: 'companion-app',
        companionPayload: { action: 'open-app', target: matchedApp.id },
        summary: `Requesting Desktop Companion to launch allowlisted application: ${matchedApp.label}.`,
      };
    }

    const knownSites: Record<string, string> = {
      google: 'https://www.google.com',
      github: 'https://github.com',
      gmail: 'https://mail.google.com',
      chatgpt: 'https://chatgpt.com',
      wikipedia: 'https://www.wikipedia.org',
    };
    if (knownSites[targetRaw]) {
      return {
        handled: true,
        actionType: 'browser-url',
        url: knownSites[targetRaw],
        summary: `Opening ${knownSites[targetRaw]}.`,
      };
    }
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(targetRaw)) {
      const candidate = `https://${targetRaw}`;
      if (isValidHttpUrl(candidate)) {
        return {
          handled: true,
          actionType: 'browser-url',
          url: candidate,
          summary: `Opening ${candidate}.`,
        };
      }
    }
  }

  // 10. General web search
  const searchMatch =
    cleaned.match(/^(?:search|google)\s+(?:for\s+)?(.+)/i) ||
    cleaned.match(/^(.+?)\s+(?:search\s+karo|dhundho)$/i);
  if (searchMatch?.[1]) {
    const q = searchMatch[1].trim();
    const url = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    return {
      handled: true,
      actionType: 'browser-search',
      url,
      summary: `Searching Google for "${q}".`,
    };
  }

  return { handled: false, summary: '', actionType: 'none' };
}

export async function dispatchToDesktopCompanion(
  companionUrl: string,
  permissions: CompanionPermissions,
  payload: NonNullable<CommandActionResult['companionPayload']>,
): Promise<{ ok: boolean; message: string }> {
  if (payload.action === 'open-app' && !permissions.allowLaunchApps) {
    return {
      ok: false,
      message: 'Permission blocked: Launching applications is disabled in Desktop Companion settings.',
    };
  }
  if (payload.action === 'close-app' && !permissions.allowCloseApps) {
    return {
      ok: false,
      message: 'Permission blocked: Closing applications is disabled in Desktop Companion settings.',
    };
  }
  if (payload.action === 'switch-tab' && !permissions.allowBrowserNav) {
    return {
      ok: false,
      message: 'Permission blocked: Browser tab navigation is disabled in Desktop Companion settings.',
    };
  }
  if (
    (payload.action === 'minimize-window' ||
      payload.action === 'maximize-window' ||
      payload.action === 'switch-app') &&
    !permissions.allowWindowControl
  ) {
    return {
      ok: false,
      message: 'Permission blocked: Window control is disabled in Desktop Companion settings.',
    };
  }
  if (payload.action === 'windows-settings' && !permissions.allowSystemSettings) {
    return {
      ok: false,
      message: 'Permission blocked: Windows Settings launch is disabled in Desktop Companion settings.',
    };
  }
  if (payload.action === 'shutdown') {
    if (!permissions.allowSystemPower) {
      return {
        ok: false,
        message: 'Permission blocked: System power control is disabled in Desktop Companion settings.',
      };
    }
    if (payload.confirmed !== true) {
      return {
        ok: false,
        message: 'Shutdown refused: Explicit user confirmation is required.',
      };
    }
  }

  const base = companionUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${base}/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
    if (!res.ok) {
      return { ok: false, message: data.error || 'Desktop Companion rejected command.' };
    }
    return { ok: true, message: data.message || 'Command executed by Desktop Companion.' };
  } catch {
    return {
      ok: false,
      message:
        'Desktop Companion is not running on this machine. Start the local Companion app (port 4789) to execute OS-level commands.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkDesktopCompanionHealth(
  companionUrl: string,
): Promise<{ connected: boolean; appName?: string; allowlist?: string[] }> {
  const base = companionUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${base}/health`, { signal: controller.signal });
    if (!res.ok) return { connected: false };
    const data = (await res.json()) as { app?: string; allowlist?: string[] };
    return { connected: true, appName: data.app, allowlist: data.allowlist };
  } catch {
    return { connected: false };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchCompanionTelemetry(companionUrl: string): Promise<SystemMetrics | null> {
  const base = companionUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(`${base}/telemetry`, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as SystemMetrics;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
