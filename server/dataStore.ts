import fs from 'fs';
import path from 'path';
import { DEFAULT_VOICE_PROFILE_ID } from '../src/config/profiles.ts';
import { DEFAULT_THEME_ID, DEFAULT_VISUALIZATION_SETTINGS, resolveThemeById } from '../src/config/themes.ts';
import type {
  AgentId,
  AgentInfo,
  AgentStatus,
  CalendarEvent,
  ConversationThread,
  IntelligenceEvent,
  JarvisDataBundle,
  JarvisTask,
  KnowledgeEntry,
  MemoryItem,
  UserPreferences,
  WorkflowPipeline,
} from '../src/types/jarvis.ts';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createInitialData(): JarvisDataBundle {
  const today = todayIsoDate();
  const now = new Date().toISOString();

  return {
    tasks: [
      {
        id: 'task-1',
        title: 'Initialize Neural Core & API Verification',
        description: 'Verify encrypted Gemini API bridge and model responsiveness.',
        startTime: '09:00',
        status: 'completed',
        progress: 100,
        priority: 'high',
        assignedAgent: 'system',
        createdAt: now,
      },
      {
        id: 'task-2',
        title: 'Index Personal Knowledge & Memory',
        description: 'Review saved user preferences and active project notes.',
        startTime: '11:30',
        status: 'in_progress',
        progress: 65,
        priority: 'medium',
        assignedAgent: 'memory',
        createdAt: now,
      },
      {
        id: 'task-3',
        title: 'Daily Intelligence & Task Briefing',
        description: 'Synthesize schedule priorities and pending engineering tasks.',
        startTime: '16:00',
        status: 'pending',
        progress: 0,
        priority: 'medium',
        assignedAgent: 'task',
        createdAt: now,
      },
    ],
    events: [
      {
        id: 'evt-1',
        title: 'Morning Command Briefing',
        date: today,
        startTime: '09:30',
        endTime: '10:00',
        category: 'mission',
        notes: 'Review priority goals and agent assignments.',
      },
      {
        id: 'evt-2',
        title: 'Deep Engineering Focus Block',
        date: today,
        startTime: '14:00',
        endTime: '16:00',
        category: 'focus',
        notes: 'Use Coding Agent for architecture review and prototyping.',
      },
    ],
    memories: [
      {
        id: 'mem-1',
        category: 'preference',
        title: 'Primary Operator Profile',
        content:
          'Creator & Primary User: Anant Prajapati (Anant Media Creative). Prefers concise, high-signal technical answers and supports English, Hindi, and Gujarati.',
        createdAt: now,
      },
      {
        id: 'mem-2',
        category: 'task',
        title: 'Active Command Center Workspace',
        content:
          'Operating J.A.R.V.I.S. CLASSIC Personal AI Command Center with 3D AI Face / Particle Orb, Trilingual Voice Engine, Gesture Control, and Desktop Companion.',
        createdAt: now,
      },
    ],
    knowledge: [
      {
        id: 'kb-1',
        title: 'Anant Media Creative Architecture Standards',
        tags: ['architecture', 'standards', 'security'],
        content:
          'All AI keys remain encrypted on the server. Web gestures control the local browser workspace; system-wide OS automation requires the Desktop Companion with allowlisted execution.',
        updatedAt: now,
      },
    ],
    conversations: [],
    workflows: [
      {
        id: 'wf-1',
        name: 'Research & Executive Briefing',
        description:
          'Research Agent gathers structured insights, Task Agent turns them into action items, Memory Agent logs key takeaways.',
        steps: [
          {
            id: 'wf-1-s1',
            agentId: 'research',
            instruction:
              'Summarize the most important current engineering practices for building resilient multimodal AI applications.',
          },
          {
            id: 'wf-1-s2',
            agentId: 'task',
            instruction:
              'Convert the research findings into 3 concrete, prioritized action items.',
          },
          {
            id: 'wf-1-s3',
            agentId: 'memory',
            instruction:
              'Extract a 2-sentence permanent memory summary of the briefing.',
          },
        ],
        status: 'ready',
      },
      {
        id: 'wf-2',
        name: 'Code Audit & Optimization Pipeline',
        description:
          'Coding Agent analyzes an architectural requirement and System Agent evaluates runtime and security trade-offs.',
        steps: [
          {
            id: 'wf-2-s1',
            agentId: 'coding',
            instruction:
              'Draft a clean TypeScript interface and validation checklist for a real-time WebSocket command router.',
          },
          {
            id: 'wf-2-s2',
            agentId: 'system',
            instruction:
              'Identify latency bottlenecks and security hardening checks for the proposed router.',
          },
        ],
        status: 'ready',
      },
    ],
    feed: [
      {
        id: 'feed-1',
        type: 'system',
        title: 'J.A.R.V.I.S. CLASSIC Core Initialized',
        detail: 'Command Center runtime ready. Waiting for active mission directives.',
        timestamp: now,
        read: false,
      },
    ],
    preferences: {
      userName: 'Anant Prajapati',
      userEmail: 'mranantprajapati93@gmail.com',
      voiceLanguage: 'auto',
      voiceName: 'Charon',
      voiceProfileId: DEFAULT_VOICE_PROFILE_ID,
      preferredMicDeviceId: null,
      voiceReplyEnabled: true,
      volume: 0.9,
      voiceSensitivity: 1.0,
      continuousVoice: false,
      gestureEnabled: false,
      gestureSensitivity: 1.35,
      gestureSettings: {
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
      },
      assistantProfileId: 'jarvis-classic',
      customProfileName: 'JARVIS Custom',
      customProfilePersonality:
        'You are a customized personal AI assistant tailored to Anant Prajapati. Be helpful, insightful, and precise.',
      customProfileStyle: 'Adaptive & clear',
      themeId: DEFAULT_THEME_ID,
      visualization: { ...DEFAULT_VISUALIZATION_SETTINGS },
      companionUrl: 'http://127.0.0.1:4789',
      companionPermissions: {
        allowLaunchApps: true,
        allowCloseApps: false,
        allowWindowControl: true,
        allowInputAutomation: false,
        allowBrowserNav: true,
        allowSystemSettings: true,
        allowSystemPower: true,
      },
    },
    agents: [
      {
        id: 'coding',
        name: 'Coding Agent',
        role: 'Software Architect & Debugger',
        capability:
          'Generates production TypeScript/Python/React code, reviews architecture, and diagnoses bugs via Gemini.',
        status: 'Standby',
      },
      {
        id: 'research',
        name: 'Research Agent',
        role: 'Grounded Intelligence Analyst',
        capability:
          'Synthesizes technical research, compares solutions, and uses Google Search grounding when enabled.',
        status: 'Standby',
      },
      {
        id: 'memory',
        name: 'Memory Agent',
        role: 'Context & Recall Curator',
        capability:
          'Extracts structured facts from conversations, manages long-term user memories, and retrieves relevant context.',
        status: 'Standby',
      },
      {
        id: 'browser',
        name: 'Browser Agent',
        role: 'Web & URL Context Analyst',
        capability:
          'Reads and summarizes public web pages via Gemini URL Context and prepares structured browser insights.',
        status: 'Standby',
      },
      {
        id: 'task',
        name: 'Task Agent',
        role: 'Mission & Schedule Planner',
        capability:
          'Breaks objectives into actionable tasks, estimates timelines, and schedules Mission Timeline entries.',
        status: 'Standby',
      },
      {
        id: 'system',
        name: 'System Agent',
        role: 'Diagnostics & Security Monitor',
        capability:
          'Monitors host CPU/RAM/disk/network telemetry, verifies API health, and audits workspace diagnostics.',
        status: 'Standby',
      },
    ],
  };
}

export class DataStore {
  private filePath: string;
  private data: JarvisDataBundle;

  constructor(filePath = path.resolve(process.cwd(), '.jarvis-data/store.json')) {
    this.filePath = filePath;
    this.data = this.load();
  }

  private load(): JarvisDataBundle {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<JarvisDataBundle>;
        const defaults = createInitialData();
        const mergedPrefs = parsed.preferences
          ? {
              ...defaults.preferences,
              ...parsed.preferences,
              themeId: parsed.preferences.themeId
                ? resolveThemeById(parsed.preferences.themeId).id.startsWith('classic-') ||
                  parsed.preferences.themeId.startsWith('custom-')
                  ? parsed.preferences.themeId
                  : resolveThemeById(parsed.preferences.themeId).id
                : defaults.preferences.themeId,
              visualization: {
                ...defaults.preferences.visualization,
                ...(parsed.preferences.visualization ?? {}),
              },
              gestureSettings: {
                ...defaults.preferences.gestureSettings,
                ...(parsed.preferences.gestureSettings ?? {}),
                calibration: {
                  ...defaults.preferences.gestureSettings.calibration,
                  ...(parsed.preferences.gestureSettings?.calibration ?? {}),
                },
              },
              companionPermissions: {
                ...defaults.preferences.companionPermissions,
                ...(parsed.preferences.companionPermissions ?? {}),
              },
            }
          : defaults.preferences;

        return {
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
          events: Array.isArray(parsed.events) ? parsed.events : defaults.events,
          memories: Array.isArray(parsed.memories) ? parsed.memories : defaults.memories,
          knowledge: Array.isArray(parsed.knowledge) ? parsed.knowledge : defaults.knowledge,
          conversations: Array.isArray(parsed.conversations)
            ? parsed.conversations
            : defaults.conversations,
          workflows: Array.isArray(parsed.workflows) ? parsed.workflows : defaults.workflows,
          feed: Array.isArray(parsed.feed) ? parsed.feed : defaults.feed,
          preferences: mergedPrefs,
          agents:
            Array.isArray(parsed.agents) && parsed.agents.length === 6
              ? parsed.agents
              : defaults.agents,
        };
      } catch {
        return createInitialData();
      }
    }
    const initial = createInitialData();
    this.persist(initial);
    return initial;
  }

  private persist(next: JarvisDataBundle = this.data): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  public getAll(): JarvisDataBundle {
    return this.data;
  }

  public pushFeed(type: IntelligenceEvent['type'], title: string, detail: string): IntelligenceEvent {
    const item: IntelligenceEvent = {
      id: `feed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      title,
      detail,
      timestamp: new Date().toISOString(),
      read: false,
    };
    this.data.feed = [item, ...this.data.feed].slice(0, 60);
    this.persist();
    return item;
  }

  public markFeedRead(): IntelligenceEvent[] {
    this.data.feed = this.data.feed.map((item) => ({ ...item, read: true }));
    this.persist();
    return this.data.feed;
  }

  public addTask(input: Omit<JarvisTask, 'id' | 'createdAt'>): JarvisTask {
    const task: JarvisTask = {
      ...input,
      id: `task-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    this.data.tasks = [task, ...this.data.tasks];
    this.pushFeed('task', 'Task Created', `${task.title} scheduled for ${task.startTime}`);
    this.persist();
    return task;
  }

  public updateTask(id: string, patch: Partial<JarvisTask>): JarvisTask | null {
    const idx = this.data.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const updated = { ...this.data.tasks[idx], ...patch };
    if (updated.status === 'completed') updated.progress = 100;
    this.data.tasks[idx] = updated;
    this.pushFeed('task', 'Task Updated', `${updated.title} (${updated.status.replace('_', ' ')})`);
    this.persist();
    return updated;
  }

  public deleteTask(id: string): boolean {
    const prev = this.data.tasks.length;
    this.data.tasks = this.data.tasks.filter((t) => t.id !== id);
    if (this.data.tasks.length !== prev) {
      this.persist();
      return true;
    }
    return false;
  }

  public addEvent(input: Omit<CalendarEvent, 'id'>): CalendarEvent {
    const evt: CalendarEvent = { ...input, id: `evt-${Date.now()}` };
    this.data.events = [...this.data.events, evt].sort((a, b) =>
      `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`),
    );
    this.pushFeed('system', 'Calendar Updated', `${evt.title} on ${evt.date} at ${evt.startTime}`);
    this.persist();
    return evt;
  }

  public deleteEvent(id: string): boolean {
    const prev = this.data.events.length;
    this.data.events = this.data.events.filter((e) => e.id !== id);
    if (this.data.events.length !== prev) {
      this.persist();
      return true;
    }
    return false;
  }

  public addMemory(input: Omit<MemoryItem, 'id' | 'createdAt'>): MemoryItem {
    const mem: MemoryItem = {
      ...input,
      id: `mem-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    this.data.memories = [mem, ...this.data.memories];
    this.pushFeed('ai', 'Memory Stored', `${mem.title} (${mem.category})`);
    this.persist();
    return mem;
  }

  public deleteMemory(id: string): boolean {
    const prev = this.data.memories.length;
    this.data.memories = this.data.memories.filter((m) => m.id !== id);
    if (this.data.memories.length !== prev) {
      this.persist();
      return true;
    }
    return false;
  }

  public addKnowledge(input: Omit<KnowledgeEntry, 'id' | 'updatedAt'>): KnowledgeEntry {
    const entry: KnowledgeEntry = {
      ...input,
      id: `kb-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    this.data.knowledge = [entry, ...this.data.knowledge];
    this.pushFeed('ai', 'Knowledge Entry Added', entry.title);
    this.persist();
    return entry;
  }

  public deleteKnowledge(id: string): boolean {
    const prev = this.data.knowledge.length;
    this.data.knowledge = this.data.knowledge.filter((k) => k.id !== id);
    if (this.data.knowledge.length !== prev) {
      this.persist();
      return true;
    }
    return false;
  }

  public upsertConversation(thread: ConversationThread): ConversationThread {
    const idx = this.data.conversations.findIndex((c) => c.id === thread.id);
    if (idx === -1) {
      this.data.conversations = [thread, ...this.data.conversations];
    } else {
      this.data.conversations[idx] = thread;
    }
    this.persist();
    return thread;
  }

  public deleteConversation(id: string): boolean {
    const prev = this.data.conversations.length;
    this.data.conversations = this.data.conversations.filter((c) => c.id !== id);
    if (this.data.conversations.length !== prev) {
      this.persist();
      return true;
    }
    return false;
  }

  public clearConversations(): void {
    this.data.conversations = [];
    this.pushFeed(
      'system',
      'Conversation History Cleared',
      'All stored conversation threads were removed.',
    );
    this.persist();
  }

  public setAgentStatus(id: AgentId, status: AgentStatus, lastSummary?: string): AgentInfo | null {
    const agent = this.data.agents.find((a) => a.id === id);
    if (!agent) return null;
    agent.status = status;
    if (lastSummary !== undefined) {
      agent.lastSummary = lastSummary;
      agent.lastRunAt = new Date().toISOString();
    }
    this.persist();
    return agent;
  }

  public syncAgentsAvailability(isGeminiReady: boolean): AgentInfo[] {
    this.data.agents = this.data.agents.map((agent) => {
      if (!isGeminiReady) {
        return { ...agent, status: 'Error' };
      }
      if (agent.status === 'Error') {
        return { ...agent, status: 'Standby' };
      }
      return agent;
    });
    this.persist();
    return this.data.agents;
  }

  public addWorkflow(input: Omit<WorkflowPipeline, 'id' | 'status'>): WorkflowPipeline {
    const wf: WorkflowPipeline = {
      ...input,
      id: `wf-${Date.now()}`,
      status: 'ready',
    };
    this.data.workflows = [wf, ...this.data.workflows];
    this.pushFeed('system', 'Workflow Created', wf.name);
    this.persist();
    return wf;
  }

  public updateWorkflow(id: string, patch: Partial<WorkflowPipeline>): WorkflowPipeline | null {
    const idx = this.data.workflows.findIndex((w) => w.id === id);
    if (idx === -1) return null;
    this.data.workflows[idx] = { ...this.data.workflows[idx], ...patch };
    this.persist();
    return this.data.workflows[idx];
  }

  public deleteWorkflow(id: string): boolean {
    const prev = this.data.workflows.length;
    this.data.workflows = this.data.workflows.filter((w) => w.id !== id);
    if (this.data.workflows.length !== prev) {
      this.persist();
      return true;
    }
    return false;
  }

  public updatePreferences(patch: Partial<UserPreferences>): UserPreferences {
    this.data.preferences = {
      ...this.data.preferences,
      ...patch,
      visualization: patch.visualization
        ? {
            ...this.data.preferences.visualization,
            ...patch.visualization,
          }
        : this.data.preferences.visualization,
      companionPermissions: patch.companionPermissions
        ? {
            ...this.data.preferences.companionPermissions,
            ...patch.companionPermissions,
          }
        : this.data.preferences.companionPermissions,
      gestureSettings: patch.gestureSettings
        ? {
            ...this.data.preferences.gestureSettings,
            ...patch.gestureSettings,
            calibration: patch.gestureSettings.calibration
              ? {
                  ...this.data.preferences.gestureSettings.calibration,
                  ...patch.gestureSettings.calibration,
                }
              : this.data.preferences.gestureSettings.calibration,
          }
        : this.data.preferences.gestureSettings,
    };
    this.persist();
    return this.data.preferences;
  }
}

export const dataStore = new DataStore();
