import {
  BookOpen,
  CornerDownLeft,
  Delete,
  FlaskConical,
  Keyboard,
  Lock,
  Send,
  Space,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import type { GestureDiagnosticsStatus } from './GestureControlOverlay';

export type AirKeyboardPage = 'letters' | 'numbers' | 'symbols';

export interface AirKeyboardState {
  text: string;
  page: AirKeyboardPage;
  shift: boolean;
  capsLock: boolean;
}

export function applyAirKeyToText(
  current: string,
  keyToken: string,
  opts: { shift: boolean; capsLock: boolean },
): { nextText: string; submit: boolean; toggleShift?: boolean; toggleCaps?: boolean; close?: boolean } {
  if (keyToken === 'CLOSE') {
    return { nextText: current, submit: false, close: true };
  }
  if (keyToken === 'ENTER') {
    return { nextText: current, submit: true };
  }
  if (keyToken === 'BACKSPACE') {
    return { nextText: current.slice(0, -1), submit: false };
  }
  if (keyToken === 'SPACE') {
    return { nextText: `${current} `, submit: false };
  }
  if (keyToken === 'SHIFT') {
    return { nextText: current, submit: false, toggleShift: true };
  }
  if (keyToken === 'CAPS') {
    return { nextText: current, submit: false, toggleCaps: true };
  }

  const isAlpha = /^[A-Z]$/i.test(keyToken);
  if (isAlpha) {
    const upper = opts.shift !== opts.capsLock;
    const ch = upper ? keyToken.toUpperCase() : keyToken.toLowerCase();
    return {
      nextText: `${current}${ch}`,
      submit: false,
      ...(opts.shift ? { toggleShift: true } : {}),
    };
  }

  return { nextText: `${current}${keyToken}`, submit: false };
}

export function processAirKeyboardKey(
  state: AirKeyboardState,
  rawKeyInput: string,
): {
  nextText: string;
  nextPage: AirKeyboardPage;
  nextShift: boolean;
  nextCapsLock: boolean;
  submit: boolean;
  close: boolean;
  pressedKeyId: string;
} {
  const keyToken = rawKeyInput.startsWith('CHAR:') ? rawKeyInput.slice(5) : rawKeyInput;

  if (keyToken === 'NUMBERS') {
    return {
      nextText: state.text,
      nextPage: 'numbers',
      nextShift: state.shift,
      nextCapsLock: state.capsLock,
      submit: false,
      close: false,
      pressedKeyId: 'NUMBERS',
    };
  }
  if (keyToken === 'SYMBOLS') {
    return {
      nextText: state.text,
      nextPage: 'symbols',
      nextShift: state.shift,
      nextCapsLock: state.capsLock,
      submit: false,
      close: false,
      pressedKeyId: 'SYMBOLS',
    };
  }
  if (keyToken === 'LETTERS') {
    return {
      nextText: state.text,
      nextPage: 'letters',
      nextShift: state.shift,
      nextCapsLock: state.capsLock,
      submit: false,
      close: false,
      pressedKeyId: 'LETTERS',
    };
  }

  const applied = applyAirKeyToText(state.text, keyToken, {
    shift: state.shift,
    capsLock: state.capsLock,
  });

  return {
    nextText: applied.nextText,
    nextPage: state.page,
    nextShift: applied.toggleShift ? !state.shift : state.shift,
    nextCapsLock: applied.toggleCaps ? !state.capsLock : state.capsLock,
    submit: applied.submit,
    close: Boolean(applied.close),
    pressedKeyId: /^[a-z]$/i.test(keyToken) ? keyToken.toUpperCase() : keyToken,
  };
}

interface AirKeyboardModalProps {
  open: boolean;
  textValue: string;
  page: AirKeyboardPage;
  shift: boolean;
  capsLock: boolean;
  practiceMode: boolean;
  practiceText: string;
  handMode: 'two-hand' | 'single-hand';
  typingMode: 'pinch' | 'dwell' | 'both';
  dwellProgress: number;
  diagnostics: GestureDiagnosticsStatus;
  hoveredKeyId: string | null;
  lastPressedKeyId: string | null;
  onKeyPress: (keyId: string) => void;
  onTogglePracticeMode: () => void;
  onClearPracticeText: () => void;
  onClose: () => void;
  onSubmitPrompt: () => void;
}

const LETTER_ROW_1 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const LETTER_ROW_2 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const LETTER_ROW_3 = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];

const NUMBER_ROW_1 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const NUMBER_ROW_2 = ['-', '/', ':', ';', '(', ')', '$', '&', '@', '"'];
const NUMBER_ROW_3 = ['.', ',', '?', '!', "'"];

const SYMBOL_ROW_1 = ['[', ']', '{', '}', '#', '%', '^', '*', '+', '='];
const SYMBOL_ROW_2 = ['_', '\\', '|', '~', '<', '>', '€', '£', '¥', '•'];
const SYMBOL_ROW_3 = ['.', ',', '?', '!', "'"];

const TUTORIAL_STEPS = [
  'Step 1: Allow Camera Access',
  'Step 2: Raise both open hands to open Air Keyboard',
  'Step 3: Point at any letter with index finger',
  'Step 4: Pinch thumb & index finger (or Hold/Dwell over key) to type',
  'Step 5: Pinch SPACE, BACKSPACE, SHIFT, or ENTER',
  'Step 6: Lower both hands or click CLOSE to hide Air Keyboard',
];

export const AirKeyboardModal: React.FC<AirKeyboardModalProps> = ({
  open,
  textValue,
  page,
  shift,
  capsLock,
  practiceMode,
  practiceText,
  handMode,
  typingMode,
  dwellProgress,
  diagnostics,
  hoveredKeyId,
  lastPressedKeyId,
  onKeyPress,
  onTogglePracticeMode,
  onClearPracticeText,
  onClose,
  onSubmitPrompt,
}) => {
  const [showTutorial, setShowTutorial] = useState(false);

  if (!open) return null;

  const isUpper = shift !== capsLock;
  const activeDisplayText = practiceMode ? practiceText : textValue;
  const previewKeyLabel = hoveredKeyId
    ? /^[A-Z]$/i.test(hoveredKeyId)
      ? isUpper
        ? hoveredKeyId.toUpperCase()
        : hoveredKeyId.toLowerCase()
      : hoveredKeyId
    : 'NONE';

  const renderKeyButton = (
    keyId: string,
    label: React.ReactNode,
    className = '',
    activeAccent = false,
  ) => {
    const hovered = hoveredKeyId === keyId;
    const pressed = lastPressedKeyId === keyId;

    return (
      <button
        key={keyId}
        type="button"
        data-air-key={keyId}
        onClick={() => onKeyPress(keyId)}
        className={`relative select-none rounded-xl border font-display transition-all duration-100 flex items-center justify-center cursor-pointer ${
          pressed
            ? 'scale-95 bg-cyan-400 text-slate-950 border-white shadow-[0_0_24px_rgba(34,211,238,0.85)]'
            : hovered
              ? 'bg-cyan-500/35 text-white border-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.65)] scale-[1.04]'
              : activeAccent
                ? 'bg-sky-500/25 text-cyan-200 border-sky-400/60 shadow-[0_0_12px_rgba(14,165,233,0.3)]'
                : 'bg-[#071535]/90 text-slate-100 border-sky-400/35 hover:bg-cyan-500/25 hover:border-cyan-300 shadow-[0_0_10px_rgba(14,165,233,0.18)]'
        } ${className}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-label="JARVIS Air Keyboard"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(96vw,880px)] rounded-2xl hud-panel-elevated border border-cyan-400/45 p-3 sm:p-4 backdrop-blur-md transition-all"
      style={{
        backgroundColor: 'rgba(4, 11, 29, 0.92)',
        boxShadow: '0 0 36px -6px rgba(14, 165, 233, 0.45), 0 24px 48px -12px rgba(0,0,0,0.85)',
      }}
    >
      {/* Top Holographic Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-cyan-500/25">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-lg bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center">
            <Keyboard className="h-4 w-4 text-cyan-300" />
          </div>
          <div>
            <div className="text-xs font-mono font-bold tracking-widest text-cyan-300">
              JARVIS AIR KEYBOARD · {typingMode.toUpperCase()} MODE
            </div>
            <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-2">
              <span>{handMode === 'two-hand' ? '2-Hand: Left Move · Right Pinch' : '1-Hand Aim + Pinch/Dwell'}</span>
              <span>·</span>
              <span className="text-cyan-200">{diagnostics.gestureLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTutorial((s) => !s)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono cursor-pointer ${
              showTutorial
                ? 'bg-cyan-500/25 border-cyan-400 text-white'
                : 'bg-black/40 border-cyan-500/30 text-cyan-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Tutorial
          </button>
          <button
            type="button"
            onClick={onTogglePracticeMode}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono cursor-pointer ${
              practiceMode
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-black/40 border-cyan-500/30 text-slate-300'
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            {practiceMode ? 'Practice ON' : 'Practice Mode'}
          </button>
          {!practiceMode && (
            <button
              type="button"
              onClick={onSubmitPrompt}
              disabled={!textValue.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hud-btn-primary text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Ask Gemini</span>
            </button>
          )}
          <button
            type="button"
            data-air-key="CLOSE"
            onClick={onClose}
            aria-label="Close Air Keyboard"
            className="p-1.5 rounded-lg bg-black/40 border border-cyan-500/30 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Collapsible 6-Step Tutorial */}
      {showTutorial && (
        <div className="mb-3 p-3 rounded-xl bg-[#030A1B] border border-cyan-400/35 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
          {TUTORIAL_STEPS.map((step) => (
            <div key={step} className="px-2.5 py-1.5 rounded-lg bg-[#071535]/70 border border-cyan-500/20 text-cyan-100">
              {step}
            </div>
          ))}
        </div>
      )}

      {/* Synchronized Command / Practice Preview Strip + Selected Key Preview */}
      <div className="mb-2.5 px-3 py-2 rounded-xl bg-[#030816]/95 border border-cyan-500/30 flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-mono text-cyan-300 mb-0.5 flex items-center gap-2">
            <span>{practiceMode ? 'PRACTICE / TEST BUFFER (SAFE SANDBOX)' : 'LIVE COMMAND INPUT BUFFER'}</span>
            {practiceMode && practiceText && (
              <button
                type="button"
                onClick={onClearPracticeText}
                className="text-rose-300 hover:text-rose-200 underline cursor-pointer"
              >
                Clear Buffer
              </button>
            )}
          </div>
          <div className="text-xs sm:text-sm font-mono text-white truncate min-h-[20px]">
            {activeDisplayText ? (
              <>
                <span>{activeDisplayText}</span>
                <span className="inline-block w-1.5 h-4 ml-1 bg-cyan-400 align-middle animate-pulse" />
              </>
            ) : (
              <span className="text-slate-500">
                Point at any key (e.g. A) and Pinch, Dwell, or Click to type...
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-2.5 py-1 rounded-lg bg-[#071535] border border-cyan-400/40 text-center min-w-[66px]">
            <div className="text-[9px] font-mono text-slate-400">KEY</div>
            <div className="text-sm font-mono font-bold text-cyan-300">
              {previewKeyLabel}
              {dwellProgress > 0 && hoveredKeyId ? ` ${Math.round(dwellProgress * 100)}%` : ''}
            </div>
          </div>
          <div className="text-[10px] font-mono text-cyan-300">
            {capsLock ? 'CAPS ON' : shift ? 'SHIFT' : page.toUpperCase()}
          </div>
        </div>
      </div>

      {/* Real Diagnostics Strip */}
      <div className="mb-2.5 grid grid-cols-4 sm:grid-cols-8 gap-1 text-[9px] font-mono">
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">L-Hand</span>
          <span className={diagnostics.leftHandActive ? 'text-emerald-400' : 'text-slate-500'}>
            {diagnostics.leftHandActive ? 'ON' : 'OFF'}
          </span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">R-Hand</span>
          <span className={diagnostics.rightHandActive ? 'text-emerald-400' : 'text-slate-500'}>
            {diagnostics.rightHandActive ? 'ON' : 'OFF'}
          </span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">Index</span>
          <span className={diagnostics.indexFingerDetected ? 'text-emerald-400' : 'text-slate-500'}>
            {diagnostics.indexFingerDetected ? 'OK' : '--'}
          </span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">Pinch</span>
          <span className={diagnostics.pinchDetected ? 'text-cyan-300' : 'text-slate-500'}>
            {diagnostics.pinchDetected ? 'YES' : 'NO'}
          </span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">Hover</span>
          <span className="text-cyan-200 truncate">{hoveredKeyId || '--'}</span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">Focus</span>
          <span className="text-emerald-400">ACTIVE</span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">FPS</span>
          <span className="text-cyan-200">{diagnostics.cameraFps}</span>
        </div>
        <div className="px-2 py-1 rounded bg-black/40 border border-cyan-500/20 flex justify-between">
          <span className="text-slate-400">Cal</span>
          <span className={diagnostics.calibrationActive ? 'text-emerald-400' : 'text-amber-300'}>
            {diagnostics.calibrationActive ? 'CAL' : 'STD'}
          </span>
        </div>
      </div>

      {/* Keys Grid */}
      <div className="space-y-2">
        {page === 'letters' && (
          <>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {LETTER_ROW_1.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">
                    {isUpper ? ch : ch.toLowerCase()}
                  </span>,
                  'h-11 sm:h-12',
                ),
              )}
            </div>

            <div className="grid grid-cols-9 gap-1.5 sm:gap-2 px-3 sm:px-6">
              {LETTER_ROW_2.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">
                    {isUpper ? ch : ch.toLowerCase()}
                  </span>,
                  'h-11 sm:h-12',
                ),
              )}
            </div>

            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {renderKeyButton(
                'SHIFT',
                <span className="text-[11px] font-mono font-bold">SHIFT</span>,
                'col-span-2 h-11 sm:h-12',
                shift,
              )}
              {LETTER_ROW_3.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">
                    {isUpper ? ch : ch.toLowerCase()}
                  </span>,
                  'h-11 sm:h-12',
                ),
              )}
              {renderKeyButton(
                'BACKSPACE',
                <Delete className="h-4 w-4 sm:h-5 sm:w-5" />,
                'h-11 sm:h-12',
              )}
            </div>
          </>
        )}

        {page === 'numbers' && (
          <>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {NUMBER_ROW_1.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">{ch}</span>,
                  'h-11 sm:h-12',
                ),
              )}
            </div>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {NUMBER_ROW_2.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">{ch}</span>,
                  'h-11 sm:h-12',
                ),
              )}
            </div>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {renderKeyButton(
                'LETTERS',
                <span className="text-[11px] font-mono font-bold">ABC</span>,
                'col-span-2 h-11 sm:h-12',
              )}
              {NUMBER_ROW_3.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">{ch}</span>,
                  'h-11 sm:h-12',
                ),
              )}
              {renderKeyButton(
                'SYMBOLS',
                <span className="text-[11px] font-mono font-bold">SYM</span>,
                'col-span-2 h-11 sm:h-12',
              )}
              {renderKeyButton(
                'BACKSPACE',
                <Delete className="h-4 w-4 sm:h-5 sm:w-5" />,
                'h-11 sm:h-12',
              )}
            </div>
          </>
        )}

        {page === 'symbols' && (
          <>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {SYMBOL_ROW_1.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">{ch}</span>,
                  'h-11 sm:h-12',
                ),
              )}
            </div>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {SYMBOL_ROW_2.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">{ch}</span>,
                  'h-11 sm:h-12',
                ),
              )}
            </div>
            <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
              {renderKeyButton(
                'LETTERS',
                <span className="text-[11px] font-mono font-bold">ABC</span>,
                'col-span-2 h-11 sm:h-12',
              )}
              {SYMBOL_ROW_3.map((ch) =>
                renderKeyButton(
                  ch,
                  <span className="text-sm sm:text-base font-bold">{ch}</span>,
                  'h-11 sm:h-12',
                ),
              )}
              {renderKeyButton(
                'NUMBERS',
                <span className="text-[11px] font-mono font-bold">123</span>,
                'col-span-2 h-11 sm:h-12',
              )}
              {renderKeyButton(
                'BACKSPACE',
                <Delete className="h-4 w-4 sm:h-5 sm:w-5" />,
                'h-11 sm:h-12',
              )}
            </div>
          </>
        )}

        {/* Bottom Control Row */}
        <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
          {renderKeyButton(
            'CAPS',
            <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-mono font-bold">
              <Lock className="h-3 w-3" />
              CAPS
            </span>,
            'col-span-2 h-11 sm:h-12',
            capsLock,
          )}
          {renderKeyButton(
            page === 'numbers' ? 'LETTERS' : 'NUMBERS',
            <span className="text-[10px] sm:text-xs font-mono font-bold">
              {page === 'numbers' ? 'ABC' : '123'}
            </span>,
            'col-span-2 h-11 sm:h-12',
            page === 'numbers',
          )}
          {renderKeyButton(
            page === 'symbols' ? 'LETTERS' : 'SYMBOLS',
            <span className="text-[10px] sm:text-xs font-mono font-bold">
              {page === 'symbols' ? 'ABC' : '#+='}
            </span>,
            'col-span-1 h-11 sm:h-12',
            page === 'symbols',
          )}
          {renderKeyButton(
            'SPACE',
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold">
              <Space className="h-3.5 w-3.5" />
              SPACE
            </span>,
            'col-span-3 h-11 sm:h-12',
          )}
          {renderKeyButton(
            'ENTER',
            <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-mono font-bold">
              <CornerDownLeft className="h-3.5 w-3.5" />
              ENTER
            </span>,
            'col-span-2 h-11 sm:h-12',
          )}
          {renderKeyButton(
            'CLOSE',
            <span className="text-[10px] sm:text-xs font-mono font-bold text-rose-200">
              CLOSE
            </span>,
            'col-span-2 h-11 sm:h-12',
          )}
        </div>
      </div>
    </div>
  );
};
