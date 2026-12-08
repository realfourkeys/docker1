import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  RotateCcw,
  Send,
  Copy,
  Download,
  Check,
  ArrowRight,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
} from 'lucide-react';
import type {
  AgentContainer,
  AgentStageResult,
  CoordinationMode,
  DesignRun,
  QuestDifficulty,
  RpgProfile,
  RuntimeEnvironmentMode,
} from '../types/workforce';
import { SIMPLE_IDEA_EXAMPLES } from '../data/models';
import { MarkdownView } from './MarkdownView';
import { PixelOfficeCanvas } from './PixelOfficeCanvas';
import { StudioRpgHud } from './StudioRpgHud';
import { LearningQuizCard } from './LearningQuizCard';

interface LiveWorkforceViewProps {
  agents: AgentContainer[];
  activeRun: DesignRun | null;
  rpgProfile: RpgProfile;
  runtimeMode: RuntimeEnvironmentMode;
  composerOpen: boolean;
  muted: boolean;
  prefilledIdea?: { title: string; idea: string; nonce: number } | null;
  onToggleComposer: (open: boolean) => void;
  onToggleMute: () => void;
  onChangeRuntimeMode: (mode: RuntimeEnvironmentMode) => Promise<void>;
  onCreateRun: (payload: {
    title: string;
    idea: string;
    constraints: string;
    mode: CoordinationMode;
    difficulty: QuestDifficulty;
    runtimeMode: RuntimeEnvironmentMode;
  }) => Promise<void>;
  onStartRun: (runId: string) => Promise<void>;
  onAbortRun: (runId: string) => Promise<void>;
  onSteerRun: (runId: string, message: string) => Promise<void>;
  onBuyUpgrade: (upgradeId: string) => Promise<void>;
  onTrainAgent: (agentId: string, stat: 'clarity' | 'depth' | 'speed') => Promise<void>;
  onAnswerQuiz: (runId: string, answerIndex: number) => Promise<void>;
  onOpenAgents: () => void;
  onOpenGoogleWorkspace: () => void;
}

function formatDuration(ms?: number): string {
  if (!ms || ms < 0) return '0.0s';
  return `${(ms / 1000).toFixed(1)}s`;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function statusMeta(status: AgentStageResult['status']) {
  switch (status) {
    case 'running':
      return {
        label: 'Working now',
        textClass: 'text-sky-400',
        dotClass: 'bg-sky-400 animate-pulse',
      };
    case 'completed':
      return {
        label: 'Done',
        textClass: 'text-emerald-400',
        dotClass: 'bg-emerald-400',
      };
    case 'queued':
      return {
        label: 'Waiting',
        textClass: 'text-amber-400',
        dotClass: 'bg-amber-400',
      };
    case 'error':
      return {
        label: 'Needs attention',
        textClass: 'text-rose-400',
        dotClass: 'bg-rose-400',
      };
    case 'aborted':
      return {
        label: 'Stopped',
        textClass: 'text-slate-400',
        dotClass: 'bg-slate-500',
      };
    default:
      return {
        label: 'Ready',
        textClass: 'text-slate-400',
        dotClass: 'bg-slate-600',
      };
  }
}

export const LiveWorkforceView: React.FC<LiveWorkforceViewProps> = ({
  agents,
  activeRun,
  rpgProfile,
  runtimeMode,
  composerOpen,
  muted,
  prefilledIdea,
  onToggleComposer,
  onToggleMute,
  onChangeRuntimeMode,
  onCreateRun,
  onStartRun,
  onAbortRun,
  onSteerRun,
  onBuyUpgrade,
  onTrainAgent,
  onAnswerQuiz,
  onOpenAgents,
  onOpenGoogleWorkspace,
}) => {
  const [title, setTitle] = useState('');
  const [idea, setIdea] = useState('');
  const [constraints, setConstraints] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [mode, setMode] = useState<CoordinationMode>('sequential');
  const [difficulty, setDifficulty] = useState<QuestDifficulty>('normal');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [steerInput, setSteerInput] = useState('');
  const [steerBusy, setSteerBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const stageBottomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const stageCardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!prefilledIdea) return;
    setTitle(prefilledIdea.title);
    setIdea(prefilledIdea.idea);
    setShowExtra(true);
    onToggleComposer(true);
  }, [prefilledIdea?.nonce]);

  useEffect(() => {
    if (activeRun?.status !== 'running') return;
    const timer = setInterval(() => setNowTick(Date.now()), 250);
    return () => clearInterval(timer);
  }, [activeRun?.status]);

  useEffect(() => {
    if (!activeRun) return;
    for (const stage of activeRun.stages) {
      if (stage.status === 'running') {
        const el = stageBottomRefs.current[stage.agentId];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }
  }, [activeRun?.stages]);

  const handleSelectOffice = (agentId: string) => {
    setSelectedAgentId(agentId);
    const card = stageCardRefs.current[agentId];
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const enabledAgents = agents.filter((a) => a.enabled).sort((a, b) => a.order - b.order);

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) {
      setSubmitError('Write your quest idea first so your agents know what to design.');
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onCreateRun({
        title: title.trim(),
        idea: idea.trim(),
        constraints: constraints.trim(),
        mode,
        difficulty,
        runtimeMode,
      });
      setTitle('');
      setIdea('');
      setConstraints('');
      onToggleComposer(false);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Could not start quest.');
    } finally {
      setSubmitting(false);
    }
  };

  const applyExample = (ex: (typeof SIMPLE_IDEA_EXAMPLES)[number]) => {
    setTitle(ex.title);
    setIdea(ex.idea);
    setConstraints(ex.constraints);
    setMode(ex.mode);
    setShowExtra(true);
    onToggleComposer(true);
  };

  const handleSteerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRun || !steerInput.trim()) return;
    setSteerBusy(true);
    try {
      await onSteerRun(activeRun.id, steerInput.trim());
      setSteerInput('');
    } finally {
      setSteerBusy(false);
    }
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const downloadSummary = (run: DesignRun) => {
    const content = [
      `# ${run.title}`,
      ``,
      `**Your Idea:** ${run.idea}`,
      run.constraints ? `**Notes:** ${run.constraints}` : '',
      ``,
      `---`,
      ``,
      run.finalSynthesis || 'No final summary yet.',
      ``,
      `---`,
      `## Agent Outputs`,
      ...run.stages.map(
        (s) =>
          `\n### ${s.agentName} (${s.provider === 'comfyui-docker' ? 'ComfyUI' : s.model})\n\n${s.output || '_No output_'}`
      ),
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${run.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const completedCount =
    activeRun?.stages.filter((s) => s.status === 'completed').length ?? 0;
  const totalStages = activeRun?.stages.length ?? enabledAgents.length;

  return (
    <div className="space-y-5">
      {/* RPG Studio HUD */}
      <StudioRpgHud
        rpgProfile={rpgProfile}
        agents={agents}
        muted={muted}
        onToggleMute={onToggleMute}
        onBuyUpgrade={onBuyUpgrade}
        onTrainAgent={onTrainAgent}
      />

      {/* Interactive Sims-Style Pixel Office Map */}
      <PixelOfficeCanvas
        agents={enabledAgents}
        activeRun={activeRun}
        rpgProfile={rpgProfile}
        selectedAgentId={selectedAgentId}
        onSelectAgent={handleSelectOffice}
      />

      {/* Quest / Idea Input Box */}
      <section className="rounded-xl border border-slate-800 bg-[#111620]">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-base font-semibold text-white">
              Start a Design Quest
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Main agents use <span className="text-slate-200 font-medium">Qwen 3.6</span> · Designer agents use{' '}
              <span className="text-slate-200 font-medium">ComfyUI</span> · Earn XP &amp; Gold as your team builds
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenAgents}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white border border-slate-700/80 rounded-lg hover:bg-slate-800/70 transition-colors whitespace-nowrap"
            >
              Edit Team ({enabledAgents.length})
            </button>
            <button
              type="button"
              onClick={() => onToggleComposer(!composerOpen)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              {composerOpen ? (
                <>
                  Hide <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  New Quest <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {composerOpen && (
          <form onSubmit={handleLaunch} className="p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Starter quests:</span>
              {SIMPLE_IDEA_EXAMPLES.map((ex) => (
                <button
                  key={ex.title}
                  type="button"
                  onClick={() => applyExample(ex)}
                  className="px-2.5 py-1 rounded-md border border-slate-800 bg-[#161C28] text-slate-300 hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap"
                >
                  {ex.title}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="idea-body"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                What do you want your office team to build?
              </label>
              <textarea
                id="idea-body"
                rows={3}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Example: Design a dark-mode home media dashboard for Unraid with custom ComfyUI cover art..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-y"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* How agents work */}
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  Teamwork Style
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('sequential')}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      mode === 'sequential'
                        ? 'bg-blue-500/10 border-blue-500/70 text-white'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium">Step by step</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Pass scroll office to office
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('parallel-merge')}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      mode === 'parallel-merge'
                        ? 'bg-blue-500/10 border-blue-500/70 text-white'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium">All at once</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Everyone works together
                    </div>
                  </button>
                </div>
              </div>

              {/* Quest Difficulty (RPG Rewards) */}
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  Quest Challenge &amp; Rewards
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'easy', label: 'Easy', mult: '1x XP' },
                      { id: 'normal', label: 'Normal', mult: '1.5x XP' },
                      { id: 'boss', label: 'Boss', mult: '2.5x XP' },
                    ] as const
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setDifficulty(q.id)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                        difficulty === q.id
                          ? 'bg-amber-500/10 border-amber-500/70 text-white'
                          : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-medium">{q.label}</div>
                      <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                        {q.mult}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Where models run */}
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  Where Models Run
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeRuntimeMode('cloud-preview')}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      runtimeMode === 'cloud-preview'
                        ? 'bg-blue-500/10 border-blue-500/70 text-white'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium">Browser Preview</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Free cloud test
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeRuntimeMode('unraid-local')}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors ${
                      runtimeMode === 'unraid-local'
                        ? 'bg-blue-500/10 border-blue-500/70 text-white'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-medium">My Unraid Server</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Qwen 3.6 + ComfyUI
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowExtra(!showExtra)}
                className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                {showExtra
                  ? '− Hide optional title & notes'
                  : '+ Add project title or rules (optional)'}
              </button>

              {showExtra && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2.5">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Quest title (optional)"
                    className="px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <input
                    type="text"
                    value={constraints}
                    onChange={(e) => setConstraints(e.target.value)}
                    placeholder="Rules (e.g. keep RAM under 4GB, dark mode)"
                    className="px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>

            {submitError && (
              <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <div className="text-xs text-slate-400">
                Route: {enabledAgents.map((a) => a.name).join(' → ')}
              </div>
              <button
                type="submit"
                disabled={submitting || enabledAgents.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                {submitting ? 'Starting Quest...' : 'Start Quest'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Active Quest Output & Learning Loop */}
      {activeRun && (
        <>
          <section className="rounded-xl border border-slate-800 bg-[#111620] p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      activeRun.status === 'running'
                        ? 'text-sky-400'
                        : activeRun.status === 'completed'
                        ? 'text-emerald-400'
                        : activeRun.status === 'error'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        activeRun.status === 'running'
                          ? 'bg-sky-400 animate-pulse'
                          : activeRun.status === 'completed'
                          ? 'bg-emerald-400'
                          : activeRun.status === 'error'
                          ? 'bg-rose-400'
                          : 'bg-amber-400'
                      }`}
                    />
                    {activeRun.status === 'running'
                      ? 'Quest in progress'
                      : activeRun.status === 'completed'
                      ? 'Quest Complete'
                      : activeRun.status === 'error'
                      ? 'Needs attention'
                      : activeRun.status === 'aborted'
                      ? 'Paused'
                      : 'Waiting'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {completedCount}/{totalStages} offices done
                  </span>
                  {activeRun.xpEarned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-300">
                        +{activeRun.xpEarned} XP
                      </span>
                    </>
                  )}
                  {activeRun.goldEarned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-amber-300">
                        +{activeRun.goldEarned} Gold
                      </span>
                    </>
                  )}
                </div>

                <h2 className="text-xl font-semibold text-white">{activeRun.title}</h2>
                <p className="text-sm text-slate-300 mt-1 max-w-4xl leading-relaxed">
                  {activeRun.idea}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {activeRun.status === 'running' ? (
                  <button
                    type="button"
                    onClick={() => onAbortRun(activeRun.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-200 bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop Team
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onStartRun(activeRun.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Run Again
                  </button>
                )}

                {activeRun.finalSynthesis && (
                  <button
                    type="button"
                    onClick={() => downloadSummary(activeRun)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save Summary
                  </button>
                )}
              </div>
            </div>

            {activeRun.error && (
              <div className="mt-4 flex items-start gap-2.5 text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium">Could not finish quest</div>
                  <div className="text-rose-300/90 mt-0.5">{activeRun.error}</div>
                </div>
              </div>
            )}
          </section>

          {/* Learning Checkpoint Quiz (Growth & Learning!) */}
          {activeRun.learningQuiz && (
            <LearningQuizCard
              quiz={activeRun.learningQuiz}
              onAnswer={(idx) => onAnswerQuiz(activeRun.id, idx)}
            />
          )}

          {/* Individual Office Desks Live Output */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">
                Agent Office Desks (Live Output)
              </h3>
              <span className="text-xs text-slate-400">
                Click any room on the pixel map above to jump to its desk
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {activeRun.stages.map((stage, index) => {
                const meta = statusMeta(stage.status);
                const liveElapsed =
                  stage.status === 'running' && stage.startedAt
                    ? nowTick - stage.startedAt
                    : stage.durationMs;
                const isExpanded = expandedStageId === stage.agentId;
                const isComfy = stage.provider === 'comfyui-docker';
                const isSelected = selectedAgentId === stage.agentId;
                const agentRpg = agents.find((a) => a.id === stage.agentId)?.rpg;

                return (
                  <article
                    key={stage.agentId}
                    ref={(el) => {
                      stageCardRefs.current[stage.agentId] = el;
                    }}
                    className={`rounded-xl border transition-colors bg-[#111620] flex flex-col ${
                      stage.status === 'running'
                        ? 'border-sky-500/60'
                        : isSelected
                        ? 'border-blue-500/80'
                        : stage.status === 'error'
                        ? 'border-rose-500/50'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-400 mb-0.5">
                          <span className="font-mono text-slate-500 tabular-nums">
                            Office 0{index + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-300">
                            {isComfy ? 'ComfyUI' : 'Qwen 3.6'}
                          </span>
                          {agentRpg && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-amber-300 tabular-nums">
                                Lv.{agentRpg.level}
                              </span>
                            </>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-white truncate">
                          {stage.agentName}{' '}
                          <span className="font-normal text-slate-400">
                            — {stage.role}
                          </span>
                        </h4>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono tabular-nums text-[11px] text-slate-400">
                          {formatDuration(liveElapsed)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`p-4 overflow-y-auto bg-[#0B0E14]/60 flex-1 space-y-3 ${
                        isExpanded ? 'max-h-[540px]' : 'h-60'
                      }`}
                    >
                      {isComfy && stage.imageUrls && stage.imageUrls.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {stage.imageUrls.map((url, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg overflow-hidden border border-slate-800 bg-[#090C11]"
                            >
                              <img
                                src={url}
                                alt={`ComfyUI render ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-44 object-cover"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {isComfy && stage.comfyPromptText && (
                        <div className="rounded-lg border border-slate-800 bg-[#111620] p-3">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                              <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                              Ready-to-Run ComfyUI Prompt
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                copyText(`comfy-${stage.agentId}`, stage.comfyPromptText || '')
                              }
                              className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1"
                            >
                              {copiedId === `comfy-${stage.agentId}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy prompt
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-xs font-mono text-slate-300 leading-relaxed">
                            {stage.comfyPromptText}
                          </p>
                        </div>
                      )}

                      {stage.status === 'error' && stage.error ? (
                        <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 space-y-1.5">
                          <div className="font-medium">Agent could not run</div>
                          <div className="font-mono break-words">{stage.error}</div>
                          <button
                            type="button"
                            onClick={onOpenAgents}
                            className="mt-1 inline-block text-sky-400 hover:underline font-medium"
                          >
                            Check Qwen 3.6 / ComfyUI address in Agents →
                          </button>
                        </div>
                      ) : stage.output ? (
                        <>
                          <MarkdownView content={stage.output} compact />
                          <div
                            ref={(el) => {
                              stageBottomRefs.current[stage.agentId] = el;
                            }}
                          />
                        </>
                      ) : stage.status === 'running' ? (
                        <div className="text-xs text-sky-400">
                          {isComfy
                            ? 'Designing layout & preparing ComfyUI workflow...'
                            : `Thinking with ${stage.model}...`}
                        </div>
                      ) : stage.status === 'queued' ? (
                        <div className="text-xs text-slate-500">
                          Chilling in the lounge until the scroll arrives.
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">No output yet.</div>
                      )}
                    </div>

                    <div className="px-4 py-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono truncate">
                        {stage.containerName}
                        {stage.xpAwarded ? ` · +${stage.xpAwarded} XP` : ''}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        {stage.output && (
                          <button
                            type="button"
                            onClick={() => copyText(stage.agentId, stage.output)}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 transition-colors"
                          >
                            {copiedId === stage.agentId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStageId(isExpanded ? null : stage.agentId)
                          }
                          className="text-slate-400 hover:text-slate-200 transition-colors"
                        >
                          {isExpanded ? 'Smaller' : 'Expand'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Team Handoffs + Final Design Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-1 rounded-xl border border-slate-800 bg-[#111620] flex flex-col">
              <div className="px-4 py-3 border-b border-slate-800/80">
                <h3 className="text-sm font-semibold text-white">Office Activity Log</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Live scroll handoffs &amp; your notes
                </p>
              </div>

              <div className="p-4 space-y-3 flex-1 max-h-96 overflow-y-auto">
                {activeRun.handoffs.length === 0 ? (
                  <p className="text-xs text-slate-500">Waiting to start...</p>
                ) : (
                  activeRun.handoffs.map((h) => (
                    <div
                      key={h.id}
                      className="pb-3 border-b border-slate-800/70 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-1">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-200 truncate">
                          {h.fromAgentName}
                          <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                          {h.toAgentName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 shrink-0">
                          {formatTime(h.timestamp)}
                        </span>
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          h.type === 'error'
                            ? 'text-rose-300'
                            : h.type === 'steering'
                            ? 'text-amber-300'
                            : 'text-slate-300'
                        }`}
                      >
                        {h.summary}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSteerSubmit}
                className="p-3 border-t border-slate-800/80 bg-[#0B0E14]/50"
              >
                <label
                  htmlFor="steer-input"
                  className="block text-[11px] font-medium text-slate-400 mb-1.5"
                >
                  Send a note to the office
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="steer-input"
                    type="text"
                    value={steerInput}
                    onChange={(e) => setSteerInput(e.target.value)}
                    placeholder="e.g. Explain Docker ports simply"
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={steerBusy || !steerInput.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors shrink-0"
                  >
                    <Send className="w-3 h-3" />
                    Send
                  </button>
                </div>
              </form>
            </section>

            <section className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#111620] flex flex-col">
              <div className="px-5 py-3 border-b border-slate-800/80 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Final Design Summary
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Combined blueprint from all 4 offices
                  </p>
                </div>
                {activeRun.finalSynthesis && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onOpenGoogleWorkspace}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 hover:text-white border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Save to Drive / Sheets
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('final-synth', activeRun.finalSynthesis)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white border border-slate-700/80 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      {copiedId === 'final-synth' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy All
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 max-h-[540px] overflow-y-auto">
                {activeRun.finalSynthesis ? (
                  <MarkdownView content={activeRun.finalSynthesis} />
                ) : activeRun.status === 'running' ? (
                  <div className="py-12 text-center">
                    <p className="text-sm text-slate-300">
                      Your agents are working at their pixel desks...
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      The final plan and a bonus learning quiz will appear when they finish.
                    </p>
                  </div>
                ) : (
                  <div className="py-12 text-center">
                    <p className="text-sm text-slate-400">
                      No final summary yet.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
