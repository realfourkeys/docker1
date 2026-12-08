export type AgentProvider =
  | 'gemini-free'
  | 'ollama-docker'
  | 'comfyui-docker'
  | 'openai-compatible';

export type AgentExecutionStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'completed'
  | 'error'
  | 'aborted';

export type CoordinationMode = 'sequential' | 'parallel-merge';

export type QuestDifficulty = 'easy' | 'normal' | 'boss';

export type RunStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'error'
  | 'aborted';

export type RuntimeEnvironmentMode = 'cloud-preview' | 'unraid-local';

export interface AgentRpgStats {
  level: number;
  xp: number;
  xpToNext: number;
  clarity: number;
  depth: number;
  speed: number;
  tasksCompleted: number;
}

export interface StudioUpgrade {
  id: string;
  name: string;
  description: string;
  cost: number;
  unlocked: boolean;
  effectPrompt: string;
  category: 'office' | 'qwen' | 'comfyui';
}

export interface LearningQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  answeredIndex?: number;
  rewardClaimed?: boolean;
}

export interface RpgProfile {
  studioName: string;
  studioLevel: number;
  studioXp: number;
  studioXpToNext: number;
  gold: number;
  questsCompleted: number;
  learningStreak: number;
  upgrades: StudioUpgrade[];
}

export interface AgentContainer {
  id: string;
  name: string;
  role: string;
  containerName: string;
  dockerImage: string;
  provider: AgentProvider;
  model: string;
  endpointUrl: string;
  systemPrompt: string;
  memoryLimit: string;
  cpuLimit: string;
  port: number;
  enabled: boolean;
  order: number;
  comfyCheckpoint?: string;
  comfySteps?: number;
  comfyWidth?: number;
  comfyHeight?: number;
  lastProbeStatus?: 'reachable' | 'unreachable' | 'unknown';
  lastProbeLatencyMs?: number;
  lastProbeMessage?: string;
  rpg?: AgentRpgStats;
}

export interface AgentStageResult {
  agentId: string;
  agentName: string;
  containerName: string;
  role: string;
  model: string;
  provider: AgentProvider;
  status: AgentExecutionStatus;
  output: string;
  imageUrls?: string[];
  comfyPromptText?: string;
  startedAt?: number;
  completedAt?: number;
  durationMs?: number;
  charCount: number;
  estimatedTokens: number;
  xpAwarded?: number;
  error?: string;
}

export interface HandoffEvent {
  id: string;
  timestamp: number;
  fromAgentId: string;
  fromAgentName: string;
  toAgentId: string;
  toAgentName: string;
  summary: string;
  type: 'dispatch' | 'handoff' | 'steering' | 'synthesis' | 'error';
}

export interface SteeringNote {
  id: string;
  timestamp: number;
  message: string;
}

export interface DesignRun {
  id: string;
  title: string;
  idea: string;
  constraints: string;
  mode: CoordinationMode;
  difficulty: QuestDifficulty;
  runtimeMode: RuntimeEnvironmentMode;
  status: RunStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  stages: AgentStageResult[];
  handoffs: HandoffEvent[];
  steeringNotes: SteeringNote[];
  finalSynthesis: string;
  xpEarned?: number;
  goldEarned?: number;
  learningQuiz?: LearningQuestion;
  error?: string;
}

export interface UnraidConfig {
  serverName: string;
  hostIp: string;
  appdataPath: string;
  dockerNetwork: string;
  puid: string;
  pgid: string;
  tz: string;
  gpuAcceleration: 'none' | 'nvidia' | 'intel-igpu' | 'amd-rocm';
  ollamaSharedUrl: string;
  comfyuiSharedUrl: string;
  runtimeMode: RuntimeEnvironmentMode;
}

export interface WorkforceState {
  schemaVersion: number;
  agents: AgentContainer[];
  runs: DesignRun[];
  unraidConfig: UnraidConfig;
  rpgProfile: RpgProfile;
  activeRunId: string | null;
}

export interface FreeModelCatalogItem {
  id: string;
  name: string;
  provider: AgentProvider;
  ramRequired: string;
  vramRequired: string;
  bestFor: string;
  pullCommand: string;
}
