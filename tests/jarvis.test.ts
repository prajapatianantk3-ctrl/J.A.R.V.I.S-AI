import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { ASSISTANT_PROFILES, FIXED_VOICE_PROFILES } from '../src/config/profiles.ts';
import { BUILT_IN_THEMES } from '../src/config/themes.ts';
import { applyAirKeyToText, processAirKeyboardKey } from '../src/components/AirKeyboardModal.tsx';
import { isValidHttpUrl, parseUniversalCommand } from '../src/services/commandEngine.ts';
import {
  DwellSelectStateMachine,
  FistClickStateMachine,
  isClosedFist,
  isOpenHand,
  PinchSelectStateMachine,
  TwoHandKeyboardTracker,
  type HandLandmarkPoint,
} from '../src/services/gestureEngine.ts';
import { ConfigStore, isValidModel, maskApiKey } from '../server/configStore.ts';
import { DataStore } from '../server/dataStore.ts';
import {
  buildLanguageInstruction,
  clampGeminiTimeoutMs,
  classifyGeminiError,
  detectTextLanguage,
  withControlledRetry,
} from '../server/geminiService.ts';
import { parseGoogleNewsRss } from '../server/intelligenceService.ts';

const tempPaths: string[] = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-test-'));
  tempPaths.push(dir);
  return dir;
}

afterEach(() => {
  while (tempPaths.length) {
    const dir = tempPaths.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('JARVIS ConfigStore & Security', () => {
  it('encrypts and decrypts API configuration securely without storing plaintext on disk', () => {
    const dir = makeTempDir();
    const cfgPath = path.join(dir, 'config.enc');
    const keyPath = path.join(dir, 'master.key');
    const store = new ConfigStore(cfgPath, keyPath);

    const fakeKey = 'TEST_KEY_9876543210_SECRET';
    const status = store.saveConfig(fakeKey, 'gemini-4-hydrogen');

    expect(status.configured).toBe(true);
    expect(status.model).toBe('gemini-4-hydrogen');
    expect(status.keyMask).toBe('TEST••••••••CRET');

    const rawFile = fs.readFileSync(cfgPath, 'utf8');
    expect(rawFile).not.toContain(fakeKey);

    const loaded = store.loadConfig();
    expect(loaded?.apiKey).toBe(fakeKey);

    store.clearConfig();
    expect(store.getStatus().configured).toBe(false);
  });

  it('rejects empty API keys and invalid model identifiers', () => {
    const dir = makeTempDir();
    const store = new ConfigStore(path.join(dir, 'c.enc'), path.join(dir, 'm.key'));

    expect(() => store.saveConfig('   ', 'gemini-4-hydrogen')).toThrow();
    expect(isValidModel('gemini-4-hydrogen')).toBe(true);
    expect(isValidModel('gemini-1.5-flash')).toBe(false);
    expect(maskApiKey('AIza1234567890XYZ')).toBe('AIza••••••••0XYZ');
  });
});

describe('JARVIS Gemini Error Classification', () => {
  it('classifies invalid keys, timeouts, quota errors, server errors, and network failures accurately', () => {
    expect(classifyGeminiError(new Error('400 API_KEY_INVALID')).errorCode).toBe('API_KEY_INVALID');
    expect(classifyGeminiError(new Error('403 PERMISSION_DENIED')).errorCode).toBe('PERMISSION_DENIED');
    expect(classifyGeminiError(new Error('404 NOT_FOUND')).errorCode).toBe('MODEL_NOT_FOUND');
    expect(classifyGeminiError(new Error('Model xyz is unavailable')).errorCode).toBe('MODEL_NOT_FOUND');
    expect(classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED')).errorCode).toBe('RESOURCE_EXHAUSTED');
    expect(classifyGeminiError(new Error('503 SERVICE_UNAVAILABLE')).errorCode).toBe('SERVICE_UNAVAILABLE');
    const timeoutErr = classifyGeminiError(new Error('Request aborted due to timeout'));
    expect(timeoutErr.errorCode).toBe('TIMEOUT');
    expect(timeoutErr.retryable).toBe(false);
    expect(classifyGeminiError(new Error('fetch failed ENOTFOUND')).errorCode).toBe('NETWORK_ERROR');

    expect(clampGeminiTimeoutMs(1000)).toBe(5000);
    expect(clampGeminiTimeoutMs(30000)).toBe(30000);
    expect(clampGeminiTimeoutMs(120000)).toBe(60000);
  });

  it('retries transient 503 errors cleanly while failing fast on 400 invalid key errors', async () => {
    let transientCalls = 0;
    const recovered = await withControlledRetry(
      async () => {
        transientCalls++;
        if (transientCalls === 1) throw new Error('503 SERVICE_UNAVAILABLE');
        return 'ok';
      },
      { maxRetries: 1 },
    );
    expect(recovered).toBe('ok');
    expect(transientCalls).toBe(2);

    let badKeyCalls = 0;
    await expect(
      withControlledRetry(
        async () => {
          badKeyCalls++;
          throw new Error('400 API_KEY_INVALID');
        },
        { maxRetries: 2 },
      ),
    ).rejects.toThrow();
    expect(badKeyCalls).toBe(1);
  });

  it('detects English, Hindi, and Gujarati inputs and builds strict language instructions', () => {
    expect(detectTextLanguage('Tell me current temperature in Vadodara')).toBe('en');
    expect(detectTextLanguage('आज भारत के मुख्य समाचार बताओ')).toBe('hi');
    expect(detectTextLanguage('વડોદરાનું હવામાન કેવું છે?')).toBe('gu');
    expect(detectTextLanguage('Kem cho Jarvis, aaje Gujarat ma shu chale')).toBe('gu');

    expect(buildLanguageInstruction('auto', 'વડોદરા સમાચાર').targetLang).toBe('gu');
    expect(buildLanguageInstruction('hi', 'Hello').targetLang).toBe('hi');
    expect(buildLanguageInstruction('gu', 'Hello').instruction).toContain('Gujarati');
  });
});

describe('JARVIS DataStore Persistence', () => {
  it('creates, updates, and deletes tasks, memories, knowledge, and conversations', () => {
    const dir = makeTempDir();
    const store = new DataStore(path.join(dir, 'store.json'));

    const task = store.addTask({
      title: 'Test Mission',
      description: 'Verify timeline',
      startTime: '15:00',
      status: 'pending',
      progress: 0,
      priority: 'high',
      assignedAgent: 'coding',
    });
    expect(store.getAll().tasks.some((t) => t.id === task.id)).toBe(true);

    const updated = store.updateTask(task.id, { status: 'completed' });
    expect(updated?.progress).toBe(100);

    const mem = store.addMemory({
      category: 'preference',
      title: 'Language',
      content: 'Supports English and Hindi',
    });
    expect(store.getAll().memories.some((m) => m.id === mem.id)).toBe(true);
    expect(store.deleteMemory(mem.id)).toBe(true);

    const kb = store.addKnowledge({
      title: 'Architecture Doc',
      tags: ['security'],
      content: 'Server-side encryption',
    });
    expect(store.getAll().knowledge.some((k) => k.id === kb.id)).toBe(true);
    expect(store.deleteKnowledge(kb.id)).toBe(true);

    store.upsertConversation({
      id: 'c-1',
      title: 'Thread 1',
      messages: [{ id: 'm-1', role: 'user', content: 'Hi', timestamp: new Date().toISOString() }],
      updatedAt: new Date().toISOString(),
    });
    expect(store.getAll().conversations.length).toBeGreaterThan(0);
    store.clearConversations();
    expect(store.getAll().conversations.length).toBe(0);

    store.syncAgentsAvailability(false);
    expect(store.getAll().agents.every((a) => a.status === 'Error')).toBe(true);
    store.syncAgentsAvailability(true);
    expect(store.getAll().agents.every((a) => a.status === 'Standby')).toBe(true);
  });
});

describe('JARVIS Universal Command Engine, Themes & Profiles', () => {
  it('validates safe HTTP/HTTPS URLs and rejects unsafe schemes', () => {
    expect(isValidHttpUrl('https://www.youtube.com')).toBe(true);
    expect(isValidHttpUrl('http://127.0.0.1:4789/health')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('data:text/html,hi')).toBe(false);
  });

  it('parses English and Hindi browser, app, WhatsApp, and navigation commands accurately', () => {
    const yt = parseUniversalCommand('JARVIS, open YouTube.');
    expect(yt.handled).toBe(true);
    expect(yt.actionType).toBe('browser-url');
    expect(yt.url).toBe('https://www.youtube.com');

    const ytSearch = parseUniversalCommand('JARVIS, open YouTube and search Mr and Hacker.');
    expect(ytSearch.handled).toBe(true);
    expect(ytSearch.actionType).toBe('browser-search');
    expect(ytSearch.url).toContain('youtube.com/results?search_query=Mr%20and%20Hacker');

    const wa = parseUniversalCommand('JARVIS, open WhatsApp.');
    expect(wa.handled).toBe(true);
    expect(wa.actionType).toBe('whatsapp-review');

    const calc = parseUniversalCommand('JARVIS, open calculator.');
    expect(calc.handled).toBe(true);
    expect(calc.companionPayload).toEqual({ action: 'open-app', target: 'calculator' });

    const closeNp = parseUniversalCommand('JARVIS, close Notepad.');
    expect(closeNp.handled).toBe(true);
    expect(closeNp.companionPayload).toEqual({ action: 'close-app', target: 'notepad' });

    const tab = parseUniversalCommand('JARVIS, switch to another browser tab.');
    expect(tab.handled).toBe(true);
    expect(tab.actionType).toBe('browser-tab-limit');

    const hindiScroll = parseUniversalCommand('JARVIS niche scroll karo');
    expect(hindiScroll.handled).toBe(true);
    expect(hindiScroll.actionType).toBe('browser-scroll');

    const back = parseUniversalCommand('JARVIS, go back.');
    expect(back.handled).toBe(true);
    expect(back.actionType).toBe('browser-back');
  });

  it('provides all 5 Theme Studio themes, 5 Fixed Voice Profiles, and 5 AI Model Profiles', () => {
    expect(BUILT_IN_THEMES.length).toBe(5);
    expect(FIXED_VOICE_PROFILES.length).toBe(5);
    expect(ASSISTANT_PROFILES.length).toBe(5);
  });

  it('parses Spotify, Windows Settings, Window Controls, Weather, System Monitor, and Shutdown Confirmation commands', () => {
    const spotify = parseUniversalCommand('JARVIS, open Spotify');
    expect(spotify.handled).toBe(true);
    expect(spotify.companionPayload).toEqual({ action: 'open-app', target: 'spotify' });

    const btSettings = parseUniversalCommand('Open Bluetooth settings');
    expect(btSettings.handled).toBe(true);
    expect(btSettings.actionType).toBe('companion-settings');
    expect(btSettings.companionPayload).toEqual({ action: 'windows-settings', target: 'bluetooth' });

    const wifiSettings = parseUniversalCommand('Open Wi-Fi settings');
    expect(wifiSettings.companionPayload).toEqual({ action: 'windows-settings', target: 'wifi' });

    expect(parseUniversalCommand('Minimize window').companionPayload?.action).toBe('minimize-window');
    expect(parseUniversalCommand('Maximize window').companionPayload?.action).toBe('maximize-window');
    expect(parseUniversalCommand('Switch application').companionPayload?.action).toBe('switch-app');

    const weatherVad = parseUniversalCommand('Vadodara ka temperature batao');
    expect(weatherVad.handled).toBe(true);
    expect(weatherVad.actionType).toBe('weather-query');
    expect(weatherVad.weatherQuery?.city).toBe('vadodara');

    const weatherGu = parseUniversalCommand('અમદાવાદ નું હવામાન');
    expect(weatherGu.actionType).toBe('weather-query');
    expect(weatherGu.weatherQuery?.city).toBe('ahmedabad');
    expect(weatherGu.weatherQuery?.language).toBe('gu');

    const sysMon = parseUniversalCommand('Check system health');
    expect(sysMon.actionType).toBe('system-monitor-check');
    expect(sysMon.targetSection).toBe('system-monitor');

    const shutdown = parseUniversalCommand('Shut down my PC');
    expect(shutdown.handled).toBe(true);
    expect(shutdown.actionType).toBe('system-shutdown-confirm');
    expect(shutdown.companionPayload).toEqual({
      action: 'shutdown',
      target: 'host',
      confirmed: false,
    });
  });
});

describe('JARVIS Express API Routes & System Alerts', () => {
  it('computes RAM, Disk, and CPU threshold alerts accurately', async () => {
    const { computeSystemAlerts } = await import('../server.ts');
    expect(computeSystemAlerts({ cpuPercent: 25, ramPercent: 40, diskPercent: 50 })).toEqual([]);
    const alerts = computeSystemAlerts({ cpuPercent: 91, ramPercent: 89, diskPercent: 94 });
    expect(alerts.length).toBe(3);
    expect(alerts.some((a) => a.includes('RAM'))).toBe(true);
    expect(alerts.some((a) => a.includes('disk'))).toBe(true);
    expect(alerts.some((a) => a.includes('CPU'))).toBe(true);
  });

  it('validates empty API keys, exposes system metrics with alerts/disk, and handles conversation clearing', async () => {
    const { createServerApp } = await import('../server.ts');
    const http = await import('http');
    const app = await createServerApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const statusRes = await fetch(`${base}/api/config/status`);
      expect(statusRes.status).toBe(200);
      const statusJson = await statusRes.json();
      expect(statusJson.provider).toBe('google-gemini');

      const emptyTestRes = await fetch(`${base}/api/config/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: '', model: 'gemini-4-hydrogen', timeoutMs: 15000 }),
      });
      expect(emptyTestRes.status).toBe(400);
      const emptyTestJson = await emptyTestRes.json();
      expect(emptyTestJson.success).toBe(false);
      expect(emptyTestJson.errorCode).toBe('EMPTY_API_KEY');

      const saveMissingRes = await fetch(`${base}/api/config/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: '   ', model: 'gemini-4-hydrogen' }),
      });
      expect(saveMissingRes.status).toBe(400);
      const saveMissingJson = await saveMissingRes.json();
      expect(saveMissingJson.errorCode).toBe('MISSING_API_KEY');

      const metricsRes = await fetch(`${base}/api/system/metrics`);
      expect(metricsRes.status).toBe(200);
      const metricsJson = await metricsRes.json();
      expect(metricsJson.cpuCores).toBeGreaterThan(0);
      expect(metricsJson.serverRamTotalBytes).toBeGreaterThan(0);
      expect(Array.isArray(metricsJson.alerts)).toBe(true);

      const clearRes = await fetch(`${base}/api/conversations`, { method: 'DELETE' });
      expect(clearRes.status).toBe(200);

      const wasmRes = await fetch(`${base}/mediapipe-wasm/vision_wasm_internal.js`);
      expect(wasmRes.status).toBe(200);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('enforces Desktop Companion allowlist and refuses unconfirmed shutdown commands', async () => {
    const { startCompanionServer } = await import('../desktop-companion/companion-server.mjs');
    const compServer = startCompanionServer(0);
    await new Promise<void>((resolve) => {
      if (compServer.listening) resolve();
      else compServer.once('listening', resolve);
    });
    const addr = compServer.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const telemetryRes = await fetch(`${base}/telemetry`);
      expect(telemetryRes.status).toBe(200);
      const telemetryJson = await telemetryRes.json();
      expect(telemetryJson.source).toBe('desktop-companion');
      expect(telemetryJson.cpuCores).toBeGreaterThan(0);

      const unconfirmedShutdown = await fetch(`${base}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'shutdown', target: 'host', confirmed: false }),
      });
      expect(unconfirmedShutdown.status).toBe(403);

      const blockedApp = await fetch(`${base}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open-app', target: 'rm -rf /' }),
      });
      expect(blockedApp.status).toBe(403);
    } finally {
      compServer.closeAllConnections();
      await new Promise<void>((resolve) => compServer.close(() => resolve()));
    }
  });
});

function buildSyntheticHand(mode: 'open' | 'fist' | 'pinch' | 'lowered'): HandLandmarkPoint[] {
  const baseY = mode === 'lowered' ? 0.9 : 0.72;
  const pts: HandLandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: baseY }));
  pts[0] = { x: 0.5, y: baseY }; // wrist
  pts[9] = { x: 0.5, y: baseY - 0.16 }; // middle MCP (palm size = 0.16)

  if (mode === 'open' || mode === 'lowered') {
    pts[4] = { x: 0.36, y: baseY - 0.14 }; // thumb tip far from index
    pts[6] = { x: 0.44, y: baseY - 0.22 };
    pts[8] = { x: 0.44, y: baseY - 0.34 };
    pts[10] = { x: 0.5, y: baseY - 0.23 };
    pts[12] = { x: 0.5, y: baseY - 0.36 };
    pts[14] = { x: 0.55, y: baseY - 0.22 };
    pts[16] = { x: 0.55, y: baseY - 0.34 };
    pts[18] = { x: 0.6, y: baseY - 0.2 };
    pts[20] = { x: 0.6, y: baseY - 0.3 };
    return pts;
  }

  if (mode === 'pinch') {
    pts[4] = { x: 0.44, y: baseY - 0.32 }; // thumb close to index tip
    pts[6] = { x: 0.44, y: baseY - 0.22 };
    pts[8] = { x: 0.445, y: baseY - 0.33 };
    pts[10] = { x: 0.5, y: baseY - 0.23 };
    pts[12] = { x: 0.5, y: baseY - 0.36 };
    pts[14] = { x: 0.55, y: baseY - 0.22 };
    pts[16] = { x: 0.55, y: baseY - 0.34 };
    pts[18] = { x: 0.6, y: baseY - 0.2 };
    pts[20] = { x: 0.6, y: baseY - 0.3 };
    return pts;
  }

  // Closed fist: tips curled closer to wrist & palm than PIP joints
  pts[4] = { x: 0.48, y: baseY - 0.12 };
  pts[6] = { x: 0.45, y: baseY - 0.22 };
  pts[8] = { x: 0.46, y: baseY - 0.12 };
  pts[10] = { x: 0.5, y: baseY - 0.23 };
  pts[12] = { x: 0.5, y: baseY - 0.12 };
  pts[14] = { x: 0.55, y: baseY - 0.22 };
  pts[16] = { x: 0.54, y: baseY - 0.12 };
  pts[18] = { x: 0.6, y: baseY - 0.2 };
  pts[20] = { x: 0.58, y: baseY - 0.11 };
  return pts;
}

describe('JARVIS Air Gesture Mouse & Virtual Air Keyboard', () => {
  it('classifies Open Hand vs Closed Fist and fires exactly one click per fist-release cycle', () => {
    const openHand = buildSyntheticHand('open');
    const fistHand = buildSyntheticHand('fist');

    expect(isOpenHand(openHand)).toBe(true);
    expect(isClosedFist(openHand)).toBe(false);
    expect(isClosedFist(fistHand)).toBe(true);
    expect(isOpenHand(fistHand)).toBe(false);

    const machine = new FistClickStateMachine();
    // Moving open hand: no clicks
    expect(machine.update(openHand, 100, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(false);

    // 3 consecutive closed fist frames trigger 1 left click
    expect(machine.update(fistHand, 500, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(false);
    expect(machine.update(fistHand, 520, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(false);
    const clickRes = machine.update(fistHand, 540, { gestureSensitivity: 1, clickDelayMs: 450 });
    expect(clickRes.triggeredClick).toBe(true);
    expect(clickRes.phase).toBe('fist-locked');

    // Holding closed fist must NOT trigger repeated clicks
    expect(machine.update(fistHand, 1200, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(false);
    expect(machine.update(fistHand, 1500, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(false);

    // Releasing fist back to open hand resets state
    expect(machine.update(openHand, 1600, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(false);
    const afterRelease = machine.update(openHand, 1650, { gestureSensitivity: 1, clickDelayMs: 450 });
    expect(afterRelease.phase).toBe('open');

    // Second fist gesture after cooldown triggers second single click
    machine.update(fistHand, 2200, { gestureSensitivity: 1, clickDelayMs: 450 });
    machine.update(fistHand, 2220, { gestureSensitivity: 1, clickDelayMs: 450 });
    expect(machine.update(fistHand, 2240, { gestureSensitivity: 1, clickDelayMs: 450 }).triggeredClick).toBe(true);
  });

  it('triggers single character selection per pinch and resets on pinch release', () => {
    const openHand = buildSyntheticHand('open');
    const pinchHand = buildSyntheticHand('pinch');
    const pinchMachine = new PinchSelectStateMachine();

    expect(pinchMachine.update(openHand, 100, { pinchThreshold: 0.055 }).triggeredSelect).toBe(false);
    expect(pinchMachine.update(pinchHand, 400, { pinchThreshold: 0.055 }).triggeredSelect).toBe(false);
    expect(pinchMachine.update(pinchHand, 420, { pinchThreshold: 0.055 }).triggeredSelect).toBe(true);
    // Still holding pinch -> no duplicate characters
    expect(pinchMachine.update(pinchHand, 800, { pinchThreshold: 0.055 }).triggeredSelect).toBe(false);

    // Release pinch -> ready for next key
    pinchMachine.update(openHand, 900, { pinchThreshold: 0.055 });
    pinchMachine.update(openHand, 930, { pinchThreshold: 0.055 });
    pinchMachine.update(pinchHand, 1250, { pinchThreshold: 0.055 });
    expect(pinchMachine.update(pinchHand, 1280, { pinchThreshold: 0.055 }).triggeredSelect).toBe(true);
  });

  it('activates Air Keyboard when two raised open palms are held for ~1 second and closes on lower', () => {
    const tracker = new TwoHandKeyboardTracker();
    const handA = buildSyntheticHand('open');
    const handB = buildSyntheticHand('open');
    const loweredA = buildSyntheticHand('lowered');
    const loweredB = buildSyntheticHand('lowered');

    expect(tracker.update([handA, handB], false, 1000, 900).action).toBe('none');
    expect(tracker.update([handA, handB], false, 1500, 900).progress).toBeGreaterThan(0.4);
    expect(tracker.update([handA, handB], false, 1950, 900).action).toBe('open');

    // Now keyboard is visible -> holding both hands lowered for ~900ms closes keyboard
    expect(tracker.update([loweredA, loweredB], true, 3000, 900).action).toBe('none');
    expect(tracker.update([loweredA, loweredB], true, 3950, 900).action).toBe('close');
  });

  it('applies Air Keyboard keys accurately with Shift, Caps Lock, Space, Backspace, and Enter', () => {
    let text = '';
    const r1 = applyAirKeyToText(text, 'H', { shift: true, capsLock: false });
    text = r1.nextText;
    expect(text).toBe('H');
    expect(r1.toggleShift).toBe(true);

    text = applyAirKeyToText(text, 'I', { shift: false, capsLock: false }).nextText;
    expect(text).toBe('Hi');

    text = applyAirKeyToText(text, 'SPACE', { shift: false, capsLock: false }).nextText;
    text = applyAirKeyToText(text, 'J', { shift: false, capsLock: true }).nextText;
    text = applyAirKeyToText(text, 'A', { shift: false, capsLock: true }).nextText;
    text = applyAirKeyToText(text, 'BACKSPACE', { shift: false, capsLock: true }).nextText;
    expect(text).toBe('Hi J');

    const enterRes = applyAirKeyToText(text, 'ENTER', { shift: false, capsLock: true });
    expect(enterRes.submit).toBe(true);
  });

  it('types letter A accurately via processAirKeyboardKey in lowercase, shift, and caps mode', () => {
    const s1 = processAirKeyboardKey(
      { text: '', page: 'letters', shift: false, capsLock: false },
      'A',
    );
    expect(s1.nextText).toBe('a');

    const s2 = processAirKeyboardKey(
      { text: 'j', page: 'letters', shift: true, capsLock: false },
      'A',
    );
    expect(s2.nextText).toBe('jA');
    expect(s2.nextShift).toBe(false);

    const s3 = processAirKeyboardKey(
      { text: '', page: 'letters', shift: false, capsLock: true },
      'A',
    );
    expect(s3.nextText).toBe('A');

    const numPage = processAirKeyboardKey(
      { text: 'a', page: 'letters', shift: false, capsLock: false },
      'NUMBERS',
    );
    expect(numPage.nextPage).toBe('numbers');
  });

  it('triggers DwellSelectStateMachine once per dwell hold and resets after moving off key', () => {
    const dwell = new DwellSelectStateMachine();
    expect(dwell.update('A', 1000, { dwellTimeMs: 700 }).triggeredSelect).toBe(false);
    const mid = dwell.update('A', 1350, { dwellTimeMs: 700 });
    expect(mid.triggeredSelect).toBe(false);
    expect(mid.dwellProgress).toBeGreaterThan(0.45);

    const hit = dwell.update('A', 1750, { dwellTimeMs: 700 });
    expect(hit.triggeredSelect).toBe(true);

    // Staying over same key does NOT spam repeated letters
    expect(dwell.update('A', 2500, { dwellTimeMs: 700 }).triggeredSelect).toBe(false);

    // Moving off key resets state, allowing re-dwell on return
    expect(dwell.update(null, 2600, { dwellTimeMs: 700 }).dwellProgress).toBe(0);
    dwell.update('A', 2700, { dwellTimeMs: 700 });
    expect(dwell.update('A', 3450, { dwellTimeMs: 700 }).triggeredSelect).toBe(true);
  });
});

describe('JARVIS Live News, Weather, Devotional Audio & Voice Commands', () => {
  it('parses India, Gujarat, Vadodara news briefings and devotional music voice commands', () => {
    const indiaNews = parseUniversalCommand('What is happening in India right now?');
    expect(indiaNews.handled).toBe(true);
    expect(indiaNews.actionType).toBe('news-briefing');
    expect(indiaNews.newsQuery?.region).toBe('india');

    const top10 = parseUniversalCommand("Give me today's top 10 news in India");
    expect(top10.handled).toBe(true);
    expect(top10.newsQuery?.limit).toBe(10);

    const gujaratNews = parseUniversalCommand('Jarvis, Gujarat ki aaj ki news batao');
    expect(gujaratNews.handled).toBe(true);
    expect(gujaratNews.actionType).toBe('news-briefing');
    expect(gujaratNews.newsQuery?.region).toBe('gujarat');

    const vadodara = parseUniversalCommand('Vadodara mein abhi kya ho raha hai?');
    expect(vadodara.handled).toBe(true);
    expect(vadodara.newsQuery?.region).toBe('gujarat');
    expect(vadodara.newsQuery?.filter).toBe('vadodara');

    const playHanuman = parseUniversalCommand('JARVIS, play Hanuman Chalisa');
    expect(playHanuman.handled).toBe(true);
    expect(playHanuman.actionType).toBe('music-play');
    expect(playHanuman.musicQuery?.toLowerCase()).toContain('hanuman');

    expect(parseUniversalCommand('pause music').actionType).toBe('music-pause');
    expect(parseUniversalCommand('resume music').actionType).toBe('music-resume');
    expect(parseUniversalCommand('stop music').actionType).toBe('music-stop');
  });

  it('parses Google News RSS XML accurately without inventing items', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss><channel>
        <item>
          <title>ISRO announces next lunar orbital mission - Times of India</title>
          <link>https://example.com/isro-lunar</link>
          <pubDate>Thu, 10 Dec 2026 08:30:00 GMT</pubDate>
          <source>Times of India</source>
          <description><![CDATA[Mission update &amp; launch schedule]]></description>
        </item>
      </channel></rss>`;

    const items = parseGoogleNewsRss(sampleXml, 'india-science', 10);
    expect(items.length).toBe(1);
    expect(items[0].title).toBe('ISRO announces next lunar orbital mission');
    expect(items[0].source).toBe('Times of India');
    expect(items[0].summary).toContain('Mission update & launch schedule');
  });

  it('serves intelligence news, weather, and devotional audio API endpoints cleanly', async () => {
    const { createServerApp } = await import('../server.ts');
    const http = await import('http');
    const app = await createServerApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const indiaRes = await fetch(`${base}/api/intelligence/india-news?category=all`);
      expect(indiaRes.status).toBe(200);
      const indiaJson = await indiaRes.json();
      expect(Array.isArray(indiaJson.articles)).toBe(true);

      const gujRes = await fetch(`${base}/api/intelligence/gujarat-news?filter=vadodara`);
      expect(gujRes.status).toBe(200);
      const gujJson = await gujRes.json();
      expect(Array.isArray(gujJson.articles)).toBe(true);

      const weatherRes = await fetch(`${base}/api/intelligence/weather?city=vadodara`);
      expect(weatherRes.status).toBe(200);
      const weatherJson = await weatherRes.json();
      expect(weatherJson.city).toBe('Vadodara');
      expect(typeof weatherJson.temperatureC).toBe('number');

      const audioRes = await fetch(`${base}/api/audio/devotional?q=Hanuman%20Chalisa`);
      expect(audioRes.status).toBe(200);
      const audioJson = await audioRes.json();
      expect(Array.isArray(audioJson.tracks)).toBe(true);
      expect(audioJson.tracks.length).toBeGreaterThan(0);
      expect(audioJson.tracks[0].streamUrl).toContain('/api/audio/stream');
      expect(audioJson.notice === null || typeof audioJson.notice === 'string').toBe(true);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 20000);
});

describe('JARVIS AI Video Studio (Gemini Omni Flash)', () => {
  it('parses English and Hindi/Hinglish AI Video Generator commands accurately', () => {
    const openStudio = parseUniversalCommand('JARVIS, open AI Video Studio');
    expect(openStudio.handled).toBe(true);
    expect(openStudio.actionType).toBe('open-section');
    expect(openStudio.targetSection).toBe('video-studio');

    const hinglishOpen = parseUniversalCommand('AI video generator lagao');
    expect(hinglishOpen.handled).toBe(true);
    expect(hinglishOpen.actionType).toBe('open-section');
    expect(hinglishOpen.targetSection).toBe('video-studio');

    const genEn = parseUniversalCommand('JARVIS, generate a video of glowing Vadodara skyline at dusk');
    expect(genEn.handled).toBe(true);
    expect(genEn.actionType).toBe('video-generate');
    expect(genEn.targetSection).toBe('video-studio');
    expect(genEn.videoPrompt).toBe('glowing Vadodara skyline at dusk');

    const genHi = parseUniversalCommand('Robotics lab ka video banao');
    expect(genHi.handled).toBe(true);
    expect(genHi.actionType).toBe('video-generate');
    expect(genHi.videoPrompt).toBe('Robotics lab');
  });

  it('normalizes video parameters, enforces Google media URI allowlist, and classifies paid-key errors', async () => {
    const { classifyVideoError, isAllowedGoogleMediaUri, normalizeVideoRequest } = await import(
      '../server/videoService.ts'
    );

    expect(() => normalizeVideoRequest({ prompt: '   ' })).toThrow();

    const textReq = normalizeVideoRequest({
      prompt: 'Futuristic workshop',
      aspectRatio: '9:16',
      resolution: '1080p',
      duration: '20s',
    });
    expect(textReq.mode).toBe('text-to-video');
    expect(textReq.aspectRatio).toBe('9:16');
    expect(textReq.resolution).toBe('1080p');
    expect(textReq.duration).toBe('15s');

    const extendReq = normalizeVideoRequest({
      prompt: 'Pan camera upward',
      previousInteractionId: 'inter_12345',
      duration: '15s',
    });
    expect(extendReq.mode).toBe('edit-extend');
    expect(extendReq.duration).toBe('10s');

    expect(
      isAllowedGoogleMediaUri('https://generativelanguage.googleapis.com/v1beta/files/abc:download'),
    ).toBe(true);
    expect(isAllowedGoogleMediaUri('http://127.0.0.1:8080/secret')).toBe(false);
    expect(isAllowedGoogleMediaUri('https://evil.example.com/video.mp4')).toBe(false);

    const quotaErr = classifyVideoError(new Error('429 RESOURCE_EXHAUSTED'));
    expect(quotaErr.errorCode).toBe('RESOURCE_EXHAUSTED');
    expect(quotaErr.likelyCause.toLowerCase()).toContain('paid');
  });

  it('validates /api/ai/video/* routes cleanly without generating fake video files', async () => {
    const { createServerApp } = await import('../server.ts');
    const http = await import('http');
    const app = await createServerApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const jobsRes = await fetch(`${base}/api/ai/video/jobs`);
      expect(jobsRes.status).toBe(200);
      const jobsJson = await jobsRes.json();
      expect(Array.isArray(jobsJson.jobs)).toBe(true);

      const badGenRes = await fetch(`${base}/api/ai/video/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: '   ' }),
      });
      // Either 401 if no key or 400 if key exists with empty prompt
      expect([400, 401]).toContain(badGenRes.status);

      const missingStatusRes = await fetch(`${base}/api/ai/video/status/vid-nonexistent`);
      expect(missingStatusRes.status).toBe(404);

      const missingFileRes = await fetch(`${base}/api/ai/video/file/vid-nonexistent`);
      expect(missingFileRes.status).toBe(404);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});




