import 'dotenv/config';
import { execFile } from 'child_process';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { URL } from 'url';
import { WebSocketServer } from 'ws';
import { configStore, isValidModel } from './server/configStore.ts';
import { dataStore } from './server/dataStore.ts';
import {
  attachLiveVoiceBridge,
  clampGeminiTimeoutMs,
  classifyGeminiError,
  generateJarvisReply,
  generateJarvisSpeech,
  streamJarvisReply,
  testGeminiConnection,
  transcribeJarvisAudio,
} from './server/geminiService.ts';
import {
  fetchGujaratNews,
  fetchIndiaNews,
  fetchLiveWeather,
  searchAuthorizedDevotionalAudio,
} from './server/intelligenceService.ts';
import { classifyVideoError, videoManager } from './server/videoService.ts';
import type {
  AgentId,
  GeminiModelId,
  SystemMetrics,
  SystemProcessInfo,
  VideoGenerationRequest,
  VoiceLanguage,
} from './src/types/jarvis.ts';

const PORT = Number(process.env.PORT) || 3000;
const VALID_AGENTS: AgentId[] = ['coding', 'research', 'memory', 'browser', 'task', 'system'];

function isValidAgentId(val: unknown): val is AgentId {
  return typeof val === 'string' && VALID_AGENTS.includes(val as AgentId);
}

function parseVoiceLanguage(val: unknown): VoiceLanguage {
  return val === 'hi' || val === 'gu' || val === 'en' ? val : 'auto';
}

export function computeSystemAlerts(metrics: {
  cpuPercent: number | null;
  ramPercent: number;
  diskPercent: number | null;
}): string[] {
  const alerts: string[] = [];
  if (metrics.ramPercent >= 85) {
    alerts.push('Your RAM usage is unusually high.');
  }
  if (metrics.diskPercent !== null && metrics.diskPercent >= 90) {
    alerts.push('Your disk storage is running low.');
  }
  if (metrics.cpuPercent !== null && metrics.cpuPercent >= 85) {
    alerts.push('Your system is experiencing high CPU usage.');
  }
  return alerts;
}

let prevNetSample: { rxBytes: number; txBytes: number; atMs: number } | null = null;

function readRealNetworkRates(): { rxKbps: number | null; txKbps: number | null } {
  try {
    if (os.platform() !== 'linux' || !fs.existsSync('/proc/net/dev')) {
      return { rxKbps: null, txKbps: null };
    }
    const raw = fs.readFileSync('/proc/net/dev', 'utf8');
    let rxBytes = 0;
    let txBytes = 0;
    for (const line of raw.split('\n').slice(2)) {
      const parts = line.trim().split(/[:\s]+/);
      if (parts.length < 11) continue;
      const iface = parts[0];
      if (!iface || iface === 'lo') continue;
      rxBytes += Number(parts[1]) || 0;
      txBytes += Number(parts[9]) || 0;
    }
    const now = Date.now();
    if (!prevNetSample) {
      prevNetSample = { rxBytes, txBytes, atMs: now };
      return { rxKbps: 0, txKbps: 0 };
    }
    const dtSec = Math.max(0.25, (now - prevNetSample.atMs) / 1000);
    const rxKbps = Math.max(0, Math.round(((rxBytes - prevNetSample.rxBytes) / 1024 / dtSec) * 10) / 10);
    const txKbps = Math.max(0, Math.round(((txBytes - prevNetSample.txBytes) / 1024 / dtSec) * 10) / 10);
    prevNetSample = { rxBytes, txBytes, atMs: now };
    return { rxKbps, txKbps };
  } catch {
    return { rxKbps: null, txKbps: null };
  }
}

function readRealCpuTempC(): number | null {
  try {
    if (os.platform() !== 'linux') return null;
    const base = '/sys/class/thermal';
    if (!fs.existsSync(base)) return null;
    for (const entry of fs.readdirSync(base)) {
      if (!entry.startsWith('thermal_zone')) continue;
      const tempFile = path.join(base, entry, 'temp');
      if (fs.existsSync(tempFile)) {
        const raw = Number(fs.readFileSync(tempFile, 'utf8').trim());
        if (Number.isFinite(raw) && raw > 0) {
          const celsius = raw > 1000 ? raw / 1000 : raw;
          if (celsius > 5 && celsius < 130) {
            return Math.round(celsius * 10) / 10;
          }
        }
      }
    }
  } catch {
    // Thermal sensor unavailable
  }
  return null;
}

function readRealBatteryStatus(): { percent: number | null; charging: boolean | null } {
  try {
    if (os.platform() !== 'linux') return { percent: null, charging: null };
    const base = '/sys/class/power_supply';
    if (!fs.existsSync(base)) return { percent: null, charging: null };
    for (const entry of fs.readdirSync(base)) {
      if (!entry.startsWith('BAT')) continue;
      const capFile = path.join(base, entry, 'capacity');
      const statusFile = path.join(base, entry, 'status');
      if (fs.existsSync(capFile)) {
        const pct = Number(fs.readFileSync(capFile, 'utf8').trim());
        const st = fs.existsSync(statusFile)
          ? fs.readFileSync(statusFile, 'utf8').trim().toLowerCase()
          : '';
        if (Number.isFinite(pct)) {
          return {
            percent: Math.max(0, Math.min(100, pct)),
            charging: st ? st === 'charging' || st === 'full' : null,
          };
        }
      }
    }
  } catch {
    // No battery sensor
  }
  return { percent: null, charging: null };
}

function readRealDiskUsage(): { total: number | null; used: number | null; percent: number | null } {
  try {
    if (typeof fs.statfsSync === 'function') {
      const stats = fs.statfsSync(process.cwd());
      const blockSize = Number(stats.bsize) || 4096;
      const total = Number(stats.blocks) * blockSize;
      const free = Number(stats.bavail ?? stats.bfree) * blockSize;
      const used = Math.max(0, total - free);
      const percent = total > 0 ? Math.round((used / total) * 1000) / 10 : null;
      return { total, used, percent };
    }
  } catch {
    // Disk stat unavailable
  }
  return { total: null, used: null, percent: null };
}

async function readRealRunningProcesses(): Promise<SystemProcessInfo[] | null> {
  if (os.platform() === 'win32') return null;
  return new Promise((resolve) => {
    execFile(
      'ps',
      ['-eo', 'pid=,comm=,%cpu=,%mem=', '--sort=-%cpu'],
      { shell: false, timeout: 1500 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        const rows: SystemProcessInfo[] = [];
        for (const line of stdout.split('\n').slice(0, 8)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const parts = trimmed.split(/\s+/);
          if (parts.length < 4) continue;
          const pid = Number(parts[0]);
          const name = parts[1];
          const cpuPercent = Number(parts[2]);
          const memPercent = Number(parts[3]);
          if (Number.isFinite(pid) && name) {
            rows.push({
              pid,
              name,
              cpuPercent: Number.isFinite(cpuPercent) ? cpuPercent : null,
              memPercent: Number.isFinite(memPercent) ? memPercent : null,
            });
          }
        }
        resolve(rows.length > 0 ? rows : null);
      },
    );
  });
}

async function getSystemMetrics(): Promise<SystemMetrics> {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const ramPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 1000) / 10 : 0;
  const loadAvg = os.loadavg()[0] ?? 0;
  const cpuLoadPercent =
    cpus.length > 0 ? Math.min(100, Math.round((loadAvg / cpus.length) * 1000) / 10) : null;

  const disk = readRealDiskUsage();
  const net = readRealNetworkRates();
  const cpuTempC = readRealCpuTempC();
  const battery = readRealBatteryStatus();
  const runningProcesses = await readRealRunningProcesses();

  const alerts = computeSystemAlerts({
    cpuPercent: cpuLoadPercent,
    ramPercent,
    diskPercent: disk.percent,
  });

  return {
    serverCpuLoadPercent: cpuLoadPercent,
    serverRamUsedBytes: usedMem,
    serverRamTotalBytes: totalMem,
    serverRamPercent: ramPercent,
    diskTotalBytes: disk.total,
    diskUsedBytes: disk.used,
    diskPercent: disk.percent,
    networkRxKbps: net.rxKbps,
    networkTxKbps: net.txKbps,
    batteryPercent: battery.percent,
    batteryCharging: battery.charging,
    cpuTempC,
    runningProcesses,
    alerts,
    serverUptimeSec: Math.round(os.uptime()),
    cpuModel: cpus[0]?.model ?? 'Unknown CPU',
    cpuCores: cpus.length,
    platform: `${os.platform()} ${os.arch()}`,
    nodeVersion: process.version,
    source: 'host-server',
    timestamp: new Date().toISOString(),
  };
}

export async function createServerApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Serve local MediaPipe Tasks Vision WASM runtime
  const mediapipeWasmDir = path.resolve(
    process.cwd(),
    'node_modules/@mediapipe/tasks-vision/wasm',
  );
  app.use('/mediapipe-wasm', express.static(mediapipeWasmDir));

  // 1. Configuration & Encryption Endpoints
  app.get('/api/config/status', (_req, res) => {
    const status = configStore.getStatus();
    dataStore.syncAgentsAvailability(status.configured);
    res.json(status);
  });

  app.post('/api/config/verify-active', async (req, res) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      return res.status(401).json({
        success: false,
        model: configStore.getStatus().model,
        latencyMs: 0,
        message: 'Gemini API key is missing or not configured.',
        likelyCause: 'Initial API key setup has not been completed.',
        errorCode: 'MISSING_API_KEY',
      });
    }
    const timeoutMs = clampGeminiTimeoutMs(req.body?.timeoutMs);
    try {
      const result = await testGeminiConnection(creds.apiKey, creds.model, timeoutMs);
      return res.status(result.success ? 200 : 400).json(result);
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({
        success: false,
        model: creds.model,
        latencyMs: 0,
        message: classified.message,
        likelyCause: classified.likelyCause,
        errorCode: classified.errorCode,
      });
    }
  });

  app.post('/api/config/test', async (req, res) => {
    try {
      const { apiKey, model, useServerEnv, useSavedKey, timeoutMs } = (req.body ?? {}) as {
        apiKey?: string;
        model?: GeminiModelId;
        useServerEnv?: boolean;
        useSavedKey?: boolean;
        timeoutMs?: number;
      };

      const selectedModel: GeminiModelId = isValidModel(model) ? model : 'gemini-4-hydrogen';
      const savedCreds = configStore.getActiveCredentials();
      const resolvedKey = useServerEnv
        ? (process.env.GEMINI_API_KEY?.trim() || '')
        : typeof apiKey === 'string' && apiKey.trim()
          ? apiKey.trim()
          : useSavedKey
            ? (savedCreds?.apiKey || '')
            : '';

      if (!resolvedKey) {
        return res.status(400).json({
          success: false,
          model: selectedModel,
          latencyMs: 0,
          message: 'Gemini API key is missing.',
          likelyCause: 'Enter your Gemini API key or select an existing server credential.',
          errorCode: 'EMPTY_API_KEY',
        });
      }

      const result = await testGeminiConnection(
        resolvedKey,
        selectedModel,
        clampGeminiTimeoutMs(timeoutMs),
      );
      return res.status(result.success ? 200 : 400).json(result);
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({
        success: false,
        model: 'gemini-4-hydrogen',
        latencyMs: 0,
        message: classified.message,
        likelyCause: classified.likelyCause,
        errorCode: classified.errorCode,
      });
    }
  });

  app.post('/api/config/save', async (req, res) => {
    try {
      const { apiKey, model, useServerEnv, useSavedKey, timeoutMs } = (req.body ?? {}) as {
        apiKey?: string;
        model?: GeminiModelId;
        useServerEnv?: boolean;
        useSavedKey?: boolean;
        timeoutMs?: number;
      };

      const selectedModel: GeminiModelId = isValidModel(model) ? model : 'gemini-4-hydrogen';
      const savedCreds = configStore.getActiveCredentials();
      const resolvedKey = useServerEnv
        ? (process.env.GEMINI_API_KEY?.trim() || '')
        : typeof apiKey === 'string' && apiKey.trim()
          ? apiKey.trim()
          : useSavedKey
            ? (savedCreds?.apiKey || '')
            : '';

      if (!resolvedKey) {
        return res.status(400).json({
          error: 'Gemini API key is required before saving.',
          errorCode: 'MISSING_API_KEY',
          likelyCause: 'Enter a valid Gemini API key before saving configuration.',
        });
      }

      const verification = await testGeminiConnection(
        resolvedKey,
        selectedModel,
        clampGeminiTimeoutMs(timeoutMs),
      );
      if (!verification.success) {
        return res.status(400).json({
          error: verification.message,
          likelyCause: verification.likelyCause,
          errorCode: verification.errorCode,
        });
      }

      const status = configStore.saveConfig(resolvedKey, selectedModel);
      dataStore.syncAgentsAvailability(true);
      dataStore.pushFeed(
        'api',
        'Gemini Brain Connected',
        `Verified and encrypted API configuration for ${selectedModel}.`,
      );
      return res.json({ status, verification });
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({ error: classified.message });
    }
  });

  app.post('/api/config/reset', (_req, res) => {
    configStore.clearConfig();
    dataStore.syncAgentsAvailability(false);
    dataStore.pushFeed('api', 'API Configuration Cleared', 'Awaiting new Gemini API configuration.');
    res.json(configStore.getStatus());
  });

  // 2. Real Host System Metrics & Workspace Data
  app.get('/api/system/metrics', async (_req, res) => {
    const metrics = await getSystemMetrics();
    res.json(metrics);
  });

  app.get('/api/data', (_req, res) => {
    const status = configStore.getStatus();
    dataStore.syncAgentsAvailability(status.configured);
    res.json(dataStore.getAll());
  });

  app.post('/api/feed/read', (_req, res) => {
    res.json(dataStore.markFeedRead());
  });

  app.patch('/api/preferences', (req, res) => {
    const updated = dataStore.updatePreferences(req.body ?? {});
    res.json(updated);
  });

  // 3. Tasks CRUD
  app.post('/api/tasks', (req, res) => {
    const { title, description, startTime, priority, assignedAgent } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Task title is required.' });
    }
    const task = dataStore.addTask({
      title: title.trim(),
      description: typeof description === 'string' ? description.trim() : '',
      startTime: typeof startTime === 'string' && startTime ? startTime : '09:00',
      status: 'pending',
      progress: 0,
      priority: priority === 'high' || priority === 'low' ? priority : 'medium',
      assignedAgent: isValidAgentId(assignedAgent) ? assignedAgent : 'task',
    });
    res.status(201).json(task);
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const updated = dataStore.updateTask(req.params.id, req.body ?? {});
    if (!updated) return res.status(404).json({ error: 'Task not found.' });
    res.json(updated);
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const ok = dataStore.deleteTask(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Task not found.' });
    res.json({ deleted: true });
  });

  // 4. Calendar CRUD
  app.post('/api/events', (req, res) => {
    const { title, date, startTime, endTime, category, notes } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Event title is required.' });
    }
    const evt = dataStore.addEvent({
      title: title.trim(),
      date: typeof date === 'string' && date ? date : new Date().toISOString().slice(0, 10),
      startTime: typeof startTime === 'string' && startTime ? startTime : '10:00',
      endTime: typeof endTime === 'string' && endTime ? endTime : '11:00',
      category:
        category === 'meeting' || category === 'focus' || category === 'reminder'
          ? category
          : 'mission',
      notes: typeof notes === 'string' ? notes.trim() : '',
    });
    res.status(201).json(evt);
  });

  app.delete('/api/events/:id', (req, res) => {
    const ok = dataStore.deleteEvent(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Event not found.' });
    res.json({ deleted: true });
  });

  // 5. Memory & Knowledge Base CRUD
  app.post('/api/memories', (req, res) => {
    const { category, title, content } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Memory title and content are required.' });
    }
    const mem = dataStore.addMemory({
      category: category === 'preference' || category === 'task' ? category : 'conversation',
      title: title.trim(),
      content: content.trim(),
    });
    res.status(201).json(mem);
  });

  app.delete('/api/memories/:id', (req, res) => {
    const ok = dataStore.deleteMemory(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Memory not found.' });
    res.json({ deleted: true });
  });

  app.post('/api/knowledge', (req, res) => {
    const { title, tags, content } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Knowledge title and content are required.' });
    }
    const entry = dataStore.addKnowledge({
      title: title.trim(),
      tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
      content: content.trim(),
    });
    res.status(201).json(entry);
  });

  app.delete('/api/knowledge/:id', (req, res) => {
    const ok = dataStore.deleteKnowledge(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Knowledge entry not found.' });
    res.json({ deleted: true });
  });

  // 6. Conversations CRUD
  app.post('/api/conversations', (req, res) => {
    const { id, title, messages } = req.body ?? {};
    if (typeof id !== 'string' || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Invalid conversation payload.' });
    }
    const thread = dataStore.upsertConversation({
      id,
      title: typeof title === 'string' && title.trim() ? title.trim() : 'JARVIS Session',
      messages,
      updatedAt: new Date().toISOString(),
    });
    res.json(thread);
  });

  app.delete('/api/conversations/:id', (req, res) => {
    const ok = dataStore.deleteConversation(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Conversation not found.' });
    res.json({ deleted: true });
  });

  app.delete('/api/conversations', (_req, res) => {
    dataStore.clearConversations();
    res.json({ cleared: true });
  });

  // 7. Workflows CRUD & Real Execution
  app.post('/api/workflows', (req, res) => {
    const { name, description, steps } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || !Array.isArray(steps) || steps.length === 0) {
      return res.status(400).json({ error: 'Workflow name and at least one step are required.' });
    }
    const wf = dataStore.addWorkflow({
      name: name.trim(),
      description: typeof description === 'string' ? description.trim() : '',
      steps,
    });
    res.status(201).json(wf);
  });

  app.delete('/api/workflows/:id', (req, res) => {
    const ok = dataStore.deleteWorkflow(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Workflow not found.' });
    res.json({ deleted: true });
  });

  app.post('/api/workflows/:id/run', async (req, res) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      return res.status(401).json({ error: 'Gemini API key is not configured.' });
    }
    const bundle = dataStore.getAll();
    const wf = bundle.workflows.find((w) => w.id === req.params.id);
    if (!wf) return res.status(404).json({ error: 'Workflow not found.' });

    dataStore.updateWorkflow(wf.id, { status: 'running' });
    dataStore.pushFeed('ai', 'Workflow Started', `Executing "${wf.name}" (${wf.steps.length} steps).`);

    try {
      let runningContext = '';
      const stepOutputs: string[] = [];

      for (const step of wf.steps) {
        dataStore.setAgentStatus(step.agentId, 'Processing');
        const prompt = runningContext
          ? `Previous workflow step output:\n${runningContext}\n\nYour step instruction:\n${step.instruction}`
          : step.instruction;

        const reply = await generateJarvisReply({
          apiKey: creds.apiKey,
          model: creds.model,
          prompt,
          agentId: step.agentId,
          language: bundle.preferences.voiceLanguage,
        });

        runningContext = reply.text;
        stepOutputs.push(`[${step.agentId.toUpperCase()} AGENT]\n${reply.text}`);
        dataStore.setAgentStatus(step.agentId, 'Active', reply.text.slice(0, 140));
      }

      const combined = stepOutputs.join('\n\n---\n\n');
      const updated = dataStore.updateWorkflow(wf.id, {
        status: 'completed',
        lastRunAt: new Date().toISOString(),
        lastOutput: combined,
      });
      dataStore.pushFeed('ai', 'Workflow Completed', `"${wf.name}" finished successfully.`);
      return res.json(updated);
    } catch (err) {
      const classified = classifyGeminiError(err);
      dataStore.updateWorkflow(wf.id, { status: 'error', lastOutput: classified.message });
      dataStore.pushFeed('alert', 'Workflow Error', classified.message);
      return res.status(classified.httpStatus).json({ error: classified.message });
    }
  });

  // 8. Gemini AI Chat & Agent Dispatch
  app.post('/api/ai/chat', async (req, res) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      return res.status(401).json({ error: 'Gemini API is not configured. Open Setup to connect your key.' });
    }

    const {
      prompt,
      history,
      agentId,
      language,
      useSearchGrounding,
      urls,
      thinkingLevel,
      model,
      profileInstruction,
    } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt cannot be empty.' });
    }

    const activeModel: GeminiModelId = isValidModel(model) ? model : creds.model;
    const validAgent = isValidAgentId(agentId) ? agentId : undefined;
    if (validAgent) {
      dataStore.setAgentStatus(validAgent, 'Processing');
    }

    try {
      const result = await generateJarvisReply({
        apiKey: creds.apiKey,
        model: activeModel,
        prompt: prompt.trim(),
        history: Array.isArray(history) ? history : [],
        agentId: validAgent,
        language: parseVoiceLanguage(language),
        useSearchGrounding: Boolean(useSearchGrounding),
        urls: Array.isArray(urls) ? urls.map(String) : undefined,
        thinkingLevel:
          thinkingLevel === 'LOW' || thinkingLevel === 'MEDIUM' || thinkingLevel === 'HIGH'
            ? thinkingLevel
            : 'LOW',
        profileInstruction: typeof profileInstruction === 'string' ? profileInstruction : undefined,
      });

      if (validAgent) {
        dataStore.setAgentStatus(validAgent, 'Active', result.text.slice(0, 140));
      }
      dataStore.pushFeed(
        'ai',
        validAgent ? `${validAgent.toUpperCase()} Agent Responded` : 'JARVIS Core Responded',
        prompt.trim().slice(0, 90),
      );

      return res.json({
        text: result.text,
        sources: result.sources,
        model: activeModel,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      if (validAgent) {
        dataStore.setAgentStatus(validAgent, 'Error', classified.message);
      }
      dataStore.pushFeed('alert', 'AI Request Failed', classified.message);
      return res.status(classified.httpStatus).json({
        error: classified.message,
        likelyCause: classified.likelyCause,
        errorCode: classified.errorCode,
      });
    }
  });

  // 8b. Streaming SSE Chat Endpoint
  app.post('/api/ai/chat/stream', async (req, res) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      return res.status(401).json({ error: 'Gemini API is not configured.' });
    }

    const {
      prompt,
      history,
      agentId,
      language,
      useSearchGrounding,
      urls,
      thinkingLevel,
      model,
      profileInstruction,
    } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt cannot be empty.' });
    }

    const activeModel: GeminiModelId = isValidModel(model) ? model : creds.model;
    const validAgent = isValidAgentId(agentId) ? agentId : undefined;
    if (validAgent) {
      dataStore.setAgentStatus(validAgent, 'Processing');
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const result = await streamJarvisReply({
        apiKey: creds.apiKey,
        model: activeModel,
        prompt: prompt.trim(),
        history: Array.isArray(history) ? history : [],
        agentId: validAgent,
        language: parseVoiceLanguage(language),
        useSearchGrounding: Boolean(useSearchGrounding),
        urls: Array.isArray(urls) ? urls.map(String) : undefined,
        thinkingLevel:
          thinkingLevel === 'LOW' || thinkingLevel === 'MEDIUM' || thinkingLevel === 'HIGH'
            ? thinkingLevel
            : 'LOW',
        profileInstruction: typeof profileInstruction === 'string' ? profileInstruction : undefined,
        signal: abortController.signal,
        onChunk: (delta) => {
          res.write(`data: ${JSON.stringify({ type: 'chunk', delta })}\n\n`);
        },
      });

      if (validAgent) {
        dataStore.setAgentStatus(validAgent, 'Active', result.text.slice(0, 140));
      }
      dataStore.pushFeed(
        'ai',
        validAgent ? `${validAgent.toUpperCase()} Agent Streamed` : 'JARVIS Core Streamed',
        prompt.trim().slice(0, 90),
      );

      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          text: result.text,
          sources: result.sources,
          model: activeModel,
        })}\n\n`,
      );
      res.end();
    } catch (err) {
      const classified = classifyGeminiError(err);
      if (validAgent) {
        dataStore.setAgentStatus(validAgent, 'Error', classified.message);
      }
      res.write(`data: ${JSON.stringify({ type: 'error', error: classified.message })}\n\n`);
      res.end();
    }
  });

  // 9. Gemini TTS & Audio Transcription Endpoints
  app.post('/api/ai/tts', async (req, res) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      return res.status(401).json({ error: 'Gemini API is not configured.' });
    }
    const { text, voiceName, voiceProfileId } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }
    try {
      const audio = await generateJarvisSpeech({
        apiKey: creds.apiKey,
        text: text.trim(),
        voiceName: typeof voiceName === 'string' ? voiceName : undefined,
        voiceProfileId: typeof voiceProfileId === 'string' ? voiceProfileId : undefined,
      });
      return res.json(audio);
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({ error: classified.message });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      return res.status(401).json({ error: 'Gemini API is not configured.' });
    }
    const { audioBase64, mimeType, language } = req.body ?? {};
    if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
      return res.status(400).json({ error: 'Audio payload is required for transcription.' });
    }
    try {
      const out = await transcribeJarvisAudio({
        apiKey: creds.apiKey,
        audioBase64: audioBase64.trim(),
        mimeType: typeof mimeType === 'string' ? mimeType : 'audio/webm',
        language: parseVoiceLanguage(language),
      });
      return res.json(out);
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.httpStatus).json({ error: classified.message });
    }
  });

  // 9b. Gemini AI Video Generation, Polling & Range Streaming (gemini-omni-1.2-flash)
  app.get('/api/ai/video/jobs', (_req, res) => {
    return res.json({ jobs: videoManager.listJobs() });
  });

  app.post('/api/ai/video/generate', async (req, res) => {
    const body = (req.body ?? {}) as Partial<VideoGenerationRequest>;
    const creds = configStore.getActiveCredentials();
    const envKey = process.env.GEMINI_API_KEY?.trim() || '';
    const apiKey = body.preferEnvKey && envKey ? envKey : creds?.apiKey || envKey;

    if (!apiKey) {
      return res.status(401).json({
        error: 'Gemini API key is missing. Configure a paid Gemini API key in Setup before generating videos.',
        errorCode: 'MISSING_API_KEY',
        likelyCause: 'No active Gemini API key was found on the server.',
      });
    }

    if (typeof body.prompt !== 'string' || !body.prompt.trim()) {
      return res.status(400).json({
        error: 'Please enter a video prompt describing the scene you want to create.',
        errorCode: 'EMPTY_PROMPT',
      });
    }

    try {
      const job = await videoManager.startGeneration(apiKey, body as VideoGenerationRequest);
      dataStore.pushFeed(
        'ai',
        'AI Video Generation Started',
        `${job.mode} (${job.aspectRatio}, ${job.duration}, ${job.resolution}): ${job.prompt.slice(0, 80)}`,
      );
      return res.status(201).json(job);
    } catch (err) {
      if (err instanceof Error && (err.message.includes('empty') || err.message.includes('too large'))) {
        return res.status(400).json({ error: err.message, errorCode: 'INVALID_ARGUMENT' });
      }
      const classified = classifyVideoError(err);
      dataStore.pushFeed('alert', 'AI Video Generation Error', classified.message);
      return res.status(classified.httpStatus).json({
        error: classified.message,
        likelyCause: classified.likelyCause,
        errorCode: classified.errorCode,
      });
    }
  });

  app.get('/api/ai/video/status/:jobId', async (req, res) => {
    const jobId = String(req.params.jobId || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(jobId)) {
      return res.status(400).json({ error: 'Invalid video job identifier.' });
    }
    try {
      const job = await videoManager.pollStatus(jobId);
      if (!job) {
        return res.status(404).json({ error: 'Video job not found.' });
      }
      return res.json(job);
    } catch (err) {
      const classified = classifyVideoError(err);
      return res.status(classified.httpStatus).json({
        error: classified.message,
        likelyCause: classified.likelyCause,
        errorCode: classified.errorCode,
      });
    }
  });

  app.delete('/api/ai/video/jobs/:jobId', (req, res) => {
    const jobId = String(req.params.jobId || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(jobId)) {
      return res.status(400).json({ error: 'Invalid video job identifier.' });
    }
    const deleted = videoManager.deleteJob(jobId);
    if (!deleted) {
      return res.status(404).json({ error: 'Video job not found.' });
    }
    return res.json({ deleted: true });
  });

  app.get('/api/ai/video/file/:jobId', (req, res) => {
    const jobId = String(req.params.jobId || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(jobId)) {
      return res.status(400).json({ error: 'Invalid video job identifier.' });
    }
    const media = videoManager.getVideoFile(jobId);
    if (!media) {
      return res.status(404).json({ error: 'Generated video file is unavailable or expired.' });
    }

    const stat = fs.statSync(media.filePath);
    const totalSize = stat.size;
    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';

    if (req.query.download === '1') {
      const ext = media.mimeType.includes('webm') ? 'webm' : 'mp4';
      res.setHeader('Content-Disposition', `attachment; filename="jarvis-video-${jobId}.${ext}"`);
    }
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = Number(startStr);
      const end = endStr ? Math.min(totalSize - 1, Number(endStr)) : totalSize - 1;
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end >= totalSize ||
        start > end
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
        return res.end();
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(media.filePath, { start, end }).pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(media.filePath).pipe(res);
    return;
  });

  // 10. Live India & Gujarat Intelligence News + Weather Endpoints
  app.get('/api/intelligence/india-news', async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'en';
    try {
      const data = await fetchIndiaNews(category, lang);
      return res.json(data);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to retrieve live India news right now.',
      });
    }
  });

  app.get('/api/intelligence/gujarat-news', async (req, res) => {
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'en';
    try {
      const data = await fetchGujaratNews(filter, lang);
      return res.json(data);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to retrieve live Gujarat news right now.',
      });
    }
  });

  app.get('/api/intelligence/weather', async (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lon = req.query.lon !== undefined ? Number(req.query.lon) : undefined;
    try {
      const data = await fetchLiveWeather(
        Number.isFinite(lat) && Number.isFinite(lon)
          ? { lat, lon, city }
          : city || 'vadodara',
      );
      return res.json(data);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to retrieve live weather telemetry.',
      });
    }
  });

  // 11. Authorized Public-Domain / Creative Commons Devotional Audio Catalog & Proxy Stream
  app.get('/api/audio/devotional', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const catalog = await searchAuthorizedDevotionalAudio(q);
      return res.json(catalog);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to query open-licensed audio archive.',
      });
    }
  });

  app.get('/api/audio/stream', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const file = typeof req.query.file === 'string' ? req.query.file.trim() : '';

    if (
      !id ||
      !file ||
      !/^[a-zA-Z0-9._-]+$/.test(id) ||
      file.includes('..') ||
      !/^[a-zA-Z0-9._\-\s()]+\.(mp3|ogg|m4a|wav)$/i.test(file)
    ) {
      return res.status(400).json({ error: 'Invalid audio track identifier or filename.' });
    }

    const upstreamUrl = `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(file)}`;
    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const headers: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }
      const upstream = await fetch(upstreamUrl, { headers, signal: controller.signal });
      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status).json({ error: `Audio source returned HTTP ${upstream.status}` });
      }

      res.status(upstream.status);
      const copyHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
      for (const h of copyHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }

      if (!upstream.body) {
        return res.end();
      }
      const { Readable } = await import('stream');
      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
      return;
    } catch (err) {
      if (!res.headersSent) {
        return res.status(502).json({
          error: err instanceof Error ? err.message : 'Unable to stream audio track.',
        });
      }
      return res.end();
    }
  });

  // Global error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}

async function start() {
  const app = await createServerApp();
  const server = http.createServer(app);

  // WebSocket Server for Gemini Live API Voice
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
    if (reqUrl.pathname === '/api/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, reqUrl);
      });
    } else if (process.env.NODE_ENV === 'production') {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, reqUrl: URL) => {
    const creds = configStore.getActiveCredentials();
    if (!creds) {
      ws.send(JSON.stringify({ type: 'error', message: 'Gemini API key is not configured.' }));
      ws.close();
      return;
    }
    const prefs = dataStore.getAll().preferences;
    const voice = reqUrl.searchParams.get('voice') || prefs.voiceName || 'Charon';
    const langParam = reqUrl.searchParams.get('lang');
    const lang = parseVoiceLanguage(langParam || prefs.voiceLanguage);

    dataStore.pushFeed('ai', 'Live Voice Session Started', `Connected using voice ${voice} (${lang}).`);
    await attachLiveVoiceBridge(ws, creds.apiKey, voice, lang);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`J.A.R.V.I.S. CLASSIC Command Center listening on http://0.0.0.0:${PORT}`);
  });
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMainModule) {
  start().catch((err) => {
    console.error('Failed to start J.A.R.V.I.S. CLASSIC server:', err);
    process.exit(1);
  });
}
