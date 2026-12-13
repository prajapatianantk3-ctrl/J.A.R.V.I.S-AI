import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveVoiceProfile } from '../config/profiles';
import { jarvisApi } from '../services/api';
import type {
  ChatMessage,
  CoreState,
  VoiceLanguage,
  VoiceProfileId,
  VoiceProfileMeta,
} from '../types/jarvis';

export type VoiceMode = 'live' | 'speech-recognition' | 'recorder-transcribe';

interface UseVoiceEngineOptions {
  voiceName: string;
  voiceProfileId?: VoiceProfileId;
  preferredMicDeviceId?: string | null;
  language: VoiceLanguage;
  volume: number;
  sensitivity?: number;
  continuous: boolean;
  profileInstruction?: string;
  onTranscriptMessage?: (msg: ChatMessage) => void;
  onUserSpokenCommand?: (spokenText: string) => Promise<boolean>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode recorded audio'));
    reader.readAsDataURL(blob);
  });
}

function resolveRecognitionLang(language: VoiceLanguage): string {
  if (language === 'gu') return 'gu-IN';
  if (language === 'hi') return 'hi-IN';
  return 'en-IN';
}

function resolveSpeechLangForText(text: string, language: VoiceLanguage): string {
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (language === 'gu') return 'gu-IN';
  if (language === 'hi') return 'hi-IN';
  return 'en-IN';
}

function getMicConstraint(preferredDeviceId: string | null | undefined): MediaStreamConstraints {
  const audio: MediaTrackConstraints = {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
  if (preferredDeviceId) {
    audio.deviceId = { exact: preferredDeviceId };
  }
  return { audio };
}

export function useVoiceEngine(options: UseVoiceEngineOptions) {
  const [coreState, setCoreState] = useState<CoreState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [micInputLevel, setMicInputLevel] = useState(0);
  const [isMicActive, setIsMicActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('live');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [assistantTranscript, setAssistantTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeechPaused, setIsSpeechPaused] = useState(false);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeMicLabel, setActiveMicLabel] = useState<string>('Default System Microphone');

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputLevelRafRef = useRef<number>(0);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const levelRafRef = useRef<number>(0);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<BlobPart[]>([]);
  const speechPulseTimerRef = useRef<number>(0);
  const sessionTokenRef = useRef<number>(0);
  const lastSubmittedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const wsTurnCompletedRef = useRef<boolean>(false);

  const isMutedRef = useRef(isMuted);
  const volumeRef = useRef(options.volume);
  const sensitivityRef = useRef(options.sensitivity ?? 1.0);
  const optionsRef = useRef(options);
  const coreStateRef = useRef(coreState);
  const isMicActiveRef = useRef(isMicActive);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    sensitivityRef.current = options.sensitivity ?? 1.0;
  }, [options.sensitivity]);

  useEffect(() => {
    volumeRef.current = options.volume;
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = options.volume;
    }
    if (activeAudioElRef.current) {
      activeAudioElRef.current.volume = options.volume;
    }
  }, [options.volume]);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    coreStateRef.current = coreState;
  }, [coreState]);

  useEffect(() => {
    isMicActiveRef.current = isMicActive;
  }, [isMicActive]);

  const refreshMicrophones = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === 'audioinput');
      setMicDevices(inputs);
      return inputs;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    void refreshMicrophones();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshMicrophones();
    };
    md.addEventListener('devicechange', onDeviceChange);
    return () => {
      md.removeEventListener('devicechange', onDeviceChange);
    };
  }, [refreshMicrophones]);

  const stopOutputMetering = useCallback(() => {
    cancelAnimationFrame(outputLevelRafRef.current);
    window.clearInterval(speechPulseTimerRef.current);
    setAudioLevel(0);
    setIsAudioPlaying(false);
  }, []);

  const ensureOutputAudioGraph = useCallback(() => {
    if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.value = volumeRef.current;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      gain.connect(analyser);
      analyser.connect(ctx.destination);
      outputCtxRef.current = ctx;
      gainNodeRef.current = gain;
      outputAnalyserRef.current = analyser;
      nextStartTimeRef.current = ctx.currentTime;
    }
    if (outputCtxRef.current.state === 'suspended') {
      void outputCtxRef.current.resume().catch(() => {});
    }
    return {
      ctx: outputCtxRef.current,
      gain: gainNodeRef.current!,
      analyser: outputAnalyserRef.current!,
    };
  }, []);

  const startOutputAnalyserLoop = useCallback((analyser: AnalyserNode) => {
    cancelAnimationFrame(outputLevelRafRef.current);
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const sample = () => {
      if (coreStateRef.current !== 'speaking') {
        setAudioLevel(0);
        return;
      }
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      for (let i = 0; i < freqData.length; i++) sum += freqData[i];
      const norm = Math.min(1, (sum / (freqData.length * 255)) * 2.4);
      setAudioLevel(Math.max(0.12, norm));
      outputLevelRafRef.current = requestAnimationFrame(sample);
    };
    outputLevelRafRef.current = requestAnimationFrame(sample);
  }, []);

  const pauseSpeaking = useCallback(() => {
    if (activeAudioElRef.current && !activeAudioElRef.current.paused) {
      activeAudioElRef.current.pause();
      setIsSpeechPaused(true);
      setAudioLevel(0);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setIsSpeechPaused(true);
      setAudioLevel(0);
    }
  }, []);

  const resumeSpeaking = useCallback(() => {
    if (activeAudioElRef.current && activeAudioElRef.current.paused) {
      void activeAudioElRef.current.play();
      setIsSpeechPaused(false);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsSpeechPaused(false);
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    stopOutputMetering();
    setIsSpeechPaused(false);
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped buffer source
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    if (activeAudioElRef.current) {
      activeAudioElRef.current.onended = null;
      activeAudioElRef.current.onerror = null;
      activeAudioElRef.current.pause();
      activeAudioElRef.current.currentTime = 0;
      activeAudioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setCoreState((prev) =>
      prev === 'speaking' ? (isMicActiveRef.current ? 'listening' : 'idle') : prev,
    );
  }, [stopOutputMetering]);

  const cleanupLiveAudio = useCallback((preserveTranscript = false) => {
    sessionTokenRef.current += 1;
    cancelAnimationFrame(levelRafRef.current);
    setMicInputLevel(0);
    if (!preserveTranscript) {
      setLiveTranscript('');
    }
    if (coreStateRef.current !== 'speaking') {
      setAudioLevel(0);
    }

    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.onstop = null;
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore
      }
      mediaRecorderRef.current = null;
    }
    recorderChunksRef.current = [];

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setIsMicActive(false);
    setCoreState((prev) => (prev === 'speaking' || prev === 'thinking' ? prev : 'idle'));
  }, []);

  const playPcmChunk = useCallback(
    (base64Data: string) => {
      const { ctx, gain, analyser } = ensureOutputAudioGraph();
      const float32 = base64Pcm16ToFloat32(base64Data);
      const resampleRatio = ctx.sampleRate / 24000;
      const srcCtxBuffer = ctx.createBuffer(1, float32.length, 24000);
      srcCtxBuffer.getChannelData(0).set(float32);

      const src = ctx.createBufferSource();
      src.buffer = srcCtxBuffer;
      src.connect(gain);

      const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
      src.start(startAt);
      nextStartTimeRef.current = startAt + float32.length / (24000 * (resampleRatio > 0 ? 1 : 1));
      activeSourcesRef.current.push(src);
      setCoreState('speaking');
      setIsAudioPlaying(true);
      startOutputAnalyserLoop(analyser);

      src.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((n) => n !== src);
        if (activeSourcesRef.current.length === 0) {
          stopOutputMetering();
          setCoreState((prev) =>
            prev === 'speaking' ? (isMicActiveRef.current ? 'listening' : 'idle') : prev,
          );
        }
      };
    },
    [ensureOutputAudioGraph, startOutputAnalyserLoop, stopOutputMetering],
  );

  const speakWithFallback = useCallback(
    async (text: string, overrideProfile?: VoiceProfileMeta) => {
      stopSpeaking();
      const cleaned = text.trim();
      if (!cleaned) return;
      const profile =
        overrideProfile ||
        resolveVoiceProfile(optionsRef.current.voiceProfileId || optionsRef.current.voiceName);
      setCoreState('speaking');
      setIsAudioPlaying(true);

      try {
        const { base64Wav } = await jarvisApi.synthesizeSpeech({
          text: cleaned,
          voiceName: profile.prebuiltVoice,
          voiceProfileId: profile.id,
        });
        const audio = new Audio(`data:audio/wav;base64,${base64Wav}`);
        audio.volume = volumeRef.current;
        activeAudioElRef.current = audio;

        try {
          const { analyser } = ensureOutputAudioGraph();
          const source = outputCtxRef.current!.createMediaElementSource(audio);
          source.connect(gainNodeRef.current!);
          startOutputAnalyserLoop(analyser);
        } catch {
          speechPulseTimerRef.current = window.setInterval(() => {
            setAudioLevel((prev) => (prev > 0.45 ? 0.28 : 0.62));
          }, 120);
        }

        audio.onended = () => {
          stopOutputMetering();
          activeAudioElRef.current = null;
          setCoreState(isMicActiveRef.current ? 'listening' : 'idle');
        };
        audio.onerror = () => {
          stopOutputMetering();
          activeAudioElRef.current = null;
          setCoreState('idle');
        };
        await audio.play();
      } catch {
        stopOutputMetering();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          setIsAudioPlaying(true);
          const utter = new SpeechSynthesisUtterance(cleaned);
          utter.volume = volumeRef.current;
          utter.pitch = profile.pitch;
          utter.rate = profile.rate;
          utter.lang = resolveSpeechLangForText(cleaned, optionsRef.current.language);

          const voices = window.speechSynthesis.getVoices();
          const matchedVoice =
            voices.find((v) => v.lang.toLowerCase() === utter.lang.toLowerCase()) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(utter.lang.split('-')[0]));
          if (matchedVoice) utter.voice = matchedVoice;

          let step = 0;
          speechPulseTimerRef.current = window.setInterval(() => {
            step += 1;
            setAudioLevel(0.26 + Math.abs(Math.sin(step * 0.7)) * 0.48);
          }, 95);

          utter.onend = () => {
            stopOutputMetering();
            setCoreState(isMicActiveRef.current ? 'listening' : 'idle');
          };
          utter.onerror = () => {
            stopOutputMetering();
            setCoreState('idle');
          };
          window.speechSynthesis.speak(utter);
        } else {
          setCoreState('idle');
        }
      }
    },
    [ensureOutputAudioGraph, startOutputAnalyserLoop, stopOutputMetering, stopSpeaking],
  );

  const testVoiceProfile = useCallback(
    async (profile: VoiceProfileMeta) => {
      await speakWithFallback(profile.sampleLine, profile);
    },
    [speakWithFallback],
  );

  // Centralized deduplicated spoken utterance submission
  const handleFinalSpokenText = useCallback(
    async (rawText: string) => {
      const spoken = rawText.trim();
      if (!spoken) return;

      const now = Date.now();
      if (
        lastSubmittedRef.current.text === spoken &&
        now - lastSubmittedRef.current.at < 2000
      ) {
        return;
      }
      lastSubmittedRef.current = { text: spoken, at: now };

      setLiveTranscript('');
      setVoiceError(null);

      if (optionsRef.current.onUserSpokenCommand) {
        const handled = await optionsRef.current.onUserSpokenCommand(spoken);
        if (handled) {
          return;
        }
      }

      setCoreState('thinking');
      optionsRef.current.onTranscriptMessage?.({
        id: `msg-${Date.now()}`,
        role: 'user',
        content: spoken,
        timestamp: new Date().toISOString(),
        language: optionsRef.current.language,
      });

      try {
        let streamed = '';
        const reply = await jarvisApi.streamChat(
          {
            prompt: spoken,
            language: optionsRef.current.language,
            profileInstruction: optionsRef.current.profileInstruction,
          },
          {
            onChunk: (delta) => {
              streamed += delta;
              setAssistantTranscript(streamed);
            },
          },
        );
        setAssistantTranscript('');
        optionsRef.current.onTranscriptMessage?.({
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          content: reply.text,
          timestamp: new Date().toISOString(),
          model: reply.model,
        });
        await speakWithFallback(reply.text);
      } catch (err) {
        setAssistantTranscript('');
        setVoiceError(err instanceof Error ? err.message : 'Voice reply failed.');
        setCoreState('error');
      }
    },
    [speakWithFallback],
  );

  const acquireMicStream = useCallback(async (): Promise<MediaStream | null> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone API is unavailable in this browser environment.');
      setCoreState('error');
      return null;
    }

    const preferredId = optionsRef.current.preferredMicDeviceId;
    try {
      const stream = await navigator.mediaDevices.getUserMedia(getMicConstraint(preferredId));
      const trackLabel = stream.getAudioTracks()[0]?.label;
      if (trackLabel) setActiveMicLabel(trackLabel);
      void refreshMicrophones();
      return stream;
    } catch (err) {
      if (
        preferredId &&
        err instanceof DOMException &&
        (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
      ) {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia(getMicConstraint(null));
          const trackLabel = fallbackStream.getAudioTracks()[0]?.label;
          if (trackLabel) setActiveMicLabel(trackLabel);
          void refreshMicrophones();
          return fallbackStream;
        } catch (innerErr) {
          err = innerErr;
        }
      }
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow microphone permission in browser settings and click Retry Microphone.'
          : 'Unable to access microphone hardware. Ensure a headset or mic is connected, then retry.';
      setVoiceError(msg);
      setCoreState('error');
      return null;
    }
  }, [refreshMicrophones]);

  const attachInputMetering = useCallback((stream: MediaStream) => {
    try {
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const analyser = inputCtx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const sampleLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        const level = isMutedRef.current
          ? 0
          : Math.min(1, (sum / (freqData.length * 255)) * 2.5 * sensitivityRef.current);
        setMicInputLevel(level);
        if (coreStateRef.current === 'listening') {
          setAudioLevel(level);
        }
        levelRafRef.current = requestAnimationFrame(sampleLevel);
      };
      levelRafRef.current = requestAnimationFrame(sampleLevel);
      return { inputCtx, source, analyser };
    } catch {
      return null;
    }
  }, []);

  const startRecorderTranscribeFallback = useCallback(
    async (existingStream?: MediaStream | null) => {
      const token = sessionTokenRef.current;
      const stream = existingStream || (await acquireMicStream());
      if (!stream || token !== sessionTokenRef.current) return;

      mediaStreamRef.current = stream;
      if (!inputCtxRef.current) {
        attachInputMetering(stream);
      }

      if (typeof MediaRecorder === 'undefined') {
        setVoiceError('Audio recording fallback is not supported in this browser. Please type your command.');
        cleanupLiveAudio();
        return;
      }

      setVoiceMode('recorder-transcribe');
      setIsMicActive(true);
      setCoreState('listening');
      setVoiceError(null);
      setLiveTranscript('Listening (voice capture active — click Stop Listening when finished)...');

      const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(
        (m) => MediaRecorder.isTypeSupported(m),
      );
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorderChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recorderChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const chunks = recorderChunksRef.current;
        recorderChunksRef.current = [];
        if (chunks.length === 0) {
          setLiveTranscript('');
          setCoreState('idle');
          return;
        }
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 450) {
          setLiveTranscript('');
          setCoreState('idle');
          return;
        }

        setLiveTranscript('Transcribing captured voice...');
        setCoreState('thinking');
        try {
          const base64 = await blobToBase64(blob);
          const out = await jarvisApi.transcribeAudio({
            audioBase64: base64,
            mimeType: blob.type || 'audio/webm',
            language: optionsRef.current.language,
          });
          if (out.transcript.trim()) {
            await handleFinalSpokenText(out.transcript);
          } else {
            setLiveTranscript('');
            setVoiceError('No clear speech detected. Try speaking closer to the microphone.');
            setCoreState('idle');
          }
        } catch (err) {
          setLiveTranscript('');
          setVoiceError(err instanceof Error ? err.message : 'Voice transcription failed.');
          setCoreState('error');
        }
      };

      recorder.start(250);
    },
    [acquireMicStream, attachInputMetering, cleanupLiveAudio, handleFinalSpokenText],
  );

  const startSpeechRecognitionFallback = useCallback(
    async (existingStream?: MediaStream | null) => {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechRec) {
        await startRecorderTranscribeFallback(existingStream);
        return;
      }

      const token = sessionTokenRef.current;
      const stream = existingStream || (await acquireMicStream());
      if (!stream || token !== sessionTokenRef.current) return;

      mediaStreamRef.current = stream;
      if (!inputCtxRef.current) {
        attachInputMetering(stream);
      }

      setVoiceMode('speech-recognition');
      const rec = new SpeechRec();
      rec.lang = resolveRecognitionLang(optionsRef.current.language);
      rec.continuous = optionsRef.current.continuous;
      rec.interimResults = true;
      recognitionRef.current = rec;

      rec.onresult = async (ev) => {
        if (isMutedRef.current) return;
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i][0]?.transcript ?? '';
        }
        setLiveTranscript(combined.trim());

        const lastResult = ev.results[ev.results.length - 1];
        if (lastResult?.isFinal && combined.trim()) {
          if (!optionsRef.current.continuous) {
            cleanupLiveAudio(true);
          }
          await handleFinalSpokenText(combined);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed') {
          setVoiceError('Microphone permission denied. Allow microphone access in browser settings.');
          cleanupLiveAudio();
          return;
        }
        if (ev.error === 'service-not-allowed' || ev.error === 'network' || ev.error === 'audio-capture') {
          // Automatically degrade to MediaRecorder + Gemini server transcription
          void startRecorderTranscribeFallback(mediaStreamRef.current);
          return;
        }
        if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          setVoiceError(`Voice recognition notice: ${ev.error}`);
        }
        if (!optionsRef.current.continuous) {
          cleanupLiveAudio();
        }
      };

      rec.onend = () => {
        if (
          optionsRef.current.continuous &&
          recognitionRef.current === rec &&
          isMicActiveRef.current &&
          coreStateRef.current === 'listening'
        ) {
          try {
            rec.start();
          } catch {
            cleanupLiveAudio();
          }
        } else if (recognitionRef.current === rec && coreStateRef.current === 'listening') {
          cleanupLiveAudio();
        }
      };

      setIsMicActive(true);
      setCoreState('listening');
      setVoiceError(null);
      try {
        rec.start();
      } catch {
        await startRecorderTranscribeFallback(stream);
      }
    },
    [
      acquireMicStream,
      attachInputMetering,
      cleanupLiveAudio,
      handleFinalSpokenText,
      startRecorderTranscribeFallback,
    ],
  );

  const startListening = useCallback(async () => {
    stopSpeaking();
    cleanupLiveAudio();
    const myToken = sessionTokenRef.current;

    setVoiceError(null);
    setLiveTranscript('');
    setAssistantTranscript('');
    wsTurnCompletedRef.current = false;

    const stream = await acquireMicStream();
    if (!stream || myToken !== sessionTokenRef.current) return;

    mediaStreamRef.current = stream;
    const graph = attachInputMetering(stream);
    if (!graph) {
      await startSpeechRecognitionFallback(stream);
      return;
    }

    try {
      const processor = graph.inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      graph.analyser.connect(processor);
      processor.connect(graph.inputCtx.destination);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const profile = resolveVoiceProfile(
        optionsRef.current.voiceProfileId || optionsRef.current.voiceName,
      );
      const wsUrl = `${protocol}//${window.location.host}/api/live?voice=${encodeURIComponent(
        profile.prebuiltVoice,
      )}&lang=${encodeURIComponent(optionsRef.current.language)}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      setVoiceMode('live');
      setIsMicActive(true);
      setCoreState('listening');

      let inputBuffer = '';
      let outputBuffer = '';
      let receivedAnything = false;

      // Interim live display helper only (never fires duplicate AI submit while Live WS handles turns)
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const interimRec = new SpeechRec();
          interimRec.lang = resolveRecognitionLang(optionsRef.current.language);
          interimRec.continuous = true;
          interimRec.interimResults = true;
          interimRec.onresult = (ev) => {
            if (isMutedRef.current) return;
            let txt = '';
            for (let i = 0; i < ev.results.length; i++) {
              txt += ev.results[i][0]?.transcript ?? '';
            }
            if (txt.trim() && !inputBuffer.trim()) {
              setLiveTranscript(txt.trim());
            }
          };
          interimRec.onerror = () => {};
          interimRec.start();
          recognitionRef.current = interimRec;
        } catch {
          // Optional helper
        }
      }

      ws.onmessage = (event) => {
        if (myToken !== sessionTokenRef.current) return;
        try {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
          };

          if (msg.type === 'audio' && msg.data) {
            receivedAnything = true;
            playPcmChunk(msg.data);
          } else if (msg.type === 'input_transcript' && msg.text) {
            receivedAnything = true;
            inputBuffer += msg.text;
            setLiveTranscript(inputBuffer);
            if (activeSourcesRef.current.length > 0) {
              stopSpeaking();
            }
          } else if (msg.type === 'output_transcript' && msg.text) {
            receivedAnything = true;
            outputBuffer += msg.text;
            setAssistantTranscript(outputBuffer);
          } else if (msg.type === 'interrupted') {
            stopSpeaking();
          } else if (msg.type === 'turn_complete') {
            wsTurnCompletedRef.current = true;
            if (inputBuffer.trim()) {
              optionsRef.current.onTranscriptMessage?.({
                id: `msg-${Date.now()}`,
                role: 'user',
                content: inputBuffer.trim(),
                timestamp: new Date().toISOString(),
              });
              inputBuffer = '';
              setLiveTranscript('');
            }
            if (outputBuffer.trim()) {
              optionsRef.current.onTranscriptMessage?.({
                id: `msg-${Date.now() + 1}`,
                role: 'assistant',
                content: outputBuffer.trim(),
                timestamp: new Date().toISOString(),
                model: 'gemini-4-live',
              });
              outputBuffer = '';
              setAssistantTranscript('');
            }
          } else if (msg.type === 'error') {
            // Seamlessly switch to SpeechRecognition / MediaRecorder without dropping microphone
            if (wsRef.current === ws) {
              wsRef.current = null;
              try {
                ws.close();
              } catch {
                // Ignore
              }
            }
            if (processorRef.current) {
              processorRef.current.onaudioprocess = null;
            }
            if (recognitionRef.current) {
              try {
                recognitionRef.current.stop();
              } catch {
                // Ignore
              }
              recognitionRef.current = null;
            }
            void startSpeechRecognitionFallback(stream);
          }
        } catch {
          // Ignore malformed JSON frames
        }
      };

      ws.onerror = () => {
        if (myToken !== sessionTokenRef.current || receivedAnything) return;
        if (processorRef.current) processorRef.current.onaudioprocess = null;
        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // Ignore
          }
          recognitionRef.current = null;
        }
        void startSpeechRecognitionFallback(stream);
      };

      processor.onaudioprocess = (ev) => {
        if (isMutedRef.current) return;
        if (ws.readyState === WebSocket.OPEN) {
          const pcm = float32ToBase64Pcm16(ev.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ type: 'audio', audio: pcm }));
        }
      };
    } catch {
      await startSpeechRecognitionFallback(stream);
    }
  }, [
    acquireMicStream,
    attachInputMetering,
    cleanupLiveAudio,
    playPcmChunk,
    startSpeechRecognitionFallback,
    stopSpeaking,
  ]);

  const stopListening = useCallback(() => {
    // If MediaRecorder is capturing audio, calling recorder.stop() triggers onstop transcription
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      const rec = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      try {
        rec.stop();
      } catch {
        // Ignore
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      cancelAnimationFrame(levelRafRef.current);
      setMicInputLevel(0);
      setIsMicActive(false);
      return;
    }

    cleanupLiveAudio();
  }, [cleanupLiveAudio]);

  const toggleVoiceSession = useCallback(() => {
    if (isMicActiveRef.current) {
      stopListening();
      stopSpeaking();
    } else {
      void startListening();
    }
  }, [startListening, stopListening, stopSpeaking]);

  const retryMicrophone = useCallback(async () => {
    cleanupLiveAudio();
    setVoiceError(null);
    await refreshMicrophones();
    await startListening();
  }, [cleanupLiveAudio, refreshMicrophones, startListening]);

  const testMicrophone = useCallback(async (): Promise<{
    ok: boolean;
    label: string;
    peakLevel: number;
    message: string;
  }> => {
    const stream = await acquireMicStream();
    if (!stream) {
      return {
        ok: false,
        label: 'Unavailable',
        peakLevel: 0,
        message: 'Microphone permission denied or hardware unavailable.',
      };
    }
    const label = stream.getAudioTracks()[0]?.label || 'Default Microphone';
    try {
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      let peak = 0;

      await new Promise<void>((resolve) => {
        const started = performance.now();
        const check = () => {
          analyser.getByteFrequencyData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) sum += buf[i];
          const avg = sum / (buf.length * 255);
          if (avg > peak) peak = avg;
          setMicInputLevel(Math.min(1, avg * 2.5));
          if (performance.now() - started < 1200) {
            requestAnimationFrame(check);
          } else {
            resolve();
          }
        };
        check();
      });

      stream.getTracks().forEach((t) => t.stop());
      await ctx.close().catch(() => {});
      setMicInputLevel(0);
      return {
        ok: true,
        label,
        peakLevel: Math.round(Math.min(100, peak * 250)),
        message: `Verified "${label}"`,
      };
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      return {
        ok: true,
        label,
        peakLevel: 0,
        message: `Connected to "${label}"`,
      };
    }
  }, [acquireMicStream]);

  const mute = useCallback(() => setIsMuted(true), []);
  const unmute = useCallback(() => setIsMuted(false), []);
  const toggleMute = useCallback(() => setIsMuted((prev) => !prev), []);

  useEffect(() => {
    return () => {
      cleanupLiveAudio();
      stopSpeaking();
      if (outputCtxRef.current && outputCtxRef.current.state !== 'closed') {
        void outputCtxRef.current.close().catch(() => {});
      }
    };
  }, [cleanupLiveAudio, stopSpeaking]);

  return {
    coreState,
    setCoreState,
    audioLevel,
    micInputLevel,
    isMicActive,
    isMuted,
    isAudioPlaying,
    isSpeechPaused,
    voiceMode,
    micDevices,
    activeMicLabel,
    liveTranscript,
    setLiveTranscript,
    assistantTranscript,
    setAssistantTranscript,
    voiceError,
    setVoiceError,
    refreshMicrophones,
    startListening,
    stopListening,
    retryMicrophone,
    testMicrophone,
    testVoiceProfile,
    toggleVoiceSession,
    mute,
    unmute,
    toggleMute,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
    speakWithFallback,
  };
}
