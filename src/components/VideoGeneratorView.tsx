import {
  AlertTriangle,
  Clapperboard,
  Download,
  Film,
  ImagePlus,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { jarvisApi } from '../services/api';
import type {
  ConfigStatusResponse,
  VideoAspectRatio,
  VideoGenerationJob,
  VideoGenerationMode,
  VideoResolution,
} from '../types/jarvis';

interface VideoGeneratorViewProps {
  configStatus: ConfigStatusResponse;
  offlineMode: boolean;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onOpenApiSetup: () => void;
  onNotify?: (message: string) => void;
}

const PROMPT_STARTERS = [
  'A cinematic drone flyover of a glowing futuristic smart city at sunset over a calm river, ultra detailed, 4k look',
  'A serene golden temple beside lotus waters at dawn with warm oil lamps and drifting incense smoke',
  'A sleek holographic robotics workshop with cyan light beams illuminating precision mechanical arms',
  'Gir forest Asiatic lion walking proudly through misty golden morning sunlight, cinematic wildlife shot',
];

export const VideoGeneratorView: React.FC<VideoGeneratorViewProps> = ({
  configStatus,
  offlineMode,
  initialPrompt,
  onClearInitialPrompt,
  onOpenApiSetup,
  onNotify,
}) => {
  const [mode, setMode] = useState<VideoGenerationMode>('text-to-video');
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [duration, setDuration] = useState<string>('10s');
  const [preferEnvKey, setPreferEnvKey] = useState<boolean>(false);

  const [refImagePreview, setRefImagePreview] = useState<string | null>(null);
  const [refImageBase64, setRefImageBase64] = useState<string | null>(null);
  const [refImageMime, setRefImageMime] = useState<string>('image/png');
  const [refImageName, setRefImageName] = useState<string>('');

  const [extendSourceJob, setExtendSourceJob] = useState<VideoGenerationJob | null>(null);

  const [jobs, setJobs] = useState<VideoGenerationJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    likelyCause?: string;
    errorCode?: string;
  } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadJobs = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const res = await jarvisApi.listVideoJobs();
      setJobs(res.jobs);
      setSelectedJobId((curr) => curr || res.jobs[0]?.jobId || null);
    } catch {
      // Keep current list on transient load issue
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setPrompt(initialPrompt.trim());
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.jobId === selectedJobId) || jobs[0] || null,
    [jobs, selectedJobId],
  );

  // Elapsed timer while a selected or recent job is processing
  const processingJobs = useMemo(
    () => jobs.filter((j) => j.status === 'processing'),
    [jobs],
  );

  useEffect(() => {
    if (processingJobs.length === 0) {
      setElapsedSec(0);
      return;
    }
    const startedAt = new Date(processingJobs[0].createdAt).getTime();
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [processingJobs]);

  // Poll backend every 4 seconds for active processing jobs
  useEffect(() => {
    if (processingJobs.length === 0) return;

    const poll = async () => {
      for (const job of processingJobs) {
        try {
          const updated = await jarvisApi.getVideoJobStatus(job.jobId);
          setJobs((prev) => prev.map((item) => (item.jobId === updated.jobId ? updated : item)));
          if (updated.status === 'completed') {
            onNotify?.(`AI Video ready: "${updated.prompt.slice(0, 48)}"`);
          } else if (updated.status === 'failed' && updated.error) {
            setErrorState({
              message: updated.error,
              likelyCause: updated.likelyCause,
              errorCode: updated.errorCode,
            });
          }
        } catch (err) {
          const e = err as Error & { likelyCause?: string; errorCode?: string };
          setErrorState({
            message: e.message || 'Unable to check video render status.',
            likelyCause: e.likelyCause,
            errorCode: e.errorCode,
          });
        }
      }
    };

    const interval = window.setInterval(() => {
      void poll();
    }, 4000);

    return () => window.clearInterval(interval);
  }, [onNotify, processingJobs]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorState({
        message: 'Unsupported image format. Please choose a PNG, JPG, or WebP image.',
      });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorState({
        message: 'Reference image must be 8 MB or smaller.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.replace(/^data:[^;]+;base64,/, '');
      setRefImagePreview(result);
      setRefImageBase64(base64);
      setRefImageMime(file.type || 'image/png');
      setRefImageName(file.name);
      setMode('image-to-video');
      setErrorState(null);
    };
    reader.readAsDataURL(file);
  };

  const clearReferenceImage = () => {
    setRefImagePreview(null);
    setRefImageBase64(null);
    setRefImageName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorState({ message: 'Please describe the video scene you want JARVIS to create.' });
      return;
    }

    if (mode === 'image-to-video' && !refImageBase64) {
      setErrorState({ message: 'Upload a starting image frame or switch to Text-to-Video mode.' });
      return;
    }

    if (mode === 'edit-extend' && !extendSourceJob?.interactionId) {
      setErrorState({ message: 'Select a completed video clip first to edit or extend it.' });
      return;
    }

    setErrorState(null);
    setSubmitting(true);

    try {
      const effectiveDuration =
        mode === 'edit-extend' && Number(duration.replace('s', '')) > 10 ? '10s' : duration;

      const job = await jarvisApi.startVideoGeneration({
        prompt: trimmed,
        aspectRatio,
        resolution,
        duration: effectiveDuration,
        mode,
        ...(mode === 'image-to-video' && refImageBase64
          ? {
              referenceImageBase64: refImageBase64,
              referenceImageMimeType: refImageMime,
            }
          : {}),
        ...(mode === 'edit-extend' && extendSourceJob
          ? { previousInteractionId: extendSourceJob.interactionId }
          : {}),
        preferEnvKey,
      });

      setJobs((prev) => [job, ...prev.filter((j) => j.jobId !== job.jobId)]);
      setSelectedJobId(job.jobId);
      onNotify?.(
        job.status === 'completed'
          ? 'AI video generated and ready to play.'
          : 'AI video generation queued. Rendering clip...',
      );
    } catch (err) {
      const e = err as Error & { likelyCause?: string; errorCode?: string };
      setErrorState({
        message: e.message || 'Failed to start AI video generation.',
        likelyCause: e.likelyCause,
        errorCode: e.errorCode,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await jarvisApi.deleteVideoJob(jobId);
      setJobs((prev) => {
        const remaining = prev.filter((j) => j.jobId !== jobId);
        if (selectedJobId === jobId) {
          setSelectedJobId(remaining[0]?.jobId ?? null);
        }
        return remaining;
      });
      if (extendSourceJob?.jobId === jobId) {
        setExtendSourceJob(null);
        setMode('text-to-video');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete video clip.';
      setErrorState({ message: msg });
    }
  };

  const apiUnavailable = (!configStatus.configured && !configStatus.envAvailable) || offlineMode;

  const durationOptions =
    mode === 'edit-extend' ? ['3s', '5s', '8s', '10s'] : ['5s', '8s', '10s', '15s'];

  return (
    <div className="space-y-4 hud-section-enter">
      {/* Studio Header */}
      <section className="hud-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Clapperboard className="h-5 w-5 hud-text-accent" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold tracking-wider text-white">
                J.A.R.V.I.S. AI VIDEO STUDIO
              </h2>
              <p className="text-xs font-mono text-slate-400">
                Powered by Gemini Omni Flash (gemini-omni-1.2-flash) · Text-to-Video, Image-to-Video &amp; Clip Extension
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {configStatus.envAvailable && configStatus.configured && (
            <button
              type="button"
              onClick={() => setPreferEnvKey((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono cursor-pointer whitespace-nowrap ${
                preferEnvKey
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-[#050E24] hud-border-subtle text-slate-300 hover:text-white'
              }`}
              title="Toggle between saved JARVIS key and AI Studio environment secret"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{preferEnvKey ? 'Using Server Env Key' : 'Using Active JARVIS Key'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadJobs()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs font-mono hud-text-accent hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingJobs ? 'animate-spin' : ''}`} />
            <span>Sync Clips</span>
          </button>
        </div>
      </section>

      {apiUnavailable && (
        <section className="rounded-2xl p-4 bg-amber-950/50 border border-amber-500/45 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Paid Gemini API Key Required for AI Video Studio</div>
              <p className="text-amber-200/85 mt-0.5">
                {offlineMode
                  ? 'Offline Workspace Mode is active. Connect a billing-enabled Gemini API key to generate videos.'
                  : 'Configure your Gemini API key in Settings -> AI Core -> Gemini API Configuration to run video generation.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenApiSetup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Configure API Key</span>
          </button>
        </section>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Studio Controls */}
        <section className="xl:col-span-5 hud-panel rounded-2xl p-4 sm:p-5 space-y-4">
          {/* Generation Mode Selector */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#030816] border hud-border-subtle">
            <button
              type="button"
              onClick={() => {
                setMode('text-to-video');
                setExtendSourceJob(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                mode === 'text-to-video'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Text to Video</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('image-to-video');
                setExtendSourceJob(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                mode === 'image-to-video'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5 shrink-0" />
              <span>Image to Video</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const candidate =
                  selectedJob?.status === 'completed'
                    ? selectedJob
                    : jobs.find((j) => j.status === 'completed') || null;
                if (candidate) {
                  setExtendSourceJob(candidate);
                }
                setMode('edit-extend');
              }}
              className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                mode === 'edit-extend'
                  ? 'hud-btn-primary font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5 shrink-0" />
              <span>Edit / Extend</span>
            </button>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            {/* Image Upload Box for Image-to-Video */}
            {mode === 'image-to-video' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                  <span>STARTING FRAME IMAGE</span>
                  {refImageName && (
                    <button
                      type="button"
                      onClick={clearReferenceImage}
                      className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageSelect}
                  className="hidden"
                />

                {refImagePreview ? (
                  <div className="relative rounded-xl overflow-hidden border hud-border-subtle bg-black/40">
                    <img
                      src={refImagePreview}
                      alt="Reference frame"
                      className="w-full max-h-48 object-contain"
                    />
                    <div className="px-3 py-1.5 bg-[#030816]/90 border-t hud-border-subtle text-[11px] font-mono text-cyan-200 truncate">
                      {refImageName}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-6 px-4 rounded-xl border border-dashed border-cyan-500/40 bg-[#030816] hover:bg-white/5 text-center space-y-1.5 cursor-pointer transition-colors"
                  >
                    <ImagePlus className="h-6 w-6 hud-text-accent mx-auto" />
                    <div className="text-xs font-semibold text-white">
                      Upload Starting Frame (PNG, JPG, WebP)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      JARVIS will animate this image according to your motion prompt
                    </div>
                  </button>
                )}
              </div>
            )}

            {/* Parent Clip Context for Multi-turn Edit / Extend */}
            {mode === 'edit-extend' && (
              <div className="p-3 rounded-xl bg-[#030816] border border-cyan-500/30 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] hud-text-accent">
                    PARENT CLIP REFERENCE
                  </span>
                  {extendSourceJob && (
                    <span className="font-mono text-[10px] text-slate-400">
                      {extendSourceJob.duration} · {extendSourceJob.resolution}
                    </span>
                  )}
                </div>
                {extendSourceJob ? (
                  <p className="text-slate-200 line-clamp-2">{extendSourceJob.prompt}</p>
                ) : (
                  <p className="text-amber-300">
                    Generate a clip first, then select &ldquo;Edit / Extend&rdquo; on any completed video.
                  </p>
                )}
              </div>
            )}

            {/* Video Scene Prompt */}
            <div className="space-y-1.5">
              <label
                htmlFor="video-prompt-input"
                className="block text-xs font-mono tracking-wider text-slate-300"
              >
                {mode === 'edit-extend'
                  ? 'EDIT OR EXTENSION INSTRUCTION'
                  : mode === 'image-to-video'
                    ? 'MOTION & CAMERA PROMPT'
                    : 'VIDEO SCENE PROMPT'}
              </label>
              <textarea
                id="video-prompt-input"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === 'edit-extend'
                    ? 'e.g., Continue the scene: camera pulls back to reveal glowing mountains at dusk...'
                    : mode === 'image-to-video'
                      ? 'e.g., Gentle wind ripples across the water while golden leaves float past...'
                      : 'Describe the subject, camera movement, lighting, and atmosphere...'
                }
                className="w-full rounded-xl bg-[#030816] border hud-border-subtle px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-y"
              />
            </div>

            {/* Quick Prompt Starters */}
            {mode === 'text-to-video' && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono tracking-wider text-slate-400">
                  QUICK PROMPT IDEAS
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {PROMPT_STARTERS.map((sample, idx) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setPrompt(sample)}
                      className="text-left px-2.5 py-1.5 rounded-lg bg-[#030816] border hud-border-subtle hover:bg-white/5 text-[11px] text-slate-300 hover:text-white line-clamp-2 cursor-pointer"
                    >
                      {idx + 1}. {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Video Output Parameters */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-mono text-slate-400 mb-1">
                  ASPECT RATIO
                </label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
                  aria-label="Video aspect ratio"
                  className="w-full px-2.5 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs font-mono text-white"
                >
                  <option value="16:9">16:9 Wide</option>
                  <option value="9:16">9:16 Vertical</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-slate-400 mb-1">
                  RESOLUTION
                </label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as VideoResolution)}
                  aria-label="Video resolution"
                  className="w-full px-2.5 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs font-mono text-white"
                >
                  <option value="360p">360p Fast</option>
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="4k">4K Ultra</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-slate-400 mb-1">
                  DURATION
                </label>
                <select
                  value={durationOptions.includes(duration) ? duration : durationOptions[durationOptions.length - 1]}
                  onChange={(e) => setDuration(e.target.value)}
                  aria-label="Video duration"
                  className="w-full px-2.5 py-2 rounded-lg bg-[#030816] border hud-border-subtle text-xs font-mono text-white tabular-nums"
                >
                  {durationOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Real Error Feedback Box */}
            {errorState && (
              <div className="rounded-xl p-3 bg-rose-950/50 border border-rose-500/45 text-xs space-y-1.5">
                <div className="flex items-start gap-2 text-rose-200 font-semibold">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorState.message}</span>
                </div>
                {errorState.likelyCause && (
                  <p className="text-rose-200/80 pl-6">{errorState.likelyCause}</p>
                )}
                {(errorState.errorCode === 'PERMISSION_DENIED' ||
                  errorState.errorCode === 'RESOURCE_EXHAUSTED' ||
                  errorState.errorCode === 'MISSING_API_KEY' ||
                  errorState.errorCode === 'API_KEY_INVALID') && (
                  <div className="pl-6 pt-1">
                    <button
                      type="button"
                      onClick={onOpenApiSetup}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/50 text-rose-100 hover:bg-rose-500/30 font-medium cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Check / Update Gemini API Key</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !prompt.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl hud-btn-primary text-sm font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Submitting to Gemini Omni Flash...</span>
                </>
              ) : (
                <>
                  <Video className="h-4 w-4" />
                  <span>
                    {mode === 'edit-extend'
                      ? 'Render Edited / Extended Clip'
                      : mode === 'image-to-video'
                        ? 'Animate Image to Video'
                        : 'Generate AI Video'}
                  </span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Right Video Theater & Session Clips */}
        <section className="xl:col-span-7 space-y-4">
          <div className="hud-panel-elevated rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 hud-text-accent" />
                <h3 className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                  VIDEO PREVIEW THEATER
                </h3>
              </div>
              {selectedJob && (
                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300 tabular-nums">
                  <span>{selectedJob.aspectRatio}</span>
                  <span>·</span>
                  <span>{selectedJob.resolution}</span>
                  <span>·</span>
                  <span>{selectedJob.duration}</span>
                </div>
              )}
            </div>

            {!selectedJob ? (
              <div className="aspect-video w-full rounded-xl bg-[#030816] border hud-border-subtle flex flex-col items-center justify-center p-6 text-center space-y-2">
                <Clapperboard className="h-10 w-10 text-cyan-400/60" />
                <div className="text-sm font-semibold text-white">
                  Ready for AI Video Synthesis
                </div>
                <p className="text-xs text-slate-400 max-w-md">
                  Describe any scene on the left or upload a reference image frame to generate an MP4 clip powered by Gemini Omni Flash.
                </p>
              </div>
            ) : selectedJob.status === 'processing' ? (
              <div className="aspect-video w-full rounded-xl bg-[#030816] border border-cyan-500/35 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <Loader2 className="h-10 w-10 text-cyan-300 animate-spin" />
                <div className="text-sm font-display font-bold tracking-wider text-white">
                  SYNTHESIZING VIDEO CLIP...
                </div>
                <p className="text-xs text-slate-300 max-w-md line-clamp-2">
                  &ldquo;{selectedJob.prompt}&rdquo;
                </p>
                <div className="text-xs font-mono hud-text-accent tabular-nums">
                  Elapsed: {elapsedSec}s · Checking status automatically
                </div>
              </div>
            ) : selectedJob.status === 'failed' ? (
              <div className="aspect-video w-full rounded-xl bg-rose-950/25 border border-rose-500/40 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                <AlertTriangle className="h-9 w-9 text-rose-400" />
                <div className="text-sm font-semibold text-rose-200">
                  {selectedJob.error || 'Video generation failed'}
                </div>
                {selectedJob.likelyCause && (
                  <p className="text-xs text-rose-200/80 max-w-md">{selectedJob.likelyCause}</p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-full rounded-xl overflow-hidden bg-black border hud-border-subtle flex items-center justify-center">
                  <video
                    key={selectedJob.videoUrl}
                    src={selectedJob.videoUrl}
                    controls
                    autoPlay
                    playsInline
                    className={`w-full max-h-[460px] ${
                      selectedJob.aspectRatio === '9:16' ? 'max-w-[300px]' : ''
                    }`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-xs text-slate-300 line-clamp-2 flex-1 min-w-[200px]">
                    {selectedJob.prompt}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setExtendSourceJob(selectedJob);
                        setMode('edit-extend');
                        setPrompt('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050E24] border hud-border-subtle text-xs font-medium text-cyan-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>Edit / Extend</span>
                    </button>

                    {selectedJob.videoUrl && (
                      <a
                        href={`${selectedJob.videoUrl}?download=1`}
                        download={`jarvis-video-${selectedJob.jobId}.mp4`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hud-btn-primary text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download MP4</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDeleteJob(selectedJob.jobId)}
                      aria-label="Delete generated video"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Session Clips Queue */}
          <div className="hud-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold tracking-widest hud-text-accent">
                GENERATED VIDEO CLIPS ({jobs.length})
              </span>
            </div>

            {jobs.length === 0 ? (
              <div className="text-xs text-slate-400 p-3 rounded-xl bg-black/25 border hud-border-subtle">
                Your generated clips from this session will appear here for playback, multi-turn editing, and MP4 download.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {jobs.map((job) => {
                  const active = selectedJob?.jobId === job.jobId;
                  return (
                    <div
                      key={job.jobId}
                      className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                        active
                          ? 'bg-cyan-950/35 border-cyan-400/55'
                          : 'bg-[#030816] hud-border-subtle hover:bg-white/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(job.jobId)}
                        className="text-left space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span
                            className={
                              job.status === 'completed'
                                ? 'text-emerald-300'
                                : job.status === 'failed'
                                  ? 'text-rose-300'
                                  : 'text-amber-300'
                            }
                          >
                            {job.status.toUpperCase()}
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {job.aspectRatio} · {job.duration} · {job.resolution}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-white line-clamp-2">
                          {job.prompt}
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1 border-t hud-border-subtle">
                        <span>{job.mode}</span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteJob(job.jobId)}
                          className="text-rose-300 hover:text-rose-200 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
