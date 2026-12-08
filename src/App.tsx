import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Container,
  FileCode2,
  FolderOpen,
  Menu,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AgentContainer,
  AgentExecutionStatus,
  CoordinationMode,
  DesignRun,
  HandoffEvent,
  QuestDifficulty,
  RpgProfile,
  RuntimeEnvironmentMode,
  UnraidConfig,
  WorkforceState,
} from './types/workforce';
import { LiveWorkforceView } from './components/LiveWorkforceView';
import { AgentFleetView } from './components/AgentFleetView';
import { UnraidStackView } from './components/UnraidStackView';
import { GoogleWorkspaceView } from './components/GoogleWorkspaceView';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { googleSignIn, initAuth, logout } from './services/googleAuth';
import { playChime } from './utils/retroSound';

type ActiveTab = 'workspace' | 'agents' | 'unraid' | 'google';

export default function App() {
  const [state, setState] = useState<WorkforceState>({
    schemaVersion: 3,
    agents: [],
    runs: [],
    unraidConfig: {
      serverName: 'Tower-Unraid',
      hostIp: '192.168.1.50',
      appdataPath: '/mnt/user/appdata/foundrydeck',
      dockerNetwork: 'foundry-net',
      puid: '99',
      pgid: '100',
      tz: 'America/Los_Angeles',
      gpuAcceleration: 'nvidia',
      ollamaSharedUrl: 'http://192.168.1.50:11434/v1',
      comfyuiSharedUrl: 'http://192.168.1.50:8188',
      runtimeMode: 'cloud-preview',
    },
    rpgProfile: {
      studioName: 'Unraid Pixel Studio',
      studioLevel: 1,
      studioXp: 40,
      studioXpToNext: 150,
      gold: 75,
      questsCompleted: 1,
      learningStreak: 1,
      upgrades: [],
    },
    activeRunId: null,
  });

  const [loading, setLoading] = useState(true);
  const [streamConnected, setStreamConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [composerOpen, setComposerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const prevStudioLevelRef = useRef<number>(1);

  const [prefilledIdea, setPrefilledIdea] = useState<{
    title: string;
    idea: string;
    nonce: number;
  } | null>(null);

  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setAccessToken(token);
        setNeedsAuth(false);
      },
      (user) => {
        setGoogleUser(user);
        setAccessToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn();
      if (res) {
        setGoogleUser(res.user);
        setAccessToken(res.accessToken);
        setNeedsAuth(false);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setGoogleUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
  };

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      es = new EventSource('/api/stream');

      es.addEventListener('open', () => {
        setStreamConnected(true);
      });

      es.addEventListener('sync', (ev) => {
        try {
          const synced = JSON.parse((ev as MessageEvent).data) as WorkforceState;
          prevStudioLevelRef.current = synced.rpgProfile?.studioLevel ?? 1;
          setState(synced);
          setLoading(false);
          setStreamConnected(true);
        } catch {
          // Ignore
        }
      });

      es.addEventListener('state:updated', (ev) => {
        try {
          const patch = JSON.parse((ev as MessageEvent).data) as {
            agents?: AgentContainer[];
            unraidConfig?: UnraidConfig;
            rpgProfile?: RpgProfile;
          };
          if (
            patch.rpgProfile &&
            patch.rpgProfile.studioLevel > prevStudioLevelRef.current
          ) {
            prevStudioLevelRef.current = patch.rpgProfile.studioLevel;
            playChime('levelup', mutedRef.current);
          }
          setState((prev) => ({
            ...prev,
            agents: patch.agents ?? prev.agents,
            unraidConfig: patch.unraidConfig ?? prev.unraidConfig,
            rpgProfile: patch.rpgProfile ?? prev.rpgProfile,
          }));
        } catch {
          // Ignore
        }
      });

      es.addEventListener('run:created', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            run: DesignRun;
            activeRunId: string | null;
          };
          setState((prev) => {
            const exists = prev.runs.some((r) => r.id === payload.run.id);
            return {
              ...prev,
              runs: exists ? prev.runs : [payload.run, ...prev.runs],
              activeRunId: payload.activeRunId ?? payload.run.id,
            };
          });
        } catch {
          // Ignore
        }
      });

      es.addEventListener('run:updated', (ev) => {
        try {
          const { run } = JSON.parse((ev as MessageEvent).data) as { run: DesignRun };
          if (run.status === 'completed') {
            playChime('complete', mutedRef.current);
          }
          setState((prev) => ({
            ...prev,
            runs: prev.runs.map((r) => (r.id === run.id ? run : r)),
          }));
        } catch {
          // Ignore
        }
      });

      es.addEventListener('run:deleted', (ev) => {
        try {
          const { runId, activeRunId } = JSON.parse((ev as MessageEvent).data) as {
            runId: string;
            activeRunId: string | null;
          };
          setState((prev) => ({
            ...prev,
            runs: prev.runs.filter((r) => r.id !== runId),
            activeRunId:
              prev.activeRunId === runId ? activeRunId : prev.activeRunId,
          }));
        } catch {
          // Ignore
        }
      });

      es.addEventListener('agent:status', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            runId: string;
            agentId: string;
            status: AgentExecutionStatus;
            startedAt?: number;
            completedAt?: number;
            durationMs?: number;
            charCount?: number;
            estimatedTokens?: number;
            imageUrls?: string[];
            comfyPromptText?: string;
            xpAwarded?: number;
            error?: string;
          };
          if (payload.status === 'completed') {
            playChime('coin', mutedRef.current);
          }
          setState((prev) => ({
            ...prev,
            runs: prev.runs.map((run) => {
              if (run.id !== payload.runId) return run;
              return {
                ...run,
                stages: run.stages.map((st) =>
                  st.agentId === payload.agentId
                    ? {
                        ...st,
                        status: payload.status,
                        startedAt: payload.startedAt ?? st.startedAt,
                        completedAt: payload.completedAt ?? st.completedAt,
                        durationMs: payload.durationMs ?? st.durationMs,
                        charCount: payload.charCount ?? st.charCount,
                        estimatedTokens: payload.estimatedTokens ?? st.estimatedTokens,
                        imageUrls: payload.imageUrls ?? st.imageUrls,
                        comfyPromptText: payload.comfyPromptText ?? st.comfyPromptText,
                        xpAwarded: payload.xpAwarded ?? st.xpAwarded,
                        error: payload.error,
                      }
                    : st
                ),
              };
            }),
          }));
        } catch {
          // Ignore
        }
      });

      es.addEventListener('agent:chunk', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            runId: string;
            agentId: string;
            delta: string;
            charCount: number;
            estimatedTokens: number;
          };
          setState((prev) => ({
            ...prev,
            runs: prev.runs.map((run) => {
              if (run.id !== payload.runId) return run;
              return {
                ...run,
                stages: run.stages.map((st) =>
                  st.agentId === payload.agentId
                    ? {
                        ...st,
                        output: st.output + payload.delta,
                        charCount: payload.charCount,
                        estimatedTokens: payload.estimatedTokens,
                      }
                    : st
                ),
              };
            }),
          }));
        } catch {
          // Ignore
        }
      });

      es.addEventListener('handoff:created', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            runId: string;
            handoff: HandoffEvent;
          };
          setState((prev) => ({
            ...prev,
            runs: prev.runs.map((run) => {
              if (run.id !== payload.runId) return run;
              if (run.handoffs.some((h) => h.id === payload.handoff.id)) return run;
              return {
                ...run,
                handoffs: [...run.handoffs, payload.handoff],
              };
            }),
          }));
        } catch {
          // Ignore
        }
      });

      es.onerror = () => {
        setStreamConnected(false);
        es?.close();
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
    };
  }, []);

  const activeRun = useMemo(
    () => state.runs.find((r) => r.id === state.activeRunId) || state.runs[0] || null,
    [state.runs, state.activeRunId]
  );

  const handleCreateRun = async (payload: {
    title: string;
    idea: string;
    constraints: string;
    mode: CoordinationMode;
    difficulty: QuestDifficulty;
    runtimeMode: RuntimeEnvironmentMode;
  }) => {
    playChime('start', muted);
    const res = await fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, autoStart: true }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to start quest');
    }
    const created = (await res.json()) as DesignRun;
    setState((prev) => ({
      ...prev,
      runs: prev.runs.some((r) => r.id === created.id)
        ? prev.runs
        : [created, ...prev.runs],
      activeRunId: created.id,
    }));
  };

  const handleStartRun = async (runId: string) => {
    playChime('start', muted);
    await fetch(`/api/runs/${runId}/start`, { method: 'POST' });
    setState((prev) => ({ ...prev, activeRunId: runId }));
    setActiveTab('workspace');
  };

  const handleAbortRun = async (runId: string) => {
    await fetch(`/api/runs/${runId}/abort`, { method: 'POST' });
  };

  const handleSteerRun = async (runId: string, message: string) => {
    await fetch(`/api/runs/${runId}/steer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
  };

  const handleBuyUpgrade = async (upgradeId: string) => {
    const res = await fetch(`/api/rpg/upgrades/${upgradeId}/buy`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not unlock upgrade.');
    }
    playChime('levelup', muted);
  };

  const handleTrainAgent = async (
    agentId: string,
    stat: 'clarity' | 'depth' | 'speed'
  ) => {
    const res = await fetch(`/api/rpg/agents/${agentId}/train`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stat }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not train agent.');
    }
    playChime('coin', muted);
  };

  const handleAnswerQuiz = async (runId: string, answerIndex: number) => {
    const res = await fetch(`/api/runs/${runId}/quiz/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answerIndex }),
    });
    if (res.ok) {
      const data = (await res.json()) as { isCorrect?: boolean };
      if (data.isCorrect) {
        playChime('levelup', muted);
      }
    }
  };

  const handleSelectRun = (runId: string) => {
    setState((prev) => ({ ...prev, activeRunId: runId }));
    setActiveTab('workspace');
    setMobileMenuOpen(false);
    void fetch(`/api/runs/${runId}/select`, { method: 'POST' });
  };

  const handleDeleteRun = async (runId: string) => {
    await fetch(`/api/runs/${runId}`, { method: 'DELETE' });
  };

  const handleCreateAgent = async (agent: Partial<AgentContainer>) => {
    await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(agent),
    });
  };

  const handleUpdateAgent = async (id: string, patch: Partial<AgentContainer>) => {
    await fetch(`/api/agents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteAgent = async (id: string) => {
    await fetch(`/api/agents/${id}`, { method: 'DELETE' });
  };

  const handleProbeAgent = async (id: string) => {
    await fetch(`/api/agents/${id}/probe`, { method: 'POST' });
  };

  const handleSaveUnraidConfig = async (patch: Partial<UnraidConfig>) => {
    await fetch('/api/unraid-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleChangeRuntimeMode = async (runtimeMode: RuntimeEnvironmentMode) => {
    setState((prev) => ({
      ...prev,
      unraidConfig: { ...prev.unraidConfig, runtimeMode },
    }));
    await handleSaveUnraidConfig({ runtimeMode });
  };

  const handleImportIdeaFromGoogle = (title: string, idea: string) => {
    setPrefilledIdea({ title, idea, nonce: Date.now() });
    setComposerOpen(true);
    setActiveTab('workspace');
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof Activity;
    count?: number;
  }> = [
    { id: 'workspace', label: 'Pixel Studio', icon: Activity },
    { id: 'agents', label: 'Agents', icon: Container, count: state.agents.length },
    { id: 'google', label: 'Drive & Sheets', icon: FolderOpen },
    { id: 'unraid', label: 'Unraid Setup', icon: FileCode2 },
  ];

  const breadcrumbLabel =
    activeTab === 'workspace'
      ? 'Pixel Studio RPG'
      : activeTab === 'agents'
      ? 'Agents (Qwen 3.6 + ComfyUI)'
      : activeTab === 'google'
      ? 'Google Drive & Sheets'
      : 'Unraid Setup';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#111620] border-r border-slate-800/90">
      <div className="h-14 px-5 border-b border-slate-800/90 flex items-center justify-between">
        <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
          FoundryDeck
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white p-1"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="p-3 space-y-1 border-b border-slate-800/80">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600/15 text-blue-300'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {typeof item.count === 'number' && (
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Saved Quests List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="px-3 py-1.5 text-[11px] font-medium text-slate-500">
          Quest Log
        </div>
        {state.runs.length === 0 ? (
          <div className="px-3 py-2 text-xs text-slate-500">No quests yet.</div>
        ) : (
          state.runs.map((run) => {
            const isSelected = activeRun?.id === run.id && activeTab === 'workspace';
            return (
              <div
                key={run.id}
                className={`group flex items-center justify-between gap-1 rounded-lg px-3 py-2 transition-colors ${
                  isSelected
                    ? 'bg-slate-800/80 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectRun(run.id)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium truncate">{run.title}</span>
                    {run.status === 'running' && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse shrink-0"
                        title="Working live"
                      />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {run.status === 'completed'
                      ? 'Finished'
                      : run.status === 'running'
                      ? 'Working...'
                      : run.status === 'error'
                      ? 'Needs attention'
                      : 'Paused'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRun(run.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-rose-400 transition-opacity shrink-0"
                  title="Delete quest"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-2.5">
        {needsAuth || !accessToken ? (
          <div className="flex justify-start">
            <GoogleSignInButton
              onClick={handleGoogleLogin}
              loading={isLoggingIn}
              label="Sign in with Google"
            />
          </div>
        ) : (
          <div className="text-[11px] text-emerald-300 truncate">
            Google: {googleUser?.email || 'Connected'}
          </div>
        )}

        <div className="space-y-0.5">
          <div className="font-medium text-slate-300 truncate">
            {state.unraidConfig.hostIp}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {state.unraidConfig.runtimeMode === 'unraid-local'
              ? 'Unraid Local Mode'
              : 'Browser Preview Mode'}{' '}
            · {streamConnected ? 'Live' : 'Reconnecting'}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-slate-800/90 bg-[#0B0E14]/90 backdrop-blur sticky top-0 z-30 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg border border-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-400 min-w-0 truncate">
              <span className="font-medium text-slate-200 whitespace-nowrap shrink-0">
                FoundryDeck
              </span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-300 whitespace-nowrap shrink-0">
                {breadcrumbLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('workspace');
              setComposerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Quest
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="h-64 rounded-xl border border-slate-800 bg-[#111620] animate-pulse" />
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="h-64 rounded-xl border border-slate-800 bg-[#111620] animate-pulse" />
                <div className="h-64 rounded-xl border border-slate-800 bg-[#111620] animate-pulse" />
              </div>
            </div>
          ) : activeTab === 'workspace' ? (
            <LiveWorkforceView
              agents={state.agents}
              activeRun={activeRun}
              rpgProfile={state.rpgProfile}
              runtimeMode={state.unraidConfig.runtimeMode}
              composerOpen={composerOpen}
              muted={muted}
              prefilledIdea={prefilledIdea}
              onToggleComposer={setComposerOpen}
              onToggleMute={() => setMuted((m) => !m)}
              onChangeRuntimeMode={handleChangeRuntimeMode}
              onCreateRun={handleCreateRun}
              onStartRun={handleStartRun}
              onAbortRun={handleAbortRun}
              onSteerRun={handleSteerRun}
              onBuyUpgrade={handleBuyUpgrade}
              onTrainAgent={handleTrainAgent}
              onAnswerQuiz={handleAnswerQuiz}
              onOpenAgents={() => setActiveTab('agents')}
              onOpenGoogleWorkspace={() => setActiveTab('google')}
            />
          ) : activeTab === 'agents' ? (
            <AgentFleetView
              agents={state.agents}
              defaultOllamaUrl={state.unraidConfig.ollamaSharedUrl}
              defaultComfyUrl={state.unraidConfig.comfyuiSharedUrl}
              onCreateAgent={handleCreateAgent}
              onUpdateAgent={handleUpdateAgent}
              onDeleteAgent={handleDeleteAgent}
              onProbeAgent={handleProbeAgent}
            />
          ) : activeTab === 'google' ? (
            <GoogleWorkspaceView
              user={googleUser}
              accessToken={accessToken}
              needsAuth={needsAuth}
              isLoggingIn={isLoggingIn}
              activeRun={activeRun}
              onLogin={handleGoogleLogin}
              onLogout={handleGoogleLogout}
              onAuthExpired={() => {
                setAccessToken(null);
                setNeedsAuth(true);
              }}
              onImportIdea={handleImportIdeaFromGoogle}
            />
          ) : (
            <UnraidStackView
              agents={state.agents}
              config={state.unraidConfig}
              onSaveConfig={handleSaveUnraidConfig}
            />
          )}
        </main>
      </div>
    </div>
  );
}
