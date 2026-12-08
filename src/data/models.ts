import type { FreeModelCatalogItem } from '../types/workforce';

export const FREE_MODEL_CATALOG: FreeModelCatalogItem[] = [
  {
    id: 'qwen3.6',
    name: 'Qwen 3.6 (Main Agents)',
    provider: 'ollama-docker',
    ramRequired: '16 GB',
    vramRequired: '8–12 GB',
    bestFor: 'Main planning, reasoning, specs, and final review on Unraid',
    pullCommand: 'docker exec foundry-ollama ollama pull qwen3.6',
  },
  {
    id: 'comfyui-sdxl',
    name: 'ComfyUI + SDXL / Flux Schnell',
    provider: 'comfyui-docker',
    ramRequired: '16 GB',
    vramRequired: '8–12 GB',
    bestFor: 'Visual Designer agent generating concept art, UI mockups & icons',
    pullCommand: 'Place checkpoint .safetensors in appdata/comfyui/models/checkpoints',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Built-in Cloud Free Model',
    provider: 'gemini-free',
    ramRequired: '0 GB local',
    vramRequired: 'Cloud Preview',
    bestFor: 'Testing ideas immediately in browser before deploying to Unraid',
    pullCommand: 'Included automatically in Preview Mode',
  },
];

export const SIMPLE_IDEA_EXAMPLES = [
  {
    title: 'Smart Home Control Panel',
    idea: 'Design a clean dark-mode tablet dashboard for controlling lights, thermostat, and security cameras at home.',
    constraints: 'Easy to read from across the room, runs in Docker on Unraid.',
    mode: 'sequential' as const,
  },
  {
    title: 'Family Photo & Video Hub',
    idea: 'Design a private family photo gallery app with automatic phone backup, albums, and AI-generated cover artwork.',
    constraints: 'Keep everything local on Unraid storage, zero cloud fees.',
    mode: 'parallel-merge' as const,
  },
  {
    title: 'Retro Game Arcade Launcher',
    idea: 'Design a cozy living-room game launcher UI with custom box art generated in ComfyUI and simple controller navigation.',
    constraints: 'Dark theme, works in a browser container on Unraid.',
    mode: 'sequential' as const,
  },
];
