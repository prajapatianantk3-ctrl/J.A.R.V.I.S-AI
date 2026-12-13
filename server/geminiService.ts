import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import type { WebSocket } from 'ws';
import { resolveVoiceProfile } from '../src/config/profiles.ts';
import type {
  AgentId,
  ChatMessage,
  ConnectionTestResult,
  GeminiModelId,
  VoiceLanguage,
} from '../src/types/jarvis.ts';
import { dataStore } from './dataStore.ts';

function createGeminiClient(apiKey: string, apiVersion?: 'v1beta') {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Detects whether text is primarily Gujarati, Hindi, or English.
 * Supports Unicode Devanagari (\u0900-\u097F), Gujarati (\u0A80-\u0AFF),
 * and common Romanized Hindi/Gujarati cues.
 */
export function detectTextLanguage(text: string): 'en' | 'hi' | 'gu' {
  const input = (text || '').trim();
  if (!input) return 'en';

  if (/[\u0A80-\u0AFF]/.test(input)) return 'gu';
  if (/[\u0900-\u097F]/.test(input)) return 'hi';

  const lower = ` ${input.toLowerCase()} `;
  const gujaratiRoman =
    /\b(kem cho|maja ma|gujarati ma|shu chale|samachar|vat karo|khabar aapo|aaje|vadodara ma|hawaaman|bhajan chalavo|batao ne|tamne|maru)\b/i;
  if (gujaratiRoman.test(lower)) return 'gu';

  const hindiRoman =
    /\b(kya haal|kaise ho|hindi mein|hindi me|batao|khabar|samachar|mausam|aaj ka|kya ho raha|shuru karo|band karo|namaste|dhanyawad|samjhao)\b/i;
  if (hindiRoman.test(lower)) return 'hi';

  return 'en';
}

export function buildLanguageInstruction(
  preferredLang: VoiceLanguage | undefined,
  userPrompt: string,
): { targetLang: 'en' | 'hi' | 'gu'; instruction: string } {
  const detected = detectTextLanguage(userPrompt);
  const targetLang: 'en' | 'hi' | 'gu' =
    preferredLang === 'hi' || preferredLang === 'gu' || preferredLang === 'en'
      ? preferredLang
      : detected;

  if (targetLang === 'gu') {
    return {
      targetLang,
      instruction:
        'STRICT LANGUAGE RULE: Respond fluently and naturally in Gujarati (ગુજરાતી script). Keep technical nouns clear while ensuring every explanation, greeting, and summary is in Gujarati.',
    };
  }
  if (targetLang === 'hi') {
    return {
      targetLang,
      instruction:
        'STRICT LANGUAGE RULE: Respond fluently and naturally in Hindi (हिन्दी Devanagari script, clear and respectful). Do not switch unnecessarily to English sentences.',
    };
  }
  return {
    targetLang,
    instruction:
      'STRICT LANGUAGE RULE: Respond in crisp, articulate, natural English.',
  };
}

export function clampGeminiTimeoutMs(val: unknown, fallback = 25000): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(5000, Math.min(60000, Math.round(num)));
}

export const DEFAULT_GEMINI_TIMEOUT_MS = clampGeminiTimeoutMs(
  process.env.GEMINI_REQUEST_TIMEOUT_MS,
  25000,
);

export function classifyGeminiError(err: unknown): {
  message: string;
  likelyCause: string;
  errorCode: string;
  httpStatus: number;
  retryable: boolean;
} {
  const errObj = (typeof err === 'object' && err !== null ? err : {}) as {
    status?: number;
    code?: string | number;
    name?: string;
    message?: string;
  };
  const status = typeof errObj.status === 'number' ? errObj.status : undefined;
  const raw = err instanceof Error ? err.message : String(errObj.message ?? err);
  const lower = raw.toLowerCase();

  if (
    errObj.name === 'AbortError' ||
    lower.includes('abort') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('etimedout') ||
    status === 504
  ) {
    return {
      message: 'Connection timed out while contacting Google Gemini.',
      likelyCause:
        'Network latency, firewall/proxy blocking, or temporary upstream delay. You can increase the timeout or retry.',
      errorCode: 'TIMEOUT',
      httpStatus: 504,
      retryable: false,
    };
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthenticated') ||
    status === 401 ||
    (status === 400 && lower.includes('key')) ||
    (lower.includes('400') && !lower.includes('thinking'))
  ) {
    return {
      message: 'The provided Gemini API key was rejected as invalid.',
      likelyCause: 'Check for extra spaces, missing characters, or an expired Google AI Studio key.',
      errorCode: 'API_KEY_INVALID',
      httpStatus: 400,
      retryable: false,
    };
  }
  if (
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    status === 403 ||
    lower.includes('403')
  ) {
    return {
      message: 'Permission denied for this Gemini API key or project.',
      likelyCause:
        'The Generative Language API may not be enabled on this key or billing/permissions restrict access.',
      errorCode: 'PERMISSION_DENIED',
      httpStatus: 403,
      retryable: false,
    };
  }
  if (
    lower.includes('not_found') ||
    lower.includes('model not found') ||
    lower.includes('is not found') ||
    lower.includes('not supported') ||
    (lower.includes('model') && lower.includes('unavailable')) ||
    status === 404 ||
    lower.includes('404')
  ) {
    return {
      message: 'Selected Gemini model was not found or is unavailable for this key.',
      likelyCause:
        'Try switching to gemini-4-hydrogen or verify model availability for your API key tier.',
      errorCode: 'MODEL_NOT_FOUND',
      httpStatus: 404,
      retryable: false,
    };
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    status === 429 ||
    lower.includes('429')
  ) {
    return {
      message: 'Gemini API quota or rate limit exceeded.',
      likelyCause:
        'Free-tier quota reached or selected model requires a billing-enabled API key. Wait a few seconds before retrying.',
      errorCode: 'RESOURCE_EXHAUSTED',
      httpStatus: 429,
      retryable: false,
    };
  }
  if (
    status === 503 ||
    status === 500 ||
    status === 502 ||
    lower.includes('503') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('service_unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('internal error') ||
    lower.includes('unavailable')
  ) {
    return {
      message: 'Google Gemini server returned a temporary error.',
      likelyCause: 'Upstream Gemini service experienced transient load or an internal error.',
      errorCode: 'SERVICE_UNAVAILABLE',
      httpStatus: 503,
      retryable: true,
    };
  }
  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return {
      message: 'Network error reaching Google Gemini servers.',
      likelyCause: 'Check internet connectivity, DNS, or outbound HTTPS access on the server.',
      errorCode: 'NETWORK_ERROR',
      httpStatus: 503,
      retryable: true,
    };
  }

  return {
    message: 'Failed to process Gemini API request.',
    likelyCause: 'Verify your API key, selected model, and network connection, then retry.',
    errorCode: 'UPSTREAM_ERROR',
    httpStatus: 502,
    retryable: false,
  };
}

/**
 * Controlled bounded retry helper: retries at most maxRetries times ONLY on transient 503/network errors,
 * never on timeouts, user aborts, invalid keys, unavailable models, or 429 quota rejections.
 */
export async function withControlledRetry<T>(
  operation: () => Promise<T>,
  options: { maxRetries?: number; signal?: AbortSignal } = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 1;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (options.signal?.aborted) throw err;
      const classified = classifyGeminiError(err);
      if (!classified.retryable || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = 350 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export async function testGeminiConnection(
  apiKey: string,
  model: GeminiModelId,
  timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS,
): Promise<ConnectionTestResult> {
  const effectiveTimeoutMs = clampGeminiTimeoutMs(timeoutMs, DEFAULT_GEMINI_TIMEOUT_MS);
  const started = Date.now();
  const ai = createGeminiClient(apiKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);

  try {
    const response = await withControlledRetry(
      () =>
        ai.models.generateContent({
          model,
          contents: 'Reply with the single word ONLINE to verify connectivity.',
          config: {
            abortSignal: controller.signal,
            ...(model === 'gemini-3.5-flash-lite'
              ? {}
              : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        }),
      { maxRetries: 1, signal: controller.signal },
    );

    const text = (response.text ?? '').trim();
    if (!text) {
      return {
        success: false,
        model,
        latencyMs: Date.now() - started,
        message: 'Gemini responded without text output.',
        likelyCause: 'The selected model returned an empty response payload.',
        errorCode: 'EMPTY_RESPONSE',
      };
    }

    return {
      success: true,
      model,
      latencyMs: Date.now() - started,
      message: 'GEMINI CONNECTION SUCCESSFUL — GEMINI AI BRAIN CONNECTED',
    };
  } catch (err) {
    const classified = classifyGeminiError(err);
    return {
      success: false,
      model,
      latencyMs: Date.now() - started,
      message: classified.message,
      likelyCause: classified.likelyCause,
      errorCode: classified.errorCode,
    };
  } finally {
    clearTimeout(timer);
  }
}

const AGENT_PERSONAS: Record<AgentId, string> = {
  coding:
    'You are the J.A.R.V.I.S. CLASSIC Coding Agent. Provide clean, production-grade TypeScript, React, Python, or system engineering guidance and code.',
  research:
    'You are the J.A.R.V.I.S. CLASSIC Research Agent. Provide structured, accurate technical synthesis, trade-offs, and citations when grounded.',
  memory:
    'You are the J.A.R.V.I.S. CLASSIC Memory Agent. Organize facts, extract concise long-term memories, and recall user context accurately.',
  browser:
    'You are the J.A.R.V.I.S. CLASSIC Browser Agent. Analyze web URLs and extract structured summaries and actionable takeaways.',
  task:
    'You are the J.A.R.V.I.S. CLASSIC Task Agent. Break goals into realistic, time-boxed steps with clear priorities.',
  system:
    'You are the J.A.R.V.I.S. CLASSIC System Agent. Diagnose runtime health, security posture, and operational telemetry accurately without inventing fake metrics.',
};

export function buildContextDigest(): string {
  const bundle = dataStore.getAll();
  const memLines = bundle.memories.slice(0, 5).map((m) => `- [${m.category}] ${m.title}: ${m.content}`);
  const kbLines = bundle.knowledge.slice(0, 3).map((k) => `- ${k.title}: ${k.content}`);
  const taskLines = bundle.tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 4)
    .map((t) => `- (${t.startTime}, ${t.status}) ${t.title}`);

  return [
    `Operator: ${bundle.preferences.userName}`,
    memLines.length ? `Memories:\n${memLines.join('\n')}` : '',
    kbLines.length ? `Knowledge:\n${kbLines.join('\n')}` : '',
    taskLines.length ? `Tasks:\n${taskLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function generateJarvisReply(params: {
  apiKey: string;
  model: GeminiModelId;
  prompt: string;
  history?: ChatMessage[];
  agentId?: AgentId;
  language?: VoiceLanguage;
  useSearchGrounding?: boolean;
  urls?: string[];
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  profileInstruction?: string;
  timeoutMs?: number;
}): Promise<{ text: string; sources: Array<{ title: string; uri: string }> }> {
  const ai = createGeminiClient(params.apiKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 28000);

  const { instruction: langHint } = buildLanguageInstruction(params.language, params.prompt);

  const agentInstruction = params.agentId
    ? AGENT_PERSONAS[params.agentId]
    : params.profileInstruction ||
      'You are J.A.R.V.I.S. CLASSIC, a fast, accurate personal AI assistant created by Anant Prajapati (Powered by Anant Media Creative). Keep answers clear, direct, and helpful.';

  const contextDigest = buildContextDigest();
  const systemInstruction = `${agentInstruction}\n${langHint}\nNever fabricate real-time sensor readings or claim browser tabs can control OS hardware without Desktop Companion.\n\nWorkspace Context:\n${contextDigest}`;

  const contents = [
    ...(params.history ?? []).slice(-8).map((msg) => ({
      role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: params.prompt }],
    },
  ];

  const tools: Array<Record<string, unknown>> = [];
  if (params.useSearchGrounding) {
    tools.push({ googleSearch: {} });
  }
  if (params.urls && params.urls.length > 0) {
    tools.push({ urlContext: {} });
  }

  const thinkingLevelMap = {
    LOW: ThinkingLevel.LOW,
    MEDIUM: ThinkingLevel.MEDIUM,
    HIGH: ThinkingLevel.HIGH,
  };
  const effThinking = params.thinkingLevel || 'LOW';

  try {
    const response = await withControlledRetry(
      () =>
        ai.models.generateContent({
          model: params.model,
          contents,
          config: {
            abortSignal: controller.signal,
            systemInstruction,
            ...(tools.length > 0 ? { tools } : {}),
            ...(params.model !== 'gemini-3.5-flash-lite'
              ? { thinkingConfig: { thinkingLevel: thinkingLevelMap[effThinking] } }
              : {}),
          },
        }),
      { maxRetries: 1, signal: controller.signal },
    );

    const text = (response.text ?? '').trim();
    if (!text) {
      throw new Error('Gemini returned an empty response. Please try again.');
    }

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: Array<{ title: string; uri: string }> = [];
    for (const chunk of rawChunks) {
      if (chunk.web?.uri) {
        sources.push({
          title: chunk.web.title || chunk.web.uri,
          uri: chunk.web.uri,
        });
      }
    }

    return { text, sources };
  } finally {
    clearTimeout(timer);
  }
}

export async function streamJarvisReply(params: {
  apiKey: string;
  model: GeminiModelId;
  prompt: string;
  history?: ChatMessage[];
  agentId?: AgentId;
  language?: VoiceLanguage;
  useSearchGrounding?: boolean;
  urls?: string[];
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  profileInstruction?: string;
  signal?: AbortSignal;
  onChunk: (delta: string) => void;
}): Promise<{ text: string; sources: Array<{ title: string; uri: string }> }> {
  const ai = createGeminiClient(params.apiKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  const onParentAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onParentAbort);

  const { instruction: langHint } = buildLanguageInstruction(params.language, params.prompt);

  const agentInstruction = params.agentId
    ? AGENT_PERSONAS[params.agentId]
    : params.profileInstruction ||
      'You are J.A.R.V.I.S. CLASSIC, a fast, accurate personal AI assistant created by Anant Prajapati (Powered by Anant Media Creative). Keep answers concise, crisp, and actionable.';

  const contextDigest = buildContextDigest();
  const systemInstruction = `${agentInstruction}\n${langHint}\nNever fabricate real-time sensor readings or claim browser tabs can control OS hardware without Desktop Companion.\n\nWorkspace Context:\n${contextDigest}`;

  const contents = [
    ...(params.history ?? []).slice(-8).map((msg) => ({
      role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: params.prompt }],
    },
  ];

  const tools: Array<Record<string, unknown>> = [];
  if (params.useSearchGrounding) tools.push({ googleSearch: {} });
  if (params.urls && params.urls.length > 0) tools.push({ urlContext: {} });

  const thinkingLevelMap = {
    LOW: ThinkingLevel.LOW,
    MEDIUM: ThinkingLevel.MEDIUM,
    HIGH: ThinkingLevel.HIGH,
  };
  const effThinking = params.thinkingLevel || 'LOW';

  try {
    const stream = await withControlledRetry(
      () =>
        ai.models.generateContentStream({
          model: params.model,
          contents,
          config: {
            abortSignal: controller.signal,
            systemInstruction,
            ...(tools.length > 0 ? { tools } : {}),
            ...(params.model !== 'gemini-3.5-flash-lite'
              ? { thinkingConfig: { thinkingLevel: thinkingLevelMap[effThinking] } }
              : {}),
          },
        }),
      { maxRetries: 1, signal: controller.signal },
    );

    let fullText = '';
    const sources: Array<{ title: string; uri: string }> = [];

    for await (const chunk of stream) {
      if (controller.signal.aborted) break;
      const delta = chunk.text ?? '';
      if (delta) {
        fullText += delta;
        params.onChunk(delta);
      }
      const rawChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const c of rawChunks) {
        if (c.web?.uri && !sources.some((s) => s.uri === c.web?.uri)) {
          sources.push({ title: c.web.title || c.web.uri, uri: c.web.uri });
        }
      }
    }

    const cleaned = fullText.trim();
    if (!cleaned && !controller.signal.aborted) {
      throw new Error('AI stream completed without output.');
    }

    return { text: cleaned, sources };
  } finally {
    clearTimeout(timer);
    params.signal?.removeEventListener('abort', onParentAbort);
  }
}

export async function generateJarvisSpeech(params: {
  apiKey: string;
  text: string;
  voiceName?: string;
  voiceProfileId?: string;
}): Promise<{ base64Wav: string }> {
  const ttsAi = createGeminiClient(params.apiKey, 'v1beta');
  const profile = resolveVoiceProfile(params.voiceProfileId || params.voiceName);
  const resolvedVoice = params.voiceName || profile.prebuiltVoice;
  const trimmed = params.text.slice(0, 1400);

  const response = await withControlledRetry(
    () =>
      ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: trimmed,
                speechMetadata: {
                  style: profile.speechStyle,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: resolvedVoice,
              },
            },
          },
        },
      }),
    { maxRetries: 1 },
  );

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('TTS returned no audio data.');
  }
  return { base64Wav: base64Audio };
}

export async function transcribeJarvisAudio(params: {
  apiKey: string;
  audioBase64: string;
  mimeType: string;
  language?: VoiceLanguage;
}): Promise<{ transcript: string }> {
  const ai = createGeminiClient(params.apiKey);
  const langPrompt =
    params.language === 'gu'
      ? 'Transcribe the spoken audio accurately in Gujarati (ગુજરાતી script). Output only the spoken words.'
      : params.language === 'hi'
        ? 'Transcribe the spoken audio accurately in Hindi (Devanagari script). Output only the spoken words.'
        : params.language === 'en'
          ? 'Transcribe the spoken audio accurately in English. Output only the spoken words.'
          : 'Transcribe the spoken audio accurately in whichever language was spoken (English, Hindi, or Gujarati). Output only the spoken words.';

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: [
      {
        role: 'user',
        parts: [
          { text: langPrompt },
          {
            inlineData: {
              data: params.audioBase64,
              mimeType: params.mimeType || 'audio/webm',
            },
          },
        ],
      },
    ],
  });

  const transcript = (response.text ?? '').trim();
  return { transcript };
}

export async function attachLiveVoiceBridge(
  clientWs: WebSocket,
  apiKey: string,
  voiceName: string,
  language: VoiceLanguage,
): Promise<void> {
  const liveAi = createGeminiClient(apiKey, 'v1beta');
  const langRule =
    language === 'gu'
      ? 'Speak and respond naturally in Gujarati (ગુજરાતી).'
      : language === 'hi'
        ? 'Speak and respond primarily in natural Hindi.'
        : language === 'en'
          ? 'Speak and respond in crisp, natural English.'
          : 'Respond naturally in whichever language the user speaks (English, Hindi, or Gujarati).';

  const contextDigest = buildContextDigest();

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voiceName || 'Charon',
            },
          },
        },
        systemInstruction: `You are J.A.R.V.I.S. CLASSIC, Personal AI Command Center for Anant Prajapati. ${langRule} Keep spoken replies concise, intelligent, and conversational.\n\nContext:\n${contextDigest}`,
      },
      callbacks: {
        onopen: () => {
          if (!closed && clientWs.readyState === 1) {
            clientWs.send(JSON.stringify({ type: 'ready' }));
          }
        },
        onmessage: (message: LiveServerMessage) => {
          if (closed || clientWs.readyState !== 1) return;
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            clientWs.send(
              JSON.stringify({ type: 'input_transcript', text: content.inputTranscription.text }),
            );
          }
          if (content?.outputTranscription?.text) {
            clientWs.send(
              JSON.stringify({ type: 'output_transcript', text: content.outputTranscription.text }),
            );
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              clientWs.send(JSON.stringify({ type: 'audio', data: part.inlineData.data }));
            }
          }
          if (content?.interrupted) {
            clientWs.send(JSON.stringify({ type: 'interrupted' }));
          }
          if (content?.turnComplete) {
            clientWs.send(JSON.stringify({ type: 'turn_complete' }));
          }
        },
        onerror: (err: unknown) => {
          if (!closed && clientWs.readyState === 1) {
            const classified = classifyGeminiError(err);
            clientWs.send(JSON.stringify({ type: 'error', message: classified.message }));
          }
        },
        onclose: () => {
          if (!closed && clientWs.readyState === 1) {
            clientWs.send(JSON.stringify({ type: 'closed' }));
          }
        },
      },
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    if (clientWs.readyState === 1) {
      clientWs.send(JSON.stringify({ type: 'error', message: classified.message }));
      clientWs.close();
    }
    return;
  }

  clientWs.on('message', (raw) => {
    if (closed || !session) return;
    try {
      const msg = JSON.parse(raw.toString()) as { type: string; audio?: string; text?: string };
      if (msg.type === 'audio' && typeof msg.audio === 'string') {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        session.sendRealtimeInput({
          text: msg.text.trim(),
        });
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // Ignore close error
    }
  });
}
