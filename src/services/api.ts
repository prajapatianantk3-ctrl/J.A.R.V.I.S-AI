import type {
  AgentId,
  CalendarEvent,
  ChatMessage,
  ConfigStatusResponse,
  ConnectionTestResult,
  ConversationThread,
  DevotionalTrack,
  GeminiModelId,
  IntelligenceEvent,
  JarvisDataBundle,
  JarvisTask,
  KnowledgeEntry,
  MemoryItem,
  NewsArticle,
  SystemMetrics,
  UserPreferences,
  VideoGenerationJob,
  VideoGenerationRequest,
  VoiceLanguage,
  VoiceProfileId,
  WeatherSnapshot,
  WorkflowPipeline,
  WorkflowStep,
} from '../types/jarvis';

async function fetchJson<T>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const { timeoutMs = 20000, ...init } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const msg = data?.error || data?.message || `Request failed (${res.status})`;
      const err = new Error(msg) as Error & {
        likelyCause?: string;
        errorCode?: string;
        status?: number;
        payload?: unknown;
      };
      err.likelyCause = data?.likelyCause;
      err.errorCode = data?.errorCode;
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your network connection and retry.');
    }
    if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
      throw new Error('Network disconnected or server unreachable.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export const jarvisApi = {
  getConfigStatus: () => fetchJson<ConfigStatusResponse>('/api/config/status', { timeoutMs: 10000 }),

  verifyActiveConnection: async (timeoutMs = 25000): Promise<ConnectionTestResult> => {
    const controller = new AbortController();
    const clientAbortMs = Math.max(10000, timeoutMs + 6000);
    const timer = window.setTimeout(() => controller.abort(), clientAbortMs);
    try {
      const res = await fetch('/api/config/verify-active', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeoutMs }),
      });
      return (await res.json()) as ConnectionTestResult;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          success: false,
          model: 'gemini-4-hydrogen',
          latencyMs: clientAbortMs,
          message: 'Active Gemini API verification timed out.',
          likelyCause: 'Server or Gemini API took too long to respond.',
          errorCode: 'TIMEOUT',
        };
      }
      return {
        success: false,
        model: 'gemini-4-hydrogen',
        latencyMs: 0,
        message: 'Unable to reach JARVIS backend for startup API verification.',
        likelyCause: 'Check network connectivity or server status.',
        errorCode: 'NETWORK_ERROR',
      };
    } finally {
      window.clearTimeout(timer);
    }
  },

  testConnection: async (payload: {
    apiKey?: string;
    model: GeminiModelId;
    useServerEnv?: boolean;
    useSavedKey?: boolean;
    timeoutMs?: number;
  }): Promise<ConnectionTestResult> => {
    const controller = new AbortController();
    const effectiveTimeout = payload.timeoutMs ?? 25000;
    const clientAbortMs = Math.max(10000, effectiveTimeout + 6000);
    const timer = window.setTimeout(() => controller.abort(), clientAbortMs);
    try {
      const res = await fetch('/api/config/test', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return (await res.json()) as ConnectionTestResult;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          success: false,
          model: payload.model,
          latencyMs: clientAbortMs,
          message: 'Connection test timed out.',
          likelyCause: 'Server or Gemini API took too long to respond.',
          errorCode: 'TIMEOUT',
        };
      }
      return {
        success: false,
        model: payload.model,
        latencyMs: 0,
        message: 'Unable to reach JARVIS backend server.',
        likelyCause: 'Check network connectivity or server status.',
        errorCode: 'NETWORK_ERROR',
      };
    } finally {
      window.clearTimeout(timer);
    }
  },

  saveConfig: (payload: {
    apiKey?: string;
    model: GeminiModelId;
    useServerEnv?: boolean;
    useSavedKey?: boolean;
    timeoutMs?: number;
  }) =>
    fetchJson<{ status: ConfigStatusResponse; verification: ConnectionTestResult }>('/api/config/save', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: Math.max(15000, (payload.timeoutMs ?? 25000) + 6000),
    }),

  resetConfig: () =>
    fetchJson<ConfigStatusResponse>('/api/config/reset', {
      method: 'POST',
      timeoutMs: 10000,
    }),

  getSystemMetrics: () => fetchJson<SystemMetrics>('/api/system/metrics', { timeoutMs: 8000 }),

  getData: () => fetchJson<JarvisDataBundle>('/api/data', { timeoutMs: 10000 }),

  markFeedRead: () =>
    fetchJson<IntelligenceEvent[]>('/api/feed/read', { method: 'POST', timeoutMs: 8000 }),

  updatePreferences: (patch: Partial<UserPreferences>) =>
    fetchJson<UserPreferences>('/api/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  createTask: (input: {
    title: string;
    description: string;
    startTime: string;
    priority: 'low' | 'medium' | 'high';
    assignedAgent: AgentId;
  }) =>
    fetchJson<JarvisTask>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateTask: (id: string, patch: Partial<JarvisTask>) =>
    fetchJson<JarvisTask>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteTask: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createEvent: (input: Omit<CalendarEvent, 'id'>) =>
    fetchJson<CalendarEvent>('/api/events', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteEvent: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/events/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createMemory: (input: Omit<MemoryItem, 'id' | 'createdAt'>) =>
    fetchJson<MemoryItem>('/api/memories', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteMemory: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createKnowledge: (input: Omit<KnowledgeEntry, 'id' | 'updatedAt'>) =>
    fetchJson<KnowledgeEntry>('/api/knowledge', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteKnowledge: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/knowledge/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  saveConversation: (thread: Omit<ConversationThread, 'updatedAt'>) =>
    fetchJson<ConversationThread>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(thread),
    }),

  deleteConversation: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearConversations: () =>
    fetchJson<{ cleared: boolean }>('/api/conversations', {
      method: 'DELETE',
    }),

  createWorkflow: (input: { name: string; description: string; steps: WorkflowStep[] }) =>
    fetchJson<WorkflowPipeline>('/api/workflows', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  runWorkflow: (id: string) =>
    fetchJson<WorkflowPipeline>(`/api/workflows/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      timeoutMs: 90000,
    }),

  deleteWorkflow: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/workflows/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  chat: (payload: {
    prompt: string;
    history?: ChatMessage[];
    agentId?: AgentId;
    language?: VoiceLanguage;
    useSearchGrounding?: boolean;
    urls?: string[];
    thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
    model?: GeminiModelId;
    profileInstruction?: string;
  }) =>
    fetchJson<{ text: string; sources: Array<{ title: string; uri: string }>; model: string }>(
      '/api/ai/chat',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 50000,
      },
    ),

  streamChat: async (
    payload: {
      prompt: string;
      history?: ChatMessage[];
      agentId?: AgentId;
      language?: VoiceLanguage;
      useSearchGrounding?: boolean;
      urls?: string[];
      thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
      model?: GeminiModelId;
      profileInstruction?: string;
    },
    callbacks: {
      signal?: AbortSignal;
      onChunk: (delta: string) => void;
    },
  ): Promise<{ text: string; sources: Array<{ title: string; uri: string }>; model: string }> => {
    const res = await fetch('/api/ai/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: callbacks.signal,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text();
      throw new Error(errText || `Stream failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult = {
      text: '',
      sources: [] as Array<{ title: string; uri: string }>,
      model: (payload.model || 'gemini-4-hydrogen') as GeminiModelId,
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split('\n\n');
      buffer = parts.pop() || '';
      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        const evt = JSON.parse(jsonStr) as {
          type: string;
          delta?: string;
          text?: string;
          sources?: Array<{ title: string; uri: string }>;
          model?: GeminiModelId;
          error?: string;
        };
        if (evt.type === 'chunk' && evt.delta) {
          finalResult.text += evt.delta;
          callbacks.onChunk(evt.delta);
        } else if (evt.type === 'done') {
          finalResult = {
            text: evt.text || finalResult.text,
            sources: evt.sources || [],
            model: evt.model || finalResult.model,
          };
        } else if (evt.type === 'error') {
          throw new Error(evt.error || 'Streaming AI response failed.');
        }
      }
    }

    return finalResult;
  },

  synthesizeSpeech: (payload: {
    text: string;
    voiceName?: string;
    voiceProfileId?: VoiceProfileId;
  }) =>
    fetchJson<{ base64Wav: string }>('/api/ai/tts', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 25000,
    }),

  transcribeAudio: (payload: {
    audioBase64: string;
    mimeType: string;
    language?: VoiceLanguage;
  }) =>
    fetchJson<{ transcript: string; detectedLanguage: VoiceLanguage }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 25000,
    }),

  getIndiaNews: (category = 'all', lang: 'en' | 'hi' | 'gu' = 'en') =>
    fetchJson<{ category: string; lang: string; fetchedAt: string; articles: NewsArticle[] }>(
      `/api/intelligence/india-news?category=${encodeURIComponent(category)}&lang=${encodeURIComponent(lang)}`,
      { timeoutMs: 14000 },
    ),

  getGujaratNews: (filter = 'all', lang: 'en' | 'hi' | 'gu' = 'en') =>
    fetchJson<{ filter: string; lang: string; fetchedAt: string; articles: NewsArticle[] }>(
      `/api/intelligence/gujarat-news?filter=${encodeURIComponent(filter)}&lang=${encodeURIComponent(lang)}`,
      { timeoutMs: 14000 },
    ),

  getWeather: (cityOrCoords: string | { city?: string; lat?: number; lon?: number } = 'vadodara') => {
    const params = new URLSearchParams();
    if (typeof cityOrCoords === 'string') {
      params.set('city', cityOrCoords);
    } else {
      if (cityOrCoords.city) params.set('city', cityOrCoords.city);
      if (typeof cityOrCoords.lat === 'number') params.set('lat', String(cityOrCoords.lat));
      if (typeof cityOrCoords.lon === 'number') params.set('lon', String(cityOrCoords.lon));
    }
    return fetchJson<WeatherSnapshot>(`/api/intelligence/weather?${params.toString()}`, {
      timeoutMs: 12000,
    });
  },

  getDevotionalTracks: (q = '') =>
    fetchJson<{ tracks: DevotionalTrack[]; notice: string | null }>(
      `/api/audio/devotional?q=${encodeURIComponent(q)}`,
      { timeoutMs: 16000 },
    ),

  listVideoJobs: () =>
    fetchJson<{ jobs: VideoGenerationJob[] }>('/api/ai/video/jobs', {
      timeoutMs: 10000,
    }),

  startVideoGeneration: (payload: VideoGenerationRequest) =>
    fetchJson<VideoGenerationJob>('/api/ai/video/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 125000,
    }),

  getVideoJobStatus: (jobId: string) =>
    fetchJson<VideoGenerationJob>(`/api/ai/video/status/${encodeURIComponent(jobId)}`, {
      timeoutMs: 32000,
    }),

  deleteVideoJob: (jobId: string) =>
    fetchJson<{ deleted: boolean }>(`/api/ai/video/jobs/${encodeURIComponent(jobId)}`, {
      method: 'DELETE',
      timeoutMs: 10000,
    }),
};
