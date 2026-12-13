import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  AlertTriangle,
  Camera,
  Crosshair,
  Hand,
  Keyboard,
  Loader2,
  MousePointerClick,
  RefreshCw,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  DwellSelectStateMachine,
  findAirKeyAtPoint,
  FistClickStateMachine,
  isClosedFist,
  isOpenHand,
  PinchSelectStateMachine,
  TwoHandKeyboardTracker,
  type HandLandmarkPoint,
} from '../services/gestureEngine';
import type { GestureCalibration, GestureSettings } from '../types/jarvis';

export interface GestureDiagnosticsStatus {
  leftHandActive: boolean;
  rightHandActive: boolean;
  indexFingerDetected: boolean;
  pinchDetected: boolean;
  gestureLabel: string;
  cameraFps: number;
  calibrationActive: boolean;
}

interface GestureControlOverlayProps {
  enabled: boolean;
  settings: GestureSettings;
  airKeyboardOpen: boolean;
  recalibrateSignal: number;
  onToggleEnabled: (val: boolean) => void;
  onToggleAirKeyboard: (open: boolean) => void;
  onUpdateSettings: (patch: Partial<GestureSettings>) => void;
  onHoveredAirKeyChange: (keyId: string | null) => void;
  onAirKeyPress: (keyId: string) => void;
  onDwellProgressChange?: (progress: number) => void;
  onGestureStatusChange?: (status: GestureDiagnosticsStatus) => void;
}

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

async function createResilientHandLandmarker(): Promise<HandLandmarker> {
  let vision;
  try {
    vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');
  } catch {
    vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm',
    );
  }

  const modelAssetPath =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  try {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
  } catch {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }
}

function triggerClickAtPoint(x: number, y: number): void {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  if (!el) return;
  const target = (el.closest('button, a, input, textarea, select, [role="button"]') as HTMLElement) || el;
  target.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y }),
  );
  target.dispatchEvent(
    new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: x, clientY: y }),
  );
  target.dispatchEvent(
    new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: x, clientY: y }),
  );
  target.dispatchEvent(
    new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: x, clientY: y }),
  );
  target.click();
  target.focus?.();
}

export const GestureControlOverlay: React.FC<GestureControlOverlayProps> = ({
  enabled,
  settings,
  airKeyboardOpen,
  recalibrateSignal,
  onToggleEnabled,
  onToggleAirKeyboard,
  onUpdateSettings,
  onHoveredAirKeyChange,
  onAirKeyPress,
  onDwellProgressChange,
  onGestureStatusChange,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const settingsRef = useRef(settings);
  const airKeyboardOpenRef = useRef(airKeyboardOpen);
  const callbacksRef = useRef({
    onToggleAirKeyboard,
    onUpdateSettings,
    onHoveredAirKeyChange,
    onAirKeyPress,
    onDwellProgressChange,
    onGestureStatusChange,
  });
  const pendingCalibrateRef = useRef(false);
  const lastHoveredKeyRef = useRef<string | null>(null);
  const lastDwellProgressRef = useRef(0);
  const latestRawCenterRef = useRef<{ x: number; y: number } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{
    x: number;
    y: number;
    visible: boolean;
    activeAction: 'idle' | 'fist' | 'pinch' | 'dwell';
    dwellProgress: number;
  }>({
    x: 0,
    y: 0,
    visible: false,
    activeAction: 'idle',
    dwellProgress: 0,
  });
  const [clickRipple, setClickRipple] = useState<{ x: number; y: number; key: number } | null>(null);
  const [gestureLabel, setGestureLabel] = useState('Awaiting Hand');
  const [leftHandActive, setLeftHandActive] = useState(false);
  const [rightHandActive, setRightHandActive] = useState(false);
  const [cameraFps, setCameraFps] = useState(0);
  const [activationProgress, setActivationProgress] = useState(0);
  const [activationStatus, setActivationStatus] = useState('Raise both palms 1s for Air Keyboard');
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    airKeyboardOpenRef.current = airKeyboardOpen;
  }, [airKeyboardOpen]);

  useEffect(() => {
    callbacksRef.current = {
      onToggleAirKeyboard,
      onUpdateSettings,
      onHoveredAirKeyChange,
      onAirKeyPress,
      onDwellProgressChange,
      onGestureStatusChange,
    };
  }, [
    onToggleAirKeyboard,
    onUpdateSettings,
    onHoveredAirKeyChange,
    onAirKeyPress,
    onDwellProgressChange,
    onGestureStatusChange,
  ]);

  useEffect(() => {
    if (recalibrateSignal > 0) {
      pendingCalibrateRef.current = true;
    }
  }, [recalibrateSignal]);

  const fireClickAnimation = (x: number, y: number) => {
    setClickRipple({ x, y, key: Date.now() });
    window.setTimeout(() => {
      setClickRipple((curr) => (curr && Date.now() - curr.key >= 320 ? null : curr));
    }, 360);
  };

  useEffect(() => {
    if (!enabled) {
      setCursor((c) => ({ ...c, visible: false, activeAction: 'idle', dwellProgress: 0 }));
      setError(null);
      setLeftHandActive(false);
      setRightHandActive(false);
      setCameraFps(0);
      setActivationProgress(0);
      if (lastHoveredKeyRef.current !== null) {
        lastHoveredKeyRef.current = null;
        callbacksRef.current.onHoveredAirKeyChange(null);
      }
      if (lastDwellProgressRef.current !== 0) {
        lastDwellProgressRef.current = 0;
        callbacksRef.current.onDwellProgressChange?.(0);
      }
      callbacksRef.current.onGestureStatusChange?.({
        leftHandActive: false,
        rightHandActive: false,
        indexFingerDetected: false,
        pinchDetected: false,
        gestureLabel: 'Standby',
        cameraFps: 0,
        calibrationActive: Boolean(settingsRef.current.calibration.calibratedAt),
      });
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let handLandmarker: HandLandmarker | null = null;
    let rafId = 0;

    const fistMachine = new FistClickStateMachine();
    const pinchMachine = new PinchSelectStateMachine();
    const dwellMachine = new DwellSelectStateMachine();
    const twoHandTracker = new TwoHandKeyboardTracker();

    let smoothX = window.innerWidth / 2;
    let smoothY = window.innerHeight / 2;
    let lastScrollY: number | null = null;
    let fpsCounter = 0;
    let fpsWindowStart = performance.now();
    let smoothedFps = 0;

    const init = async () => {
      setLoading(true);
      setError(null);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access is not supported in this browser.');
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            if (!cancelled) {
              setError('Webcam disconnected or stopped. Reconnect camera and retry.');
              setCursor((c) => ({ ...c, visible: false }));
            }
          };
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        handLandmarker = await createResilientHandLandmarker();

        if (cancelled) {
          handLandmarker.close();
          return;
        }

        setLoading(false);

        const detectLoop = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          const cfg = settingsRef.current;
          const kbOpen = airKeyboardOpenRef.current;

          if (video && video.readyState >= 2 && handLandmarker) {
            const nowMs = performance.now();
            fpsCounter += 1;
            if (nowMs - fpsWindowStart >= 500) {
              smoothedFps = Math.round((fpsCounter * 1000) / (nowMs - fpsWindowStart));
              fpsCounter = 0;
              fpsWindowStart = nowMs;
              setCameraFps(smoothedFps);
            }

            const result = handLandmarker.detectForVideo(video, nowMs);
            const hands = (result.landmarks ?? []) as HandLandmarkPoint[][];

            // Draw Camera Preview + Hand Landmarks if enabled
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                if (cfg.showCameraPreview) {
                  ctx.save();
                  ctx.scale(-1, 1);
                  ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
                  ctx.restore();
                } else {
                  ctx.fillStyle = '#030816';
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                }

                if (cfg.showHandLandmarks) {
                  hands.forEach((lm, idx) => {
                    ctx.strokeStyle = idx === 0 ? '#22d3ee' : '#38bdf8';
                    ctx.lineWidth = 1.6;
                    for (const [a, b] of HAND_CONNECTIONS) {
                      const pa = lm[a];
                      const pb = lm[b];
                      ctx.beginPath();
                      ctx.moveTo((1 - pa.x) * canvas.width, pa.y * canvas.height);
                      ctx.lineTo((1 - pb.x) * canvas.width, pb.y * canvas.height);
                      ctx.stroke();
                    }
                    for (const pt of lm) {
                      ctx.fillStyle = idx === 0 ? '#67e8f9' : '#a5f3fc';
                      ctx.beginPath();
                      ctx.arc(
                        (1 - pt.x) * canvas.width,
                        pt.y * canvas.height,
                        2.5,
                        0,
                        Math.PI * 2,
                      );
                      ctx.fill();
                    }
                  });
                }
              }
            }

            // Classify Left vs Right user hand in mirrored frame
            let userLeft: HandLandmarkPoint[] | null = null;
            let userRight: HandLandmarkPoint[] | null = null;

            hands.forEach((lm, i) => {
              const catName = result.handedness?.[i]?.[0]?.categoryName;
              if (catName === 'Right' && !userLeft) {
                userLeft = lm;
              } else if (catName === 'Left' && !userRight) {
                userRight = lm;
              } else {
                const mirroredX = 1 - lm[9].x;
                if (mirroredX < 0.5 && !userLeft) userLeft = lm;
                else if (!userRight) userRight = lm;
                else if (!userLeft) userLeft = lm;
              }
            });

            const hasLeft = Boolean(userLeft);
            const hasRight = Boolean(userRight);
            setLeftHandActive(hasLeft);
            setRightHandActive(hasRight);

            // Handle Recalibration trigger on next detected hand
            if (pendingCalibrateRef.current && hands[0]) {
              pendingCalibrateRef.current = false;
              const pt = hands[0][8];
              const nextCal: GestureCalibration = {
                centerX: Math.max(0.2, Math.min(0.8, 1 - pt.x)),
                centerY: Math.max(0.2, Math.min(0.8, pt.y)),
                scale: cfg.calibration.scale || 1.0,
                calibratedAt: new Date().toISOString(),
              };
              callbacksRef.current.onUpdateSettings({ calibration: nextCal });
            }

            // Two-Hand Air Keyboard Activation / Close Check
            if (cfg.airKeyboardEnabled) {
              const act = twoHandTracker.update(hands, kbOpen, nowMs, 900);
              setActivationProgress(act.progress);
              setActivationStatus(act.statusText);
              if (act.action === 'open' && !kbOpen) {
                callbacksRef.current.onToggleAirKeyboard(true);
              } else if (act.action === 'close' && kbOpen) {
                callbacksRef.current.onToggleAirKeyboard(false);
              }
            } else {
              setActivationProgress(0);
              setActivationStatus('Air Keyboard Disabled in Settings');
            }

            // Select pointer hand & action hand depending on mode
            const pointerHand: HandLandmarkPoint[] | null = kbOpen
              ? cfg.keyboardHandMode === 'two-hand'
                ? userLeft ?? hands[0] ?? null
                : hands[0] ?? null
              : hands[0] ?? null;

            const typePinchHand: HandLandmarkPoint[] | null = kbOpen
              ? cfg.keyboardHandMode === 'two-hand'
                ? userRight ?? (hands.length >= 2 ? hands[1] : null)
                : hands[0] ?? null
              : null;

            if (pointerHand && pointerHand.length >= 21) {
              const indexTip = pointerHand[8];
              const middleTip = pointerHand[12];
              const middlePip = pointerHand[10];

              const mirroredX = 1 - indexTip.x;
              latestRawCenterRef.current = { x: mirroredX, y: indexTip.y };

              const sens = cfg.cursorSensitivity * (cfg.calibration.scale || 1);
              const calX = cfg.calibration.centerX ?? 0.5;
              const calY = cfg.calibration.centerY ?? 0.5;

              const rawX = (0.5 + (mirroredX - calX) * sens) * window.innerWidth;
              const rawY = (0.5 + (indexTip.y - calY) * sens) * window.innerHeight;
              const clampedX = Math.max(8, Math.min(window.innerWidth - 8, rawX));
              const clampedY = Math.max(8, Math.min(window.innerHeight - 8, rawY));

              const alpha = Math.max(0.12, Math.min(0.85, cfg.cursorSmoothing));
              smoothX = smoothX * (1 - alpha) + clampedX * alpha;
              smoothY = smoothY * (1 - alpha) + clampedY * alpha;

              let currentLabel = 'Open Hand Tracking';
              let actionVisual: 'idle' | 'fist' | 'pinch' | 'dwell' = 'idle';
              let pinchActiveNow = false;
              let currentDwellProgress = 0;

              if (kbOpen) {
                // Air Keyboard Mode: Geometric bounding-box hit-test + Pinch and/or Dwell selection
                const hit = findAirKeyAtPoint(smoothX, smoothY);
                const hoveredKey = hit?.keyId ?? null;
                if (hoveredKey !== lastHoveredKeyRef.current) {
                  lastHoveredKeyRef.current = hoveredKey;
                  callbacksRef.current.onHoveredAirKeyChange(hoveredKey);
                }

                const typingMode = cfg.typingMode ?? 'both';
                const allowPinch = typingMode === 'pinch' || typingMode === 'both';
                const allowDwell = typingMode === 'dwell' || typingMode === 'both';

                let pressedViaGesture = false;

                if (allowPinch && typePinchHand) {
                  const pinchRes = pinchMachine.update(typePinchHand, nowMs, {
                    pinchThreshold: cfg.pinchThreshold,
                  });
                  pinchActiveNow = pinchRes.pinching;
                  if (pinchRes.pinching) {
                    actionVisual = 'pinch';
                  }
                  if (pinchRes.triggeredSelect) {
                    fireClickAnimation(smoothX, smoothY);
                    if (hoveredKey) {
                      currentLabel = `Pinch Typed: ${hoveredKey}`;
                      callbacksRef.current.onAirKeyPress(hoveredKey);
                      dwellMachine.reset();
                      pressedViaGesture = true;
                    } else {
                      currentLabel = 'Pinch Click';
                      triggerClickAtPoint(smoothX, smoothY);
                    }
                  } else if (pinchRes.pinching) {
                    currentLabel = 'Pinch Held (Release for next key)';
                  }
                } else {
                  pinchMachine.reset();
                }

                if (!pressedViaGesture && allowDwell && hoveredKey) {
                  const dwellRes = dwellMachine.update(hoveredKey, nowMs, {
                    dwellTimeMs: cfg.dwellTimeMs ?? 750,
                  });
                  currentDwellProgress = dwellRes.dwellProgress;
                  if (dwellRes.dwellProgress > 0 && actionVisual === 'idle') {
                    actionVisual = 'dwell';
                  }
                  if (dwellRes.triggeredSelect) {
                    fireClickAnimation(smoothX, smoothY);
                    currentLabel = `Dwell Typed: ${hoveredKey}`;
                    callbacksRef.current.onAirKeyPress(hoveredKey);
                  } else if (!pinchActiveNow) {
                    currentLabel = `Dwelling ${hoveredKey} (${Math.round(dwellRes.dwellProgress * 100)}%)`;
                  }
                } else {
                  if (!hoveredKey) dwellMachine.reset();
                }

                if (!hoveredKey && !pinchActiveNow) {
                  currentLabel =
                    typingMode === 'dwell'
                      ? 'Hover any Air Key to Dwell-Type'
                      : cfg.keyboardHandMode === 'two-hand'
                        ? 'Left Pointer · Hover or Right Pinch'
                        : 'Aim Key · Pinch or Dwell to Type';
                }
              } else {
                dwellMachine.reset();
                if (lastHoveredKeyRef.current !== null) {
                  lastHoveredKeyRef.current = null;
                  callbacksRef.current.onHoveredAirKeyChange(null);
                }

                // Standard Air Mouse Mode: Open Hand moves cursor, Closed Fist clicks once
                if (cfg.gestureMouseEnabled) {
                  const fistRes = cfg.fistClickEnabled
                    ? fistMachine.update(pointerHand, nowMs, {
                        gestureSensitivity: cfg.gestureSensitivity,
                        clickDelayMs: cfg.clickDelayMs,
                      })
                    : { triggeredClick: false, phase: 'open' as const, isFist: false };

                  if (fistRes.triggeredClick) {
                    actionVisual = 'fist';
                    currentLabel = 'Closed Fist Left Click!';
                    fireClickAnimation(smoothX, smoothY);
                    triggerClickAtPoint(smoothX, smoothY);
                  } else if (fistRes.phase === 'fist-locked') {
                    actionVisual = 'fist';
                    currentLabel = 'Fist Locked (Open hand to reset)';
                  } else if (fistRes.phase === 'fist-pending') {
                    actionVisual = 'fist';
                    currentLabel = 'Stabilizing Fist...';
                  } else {
                    const twoFingersUp =
                      isOpenHand(pointerHand) &&
                      middleTip.y < middlePip.y &&
                      Math.hypot(indexTip.x - middleTip.x, indexTip.y - middleTip.y) < 0.085 &&
                      !isClosedFist(pointerHand, cfg.gestureSensitivity);

                    if (twoFingersUp && pointerHand[16].y > pointerHand[14].y) {
                      currentLabel = 'Two-Finger Scroll';
                      if (lastScrollY !== null) {
                        const dy = (indexTip.y - lastScrollY) * 850;
                        const target = document.querySelector('[data-jarvis-scroll]') || window;
                        if (Math.abs(dy) > 4) {
                          target.scrollBy({ top: dy });
                        }
                      }
                      lastScrollY = indexTip.y;
                    } else {
                      lastScrollY = null;
                      currentLabel = 'Open Hand · Cursor Moving';
                    }
                  }
                } else {
                  currentLabel = 'Gesture Mouse Paused';
                }
              }

              if (Math.abs(currentDwellProgress - lastDwellProgressRef.current) > 0.04) {
                lastDwellProgressRef.current = currentDwellProgress;
                callbacksRef.current.onDwellProgressChange?.(currentDwellProgress);
              }

              setGestureLabel(currentLabel);
              callbacksRef.current.onGestureStatusChange?.({
                leftHandActive: hasLeft,
                rightHandActive: hasRight,
                indexFingerDetected: true,
                pinchDetected: pinchActiveNow,
                gestureLabel: currentLabel,
                cameraFps: smoothedFps,
                calibrationActive: Boolean(cfg.calibration.calibratedAt),
              });

              if (cfg.gestureMouseEnabled || kbOpen) {
                setCursor({
                  x: smoothX,
                  y: smoothY,
                  visible: true,
                  activeAction: actionVisual,
                  dwellProgress: currentDwellProgress,
                });
              } else {
                setCursor((c) => ({ ...c, visible: false, dwellProgress: 0 }));
              }
            } else {
              fistMachine.reset();
              pinchMachine.reset();
              dwellMachine.reset();
              lastScrollY = null;
              if (lastHoveredKeyRef.current !== null) {
                lastHoveredKeyRef.current = null;
                callbacksRef.current.onHoveredAirKeyChange(null);
              }
              if (lastDwellProgressRef.current !== 0) {
                lastDwellProgressRef.current = 0;
                callbacksRef.current.onDwellProgressChange?.(0);
              }
              setGestureLabel('Show Hand to Camera');
              setCursor((c) => ({
                ...c,
                visible: false,
                activeAction: 'idle',
                dwellProgress: 0,
              }));
              callbacksRef.current.onGestureStatusChange?.({
                leftHandActive: false,
                rightHandActive: false,
                indexFingerDetected: false,
                pinchDetected: false,
                gestureLabel: 'Show Hand to Camera',
                cameraFps: smoothedFps,
                calibrationActive: Boolean(cfg.calibration.calibratedAt),
              });
            }
          }

          rafId = requestAnimationFrame(detectLoop);
        };

        rafId = requestAnimationFrame(detectLoop);
      } catch (err) {
        setLoading(false);
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setError('Camera permission denied. Allow webcam access in your browser and click Retry.');
        } else {
          setError(err instanceof Error ? err.message : 'Unable to initialize MediaPipe Hand Tracker.');
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (handLandmarker) {
        try {
          handLandmarker.close();
        } catch {
          // Ignore close cleanup errors
        }
      }
    };
  }, [enabled, retryToken]);

  if (!enabled) return null;

  const isCalibrated = Boolean(settings.calibration.calibratedAt);
  const ringCircumference = 2 * Math.PI * 18;
  const ringOffset = ringCircumference * (1 - cursor.dwellProgress);

  return (
    <>
      {/* Virtual Floating Cursor with Dwell Progress Ring */}
      {cursor.visible && (
        <div
          aria-hidden="true"
          style={{ transform: `translate3d(${cursor.x - 22}px, ${cursor.y - 22}px, 0)` }}
          className="pointer-events-none fixed top-0 left-0 z-[100] transition-transform duration-75"
        >
          <div className="relative h-11 w-11 flex items-center justify-center">
            {cursor.dwellProgress > 0 && (
              <svg className="absolute inset-0 h-11 w-11 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.25)"
                  strokeWidth="3"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
            )}

            <div
              className={`h-8 w-8 rounded-full border-2 flex items-center justify-center transition-all ${
                cursor.activeAction === 'fist'
                  ? 'border-amber-400 bg-amber-400/35 scale-90 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
                  : cursor.activeAction === 'pinch'
                    ? 'border-emerald-400 bg-emerald-400/35 scale-90 shadow-[0_0_20px_rgba(52,211,153,0.75)]'
                    : cursor.activeAction === 'dwell'
                      ? 'border-cyan-200 bg-cyan-400/25 shadow-[0_0_18px_rgba(34,211,238,0.8)]'
                      : 'border-cyan-300 bg-cyan-400/15 shadow-[0_0_16px_rgba(34,211,238,0.55)]'
              }`}
            >
              <div className="h-2 w-2 rounded-full bg-white" />
            </div>
          </div>
        </div>
      )}

      {/* Visual Click / Pinch Ripple Animation */}
      {clickRipple && (
        <div
          aria-hidden="true"
          style={{ transform: `translate3d(${clickRipple.x - 28}px, ${clickRipple.y - 28}px, 0)` }}
          className="pointer-events-none fixed top-0 left-0 z-[99]"
        >
          <div className="h-14 w-14 rounded-full border-2 border-cyan-300 bg-cyan-400/20 animate-ping" />
        </div>
      )}

      {/* Dedicated Gesture Control HUD Overlay */}
      <div className="fixed bottom-4 right-4 z-40 w-72 rounded-2xl hud-panel-elevated p-3 border border-cyan-400/40">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-mono text-cyan-200">
            <Hand className="h-3.5 w-3.5 text-cyan-400" />
            <span>AIR GESTURE HUD</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleAirKeyboard(!airKeyboardOpen)}
              title="Toggle Air Keyboard"
              className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                airKeyboardOpen
                  ? 'bg-cyan-400 text-slate-950 border-white font-bold'
                  : 'bg-black/40 border-cyan-500/30 text-cyan-300'
              }`}
            >
              {airKeyboardOpen ? 'KB ON' : 'KB OFF'}
            </button>
            <button
              type="button"
              onClick={() => onToggleEnabled(false)}
              aria-label="Disable Gesture Control"
              className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <video ref={videoRef} className="hidden" playsInline muted />

        {error ? (
          <div className="rounded-lg bg-rose-950/60 border border-rose-500/40 p-2.5 text-[11px] text-rose-200 space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/30 text-white font-mono text-[10px] cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Retry Camera
            </button>
          </div>
        ) : (
          <div className="relative rounded-xl overflow-hidden bg-[#030816] border border-cyan-500/25">
            <canvas ref={canvasRef} width={272} height={150} className="w-full h-32 object-cover" />
            {loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030816]/85 text-xs text-cyan-200 gap-1.5">
                <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
                <span>Initializing Dual-Hand Tracker...</span>
              </div>
            )}
            <div className="px-2.5 py-1.5 bg-[#050D22]/95 border-t border-cyan-500/20 flex items-center justify-between text-[10px] font-mono">
              <span className="text-cyan-300 flex items-center gap-1 truncate">
                <Camera className="h-3 w-3 shrink-0" />
                <span className="truncate">{gestureLabel}</span>
              </span>
              <span className="text-slate-400 shrink-0">
                {cameraFps > 0 ? `${cameraFps} FPS · ` : ''}
                {isCalibrated ? 'Cal' : 'Std'}
              </span>
            </div>
          </div>
        )}

        {/* Dual-Hand & Air Keyboard Status Strip */}
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px] font-mono">
          <div
            className={`px-2 py-1 rounded-lg border flex items-center justify-between ${
              leftHandActive
                ? 'bg-emerald-950/35 border-emerald-400/50 text-emerald-300'
                : 'bg-black/30 border-slate-800 text-slate-500'
            }`}
          >
            <span>Left Hand</span>
            <span>{leftHandActive ? 'LOCKED' : 'IDLE'}</span>
          </div>
          <div
            className={`px-2 py-1 rounded-lg border flex items-center justify-between ${
              rightHandActive
                ? 'bg-emerald-950/35 border-emerald-400/50 text-emerald-300'
                : 'bg-black/30 border-slate-800 text-slate-500'
            }`}
          >
            <span>Right Hand</span>
            <span>{rightHandActive ? 'LOCKED' : 'IDLE'}</span>
          </div>
        </div>

        {/* Two-Hand Activation Progress */}
        {activationProgress > 0 && activationProgress < 1 && (
          <div className="mt-2 space-y-1">
            <div className="text-[10px] font-mono text-cyan-300">{activationStatus}</div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${Math.round(activationProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Quick Action Row */}
        <div className="mt-2 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                keyboardHandMode:
                  settings.keyboardHandMode === 'two-hand' ? 'single-hand' : 'two-hand',
              })
            }
            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-black/35 border hud-border-subtle text-[10px] font-mono text-slate-200 hover:text-white cursor-pointer"
          >
            <MousePointerClick className="h-3 w-3 hud-text-accent" />
            <span>{settings.keyboardHandMode === 'two-hand' ? '2-Hand Mode' : '1-Hand Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (latestRawCenterRef.current) {
                onUpdateSettings({
                  calibration: {
                    centerX: latestRawCenterRef.current.x,
                    centerY: latestRawCenterRef.current.y,
                    scale: settings.calibration.scale || 1,
                    calibratedAt: new Date().toISOString(),
                  },
                });
              } else {
                pendingCalibrateRef.current = true;
              }
            }}
            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-black/35 border hud-border-subtle text-[10px] font-mono text-cyan-300 hover:text-white cursor-pointer"
          >
            <Crosshair className="h-3 w-3" />
            <span>Recalibrate</span>
          </button>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 font-mono">
          <span className="flex items-center gap-1">
            <Keyboard className="h-3 w-3 text-cyan-400" />
            {airKeyboardOpen
              ? `KB: ${settings.typingMode === 'dwell' ? 'Dwell' : settings.typingMode === 'pinch' ? 'Pinch' : 'Pinch+Dwell'}`
              : 'Fist=Click · 2 Palms=KB'}
          </span>
        </div>
      </div>
    </>
  );
};
