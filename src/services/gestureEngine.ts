import type { GestureSettings } from '../types/jarvis';

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export const DEFAULT_GESTURE_SETTINGS: GestureSettings = {
  gestureMouseEnabled: true,
  fistClickEnabled: true,
  airKeyboardEnabled: true,
  keyboardHandMode: 'two-hand',
  typingMode: 'both',
  dwellTimeMs: 750,
  cursorSensitivity: 1.35,
  gestureSensitivity: 1.0,
  clickDelayMs: 450,
  pinchThreshold: 0.055,
  cursorSmoothing: 0.35,
  showCameraPreview: true,
  showHandLandmarks: true,
  calibration: {
    centerX: 0.5,
    centerY: 0.5,
    scale: 1.0,
    calibratedAt: null,
  },
};

function dist2D(a: HandLandmarkPoint, b: HandLandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Reference palm size (distance from wrist[0] to middle_mcp[9])
 * used to make fist/pinch checks scale-invariant across camera distances.
 */
export function getPalmSize(landmarks: HandLandmarkPoint[]): number {
  if (landmarks.length < 10) return 0.16;
  return Math.max(0.05, dist2D(landmarks[0], landmarks[9]));
}

/**
 * Scale-normalized thumb-index pinch metric.
 * Around ~0.16 palmSize in normal frame, this aligns directly with threshold ~0.04-0.08.
 */
export function computeNormalizedPinch(landmarks: HandLandmarkPoint[]): number {
  if (landmarks.length < 9) return 1;
  const raw = dist2D(landmarks[4], landmarks[8]);
  const palm = getPalmSize(landmarks);
  return (raw / palm) * 0.16;
}

/**
 * Detects a stable closed fist across camera angles and lighting:
 * All 4 fingers (index, middle, ring, pinky) folded toward the wrist / palm center.
 */
export function isClosedFist(
  landmarks: HandLandmarkPoint[],
  gestureSensitivity = 1.0,
): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const palmCenter = landmarks[9];
  const palmSize = getPalmSize(landmarks);

  // Higher gestureSensitivity slightly relaxes fold ratio threshold
  const foldAllowance = Math.max(0.95, Math.min(1.28, 1.12 + (gestureSensitivity - 1) * 0.1));
  const palmProximity = Math.max(0.68, Math.min(1.05, 0.85 + (gestureSensitivity - 1) * 0.12));

  const fingers: Array<[number, number]> = [
    [8, 6],   // Index tip / PIP
    [12, 10], // Middle tip / PIP
    [16, 14], // Ring tip / PIP
    [20, 18], // Pinky tip / PIP
  ];

  let foldedCount = 0;
  for (const [tipIdx, pipIdx] of fingers) {
    const dTipWrist = dist2D(landmarks[tipIdx], wrist);
    const dPipWrist = dist2D(landmarks[pipIdx], wrist);
    const dTipPalm = dist2D(landmarks[tipIdx], palmCenter);

    if (dTipWrist < dPipWrist * foldAllowance && dTipPalm < palmSize * palmProximity) {
      foldedCount += 1;
    }
  }

  // Index must be folded so pointer-only curl doesn't accidentally fire
  const indexFolded =
    dist2D(landmarks[8], wrist) < dist2D(landmarks[6], wrist) * foldAllowance;

  return indexFolded && foldedCount >= 4;
}

/**
 * Detects an open hand (at least 3 fingers clearly extended, including index & middle).
 * Provides hysteresis separating Open Hand from Closed Fist.
 */
export function isOpenHand(landmarks: HandLandmarkPoint[]): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const fingers: Array<[number, number]> = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];

  let extendedCount = 0;
  for (const [tipIdx, pipIdx] of fingers) {
    if (dist2D(landmarks[tipIdx], wrist) > dist2D(landmarks[pipIdx], wrist) * 1.16) {
      extendedCount += 1;
    }
  }

  const indexOpen = dist2D(landmarks[8], wrist) > dist2D(landmarks[6], wrist) * 1.16;
  const middleOpen = dist2D(landmarks[12], wrist) > dist2D(landmarks[10], wrist) * 1.14;

  return indexOpen && middleOpen && extendedCount >= 3;
}

/**
 * Checks if hand is raised with palm open toward camera for two-hand Air Keyboard activation.
 */
export function isRaisedOpenPalm(landmarks: HandLandmarkPoint[]): boolean {
  if (!isOpenHand(landmarks)) return false;
  const wrist = landmarks[0];
  const indexTip = landmarks[8];
  const middleTip = landmarks[12];
  return indexTip.y < wrist.y - 0.05 && middleTip.y < wrist.y - 0.05;
}

/**
 * Debounced state machine for Closed Fist -> Left Click.
 * Requires sustained fist frames to click once, then locks until fist is released back to open hand.
 */
export type FistCyclePhase = 'open' | 'fist-pending' | 'fist-locked' | 'release-pending';

export class FistClickStateMachine {
  private phase: FistCyclePhase = 'open';
  private fistFrames = 0;
  private openFrames = 0;
  private lastClickAt = 0;

  public reset(): void {
    this.phase = 'open';
    this.fistFrames = 0;
    this.openFrames = 0;
  }

  public getPhase(): FistCyclePhase {
    return this.phase;
  }

  public update(
    landmarks: HandLandmarkPoint[],
    nowMs: number,
    opts: { gestureSensitivity: number; clickDelayMs: number },
  ): { triggeredClick: boolean; phase: FistCyclePhase; isFist: boolean } {
    const fist = isClosedFist(landmarks, opts.gestureSensitivity);
    const open = isOpenHand(landmarks);

    if (this.phase === 'open' || this.phase === 'fist-pending') {
      if (fist) {
        this.fistFrames += 1;
        this.openFrames = 0;
        if (this.fistFrames >= 3 && nowMs - this.lastClickAt >= opts.clickDelayMs) {
          this.phase = 'fist-locked';
          this.lastClickAt = nowMs;
          this.fistFrames = 0;
          return { triggeredClick: true, phase: this.phase, isFist: true };
        }
        this.phase = 'fist-pending';
        return { triggeredClick: false, phase: this.phase, isFist: true };
      }
      this.fistFrames = 0;
      this.phase = 'open';
      return { triggeredClick: false, phase: this.phase, isFist: false };
    }

    // Locked after triggering click: require fist release (open hand) before next click
    if (open) {
      this.openFrames += 1;
      if (this.openFrames >= 2) {
        this.phase = 'open';
        this.openFrames = 0;
        this.fistFrames = 0;
        return { triggeredClick: false, phase: this.phase, isFist: false };
      }
      this.phase = 'release-pending';
      return { triggeredClick: false, phase: this.phase, isFist: false };
    }

    this.openFrames = 0;
    return { triggeredClick: false, phase: this.phase, isFist: fist };
  }
}

/**
 * Debounced state machine for Pinch-to-Select key typing.
 * Triggers one character per pinch and waits for pinch release before allowing the next key press.
 */
export class PinchSelectStateMachine {
  private locked = false;
  private pinchFrames = 0;
  private releaseFrames = 0;
  private lastSelectAt = 0;

  public reset(): void {
    this.locked = false;
    this.pinchFrames = 0;
    this.releaseFrames = 0;
  }

  public isPinched(): boolean {
    return this.locked;
  }

  public update(
    landmarks: HandLandmarkPoint[],
    nowMs: number,
    opts: { pinchThreshold: number; minIntervalMs?: number },
  ): { triggeredSelect: boolean; pinching: boolean } {
    const metric = computeNormalizedPinch(landmarks);
    const minInterval = opts.minIntervalMs ?? 240;

    if (!this.locked) {
      if (metric < opts.pinchThreshold) {
        this.pinchFrames += 1;
        this.releaseFrames = 0;
        if (this.pinchFrames >= 2 && nowMs - this.lastSelectAt >= minInterval) {
          this.locked = true;
          this.lastSelectAt = nowMs;
          this.pinchFrames = 0;
          return { triggeredSelect: true, pinching: true };
        }
        return { triggeredSelect: false, pinching: true };
      }
      this.pinchFrames = 0;
      return { triggeredSelect: false, pinching: false };
    }

    // Require clear pinch release (with hysteresis multiplier) before next key press
    if (metric > opts.pinchThreshold * 1.45) {
      this.releaseFrames += 1;
      if (this.releaseFrames >= 2) {
        this.locked = false;
        this.releaseFrames = 0;
      }
    } else {
      this.releaseFrames = 0;
    }

    return { triggeredSelect: false, pinching: true };
  }
}

/**
 * Geometric bounding-box hit-testing against every rendered `[data-air-key]` element.
 * Immune to floating cursor overlays, child span targets, or z-index quirks.
 */
export function findAirKeyAtPoint(
  x: number,
  y: number,
): { keyId: string; rect: DOMRect } | null {
  if (typeof document === 'undefined') return null;
  const elements = document.querySelectorAll<HTMLElement>('[data-air-key]');
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const keyId = el.getAttribute('data-air-key');
    if (!keyId) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return { keyId, rect };
    }
  }
  return null;
}

/**
 * Dwell-to-Type selection state machine.
 * Accumulates dwell progress while pointer stays over the same key, fires once at dwellTimeMs,
 * and latches until the user moves away from that key.
 */
export class DwellSelectStateMachine {
  private currentKey: string | null = null;
  private hoverStartMs: number | null = null;
  private latched = false;

  public reset(): void {
    this.currentKey = null;
    this.hoverStartMs = null;
    this.latched = false;
  }

  public update(
    keyId: string | null,
    nowMs: number,
    opts: { dwellTimeMs: number },
  ): { triggeredSelect: boolean; dwellProgress: number; activeKey: string | null } {
    if (!keyId) {
      this.reset();
      return { triggeredSelect: false, dwellProgress: 0, activeKey: null };
    }

    if (keyId !== this.currentKey) {
      this.currentKey = keyId;
      this.hoverStartMs = nowMs;
      this.latched = false;
      return { triggeredSelect: false, dwellProgress: 0, activeKey: keyId };
    }

    if (this.latched || this.hoverStartMs === null) {
      return { triggeredSelect: false, dwellProgress: 1, activeKey: keyId };
    }

    const duration = Math.max(250, Math.min(2000, opts.dwellTimeMs));
    const elapsed = Math.max(0, nowMs - this.hoverStartMs);
    const dwellProgress = Math.min(1, elapsed / duration);

    if (elapsed >= duration) {
      this.latched = true;
      return { triggeredSelect: true, dwellProgress: 1, activeKey: keyId };
    }

    return { triggeredSelect: false, dwellProgress, activeKey: keyId };
  }
}

/**
 * Tracks Two-Hand Air Keyboard Activation (~1s raised open palms) and Close gesture
 * (both hands lowered below frame or both hands making sustained closed fists for ~900ms).
 */
export class TwoHandKeyboardTracker {
  private openHoldStartMs: number | null = null;
  private closeHoldStartMs: number | null = null;
  private openLatch = false;
  private closeLatch = false;

  public reset(): void {
    this.openHoldStartMs = null;
    this.closeHoldStartMs = null;
    this.openLatch = false;
    this.closeLatch = false;
  }

  public update(
    hands: HandLandmarkPoint[][],
    isKeyboardVisible: boolean,
    nowMs: number,
    holdDurationMs = 950,
  ): {
    action: 'open' | 'close' | 'none';
    progress: number;
    statusText: string;
  } {
    if (hands.length < 2) {
      this.openHoldStartMs = null;
      this.closeHoldStartMs = null;
      this.openLatch = false;
      this.closeLatch = false;
      return {
        action: 'none',
        progress: 0,
        statusText: isKeyboardVisible
          ? 'Keyboard Active'
          : 'Raise both open palms for 1s to open Air Keyboard',
      };
    }

    const h1 = hands[0];
    const h2 = hands[1];

    if (!isKeyboardVisible) {
      this.closeHoldStartMs = null;
      this.closeLatch = false;

      if (isRaisedOpenPalm(h1) && isRaisedOpenPalm(h2)) {
        if (this.openLatch) {
          return { action: 'none', progress: 1, statusText: 'Air Keyboard Opened' };
        }
        if (this.openHoldStartMs === null) {
          this.openHoldStartMs = nowMs;
        }
        const elapsed = nowMs - this.openHoldStartMs;
        const progress = Math.min(1, elapsed / holdDurationMs);
        if (elapsed >= holdDurationMs) {
          this.openLatch = true;
          this.openHoldStartMs = null;
          return { action: 'open', progress: 1, statusText: 'Air Keyboard Activated!' };
        }
        return {
          action: 'none',
          progress,
          statusText: `Hold both palms (${Math.round(progress * 100)}%)`,
        };
      }

      this.openHoldStartMs = null;
      this.openLatch = false;
      return {
        action: 'none',
        progress: 0,
        statusText: 'Raise both open palms for 1s to open Air Keyboard',
      };
    }

    // When keyboard IS visible: close if both hands are lowered to bottom OR both closed fists held
    this.openHoldStartMs = null;
    this.openLatch = false;
    const bothLowered = h1[0].y > 0.84 && h2[0].y > 0.84;
    const bothFists = isClosedFist(h1) && isClosedFist(h2);

    if (bothLowered || bothFists) {
      if (this.closeLatch) {
        return { action: 'none', progress: 1, statusText: 'Air Keyboard Closed' };
      }
      if (this.closeHoldStartMs === null) {
        this.closeHoldStartMs = nowMs;
      }
      const elapsed = nowMs - this.closeHoldStartMs;
      const progress = Math.min(1, elapsed / holdDurationMs);
      if (elapsed >= holdDurationMs) {
        this.closeLatch = true;
        this.closeHoldStartMs = null;
        return { action: 'close', progress: 1, statusText: 'Air Keyboard Closed' };
      }
      return {
        action: 'none',
        progress,
        statusText: `Closing Air Keyboard (${Math.round(progress * 100)}%)`,
      };
    }

    this.closeHoldStartMs = null;
    this.closeLatch = false;
    return {
      action: 'none',
      progress: 0,
      statusText: 'Air Keyboard Ready',
    };
  }
}
