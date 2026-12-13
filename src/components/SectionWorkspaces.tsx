import {
  BookOpen,
  Bot,
  Brain,
  Calendar as CalendarIcon,
  CheckCircle2,
  Cpu,
  GitBranch,
  Globe,
  Hand,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  Wrench,
} from 'lucide-react';
import React, { useState } from 'react';
import type {
  AgentId,
  ChatMessage,
  ConfigStatusResponse,
  GeminiModelId,
  GestureSettings,
  JarvisDataBundle,
  NavSection,
  WorkflowStep,
} from '../types/jarvis';

interface SectionWorkspacesProps {
  section: Exclude<
    NavSection,
    | 'command-center'
    | 'video-studio'
    | 'india-news'
    | 'gujarat-news'
    | 'weather'
    | 'system-monitor'
    | 'music-center'
    | 'commands'
  >;
  configStatus: ConfigStatusResponse;
  data: JarvisDataBundle;
  messages: ChatMessage[];
  activeAgent: AgentId | null;
  onSelectAgent: (id: AgentId | null) => void;
  onSendPrompt: (opts: {
    prompt: string;
    agentId?: AgentId;
    useSearchGrounding?: boolean;
    urls?: string[];
    thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
    model?: GeminiModelId;
  }) => Promise<void>;
  onSpeakText: (text: string) => void;
  onSaveConversation: () => Promise<void>;
  onLoadConversation: (msgs: ChatMessage[], title: string) => void;
  onDeleteConversation: (id: string) => Promise<void>;
  onCreateTask: (input: {
    title: string;
    description: string;
    startTime: string;
    priority: 'low' | 'medium' | 'high';
    assignedAgent: AgentId;
  }) => Promise<void>;
  onUpdateTask: (id: string, status: 'pending' | 'in_progress' | 'completed') => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onCreateEvent: (input: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: 'mission' | 'meeting' | 'focus' | 'reminder';
    notes: string;
  }) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onCreateMemory: (input: {
    category: 'conversation' | 'preference' | 'task';
    title: string;
    content: string;
  }) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onCreateKnowledge: (input: { title: string; tags: string[]; content: string }) => Promise<void>;
  onDeleteKnowledge: (id: string) => Promise<void>;
  onCreateWorkflow: (input: {
    name: string;
    description: string;
    steps: WorkflowStep[];
  }) => Promise<void>;
  onRunWorkflow: (id: string) => Promise<void>;
  onDeleteWorkflow: (id: string) => Promise<void>;
  gestureEnabled: boolean;
  gestureSettings: GestureSettings;
  airKeyboardOpen: boolean;
  gestureRuntimeStatus: {
    leftHandActive: boolean;
    rightHandActive: boolean;
    gestureLabel: string;
  };
  onToggleGesture: (val: boolean) => void;
  onUpdateGestureSettings: (patch: Partial<GestureSettings>) => void;
  onToggleAirKeyboard: () => void;
  onRecalibrateGestures: () => void;
  onResetGestureSettings: () => void;
}

export const SectionWorkspaces: React.FC<SectionWorkspacesProps> = ({
  section,
  configStatus,
  data,
  messages,
  activeAgent,
  onSelectAgent,
  onSendPrompt,
  onSpeakText,
  onSaveConversation,
  onLoadConversation,
  onDeleteConversation,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onCreateEvent,
  onDeleteEvent,
  onCreateMemory,
  onDeleteMemory,
  onCreateKnowledge,
  onDeleteKnowledge,
  onCreateWorkflow,
  onRunWorkflow,
  onDeleteWorkflow,
  gestureEnabled,
  gestureSettings,
  airKeyboardOpen,
  gestureRuntimeStatus,
  onToggleGesture,
  onUpdateGestureSettings,
  onToggleAirKeyboard,
  onRecalibrateGestures,
  onResetGestureSettings,
}) => {
  // AI Core Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [useSearch, setUseSearch] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [thinkingLevel, setThinkingLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskTime, setTaskTime] = useState('14:00');
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [taskAgent, setTaskAgent] = useState<AgentId>('task');

  // Event form
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evtStart, setEvtStart] = useState('10:00');
  const [evtEnd, setEvtEnd] = useState('11:00');
  const [evtCat, setEvtCat] = useState<'mission' | 'meeting' | 'focus' | 'reminder'>('mission');
  const [evtNotes, setEvtNotes] = useState('');

  // Memory form
  const [memCategory, setMemCategory] = useState<'conversation' | 'preference' | 'task'>('preference');
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [memFilter, setMemFilter] = useState('');

  // Knowledge form
  const [kbTitle, setKbTitle] = useState('');
  const [kbTags, setKbTags] = useState('');
  const [kbContent, setKbContent] = useState('');

  // Workflow form
  const [wfName, setWfName] = useState('');
  const [wfDesc, setWfDesc] = useState('');
  const [wfStepAgent, setWfStepAgent] = useState<AgentId>('research');
  const [wfStepPrompt, setWfStepPrompt] = useState('');
  const [runningWfId, setRunningWfId] = useState<string | null>(null);

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const text = chatInput.trim();
    setChatInput('');
    setChatLoading(true);
    try {
      await onSendPrompt({
        prompt: text,
        agentId: activeAgent ?? undefined,
        useSearchGrounding: useSearch,
        urls: urlInput.trim() ? [urlInput.trim()] : undefined,
        thinkingLevel,
      });
    } finally {
      setChatLoading(false);
    }
  };

  if (section === 'ai-core') {
    return (
      <div className="hud-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 pb-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-cyan-300" />
            <div>
              <h2 className="text-base font-display font-bold text-white">AI Core Console</h2>
              <p className="text-xs font-mono text-slate-400">
                Model: {configStatus.model}
                {activeAgent ? ` · Active Agent: ${activeAgent.toUpperCase()}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={thinkingLevel}
              onChange={(e) => setThinkingLevel(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}
              aria-label="Reasoning depth"
              className="px-2.5 py-1.5 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-cyan-200"
            >
              <option value="LOW">Reasoning: Fast (Low)</option>
              <option value="MEDIUM">Reasoning: Balanced</option>
              <option value="HIGH">Reasoning: Deep (High)</option>
            </select>

            <button
              type="button"
              onClick={() => setUseSearch((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                useSearch
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-[#050E24] border-cyan-500/25 text-slate-300'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Search Grounding
            </button>

            <button
              type="button"
              onClick={() => void onSaveConversation()}
              disabled={messages.length === 0}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-slate-950 disabled:opacity-40 cursor-pointer"
            >
              Save Thread
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="min-h-[340px] max-h-[50vh] overflow-y-auto hud-scrollbar space-y-3 pr-1">
          {messages.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
              <Sparkles className="h-8 w-8 text-cyan-400/70" />
              <p className="text-sm text-slate-300">
                JARVIS AI Core is ready. Ask in English, Hindi, or Gujarati, or assign an agent.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`p-3.5 rounded-xl border text-sm ${
                  m.role === 'user'
                    ? 'bg-[#0A1A3F] border-cyan-400/30 ml-8 text-white'
                    : 'bg-[#050D22] border-cyan-500/20 mr-8 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-mono text-cyan-300">
                    {m.role === 'user'
                      ? data.preferences.userName.toUpperCase()
                      : `JARVIS ${m.agentId ? `(${m.agentId.toUpperCase()})` : ''}`}
                  </span>
                  <div className="flex items-center gap-2">
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => onSpeakText(m.content)}
                        title="Read aloud"
                        className="text-cyan-300 hover:text-cyan-200 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="text-[10px] font-mono text-slate-500">
                      {new Date(m.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
                <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
              </div>
            ))
          )}
        </div>

        {/* Optional URL Context + Prompt Input */}
        <form onSubmit={handleChatSubmit} className="space-y-2 pt-2 border-t border-cyan-500/20">
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Optional URL for Browser/URL context (https://...)"
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-[#050E24] border border-cyan-500/25 text-xs text-white placeholder:text-slate-500"
            />
            {activeAgent && (
              <button
                type="button"
                onClick={() => onSelectAgent(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
              >
                Clear Agent ({activeAgent})
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Enter directive for JARVIS AI Core..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#050E24] border border-cyan-500/35 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || chatLoading}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm disabled:opacity-45 flex items-center gap-2 cursor-pointer"
            >
              {chatLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Execute
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (section === 'agents') {
    return (
      <div className="hud-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-cyan-500/20 pb-3">
          <Bot className="h-5 w-5 text-cyan-300" />
          <div>
            <h2 className="text-base font-display font-bold text-white">Autonomous Agent Hub</h2>
            <p className="text-xs text-slate-400">
              Select an agent to route prompts in AI Core with specialized capabilities.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.agents.map((agent) => (
            <div
              key={agent.id}
              className="p-4 rounded-xl bg-[#050E24] border border-cyan-500/25 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">{agent.name}</h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/30 text-cyan-300">
                    {agent.status}
                  </span>
                </div>
                <div className="text-xs font-mono text-cyan-300/80 mt-0.5">{agent.role}</div>
                <p className="text-xs text-slate-400 mt-2">{agent.capability}</p>
                {agent.lastSummary && (
                  <p className="mt-2 p-2 rounded bg-[#030816] text-[11px] text-slate-300 line-clamp-2">
                    Last output: {agent.lastSummary}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSelectAgent(agent.id)}
                className="w-full py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-xs font-semibold text-cyan-200 cursor-pointer"
              >
                Open in AI Core
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'tasks') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!taskTitle.trim()) return;
            await onCreateTask({
              title: taskTitle.trim(),
              description: taskDesc.trim(),
              startTime: taskTime,
              priority: taskPriority,
              assignedAgent: taskAgent,
            });
            setTaskTitle('');
            setTaskDesc('');
          }}
          className="hud-panel rounded-2xl p-4 space-y-3 h-fit"
        >
          <h2 className="text-sm font-mono font-semibold text-cyan-200 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            CREATE NEW TASK
          </h2>
          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task title..."
            required
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <textarea
            value={taskDesc}
            onChange={(e) => setTaskDesc(e.target.value)}
            placeholder="Task objective..."
            rows={3}
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={taskTime}
              onChange={(e) => setTaskTime(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as 'low' | 'medium' | 'high')}
              className="px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
            </select>
          </div>
          <select
            value={taskAgent}
            onChange={(e) => setTaskAgent(e.target.value as AgentId)}
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
          >
            {data.agents.map((a) => (
              <option key={a.id} value={a.id}>
                Assign: {a.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Add to Mission Timeline
          </button>
        </form>

        <div className="lg:col-span-2 hud-panel rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-mono font-semibold text-cyan-200">
            TASK REGISTRY ({data.tasks.length})
          </h2>
          <div className="space-y-2.5">
            {data.tasks.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-xl bg-[#050E24] border border-cyan-500/20 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateTask(t.id, t.status === 'completed' ? 'pending' : 'completed')
                      }
                      className="cursor-pointer"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          t.status === 'completed' ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      />
                    </button>
                    <span
                      className={`text-sm font-medium ${
                        t.status === 'completed' ? 'line-through text-slate-400' : 'text-white'
                      }`}
                    >
                      {t.title}
                    </span>
                    <span className="text-[10px] font-mono text-cyan-300">
                      {t.startTime} · {t.assignedAgent}
                    </span>
                  </div>
                  {t.description && <p className="text-xs text-slate-400 mt-1">{t.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteTask(t.id)}
                  aria-label="Delete task"
                  className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'calendar') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!evtTitle.trim()) return;
            await onCreateEvent({
              title: evtTitle.trim(),
              date: evtDate,
              startTime: evtStart,
              endTime: evtEnd,
              category: evtCat,
              notes: evtNotes.trim(),
            });
            setEvtTitle('');
            setEvtNotes('');
          }}
          className="hud-panel rounded-2xl p-4 space-y-3 h-fit"
        >
          <h2 className="text-sm font-mono font-semibold text-cyan-200 flex items-center gap-2">
            <CalendarIcon className="h-4 w-4" />
            SCHEDULE EVENT
          </h2>
          <input
            type="text"
            value={evtTitle}
            onChange={(e) => setEvtTitle(e.target.value)}
            placeholder="Event title..."
            required
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <input
            type="date"
            value={evtDate}
            onChange={(e) => setEvtDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={evtStart}
              onChange={(e) => setEvtStart(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
            />
            <input
              type="time"
              value={evtEnd}
              onChange={(e) => setEvtEnd(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
            />
          </div>
          <select
            value={evtCat}
            onChange={(e) =>
              setEvtCat(e.target.value as 'mission' | 'meeting' | 'focus' | 'reminder')
            }
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
          >
            <option value="mission">Mission</option>
            <option value="meeting">Meeting</option>
            <option value="focus">Focus Block</option>
            <option value="reminder">Reminder</option>
          </select>
          <textarea
            value={evtNotes}
            onChange={(e) => setEvtNotes(e.target.value)}
            placeholder="Notes..."
            rows={2}
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Add Event
          </button>
        </form>

        <div className="lg:col-span-2 hud-panel rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-mono font-semibold text-cyan-200">
            SCHEDULE & TIMELINE ({data.events.length})
          </h2>
          <div className="space-y-2.5">
            {data.events.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-xl bg-[#050E24] border border-cyan-500/20 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{ev.title}</div>
                  <div className="text-xs font-mono text-cyan-300 mt-0.5">
                    {ev.date} · {ev.startTime} - {ev.endTime} · {ev.category}
                  </div>
                  {ev.notes && <p className="text-xs text-slate-400 mt-1">{ev.notes}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteEvent(ev.id)}
                  aria-label="Delete event"
                  className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'memory') {
    const visibleMemories = data.memories.filter(
      (m) =>
        !memFilter.trim() ||
        m.title.toLowerCase().includes(memFilter.toLowerCase()) ||
        m.content.toLowerCase().includes(memFilter.toLowerCase()),
    );

    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!memTitle.trim() || !memContent.trim()) return;
            await onCreateMemory({
              category: memCategory,
              title: memTitle.trim(),
              content: memContent.trim(),
            });
            setMemTitle('');
            setMemContent('');
          }}
          className="hud-panel rounded-2xl p-4 space-y-3 h-fit"
        >
          <h2 className="text-sm font-mono font-semibold text-cyan-200 flex items-center gap-2">
            <Brain className="h-4 w-4" />
            STORE MEMORY
          </h2>
          <select
            value={memCategory}
            onChange={(e) =>
              setMemCategory(e.target.value as 'conversation' | 'preference' | 'task')
            }
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
          >
            <option value="preference">User Preference</option>
            <option value="conversation">Conversation Memory</option>
            <option value="task">Task Memory</option>
          </select>
          <input
            type="text"
            value={memTitle}
            onChange={(e) => setMemTitle(e.target.value)}
            placeholder="Memory title..."
            required
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <textarea
            value={memContent}
            onChange={(e) => setMemContent(e.target.value)}
            placeholder="Details JARVIS should remember..."
            rows={4}
            required
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Save to Memory
          </button>
        </form>

        <div className="lg:col-span-2 hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-mono font-semibold text-cyan-200">
              STORED MEMORIES ({visibleMemories.length})
            </h2>
            <input
              type="search"
              value={memFilter}
              onChange={(e) => setMemFilter(e.target.value)}
              placeholder="Filter memories..."
              className="px-3 py-1.5 rounded-lg bg-[#050E24] border border-cyan-500/25 text-xs text-white"
            />
          </div>
          <div className="space-y-2.5">
            {visibleMemories.map((m) => (
              <div
                key={m.id}
                className="p-3.5 rounded-xl bg-[#050E24] border border-cyan-500/20 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-cyan-300 uppercase">
                      {m.category}
                    </span>
                    <span className="text-sm font-semibold text-white">{m.title}</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{m.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteMemory(m.id)}
                  aria-label="Delete memory"
                  className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'conversations') {
    return (
      <div className="hud-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-cyan-300" />
            <h2 className="text-base font-display font-bold text-white">
              Saved Conversations ({data.conversations.length})
            </h2>
          </div>
        </div>

        {data.conversations.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">
            No saved conversation threads yet. Chat in AI Core and click "Save Thread".
          </p>
        ) : (
          <div className="space-y-3">
            {data.conversations.map((conv) => (
              <div
                key={conv.id}
                className="p-4 rounded-xl bg-[#050E24] border border-cyan-500/25 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-white">{conv.title}</div>
                  <div className="text-xs font-mono text-slate-400 mt-0.5">
                    {conv.messages.length} messages · Updated{' '}
                    {new Date(conv.updatedAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadConversation(conv.messages, conv.title)}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-xs text-cyan-200 cursor-pointer"
                  >
                    Resume in AI Core
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteConversation(conv.id)}
                    aria-label="Delete conversation"
                    className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'knowledge-base') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!kbTitle.trim() || !kbContent.trim()) return;
            await onCreateKnowledge({
              title: kbTitle.trim(),
              tags: kbTags
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              content: kbContent.trim(),
            });
            setKbTitle('');
            setKbTags('');
            setKbContent('');
          }}
          className="hud-panel rounded-2xl p-4 space-y-3 h-fit"
        >
          <h2 className="text-sm font-mono font-semibold text-cyan-200 flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            ADD KNOWLEDGE ENTRY
          </h2>
          <input
            type="text"
            value={kbTitle}
            onChange={(e) => setKbTitle(e.target.value)}
            placeholder="Document or rule title..."
            required
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <input
            type="text"
            value={kbTags}
            onChange={(e) => setKbTags(e.target.value)}
            placeholder="Tags (comma-separated)..."
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
          />
          <textarea
            value={kbContent}
            onChange={(e) => setKbContent(e.target.value)}
            placeholder="Knowledge content injected into JARVIS context..."
            rows={5}
            required
            className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Save Entry
          </button>
        </form>

        <div className="lg:col-span-2 hud-panel rounded-2xl p-4 space-y-3">
          <h2 className="text-sm font-mono font-semibold text-cyan-200">
            KNOWLEDGE BASE ({data.knowledge.length})
          </h2>
          <div className="space-y-2.5">
            {data.knowledge.map((entry) => (
              <div
                key={entry.id}
                className="p-3.5 rounded-xl bg-[#050E24] border border-cyan-500/20 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{entry.title}</div>
                  {entry.tags.length > 0 && (
                    <div className="text-[11px] font-mono text-cyan-300 mt-0.5">
                      {entry.tags.join(' · ')}
                    </div>
                  )}
                  <p className="text-xs text-slate-300 mt-1.5 whitespace-pre-wrap">
                    {entry.content}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteKnowledge(entry.id)}
                  aria-label="Delete knowledge entry"
                  className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'tools-skills') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Dedicated Air Gesture Control & Virtual Keyboard Studio */}
        <div className="xl:col-span-7 hud-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Hand className="h-5 w-5 hud-text-accent" />
              <div>
                <h2 className="text-base font-display font-bold text-white">
                  JARVIS Air Gesture Mouse & Virtual Keyboard
                </h2>
                <p className="text-xs text-slate-400">
                  Low-latency MediaPipe dual-hand tracking, closed-fist clicking, and floating Air Keyboard.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleAirKeyboard}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  airKeyboardOpen
                    ? 'hud-btn-primary border-transparent'
                    : 'bg-black/30 hud-border-subtle hud-text-accent'
                }`}
              >
                {airKeyboardOpen ? 'Hide Air Keyboard' : 'Open Air Keyboard'}
              </button>
              <button
                type="button"
                onClick={() => onToggleGesture(!gestureEnabled)}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  gestureEnabled
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 border border-slate-700'
                }`}
              >
                {gestureEnabled ? 'Camera Active' : 'Enable Camera'}
              </button>
            </div>
          </div>

          {/* Live Status Indicators */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            <div className="p-2.5 rounded-xl bg-[#050E24] border hud-border-subtle">
              <div className="text-[10px] text-slate-400">LEFT HAND</div>
              <div className={gestureRuntimeStatus.leftHandActive ? 'text-emerald-400 font-semibold mt-0.5' : 'text-slate-500 mt-0.5'}>
                {gestureRuntimeStatus.leftHandActive ? 'TRACKING' : 'IDLE'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#050E24] border hud-border-subtle">
              <div className="text-[10px] text-slate-400">RIGHT HAND</div>
              <div className={gestureRuntimeStatus.rightHandActive ? 'text-emerald-400 font-semibold mt-0.5' : 'text-slate-500 mt-0.5'}>
                {gestureRuntimeStatus.rightHandActive ? 'TRACKING' : 'IDLE'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#050E24] border hud-border-subtle">
              <div className="text-[10px] text-slate-400">CURRENT GESTURE</div>
              <div className="hud-text-accent font-semibold truncate mt-0.5">
                {gestureEnabled ? gestureRuntimeStatus.gestureLabel : 'Paused'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#050E24] border hud-border-subtle">
              <div className="text-[10px] text-slate-400">CALIBRATION</div>
              <div className="text-slate-200 font-semibold mt-0.5">
                {gestureSettings.calibration.calibratedAt ? 'Calibrated' : 'Default'}
              </div>
            </div>
          </div>

          {/* Feature Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              ['gestureMouseEnabled', 'Enable Gesture Mouse'],
              ['fistClickEnabled', 'Enable Closed Fist Click'],
              ['airKeyboardEnabled', 'Enable Air Keyboard (2-Palm Hold)'],
              ['showCameraPreview', 'Camera Preview Overlay'],
              ['showHandLandmarks', 'Hand Landmark Skeleton'],
            ].map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#050E24] border hud-border-subtle cursor-pointer"
              >
                <span className="text-slate-200">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(gestureSettings[key as keyof GestureSettings])}
                  onChange={(e) =>
                    onUpdateGestureSettings({ [key]: e.target.checked } as Partial<GestureSettings>)
                  }
                  className="accent-cyan-400"
                />
              </label>
            ))}

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#050E24] border hud-border-subtle">
              <span className="text-slate-200">Air Typing Mode</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateGestureSettings({ keyboardHandMode: 'two-hand' })}
                  className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                    gestureSettings.keyboardHandMode === 'two-hand'
                      ? 'hud-btn-primary font-semibold'
                      : 'bg-black/30 text-slate-400'
                  }`}
                >
                  2-Hand
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateGestureSettings({ keyboardHandMode: 'single-hand' })}
                  className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                    gestureSettings.keyboardHandMode === 'single-hand'
                      ? 'hud-btn-primary font-semibold'
                      : 'bg-black/30 text-slate-400'
                  }`}
                >
                  1-Hand
                </button>
              </div>
            </div>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#050E24] border hud-border-subtle text-xs">
            <div>
              <div className="flex justify-between font-mono text-slate-300 mb-1">
                <span>Cursor Sensitivity</span>
                <span>{gestureSettings.cursorSensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.7"
                max="2.5"
                step="0.05"
                value={gestureSettings.cursorSensitivity}
                onChange={(e) =>
                  onUpdateGestureSettings({ cursorSensitivity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-slate-300 mb-1">
                <span>Gesture Sensitivity</span>
                <span>{gestureSettings.gestureSensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.7"
                max="1.4"
                step="0.05"
                value={gestureSettings.gestureSensitivity}
                onChange={(e) =>
                  onUpdateGestureSettings({ gestureSensitivity: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-slate-300 mb-1">
                <span>Click Delay (Debounce)</span>
                <span>{gestureSettings.clickDelayMs} ms</span>
              </div>
              <input
                type="range"
                min="250"
                max="1000"
                step="50"
                value={gestureSettings.clickDelayMs}
                onChange={(e) =>
                  onUpdateGestureSettings({ clickDelayMs: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-slate-300 mb-1">
                <span>Pinch Sensitivity</span>
                <span>{gestureSettings.pinchThreshold.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min="0.035"
                max="0.09"
                step="0.005"
                value={gestureSettings.pinchThreshold}
                onChange={(e) =>
                  onUpdateGestureSettings({ pinchThreshold: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono text-slate-300 mb-1">
                <span>Cursor Smoothing (Lower = Smoother)</span>
                <span>{Math.round(gestureSettings.cursorSmoothing * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.15"
                max="0.75"
                step="0.05"
                value={gestureSettings.cursorSmoothing}
                onChange={(e) =>
                  onUpdateGestureSettings({ cursorSmoothing: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="block font-mono text-slate-300 mb-1">Air Typing Selection</label>
              <select
                value={gestureSettings.typingMode ?? 'both'}
                onChange={(e) =>
                  onUpdateGestureSettings({
                    typingMode: e.target.value as 'pinch' | 'dwell' | 'both',
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#030816] border hud-border-subtle text-white"
              >
                <option value="both">Pinch + Dwell (Recommended)</option>
                <option value="pinch">Pinch Only</option>
                <option value="dwell">Dwell Only (Hover Hold)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <div className="flex justify-between font-mono text-slate-300 mb-1">
                <span>Dwell-to-Type Hold Duration</span>
                <span>{gestureSettings.dwellTimeMs ?? 750} ms</span>
              </div>
              <input
                type="range"
                min="350"
                max="1500"
                step="50"
                value={gestureSettings.dwellTimeMs ?? 750}
                onChange={(e) =>
                  onUpdateGestureSettings({ dwellTimeMs: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] text-slate-400">
              Open Hand = Move · Closed Fist = Left Click · Release = Reset · Both Palms 1s = Air Keyboard
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRecalibrateGestures}
                className="px-3 py-1.5 rounded-lg border hud-border-subtle text-xs hud-text-accent hover:bg-white/5 cursor-pointer"
              >
                Recalibrate Gestures
              </button>
              <button
                type="button"
                onClick={onResetGestureSettings}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Reset Settings
              </button>
            </div>
          </div>
        </div>

        {/* Integrated Capabilities & Skills */}
        <div className="xl:col-span-5 hud-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 hud-text-accent" />
            <div>
              <h2 className="text-base font-display font-bold text-white">
                Integrated Capabilities & Skills
              </h2>
              <p className="text-xs text-slate-400">
                Active tools available inside JARVIS AI Command Center.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              [
                'Closed Fist Mouse & Pinch Typing',
                'Scale-invariant MediaPipe fist detection with single-click latch + debounced Air Keyboard pinch selection',
              ],
              [
                'Gemini Live Voice Engine',
                'Bidirectional 16kHz/24kHz PCM voice with English & Hindi + real-time transcription',
              ],
              [
                'Google Search & URL Grounding',
                'Real-time web information retrieval and page analysis inside AI Core',
              ],
              [
                'Permission-Controlled Desktop Companion',
                'Allowlisted local app launcher & browser bridge without arbitrary shell execution',
              ],
              [
                'AES-256-GCM Key Vault',
                'Encrypted backend credential storage — zero frontend key exposure',
              ],
            ].map(([name, desc]) => (
              <div key={name} className="p-3 rounded-xl bg-[#050E24] border hud-border-subtle">
                <div className="font-semibold hud-text-accent">{name}</div>
                <div className="text-slate-400 mt-0.5">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Workflows
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!wfName.trim() || !wfStepPrompt.trim()) return;
          await onCreateWorkflow({
            name: wfName.trim(),
            description: wfDesc.trim(),
            steps: [
              {
                id: `step-${Date.now()}`,
                agentId: wfStepAgent,
                instruction: wfStepPrompt.trim(),
              },
            ],
          });
          setWfName('');
          setWfDesc('');
          setWfStepPrompt('');
        }}
        className="hud-panel rounded-2xl p-4 space-y-3 h-fit"
      >
        <h2 className="text-sm font-mono font-semibold text-cyan-200 flex items-center gap-2">
          <GitBranch className="h-4 w-4" />
          NEW WORKFLOW PIPELINE
        </h2>
        <input
          type="text"
          value={wfName}
          onChange={(e) => setWfName(e.target.value)}
          placeholder="Workflow name..."
          required
          className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-sm text-white"
        />
        <input
          type="text"
          value={wfDesc}
          onChange={(e) => setWfDesc(e.target.value)}
          placeholder="Short description..."
          className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
        />
        <select
          value={wfStepAgent}
          onChange={(e) => setWfStepAgent(e.target.value as AgentId)}
          className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
        >
          {data.agents.map((a) => (
            <option key={a.id} value={a.id}>
              Agent: {a.name}
            </option>
          ))}
        </select>
        <textarea
          value={wfStepPrompt}
          onChange={(e) => setWfStepPrompt(e.target.value)}
          placeholder="Step instruction..."
          rows={3}
          required
          className="w-full px-3 py-2 rounded-lg bg-[#050E24] border border-cyan-500/30 text-xs text-white"
        />
        <button
          type="submit"
          className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm cursor-pointer"
        >
          Create Workflow
        </button>
      </form>

      <div className="lg:col-span-2 hud-panel rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-mono font-semibold text-cyan-200">
          AUTOMATED WORKFLOWS ({data.workflows.length})
        </h2>
        <div className="space-y-3">
          {data.workflows.map((wf) => (
            <div
              key={wf.id}
              className="p-4 rounded-xl bg-[#050E24] border border-cyan-500/25 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white">{wf.name}</div>
                  <div className="text-xs text-slate-400">{wf.description}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={runningWfId === wf.id}
                    onClick={async () => {
                      setRunningWfId(wf.id);
                      try {
                        await onRunWorkflow(wf.id);
                      } finally {
                        setRunningWfId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {runningWfId === wf.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Run Workflow
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteWorkflow(wf.id)}
                    aria-label="Delete workflow"
                    className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="text-[11px] font-mono text-cyan-300">
                Steps: {wf.steps.map((s) => s.agentId).join(' -> ')} · Status: {wf.status}
              </div>
              {wf.lastOutput && (
                <div className="p-3 rounded-lg bg-[#030816] border border-cyan-500/15 text-xs text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto hud-scrollbar">
                  {wf.lastOutput}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
