import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AgentContainer,
  AgentStageResult,
  CoordinationMode,
  DesignRun,
  HandoffEvent,
  LearningQuestion,
  QuestDifficulty,
  RpgProfile,
  RuntimeEnvironmentMode,
  StudioUpgrade,
  UnraidConfig,
  WorkforceState,
} from './src/types/workforce.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'workforce-state.json');
const CURRENT_SCHEMA_VERSION = 3;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const DEFAULT_UPGRADES: StudioUpgrade[] = [
  {
    id: 'upg-dual-monitors',
    name: 'Dual Pixel Monitors',
    description: 'Upgrades every agent desk in the pixel office and boosts quest XP by +25%.',
    cost: 60,
    unlocked: false,
    effectPrompt: '',
    category: 'office',
  },
  {
    id: 'upg-qwen-checklist',
    name: 'Action Checklist Module',
    description: 'Qwen 3.6 Final Reviewer adds a concrete step-by-step build checklist.',
    cost: 80,
    unlocked: false,
    effectPrompt: 'Always include a numbered "Next Steps to Build" checklist at the end.',
    category: 'qwen',
  },
  {
    id: 'upg-comfy-lighting',
    name: 'ComfyUI Studio Lighting Pack',
    description: 'Visual Designer adds lighting, palette hex codes, and sharper composition cues.',
    cost: 90,
    unlocked: false,
    effectPrompt:
      'Include exact hex color swatches and crisp rim-lighting / composition cues in your ComfyUI prompt.',
    category: 'comfyui',
  },
  {
    id: 'upg-unraid-guard',
    name: 'Unraid Cache & Security Audit',
    description: 'Unraid Builder checks NVMe cache wear, permissions, and safe port exposure.',
    cost: 110,
    unlocked: false,
    effectPrompt:
      'Include a short Unraid safety note covering SSD cache wear, PUID/PGID=99:100, and LAN-only ports.',
    category: 'qwen',
  },
  {
    id: 'upg-espresso-bar',
    name: 'Studio Espresso Bar',
    description: 'Adds a glowing pixel espresso bar in the office lounge (+20% Gold per quest).',
    cost: 140,
    unlocked: false,
    effectPrompt: '',
    category: 'office',
  },
];

const DEFAULT_RPG_PROFILE: RpgProfile = {
  studioName: 'Unraid Pixel Studio',
  studioLevel: 1,
  studioXp: 40,
  studioXpToNext: 150,
  gold: 75,
  questsCompleted: 1,
  learningStreak: 1,
  upgrades: DEFAULT_UPGRADES,
};

const DEFAULT_UNRAID_CONFIG: UnraidConfig = {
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
};

const DEFAULT_AGENTS: AgentContainer[] = [
  {
    id: 'agent-planner',
    name: 'Project Planner',
    role: 'Breaks down your idea into clear steps',
    containerName: 'foundry-planner',
    dockerImage: 'ghcr.io/foundrydeck/agent-worker:latest',
    provider: 'ollama-docker',
    model: 'qwen3.6',
    endpointUrl: 'http://192.168.1.50:11434/v1',
    systemPrompt:
      'You are the Project Planner in a small Unraid AI team. Read the user idea and turn it into a clear, easy-to-follow plan: main goal, key features, user screens, and simple technical building blocks. Use plain language and short bullet points.',
    memoryLimit: '2g',
    cpuLimit: '2.0',
    port: 11401,
    enabled: true,
    order: 1,
    lastProbeStatus: 'unknown',
    rpg: { level: 1, xp: 35, xpToNext: 100, clarity: 3, depth: 2, speed: 2, tasksCompleted: 1 },
  },
  {
    id: 'agent-designer',
    name: 'Visual Designer',
    role: 'Creates visual direction & ComfyUI prompts',
    containerName: 'foundry-designer',
    dockerImage: 'ghcr.io/foundrydeck/comfyui-worker:latest',
    provider: 'comfyui-docker',
    model: 'comfyui-sdxl',
    endpointUrl: 'http://192.168.1.50:8188',
    systemPrompt:
      'You are the Visual Designer using ComfyUI. Based on the idea and plan, design the dark-mode look and feel (colors, layout, mood) AND write a clear positive prompt + negative prompt ready for ComfyUI image generation.',
    memoryLimit: '4g',
    cpuLimit: '2.0',
    port: 11402,
    enabled: true,
    order: 2,
    comfyCheckpoint: 'sd_xl_base_1.0.safetensors',
    comfySteps: 20,
    comfyWidth: 1024,
    comfyHeight: 768,
    lastProbeStatus: 'unknown',
    rpg: { level: 1, xp: 40, xpToNext: 100, clarity: 2, depth: 3, speed: 2, tasksCompleted: 1 },
  },
  {
    id: 'agent-builder',
    name: 'Unraid Builder',
    role: 'Plans containers, folders & setup',
    containerName: 'foundry-builder',
    dockerImage: 'ghcr.io/foundrydeck/agent-worker:latest',
    provider: 'ollama-docker',
    model: 'qwen3.6',
    endpointUrl: 'http://192.168.1.50:11434/v1',
    systemPrompt:
      'You are the Unraid Setup Builder running on Qwen 3.6. Define the Docker containers needed, /mnt/user/appdata storage folders, ports, and simple hardware requirements in plain language.',
    memoryLimit: '2g',
    cpuLimit: '1.5',
    port: 11403,
    enabled: true,
    order: 3,
    lastProbeStatus: 'unknown',
    rpg: { level: 1, xp: 30, xpToNext: 100, clarity: 2, depth: 2, speed: 3, tasksCompleted: 1 },
  },
  {
    id: 'agent-reviewer',
    name: 'Final Reviewer',
    role: 'Checks for gaps & combines everything',
    containerName: 'foundry-reviewer',
    dockerImage: 'ghcr.io/foundrydeck/agent-worker:latest',
    provider: 'ollama-docker',
    model: 'qwen3.6',
    endpointUrl: 'http://192.168.1.50:11434/v1',
    systemPrompt:
      'You are the Final Reviewer running on Qwen 3.6. Check the team outputs for anything missing or overly complicated, then combine everything into one clean, easy-to-read Final Design Summary.',
    memoryLimit: '2g',
    cpuLimit: '2.0',
    port: 11404,
    enabled: true,
    order: 4,
    lastProbeStatus: 'unknown',
    rpg: { level: 1, xp: 45, xpToNext: 100, clarity: 3, depth: 2, speed: 2, tasksCompleted: 1 },
  },
];

const SAMPLE_RUN: DesignRun = {
  id: 'run-sample-home-hub',
  title: 'Smart Home Control Panel',
  idea: 'Design a clean dark-mode tablet dashboard for controlling lights, thermostat, and security cameras at home.',
  constraints: 'Easy to read from across the room, runs in Docker on Unraid.',
  mode: 'sequential',
  difficulty: 'normal',
  runtimeMode: 'cloud-preview',
  status: 'completed',
  createdAt: Date.now() - 1000 * 60 * 18,
  startedAt: Date.now() - 1000 * 60 * 18,
  completedAt: Date.now() - 1000 * 60 * 17,
  xpEarned: 60,
  goldEarned: 45,
  learningQuiz: {
    question:
      'Why did the Unraid Builder suggest pausing hidden camera streams when the wall tablet sleeps?',
    options: [
      'To save Unraid CPU & network bandwidth while nobody is watching',
      'Because Docker deletes idle containers every 5 minutes',
      'Because ComfyUI cannot render dark-mode icons otherwise',
    ],
    correctIndex: 0,
    explanation:
      'Live RTSP/WebRTC video transcoding uses continuous CPU and network bandwidth; pausing streams when the screen sleeps keeps your Unraid server cool and quiet.',
  },
  steeringNotes: [],
  handoffs: [
    {
      id: 'h-v3-1',
      timestamp: Date.now() - 1000 * 60 * 18,
      fromAgentId: 'orchestrator',
      fromAgentName: 'Team Coordinator',
      toAgentId: 'agent-planner',
      toAgentName: 'Project Planner',
      summary: 'Quest started: Project Planner (Qwen 3.6) took the brief.',
      type: 'dispatch',
    },
    {
      id: 'h-v3-2',
      timestamp: Date.now() - 1000 * 60 * 17.7,
      fromAgentId: 'agent-planner',
      fromAgentName: 'Project Planner',
      toAgentId: 'agent-designer',
      toAgentName: 'Visual Designer',
      summary: 'Passed 3-zone tablet layout plan to ComfyUI Designer.',
      type: 'handoff',
    },
    {
      id: 'h-v3-3',
      timestamp: Date.now() - 1000 * 60 * 17.4,
      fromAgentId: 'agent-designer',
      fromAgentName: 'Visual Designer',
      toAgentId: 'agent-builder',
      toAgentName: 'Unraid Builder',
      summary: 'Prepared dark-mode color palette & ComfyUI concept art prompt.',
      type: 'handoff',
    },
    {
      id: 'h-v3-4',
      timestamp: Date.now() - 1000 * 60 * 17.1,
      fromAgentId: 'agent-builder',
      fromAgentName: 'Unraid Builder',
      toAgentId: 'agent-reviewer',
      toAgentName: 'Final Reviewer',
      summary: 'Added Unraid Docker setup (Home Assistant bridge + go2rtc).',
      type: 'synthesis',
    },
  ],
  stages: [
    {
      agentId: 'agent-planner',
      agentName: 'Project Planner',
      containerName: 'foundry-planner',
      role: 'Breaks down your idea into clear steps',
      model: 'qwen3.6',
      provider: 'ollama-docker',
      status: 'completed',
      startedAt: Date.now() - 1000 * 60 * 18,
      completedAt: Date.now() - 1000 * 60 * 17.7,
      durationMs: 3200,
      charCount: 380,
      estimatedTokens: 95,
      xpAwarded: 35,
      output: `### Simple Plan\n- **Main Screen**: Big tiles for Living Room Lights, Thermostat (current vs target temp), and 2 Live Camera feeds.\n- **Quick Modes**: One-tap buttons for "Home", "Night", and "Away".\n- **Data Flow**: Dashboard talks to Home Assistant or MQTT running on your Unraid server.`,
    },
    {
      agentId: 'agent-designer',
      agentName: 'Visual Designer',
      containerName: 'foundry-designer',
      role: 'Creates visual direction & ComfyUI prompts',
      model: 'comfyui-sdxl',
      provider: 'comfyui-docker',
      status: 'completed',
      startedAt: Date.now() - 1000 * 60 * 17.7,
      completedAt: Date.now() - 1000 * 60 * 17.4,
      durationMs: 3600,
      charCount: 410,
      estimatedTokens: 102,
      xpAwarded: 40,
      comfyPromptText:
        'minimalist dark mode smart home wall tablet UI mockup, matte charcoal background, soft warm amber lighting sliders, clean large typography, crisp camera cards, high contrast, industrial design, 8k',
      output: `### Visual Direction\n- **Colors**: Deep charcoal background (\`#0B0E14\`), warm amber accents for active lights, soft blue for cooling.\n- **Readability**: Extra-large tap targets and clear temperature numbers.\n\n### ComfyUI Prompt\n\`minimalist dark mode smart home wall tablet UI mockup, matte charcoal background, soft warm amber lighting sliders, clean large typography, crisp camera cards\``,
    },
    {
      agentId: 'agent-builder',
      agentName: 'Unraid Builder',
      containerName: 'foundry-builder',
      role: 'Plans containers, folders & setup',
      model: 'qwen3.6',
      provider: 'ollama-docker',
      status: 'completed',
      startedAt: Date.now() - 1000 * 60 * 17.4,
      completedAt: Date.now() - 1000 * 60 * 17.1,
      durationMs: 2900,
      charCount: 310,
      estimatedTokens: 78,
      xpAwarded: 30,
      output: `### Unraid Setup\n- **Containers**: Dashboard web app (port \`3010\`) + optional RTSP-to-WebRTC bridge (\`go2rtc\`) for cameras.\n- **Storage**: \`/mnt/user/appdata/homepanel\` for saved layouts and custom ComfyUI background art.`,
    },
    {
      agentId: 'agent-reviewer',
      agentName: 'Final Reviewer',
      containerName: 'foundry-reviewer',
      role: 'Checks for gaps & combines everything',
      model: 'qwen3.6',
      provider: 'ollama-docker',
      status: 'completed',
      startedAt: Date.now() - 1000 * 60 * 17.1,
      completedAt: Date.now() - 1000 * 60 * 17,
      durationMs: 3100,
      charCount: 390,
      estimatedTokens: 98,
      xpAwarded: 45,
      output: `### Final Check\n- Dim screen brightness automatically after 10 PM so the wall tablet doesn't light up the hallway.\n- Keep camera streams paused when the tablet screen is asleep to save Unraid CPU.`,
    },
  ],
  finalSynthesis: `# Smart Home Control Panel\n\n### What You Are Building\nA clean, dark-mode wall tablet dashboard running in Docker on Unraid.\n\n### Screen Layout\n1. **Top Bar**: Current time, inside/outside temperature, and quick **Home / Night / Away** buttons.\n2. **Left Side**: Large tap-friendly light switches and thermostat dial.\n3. **Right Side**: Live security camera previews (via \`go2rtc\`).\n\n### Unraid Setup\n- Store config & ComfyUI theme graphics in \`/mnt/user/appdata/homepanel\`.\n- Auto-dim screen at night and pause hidden camera streams.`,
};

function createInitialState(): WorkforceState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    agents: DEFAULT_AGENTS,
    runs: [SAMPLE_RUN],
    unraidConfig: DEFAULT_UNRAID_CONFIG,
    rpgProfile: DEFAULT_RPG_PROFILE,
    activeRunId: SAMPLE_RUN.id,
  };
}

function loadState(): WorkforceState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<WorkforceState>;

      if (parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
        const fresh = createInitialState();
        fs.writeFileSync(STATE_FILE, JSON.stringify(fresh, null, 2), 'utf-8');
        return fresh;
      }

      const fixedRuns = (parsed.runs || []).map((run) => {
        if (run.status === 'running') {
          return {
            ...run,
            status: 'aborted' as const,
            error: 'Server restarted while quest was running.',
            stages: run.stages.map((s) =>
              s.status === 'running' || s.status === 'queued'
                ? { ...s, status: 'aborted' as const }
                : s
            ),
          };
        }
        return run;
      });

      return {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        agents: parsed.agents?.length ? parsed.agents : DEFAULT_AGENTS,
        runs: fixedRuns,
        unraidConfig: { ...DEFAULT_UNRAID_CONFIG, ...(parsed.unraidConfig || {}) },
        rpgProfile: parsed.rpgProfile || DEFAULT_RPG_PROFILE,
        activeRunId: parsed.activeRunId ?? (fixedRuns[0]?.id || null),
      };
    }
  } catch (err) {
    console.error('Failed to load persisted state, using defaults:', err);
  }
  return createInitialState();
}

let state: WorkforceState = loadState();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persistState(immediate = false) {
  const write = () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist state:', err);
    }
  };
  if (immediate) {
    if (saveTimer) clearTimeout(saveTimer);
    write();
    return;
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 400);
}

type SseClient = {
  id: string;
  res: express.Response;
};

const sseClients = new Set<SseClient>();

function broadcastEvent(event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

const activeAbortControllers = new Map<string, AbortController>();

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function awardXpToAgent(agent: AgentContainer, xpGain: number) {
  const rpg = agent.rpg || {
    level: 1,
    xp: 0,
    xpToNext: 100,
    clarity: 2,
    depth: 2,
    speed: 2,
    tasksCompleted: 0,
  };
  rpg.xp += xpGain;
  rpg.tasksCompleted += 1;
  while (rpg.xp >= rpg.xpToNext) {
    rpg.xp -= rpg.xpToNext;
    rpg.level += 1;
    rpg.xpToNext = Math.round(rpg.xpToNext * 1.4);
    rpg.clarity += 1;
    rpg.depth += 1;
  }
  agent.rpg = rpg;
}

function awardXpToStudio(xpGain: number, goldGain: number) {
  const prof = state.rpgProfile;
  prof.studioXp += xpGain;
  prof.gold += goldGain;
  prof.questsCompleted += 1;
  while (prof.studioXp >= prof.studioXpToNext) {
    prof.studioXp -= prof.studioXpToNext;
    prof.studioLevel += 1;
    prof.studioXpToNext = Math.round(prof.studioXpToNext * 1.45);
  }
}

async function streamOpenAICompatible(
  endpointUrl: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  signal: AbortSignal,
  onChunk: (delta: string) => void
): Promise<string> {
  const normalizedBase = endpointUrl.replace(/\/+$/, '');
  const url = normalizedBase.endsWith('/chat/completions')
    ? normalizedBase
    : `${normalizedBase}/chat/completions`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Qwen/Ollama endpoint (${url}) returned HTTP ${response.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`
    );
  }

  if (!response.body) {
    throw new Error(`No response body from ${url}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = '';
  let buffer = '';

  while (true) {
    if (signal.aborted) {
      await reader.cancel();
      throw new DOMException('Aborted', 'AbortError');
    }
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr);
        const delta =
          parsed?.choices?.[0]?.delta?.content ?? parsed?.message?.content ?? '';
        if (delta) {
          fullText += delta;
          onChunk(delta);
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }

  return fullText;
}

async function streamGeminiFree(
  systemPrompt: string,
  userPrompt: string,
  signal: AbortSignal,
  onChunk: (delta: string) => void
): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'Preview mode needs GEMINI_API_KEY in Settings > Secrets, or switch to My Unraid Server mode to use your own Qwen 3.6 + ComfyUI containers.'
    );
  }

  const stream = await ai.models.generateContentStream({
    model: 'gemini-4-hydrogen',
    contents: userPrompt,
    config: {
      systemInstruction: systemPrompt,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  let fullText = '';
  for await (const chunk of stream) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const text = chunk.text ?? '';
    if (text) {
      fullText += text;
      onChunk(text);
    }
  }
  return fullText;
}

async function generateLearningQuiz(run: DesignRun): Promise<LearningQuestion | undefined> {
  if (run.runtimeMode !== 'cloud-preview' || !process.env.GEMINI_API_KEY) {
    return undefined;
  }
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Based on this design summary, create 1 practical multiple-choice learning question (3 options) to help the user understand an architectural or Docker/ComfyUI concept from their project:\n\n${run.finalSynthesis.slice(0, 1500)}`,
      config: {
        systemInstruction:
          'You are a friendly mentor teaching system design and Unraid Docker concepts. Keep the question practical and concise.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
          },
          required: ['question', 'options', 'correctIndex', 'explanation'],
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const parsed = JSON.parse(res.text || '{}') as LearningQuestion;
    if (parsed.question && Array.isArray(parsed.options) && parsed.options.length >= 2) {
      return {
        ...parsed,
        options: parsed.options.slice(0, 3),
        correctIndex: Math.min(Math.max(0, parsed.correctIndex || 0), parsed.options.length - 1),
      };
    }
  } catch {
    // Non-blocking optional learning quiz
  }
  return undefined;
}

function extractComfyPrompt(markdownOutput: string, fallbackIdea: string): string {
  const match =
    markdownOutput.match(/COMFYUI_PROMPT:\s*(.+)/i) ||
    markdownOutput.match(/### ComfyUI Prompt[\s\S]*?`([^`]+)`/i);
  if (match && match[1]) {
    return match[1].trim().replace(/^["'`]|["'`]$/g, '');
  }
  return `dark mode modern software UI concept mockup for ${fallbackIdea.slice(0, 120)}, clean layout, crisp typography, studio lighting`;
}

async function runComfyUIWorkflow(
  comfyBaseUrl: string,
  positivePrompt: string,
  agent: AgentContainer,
  signal: AbortSignal
): Promise<string[]> {
  const base = comfyBaseUrl.replace(/\/+$/, '');
  const checkpoint = agent.comfyCheckpoint || 'sd_xl_base_1.0.safetensors';
  const steps = agent.comfySteps || 20;
  const width = agent.comfyWidth || 1024;
  const height = agent.comfyHeight || 768;

  const workflow = {
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed: Math.floor(Math.random() * 1_000_000_000),
        steps,
        cfg: 7,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
        model: ['4', 0],
        positive: ['6', 0],
        negative: ['7', 0],
        latent_image: ['5', 0],
      },
    },
    '4': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: checkpoint },
    },
    '5': {
      class_type: 'EmptyLatentImage',
      inputs: { width, height, batch_size: 1 },
    },
    '6': {
      class_type: 'CLIPTextEncode',
      inputs: { text: positivePrompt, clip: ['4', 1] },
    },
    '7': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: 'blurry, cluttered, watermark, low quality, unreadable text',
        clip: ['4', 1],
      },
    },
    '8': {
      class_type: 'VAEDecode',
      inputs: { samples: ['3', 0], vae: ['4', 2] },
    },
    '9': {
      class_type: 'SaveImage',
      inputs: { filename_prefix: 'foundrydeck', images: ['8', 0] },
    },
  };

  const queueRes = await fetch(`${base}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow }),
    signal,
  });

  if (!queueRes.ok) {
    const txt = await queueRes.text().catch(() => '');
    throw new Error(
      `ComfyUI (${base}/prompt) returned HTTP ${queueRes.status}${txt ? `: ${txt.slice(0, 160)}` : ''}`
    );
  }

  const queued = (await queueRes.json()) as { prompt_id?: string };
  if (!queued.prompt_id) {
    throw new Error('ComfyUI did not return a prompt_id.');
  }

  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    await new Promise((r) => setTimeout(r, 1500));

    const histRes = await fetch(`${base}/history/${queued.prompt_id}`, { signal });
    if (!histRes.ok) continue;
    const histData = (await histRes.json()) as Record<
      string,
      {
        outputs?: Record<
          string,
          { images?: Array<{ filename: string; subfolder?: string; type?: string }> }
        >;
      }
    >;
    const entry = histData[queued.prompt_id];
    if (!entry?.outputs) continue;

    const urls: string[] = [];
    for (const nodeOut of Object.values(entry.outputs)) {
      for (const img of nodeOut.images || []) {
        const viewUrl = `${base}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder || '')}&type=${encodeURIComponent(img.type || 'output')}`;
        urls.push(`/api/comfy-image?url=${encodeURIComponent(viewUrl)}`);
      }
    }
    if (urls.length > 0) return urls;
  }

  throw new Error('Timed out waiting for ComfyUI to finish rendering.');
}

async function executeAgentStage(
  run: DesignRun,
  stage: AgentStageResult,
  agent: AgentContainer,
  prompt: string,
  signal: AbortSignal
): Promise<string> {
  stage.status = 'running';
  stage.startedAt = Date.now();
  stage.output = '';
  stage.imageUrls = [];
  stage.comfyPromptText = undefined;
  stage.charCount = 0;
  stage.estimatedTokens = 0;
  stage.error = undefined;

  broadcastEvent('agent:status', {
    runId: run.id,
    agentId: stage.agentId,
    status: 'running',
    startedAt: stage.startedAt,
  });

  const onChunk = (delta: string) => {
    stage.output += delta;
    stage.charCount = stage.output.length;
    stage.estimatedTokens = estimateTokens(stage.output);
    broadcastEvent('agent:chunk', {
      runId: run.id,
      agentId: stage.agentId,
      delta,
      charCount: stage.charCount,
      estimatedTokens: stage.estimatedTokens,
    });
    persistState(false);
  };

  try {
    let result = '';
    const useCloudPreview =
      run.runtimeMode === 'cloud-preview' || agent.provider === 'gemini-free';

    // Apply unlocked studio upgrades to system prompt
    const unlockedEffects = state.rpgProfile.upgrades
      .filter((u) => {
        if (!u.unlocked || !u.effectPrompt) return false;
        if (agent.provider === 'comfyui-docker') return u.category === 'comfyui';
        return u.category === 'qwen';
      })
      .map((u) => u.effectPrompt);

    const rpgSkillLine = agent.rpg
      ? `Your current RPG rank is Level ${agent.rpg.level} (Clarity ${agent.rpg.clarity}, Depth ${agent.rpg.depth}, Speed ${agent.rpg.speed}).`
      : '';

    const effectiveSystemPrompt = [
      agent.systemPrompt,
      rpgSkillLine,
      ...unlockedEffects,
      agent.provider === 'comfyui-docker'
        ? 'Always include a line starting with "COMFYUI_PROMPT:" containing a single-line comma-separated image prompt for ComfyUI.'
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (useCloudPreview) {
      result = await streamGeminiFree(effectiveSystemPrompt, prompt, signal, onChunk);
    } else if (agent.provider === 'comfyui-docker') {
      const qwenUrl = state.unraidConfig.ollamaSharedUrl;
      result = await streamOpenAICompatible(
        qwenUrl,
        'qwen3.6',
        effectiveSystemPrompt,
        prompt,
        signal,
        onChunk
      );

      const comfyPrompt = extractComfyPrompt(result, run.idea);
      stage.comfyPromptText = comfyPrompt;
      onChunk(`\n\n---\nSending prompt to ComfyUI (${agent.endpointUrl})...`);

      const images = await runComfyUIWorkflow(
        agent.endpointUrl || state.unraidConfig.comfyuiSharedUrl,
        comfyPrompt,
        agent,
        signal
      );
      stage.imageUrls = images;
      onChunk(`\nRendered ${images.length} image(s) in ComfyUI.`);
    } else {
      result = await streamOpenAICompatible(
        agent.endpointUrl || state.unraidConfig.ollamaSharedUrl,
        agent.model || 'qwen3.6',
        effectiveSystemPrompt,
        prompt,
        signal,
        onChunk
      );
    }

    if (agent.provider === 'comfyui-docker' && !stage.comfyPromptText) {
      stage.comfyPromptText = extractComfyPrompt(result, run.idea);
    }

    // Calculate XP reward for this stage
    const diffMult =
      run.difficulty === 'boss' ? 2.2 : run.difficulty === 'normal' ? 1.5 : 1.0;
    const monitorBonus = state.rpgProfile.upgrades.find(
      (u) => u.id === 'upg-dual-monitors' && u.unlocked
    )
      ? 1.25
      : 1.0;
    const stageXp = Math.round(30 * diffMult * monitorBonus);
    stage.xpAwarded = stageXp;
    awardXpToAgent(agent, stageXp);

    stage.status = 'completed';
    stage.completedAt = Date.now();
    stage.durationMs = stage.completedAt - (stage.startedAt || stage.completedAt);
    stage.charCount = stage.output.length;
    stage.estimatedTokens = estimateTokens(stage.output);

    broadcastEvent('agent:status', {
      runId: run.id,
      agentId: stage.agentId,
      status: 'completed',
      completedAt: stage.completedAt,
      durationMs: stage.durationMs,
      charCount: stage.charCount,
      estimatedTokens: stage.estimatedTokens,
      imageUrls: stage.imageUrls,
      comfyPromptText: stage.comfyPromptText,
      xpAwarded: stageXp,
    });
    broadcastEvent('state:updated', {
      agents: state.agents,
      rpgProfile: state.rpgProfile,
    });
    persistState(true);
    return stage.output;
  } catch (err: unknown) {
    const isAbort =
      signal.aborted ||
      (err instanceof Error && (err.name === 'AbortError' || err.message.includes('Aborted')));

    if (isAbort) {
      stage.status = 'aborted';
      stage.completedAt = Date.now();
      stage.durationMs = stage.completedAt - (stage.startedAt || stage.completedAt);
      broadcastEvent('agent:status', {
        runId: run.id,
        agentId: stage.agentId,
        status: 'aborted',
        completedAt: stage.completedAt,
        durationMs: stage.durationMs,
      });
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    stage.status = 'error';
    stage.error = message;
    stage.completedAt = Date.now();
    stage.durationMs = stage.completedAt - (stage.startedAt || stage.completedAt);

    broadcastEvent('agent:status', {
      runId: run.id,
      agentId: stage.agentId,
      status: 'error',
      error: message,
      completedAt: stage.completedAt,
      durationMs: stage.durationMs,
    });
    persistState(true);
    throw err;
  }
}

function addHandoff(run: DesignRun, handoff: Omit<HandoffEvent, 'id' | 'timestamp'>) {
  const event: HandoffEvent = {
    id: `ho-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    ...handoff,
  };
  run.handoffs.push(event);
  broadcastEvent('handoff:created', { runId: run.id, handoff: event });
  persistState(false);
}

function buildContextPrompt(
  run: DesignRun,
  priorOutputs: Array<{ name: string; role: string; output: string }>,
  extraDirective?: string
): string {
  const steeringBlock =
    run.steeringNotes.length > 0
      ? `\n\n## Operator Notes\n${run.steeringNotes.map((n) => `- ${n.message}`).join('\n')}`
      : '';

  const priorBlock =
    priorOutputs.length > 0
      ? `\n\n## What the Team Has Done So Far\n${priorOutputs
          .map((p) => `### ${p.name}\n${p.output}`)
          .join('\n\n')}`
      : '';

  const difficultyNote =
    run.difficulty === 'boss'
      ? 'This is a Boss Quest: include real edge cases, failure modes, and a "Key Concept Learned" callout.'
      : run.difficulty === 'normal'
      ? 'Include one short "Key Tip" explaining why you made a design decision.'
      : 'Keep it crisp and beginner-friendly.';

  return [
    `## Quest: ${run.title} (${run.difficulty.toUpperCase()})`,
    `**User Idea:**\n${run.idea}`,
    run.constraints ? `**Notes / Limits:**\n${run.constraints}` : '',
    steeringBlock,
    priorBlock,
    extraDirective ? `\n\n## Your Task\n${extraDirective}` : '',
    `\n\n${difficultyNote} Keep your answer clear, plain-English, and structured in short Markdown sections (220-420 words).`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function orchestrateRun(runId: string) {
  const run = state.runs.find((r) => r.id === runId);
  if (!run) return;

  const controller = new AbortController();
  activeAbortControllers.set(runId, controller);

  run.status = 'running';
  run.startedAt = Date.now();
  run.completedAt = undefined;
  run.error = undefined;
  run.finalSynthesis = '';
  run.handoffs = [];
  run.learningQuiz = undefined;

  const enabledAgents = state.agents
    .filter((a) => a.enabled)
    .sort((a, b) => a.order - b.order);

  if (enabledAgents.length === 0) {
    run.status = 'error';
    run.error = 'No enabled agents in your studio.';
    broadcastEvent('run:updated', { run });
    persistState(true);
    activeAbortControllers.delete(runId);
    return;
  }

  run.stages = enabledAgents.map((a) => ({
    agentId: a.id,
    agentName: a.name,
    containerName: a.containerName,
    role: a.role,
    model: a.provider === 'comfyui-docker' ? 'ComfyUI' : a.model,
    provider: a.provider,
    status: 'queued',
    output: '',
    imageUrls: [],
    charCount: 0,
    estimatedTokens: 0,
  }));

  broadcastEvent('run:updated', { run });
  persistState(true);

  try {
    const collected: Array<{ name: string; role: string; output: string }> = [];

    if (run.mode === 'parallel-merge' && enabledAgents.length >= 2) {
      const workers = enabledAgents.slice(0, -1);
      const reviewer = enabledAgents[enabledAgents.length - 1];

      for (const w of workers) {
        addHandoff(run, {
          fromAgentId: 'orchestrator',
          fromAgentName: 'Studio Lead',
          toAgentId: w.id,
          toAgentName: w.name,
          summary: `Started ${w.name} (${w.provider === 'comfyui-docker' ? 'ComfyUI' : w.model}).`,
          type: 'dispatch',
        });
      }

      const results = await Promise.all(
        workers.map(async (agent) => {
          const stage = run.stages.find((s) => s.agentId === agent.id)!;
          const out = await executeAgentStage(
            run,
            stage,
            agent,
            buildContextPrompt(run, [], `Focus on your role: ${agent.role}.`),
            controller.signal
          );
          return { agent, out };
        })
      );

      for (const { agent, out } of results) {
        collected.push({ name: agent.name, role: agent.role, output: out });
        addHandoff(run, {
          fromAgentId: agent.id,
          fromAgentName: agent.name,
          toAgentId: reviewer.id,
          toAgentName: reviewer.name,
          summary: `Delivered ${agent.name}'s work to ${reviewer.name}.`,
          type: 'handoff',
        });
      }

      const revStage = run.stages.find((s) => s.agentId === reviewer.id)!;
      const finalOut = await executeAgentStage(
        run,
        revStage,
        reviewer,
        buildContextPrompt(
          run,
          collected,
          'Combine everyone’s work above into one clear Final Design Summary.'
        ),
        controller.signal
      );
      run.finalSynthesis = finalOut;
      addHandoff(run, {
        fromAgentId: reviewer.id,
        fromAgentName: reviewer.name,
        toAgentId: 'operator',
        toAgentName: 'You',
        summary: 'Quest complete! Final Design Summary is ready.',
        type: 'synthesis',
      });
    } else {
      for (let i = 0; i < enabledAgents.length; i++) {
        const agent = enabledAgents[i];
        const stage = run.stages.find((s) => s.agentId === agent.id)!;
        const prev = i > 0 ? enabledAgents[i - 1] : null;

        addHandoff(run, {
          fromAgentId: prev ? prev.id : 'orchestrator',
          fromAgentName: prev ? prev.name : 'Studio Lead',
          toAgentId: agent.id,
          toAgentName: agent.name,
          summary: prev
            ? `Walked scroll from ${prev.name} to ${agent.name}.`
            : `Started ${agent.name} (${agent.provider === 'comfyui-docker' ? 'ComfyUI' : agent.model}).`,
          type: prev ? 'handoff' : 'dispatch',
        });

        const isLast = i === enabledAgents.length - 1;
        const out = await executeAgentStage(
          run,
          stage,
          agent,
          buildContextPrompt(
            run,
            collected,
            isLast
              ? 'Review the work above and write one clean, unified Final Design Summary.'
              : `Complete your part (${agent.role}) cleanly for the next office.`
          ),
          controller.signal
        );
        collected.push({ name: agent.name, role: agent.role, output: out });

        if (isLast) {
          run.finalSynthesis = out;
          addHandoff(run, {
            fromAgentId: agent.id,
            fromAgentName: agent.name,
            toAgentId: 'operator',
            toAgentName: 'You',
            summary: 'Quest complete! Final Design Summary is ready.',
            type: 'synthesis',
          });
        }
      }
    }

    // Studio RPG rewards
    const diffMult =
      run.difficulty === 'boss' ? 2.5 : run.difficulty === 'normal' ? 1.5 : 1.0;
    const espressoBonus = state.rpgProfile.upgrades.find(
      (u) => u.id === 'upg-espresso-bar' && u.unlocked
    )
      ? 1.2
      : 1.0;
    const studioXpGain = Math.round(45 * diffMult);
    const goldGain = Math.round(35 * diffMult * espressoBonus);

    run.xpEarned = studioXpGain;
    run.goldEarned = goldGain;
    awardXpToStudio(studioXpGain, goldGain);

    // Optional learning check question
    const quiz = await generateLearningQuiz(run);
    if (quiz) {
      run.learningQuiz = quiz;
    }

    run.status = 'completed';
    run.completedAt = Date.now();
    broadcastEvent('run:updated', { run });
    broadcastEvent('state:updated', {
      agents: state.agents,
      rpgProfile: state.rpgProfile,
    });
    persistState(true);
  } catch (err: unknown) {
    const isAbort =
      controller.signal.aborted ||
      (err instanceof Error && (err.name === 'AbortError' || err.message.includes('Aborted')));

    if (isAbort) {
      run.status = 'aborted';
      run.completedAt = Date.now();
      run.stages = run.stages.map((s) =>
        s.status === 'queued' || s.status === 'running' ? { ...s, status: 'aborted' } : s
      );
      addHandoff(run, {
        fromAgentId: 'operator',
        fromAgentName: 'You',
        toAgentId: 'orchestrator',
        toAgentName: 'Studio Lead',
        summary: 'Paused / stopped the quest.',
        type: 'error',
      });
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      run.status = 'error';
      run.error = msg;
      run.completedAt = Date.now();
      run.stages = run.stages.map((s) =>
        s.status === 'queued' ? { ...s, status: 'aborted' } : s
      );
      addHandoff(run, {
        fromAgentId: 'orchestrator',
        fromAgentName: 'Studio Lead',
        toAgentId: 'operator',
        toAgentName: 'You',
        summary: `Quest halted: ${msg}`,
        type: 'error',
      });
    }

    broadcastEvent('run:updated', { run });
    persistState(true);
  } finally {
    activeAbortControllers.delete(runId);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/stream', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const client: SseClient = {
      id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      res,
    };
    sseClients.add(client);
    res.write(`event: sync\ndata: ${JSON.stringify(state)}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(client);
    });
  });

  app.get('/api/state', (_req, res) => {
    res.json(state);
  });

  app.get('/api/comfy-image', async (req, res) => {
    const rawUrl = String(req.query.url || '');
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      res.status(400).send('Invalid URL');
      return;
    }
    try {
      const r = await fetch(rawUrl);
      if (!r.ok) {
        res.status(r.status).send('Failed to fetch ComfyUI image');
        return;
      }
      const contentType = r.headers.get('content-type') || 'image/png';
      const buf = Buffer.from(await r.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.send(buf);
    } catch {
      res.status(502).send('Could not reach ComfyUI image endpoint');
    }
  });

  // RPG Endpoints
  app.post('/api/rpg/upgrades/:id/buy', (req, res) => {
    const upgrade = state.rpgProfile.upgrades.find((u) => u.id === req.params.id);
    if (!upgrade) {
      res.status(404).json({ error: 'Upgrade not found.' });
      return;
    }
    if (upgrade.unlocked) {
      res.json(state.rpgProfile);
      return;
    }
    if (state.rpgProfile.gold < upgrade.cost) {
      res.status(400).json({ error: 'Not enough Gold yet. Complete more quests!' });
      return;
    }
    state.rpgProfile.gold -= upgrade.cost;
    upgrade.unlocked = true;
    persistState(true);
    broadcastEvent('state:updated', { rpgProfile: state.rpgProfile });
    res.json(state.rpgProfile);
  });

  app.post('/api/rpg/agents/:id/train', (req, res) => {
    const agent = state.agents.find((a) => a.id === req.params.id);
    const { stat } = req.body as { stat?: 'clarity' | 'depth' | 'speed' };
    if (!agent || !stat || !['clarity', 'depth', 'speed'].includes(stat)) {
      res.status(400).json({ error: 'Invalid agent or stat.' });
      return;
    }
    const cost = 25;
    if (state.rpgProfile.gold < cost) {
      res.status(400).json({ error: 'Need 25 Gold to train an agent.' });
      return;
    }
    state.rpgProfile.gold -= cost;
    if (!agent.rpg) {
      agent.rpg = {
        level: 1,
        xp: 0,
        xpToNext: 100,
        clarity: 2,
        depth: 2,
        speed: 2,
        tasksCompleted: 0,
      };
    }
    agent.rpg[stat] += 1;
    persistState(true);
    broadcastEvent('state:updated', {
      agents: state.agents,
      rpgProfile: state.rpgProfile,
    });
    res.json({ agent, rpgProfile: state.rpgProfile });
  });

  app.post('/api/runs/:id/quiz/answer', (req, res) => {
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run || !run.learningQuiz) {
      res.status(404).json({ error: 'Learning check not found.' });
      return;
    }
    const { answerIndex } = req.body as { answerIndex?: number };
    if (typeof answerIndex !== 'number') {
      res.status(400).json({ error: 'Answer index required.' });
      return;
    }
    run.learningQuiz.answeredIndex = answerIndex;
    const isCorrect = answerIndex === run.learningQuiz.correctIndex;
    if (isCorrect && !run.learningQuiz.rewardClaimed) {
      run.learningQuiz.rewardClaimed = true;
      state.rpgProfile.learningStreak += 1;
      awardXpToStudio(50, 30);
      // Reduce questsCompleted inflation from quiz bonus
      state.rpgProfile.questsCompleted = Math.max(1, state.rpgProfile.questsCompleted - 1);
    }
    persistState(true);
    broadcastEvent('run:updated', { run });
    broadcastEvent('state:updated', { rpgProfile: state.rpgProfile });
    res.json({ run, rpgProfile: state.rpgProfile, isCorrect });
  });

  app.post('/api/agents', (req, res) => {
    const body = req.body as Partial<AgentContainer>;
    if (!body.name || !body.role) {
      res.status(400).json({ error: 'Name and job description are required.' });
      return;
    }
    const maxOrder = state.agents.reduce((m, a) => Math.max(m, a.order), 0);
    const slug = body.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const provider = body.provider || 'ollama-docker';
    const newAgent: AgentContainer = {
      id: `agent-${Date.now()}`,
      name: body.name.trim(),
      role: body.role.trim(),
      containerName: body.containerName?.trim() || `foundry-${slug || 'agent'}`,
      dockerImage:
        provider === 'comfyui-docker'
          ? 'ghcr.io/foundrydeck/comfyui-worker:latest'
          : 'ghcr.io/foundrydeck/agent-worker:latest',
      provider,
      model:
        body.model?.trim() ||
        (provider === 'comfyui-docker' ? 'comfyui-sdxl' : 'qwen3.6'),
      endpointUrl:
        body.endpointUrl?.trim() ||
        (provider === 'comfyui-docker'
          ? state.unraidConfig.comfyuiSharedUrl
          : state.unraidConfig.ollamaSharedUrl),
      systemPrompt:
        body.systemPrompt?.trim() ||
        `You are ${body.name.trim()} (${body.role.trim()}) in an Unraid AI team.`,
      memoryLimit: body.memoryLimit?.trim() || (provider === 'comfyui-docker' ? '4g' : '2g'),
      cpuLimit: body.cpuLimit?.trim() || '1.5',
      port: Number(body.port) || 11405 + state.agents.length,
      enabled: body.enabled ?? true,
      order: body.order ?? maxOrder + 1,
      comfyCheckpoint: body.comfyCheckpoint || 'sd_xl_base_1.0.safetensors',
      comfySteps: body.comfySteps || 20,
      comfyWidth: body.comfyWidth || 1024,
      comfyHeight: body.comfyHeight || 768,
      lastProbeStatus: 'unknown',
      rpg: {
        level: 1,
        xp: 0,
        xpToNext: 100,
        clarity: 2,
        depth: 2,
        speed: 2,
        tasksCompleted: 0,
      },
    };
    state.agents.push(newAgent);
    persistState(true);
    broadcastEvent('state:updated', {
      agents: state.agents,
      unraidConfig: state.unraidConfig,
    });
    res.status(201).json(newAgent);
  });

  app.put('/api/agents/:id', (req, res) => {
    const idx = state.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    const patch = req.body as Partial<AgentContainer>;
    state.agents[idx] = { ...state.agents[idx], ...patch, id: state.agents[idx].id };
    persistState(true);
    broadcastEvent('state:updated', {
      agents: state.agents,
      unraidConfig: state.unraidConfig,
    });
    res.json(state.agents[idx]);
  });

  app.delete('/api/agents/:id', (req, res) => {
    if (state.agents.length <= 1) {
      res.status(400).json({ error: 'Keep at least one agent on your team.' });
      return;
    }
    state.agents = state.agents.filter((a) => a.id !== req.params.id);
    persistState(true);
    broadcastEvent('state:updated', {
      agents: state.agents,
      unraidConfig: state.unraidConfig,
    });
    res.json({ ok: true });
  });

  app.post('/api/agents/:id/probe', async (req, res) => {
    const agent = state.agents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }

    const start = Date.now();
    if (agent.provider === 'gemini-free') {
      agent.lastProbeStatus = process.env.GEMINI_API_KEY ? 'reachable' : 'unreachable';
      agent.lastProbeLatencyMs = Date.now() - start;
      agent.lastProbeMessage = process.env.GEMINI_API_KEY
        ? 'Cloud Preview runtime is ready.'
        : 'GEMINI_API_KEY is not set.';
      persistState(true);
      broadcastEvent('state:updated', {
        agents: state.agents,
        unraidConfig: state.unraidConfig,
      });
      res.json(agent);
      return;
    }

    const isComfy = agent.provider === 'comfyui-docker';
    const base = (
      agent.endpointUrl ||
      (isComfy ? state.unraidConfig.comfyuiSharedUrl : state.unraidConfig.ollamaSharedUrl)
    ).replace(/\/+$/, '');
    const probeUrl = isComfy ? `${base}/system_stats` : `${base}/models`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const r = await fetch(probeUrl, { signal: controller.signal });
      clearTimeout(timer);
      const latency = Date.now() - start;
      if (r.ok) {
        agent.lastProbeStatus = 'reachable';
        agent.lastProbeLatencyMs = latency;
        agent.lastProbeMessage = isComfy
          ? `ComfyUI connected in ${latency}ms.`
          : `Qwen 3.6 Ollama connected in ${latency}ms.`;
      } else {
        agent.lastProbeStatus = 'unreachable';
        agent.lastProbeLatencyMs = latency;
        agent.lastProbeMessage = `Endpoint returned HTTP ${r.status}.`;
      }
    } catch (err: unknown) {
      agent.lastProbeStatus = 'unreachable';
      agent.lastProbeLatencyMs = Date.now() - start;
      agent.lastProbeMessage = `Cannot reach ${probeUrl} from this server (${err instanceof Error ? err.message : 'network unreachable'}). Use Preview Mode here or run on your Unraid LAN.`;
    }

    persistState(true);
    broadcastEvent('state:updated', {
      agents: state.agents,
      unraidConfig: state.unraidConfig,
    });
    res.json(agent);
  });

  app.put('/api/unraid-config', (req, res) => {
    state.unraidConfig = { ...state.unraidConfig, ...req.body };
    persistState(true);
    broadcastEvent('state:updated', {
      agents: state.agents,
      unraidConfig: state.unraidConfig,
    });
    res.json(state.unraidConfig);
  });

  app.post('/api/runs', (req, res) => {
    const { title, idea, constraints, mode, difficulty, runtimeMode, autoStart } =
      req.body as {
        title?: string;
        idea?: string;
        constraints?: string;
        mode?: CoordinationMode;
        difficulty?: QuestDifficulty;
        runtimeMode?: RuntimeEnvironmentMode;
        autoStart?: boolean;
      };

    if (!idea || !idea.trim()) {
      res.status(400).json({ error: 'Please write your idea first.' });
      return;
    }

    const derivedTitle =
      title?.trim() ||
      idea
        .trim()
        .split(/[.!?\n]/)[0]
        .slice(0, 60);

    const enabledAgents = state.agents
      .filter((a) => a.enabled)
      .sort((a, b) => a.order - b.order);

    const newRun: DesignRun = {
      id: `run-${Date.now()}`,
      title: derivedTitle,
      idea: idea.trim(),
      constraints: constraints?.trim() || '',
      mode: mode || 'sequential',
      difficulty: difficulty || 'normal',
      runtimeMode: runtimeMode || state.unraidConfig.runtimeMode || 'cloud-preview',
      status: 'queued',
      createdAt: Date.now(),
      stages: enabledAgents.map((a) => ({
        agentId: a.id,
        agentName: a.name,
        containerName: a.containerName,
        role: a.role,
        model: a.provider === 'comfyui-docker' ? 'ComfyUI' : a.model,
        provider: a.provider,
        status: 'queued',
        output: '',
        imageUrls: [],
        charCount: 0,
        estimatedTokens: 0,
      })),
      handoffs: [],
      steeringNotes: [],
      finalSynthesis: '',
    };

    state.runs.unshift(newRun);
    state.activeRunId = newRun.id;
    persistState(true);
    broadcastEvent('run:created', { run: newRun, activeRunId: state.activeRunId });

    if (autoStart !== false) {
      void orchestrateRun(newRun.id);
    }

    res.status(201).json(newRun);
  });

  app.post('/api/runs/:id/start', (req, res) => {
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Quest not found.' });
      return;
    }
    if (run.status === 'running') {
      res.status(409).json({ error: 'Quest is already running.' });
      return;
    }
    run.runtimeMode = state.unraidConfig.runtimeMode || run.runtimeMode;
    state.activeRunId = run.id;
    void orchestrateRun(run.id);
    res.json({ ok: true, runId: run.id });
  });

  app.post('/api/runs/:id/abort', (req, res) => {
    const controller = activeAbortControllers.get(req.params.id);
    if (controller) {
      controller.abort();
      res.json({ ok: true });
      return;
    }
    const run = state.runs.find((r) => r.id === req.params.id);
    if (run && run.status === 'running') {
      run.status = 'aborted';
      broadcastEvent('run:updated', { run });
      persistState(true);
    }
    res.json({ ok: true });
  });

  app.post('/api/runs/:id/steer', (req, res) => {
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Quest not found.' });
      return;
    }
    const { message } = req.body as { message?: string };
    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Note text is required.' });
      return;
    }

    run.steeringNotes.push({
      id: `steer-${Date.now()}`,
      timestamp: Date.now(),
      message: message.trim(),
    });

    addHandoff(run, {
      fromAgentId: 'operator',
      fromAgentName: 'You',
      toAgentId: 'orchestrator',
      toAgentName: 'Team',
      summary: `Note added: "${message.trim()}"`,
      type: 'steering',
    });

    broadcastEvent('run:updated', { run });
    persistState(true);
    res.json(run);
  });

  app.post('/api/runs/:id/select', (req, res) => {
    const run = state.runs.find((r) => r.id === req.params.id);
    if (!run) {
      res.status(404).json({ error: 'Quest not found.' });
      return;
    }
    state.activeRunId = run.id;
    persistState(true);
    res.json({ activeRunId: state.activeRunId });
  });

  app.delete('/api/runs/:id', (req, res) => {
    const controller = activeAbortControllers.get(req.params.id);
    if (controller) controller.abort();
    state.runs = state.runs.filter((r) => r.id !== req.params.id);
    if (state.activeRunId === req.params.id) {
      state.activeRunId = state.runs[0]?.id || null;
    }
    persistState(true);
    broadcastEvent('run:deleted', { runId: req.params.id, activeRunId: state.activeRunId });
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FoundryDeck RPG server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
