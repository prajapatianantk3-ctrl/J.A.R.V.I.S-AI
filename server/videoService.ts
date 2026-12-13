import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  VideoAspectRatio,
  VideoGenerationJob,
  VideoGenerationMode,
  VideoGenerationRequest,
  VideoResolution,
} from '../src/types/jarvis.ts';
import { classifyGeminiError } from './geminiService.ts';

interface StoredVideoJob {
  job: VideoGenerationJob;
  apiKey: string;
  filePath?: string;
  mimeType?: string;
}

const VIDEO_TEMP_DIR = path.join(os.tmpdir(), 'jarvis-ai-videos');
const VALID_ASPECT_RATIOS: VideoAspectRatio[] = ['16:9', '9:16'];
const VALID_RESOLUTIONS: VideoResolution[] = ['360p', '720p', '1080p', '4k'];
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_JOBS_HISTORY = 24;

function ensureVideoTempDir() {
  fs.mkdirSync(VIDEO_TEMP_DIR, { recursive: true });
}

export function isAllowedGoogleMediaUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'generativelanguage.googleapis.com' ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.google.com')
    );
  } catch {
    return false;
  }
}

export function normalizeVideoRequest(raw: VideoGenerationRequest): {
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: string;
  resolution: VideoResolution;
  mode: VideoGenerationMode;
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
  previousInteractionId?: string;
} {
  const prompt = typeof raw.prompt === 'string' ? raw.prompt.trim() : '';
  if (!prompt) {
    throw new Error('Video prompt cannot be empty.');
  }

  const aspectRatio: VideoAspectRatio = VALID_ASPECT_RATIOS.includes(raw.aspectRatio as VideoAspectRatio)
    ? (raw.aspectRatio as VideoAspectRatio)
    : '16:9';

  const resolution: VideoResolution = VALID_RESOLUTIONS.includes(raw.resolution as VideoResolution)
    ? (raw.resolution as VideoResolution)
    : '720p';

  const previousInteractionId =
    typeof raw.previousInteractionId === 'string' && /^[a-zA-Z0-9._:-]{4,200}$/.test(raw.previousInteractionId.trim())
      ? raw.previousInteractionId.trim()
      : undefined;

  let referenceImageBase64: string | undefined;
  let referenceImageMimeType: string | undefined;
  if (typeof raw.referenceImageBase64 === 'string' && raw.referenceImageBase64.trim()) {
    const cleaned = raw.referenceImageBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (cleaned.length > 12_000_000) {
      throw new Error('Reference image is too large (max ~8 MB).');
    }
    referenceImageBase64 = cleaned;
    const candidateMime = (raw.referenceImageMimeType || 'image/png').toLowerCase();
    referenceImageMimeType = ALLOWED_IMAGE_MIMES.has(candidateMime) ? candidateMime : 'image/png';
  }

  const mode: VideoGenerationMode = previousInteractionId
    ? 'edit-extend'
    : referenceImageBase64
      ? 'image-to-video'
      : 'text-to-video';

  // Parse duration ('3s' to '15s', or '3s' to '10s' for multi-turn continuation)
  let seconds = 10;
  if (typeof raw.duration === 'string') {
    const m = raw.duration.trim().match(/^(\d{1,2})s?$/i);
    if (m) {
      seconds = Number(m[1]);
    }
  }
  const maxSeconds = mode === 'edit-extend' ? 10 : 15;
  seconds = Math.max(3, Math.min(maxSeconds, Number.isFinite(seconds) ? seconds : 10));
  const duration = `${seconds}s`;

  return {
    prompt,
    aspectRatio,
    duration,
    resolution,
    mode,
    referenceImageBase64,
    referenceImageMimeType,
    previousInteractionId,
  };
}

export function classifyVideoError(err: unknown): {
  message: string;
  likelyCause: string;
  errorCode: string;
  httpStatus: number;
} {
  const base = classifyGeminiError(err);
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    base.errorCode === 'PERMISSION_DENIED' ||
    base.errorCode === 'RESOURCE_EXHAUSTED' ||
    lower.includes('billing') ||
    lower.includes('paid')
  ) {
    return {
      message:
        base.errorCode === 'RESOURCE_EXHAUSTED'
          ? 'Video generation quota exceeded or requires a paid Gemini API key.'
          : 'Permission denied for Gemini Video Studio (gemini-omni-1.2-flash).',
      likelyCause:
        'Video generation with gemini-omni-1.2-flash requires a billing-enabled (paid) Gemini API key with access enabled.',
      errorCode: base.errorCode,
      httpStatus: base.httpStatus,
    };
  }

  return {
    message: base.message,
    likelyCause: base.likelyCause,
    errorCode: base.errorCode,
    httpStatus: base.httpStatus,
  };
}

class VideoGenerationManager {
  private jobs = new Map<string, StoredVideoJob>();
  private orderedIds: string[] = [];

  private recordJob(entry: StoredVideoJob) {
    if (!this.jobs.has(entry.job.jobId)) {
      this.orderedIds.unshift(entry.job.jobId);
    }
    this.jobs.set(entry.job.jobId, entry);

    while (this.orderedIds.length > MAX_JOBS_HISTORY) {
      const oldestId = this.orderedIds.pop();
      if (oldestId) {
        const old = this.jobs.get(oldestId);
        if (old?.filePath && fs.existsSync(old.filePath)) {
          try {
            fs.unlinkSync(old.filePath);
          } catch {
            // Ignore cleanup failure
          }
        }
        this.jobs.delete(oldestId);
      }
    }
  }

  public listJobs(): VideoGenerationJob[] {
    return this.orderedIds
      .map((id) => this.jobs.get(id)?.job)
      .filter((j): j is VideoGenerationJob => Boolean(j));
  }

  public getVideoFile(jobId: string): { filePath: string; mimeType: string } | null {
    const entry = this.jobs.get(jobId);
    if (!entry?.filePath || !fs.existsSync(entry.filePath)) {
      return null;
    }
    return {
      filePath: entry.filePath,
      mimeType: entry.mimeType || 'video/mp4',
    };
  }

  private extractVideoOutput(interaction: {
    output_video?: { data?: string | null; uri?: string | null; mime_type?: string | null } | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string | null; uri?: string | null; mime_type?: string | null }>;
    }>;
  }): { data?: string; uri?: string; mimeType: string } | null {
    if (interaction.output_video && (interaction.output_video.data || interaction.output_video.uri)) {
      return {
        data: interaction.output_video.data || undefined,
        uri: interaction.output_video.uri || undefined,
        mimeType: interaction.output_video.mime_type || 'video/mp4',
      };
    }

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'video' && (block.data || block.uri)) {
            return {
              data: block.data || undefined,
              uri: block.uri || undefined,
              mimeType: block.mime_type || 'video/mp4',
            };
          }
        }
      }
    }
    return null;
  }

  private async materializeVideoToDisk(
    jobId: string,
    apiKey: string,
    videoPart: { data?: string; uri?: string; mimeType: string },
  ): Promise<{ filePath: string; mimeType: string }> {
    ensureVideoTempDir();
    const ext = videoPart.mimeType.includes('webm') ? 'webm' : 'mp4';
    const filePath = path.join(VIDEO_TEMP_DIR, `${jobId}.${ext}`);

    if (videoPart.data) {
      const buf = Buffer.from(videoPart.data, 'base64');
      fs.writeFileSync(filePath, buf);
      return { filePath, mimeType: videoPart.mimeType || 'video/mp4' };
    }

    if (videoPart.uri) {
      if (!isAllowedGoogleMediaUri(videoPart.uri)) {
        throw new Error('Blocked untrusted video download URI returned by upstream service.');
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90000);
      try {
        const res = await fetch(videoPart.uri, {
          headers: {
            'x-goog-api-key': apiKey,
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Upstream video download failed with HTTP ${res.status}`);
        }
        const arrBuf = await res.arrayBuffer();
        fs.writeFileSync(filePath, Buffer.from(arrBuf));
        const contentType = res.headers.get('content-type') || videoPart.mimeType || 'video/mp4';
        return { filePath, mimeType: contentType };
      } finally {
        clearTimeout(timer);
      }
    }

    throw new Error('Gemini interaction completed without downloadable video bytes or URI.');
  }

  public async startGeneration(apiKey: string, rawReq: VideoGenerationRequest): Promise<VideoGenerationJob> {
    const normalized = normalizeVideoRequest(rawReq);
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const input:
      | string
      | Array<
          | { type: 'image'; mime_type: string; data: string }
          | { type: 'text'; text: string }
        > = normalized.referenceImageBase64
      ? [
          {
            type: 'image',
            mime_type: normalized.referenceImageMimeType || 'image/png',
            data: normalized.referenceImageBase64,
          },
          {
            type: 'text',
            text: normalized.prompt,
          },
        ]
      : normalized.prompt;

    const interaction = await ai.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input,
        ...(normalized.previousInteractionId
          ? { previous_interaction_id: normalized.previousInteractionId }
          : {}),
        background: true,
        store: true,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: normalized.aspectRatio,
          duration: normalized.duration,
          resolution: normalized.resolution,
        },
      },
      { timeout: 120000 },
    );

    const jobId = `vid-${crypto.randomBytes(6).toString('hex')}`;
    const interactionId = interaction.id || jobId;

    const job: VideoGenerationJob = {
      jobId,
      interactionId,
      prompt: normalized.prompt,
      mode: normalized.mode,
      aspectRatio: normalized.aspectRatio,
      duration: normalized.duration,
      resolution: normalized.resolution,
      status: 'processing',
      createdAt: new Date().toISOString(),
      ...(normalized.previousInteractionId
        ? { parentInteractionId: normalized.previousInteractionId }
        : {}),
    };

    const entry: StoredVideoJob = {
      job,
      apiKey,
    };

    if (interaction.status === 'completed') {
      const videoPart = this.extractVideoOutput(interaction);
      if (videoPart) {
        const saved = await this.materializeVideoToDisk(jobId, apiKey, videoPart);
        entry.filePath = saved.filePath;
        entry.mimeType = saved.mimeType;
        job.status = 'completed';
        job.completedAt = new Date().toISOString();
        job.videoUrl = `/api/ai/video/file/${encodeURIComponent(jobId)}`;
        job.mimeType = saved.mimeType;
      } else {
        job.status = 'failed';
        job.error = 'Video generation completed without a video output payload.';
        job.errorCode = 'EMPTY_VIDEO_OUTPUT';
      }
    } else if (interaction.status === 'failed' || interaction.status === 'cancelled') {
      job.status = 'failed';
      job.error = 'Video generation failed upstream.';
      job.errorCode = 'VIDEO_GENERATION_FAILED';
    }

    this.recordJob(entry);
    return job;
  }

  public async pollStatus(jobId: string): Promise<VideoGenerationJob | null> {
    const entry = this.jobs.get(jobId);
    if (!entry) return null;
    if (entry.job.status === 'completed' || entry.job.status === 'failed') {
      return entry.job;
    }

    const ai = new GoogleGenAI({
      apiKey: entry.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const interaction = await ai.interactions.get(entry.job.interactionId, undefined, {
      timeout: 30000,
    });

    if (interaction.status === 'completed') {
      const videoPart = this.extractVideoOutput(interaction);
      if (videoPart) {
        const saved = await this.materializeVideoToDisk(jobId, entry.apiKey, videoPart);
        entry.filePath = saved.filePath;
        entry.mimeType = saved.mimeType;
        entry.job.status = 'completed';
        entry.job.completedAt = new Date().toISOString();
        entry.job.videoUrl = `/api/ai/video/file/${encodeURIComponent(jobId)}`;
        entry.job.mimeType = saved.mimeType;
      } else {
        entry.job.status = 'failed';
        entry.job.error = 'Gemini interaction finished without returning a video track.';
        entry.job.errorCode = 'EMPTY_VIDEO_OUTPUT';
      }
    } else if (interaction.status === 'failed' || interaction.status === 'cancelled') {
      entry.job.status = 'failed';
      entry.job.error = 'Gemini video generation did not succeed.';
      entry.job.errorCode = 'VIDEO_GENERATION_FAILED';
    }

    return entry.job;
  }

  public deleteJob(jobId: string): boolean {
    const entry = this.jobs.get(jobId);
    if (!entry) return false;
    if (entry.filePath && fs.existsSync(entry.filePath)) {
      try {
        fs.unlinkSync(entry.filePath);
      } catch {
        // Ignore cleanup failure
      }
    }
    this.jobs.delete(jobId);
    this.orderedIds = this.orderedIds.filter((id) => id !== jobId);
    return true;
  }
}

export const videoManager = new VideoGenerationManager();
