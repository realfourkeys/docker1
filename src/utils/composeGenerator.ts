import type { AgentContainer, UnraidConfig } from '../types/workforce';

export function generateUnraidCompose(
  agents: AgentContainer[],
  config: UnraidConfig
): string {
  const networkName = config.dockerNetwork || 'foundry-net';
  const appdata = (config.appdataPath || '/mnt/user/appdata/foundrydeck').replace(/\/+$/, '');

  const gpuBlock =
    config.gpuAcceleration === 'nvidia'
      ? `    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: all
              capabilities: [gpu]
    environment:
      - NVIDIA_VISIBLE_DEVICES=all`
      : config.gpuAcceleration === 'intel-igpu'
      ? `    devices:
      - /dev/dri:/dev/dri`
      : config.gpuAcceleration === 'amd-rocm'
      ? `    devices:
      - /dev/kfd:/dev/kfd
      - /dev/dri:/dev/dri`
      : '';

  const comfyImage =
    config.gpuAcceleration === 'amd-rocm'
      ? 'yanwk/comfyui-boot:rocm'
      : 'yanwk/comfyui-boot:cu124-slim';

  const enabledMainModels = Array.from(
    new Set(
      agents
        .filter((a) => a.enabled && a.provider !== 'comfyui-docker')
        .map((a) => a.model)
        .filter((m) => m && !m.startsWith('gemini-'))
    )
  );

  return `# FoundryDeck Unraid Stack (Qwen 3.6 + ComfyUI)
# Upload your exported FoundryDeck folder to: ${appdata}/app

services:
  # 1. FoundryDeck Web UI & Agent Coordinator
  foundrydeck-ui:
    image: node:22-alpine
    container_name: foundrydeck-ui
    restart: unless-stopped
    working_dir: /app
    command: sh -c "npm install && npm run build && npm run start"
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - PUID=${config.puid}
      - PGID=${config.pgid}
      - TZ=${config.tz}
    volumes:
      - ${appdata}/app:/app
      - ${appdata}/data:/app/data
    depends_on:
      - foundry-ollama
      - foundry-comfyui
    networks:
      - ${networkName}

  # 2. Ollama Container (runs Qwen 3.6 for Planner, Builder & Reviewer)
  foundry-ollama:
    image: ollama/ollama:latest
    container_name: foundry-ollama
    restart: unless-stopped
    ports:
      - "11434:11434"
    volumes:
      - ${appdata}/ollama:/root/.ollama
    networks:
      - ${networkName}
${gpuBlock ? gpuBlock + '\n' : ''}
  # 3. ComfyUI Container (used by Visual Designer agents)
  foundry-comfyui:
    image: ${comfyImage}
    container_name: foundry-comfyui
    restart: unless-stopped
    ports:
      - "8188:8188"
    volumes:
      - ${appdata}/comfyui/models:/root/ComfyUI/models
      - ${appdata}/comfyui/output:/root/ComfyUI/output
      - ${appdata}/comfyui/workflows:/root/ComfyUI/user/default/workflows
    networks:
      - ${networkName}
${gpuBlock ? gpuBlock + '\n' : ''}
networks:
  ${networkName}:
    driver: bridge
    name: ${networkName}

# After starting the stack on Unraid, download Qwen 3.6 once:
${(enabledMainModels.length ? enabledMainModels : ['qwen3.6'])
  .map((m) => `# docker exec -it foundry-ollama ollama pull ${m}`)
  .join('\n')}
`;
}

export function generateUnraidPrepScript(
  _agents: AgentContainer[],
  config: UnraidConfig
): string {
  const appdata = (config.appdataPath || '/mnt/user/appdata/foundrydeck').replace(/\/+$/, '');
  const dirs = [
    `${appdata}/app`,
    `${appdata}/data`,
    `${appdata}/ollama`,
    `${appdata}/comfyui/models/checkpoints`,
    `${appdata}/comfyui/output`,
    `${appdata}/comfyui/workflows`,
  ];

  return `#!/bin/bash
# Run once in Unraid Terminal to prepare folders (${config.puid}:${config.pgid})

mkdir -p \\
${dirs.map((d, i) => `  "${d}"${i < dirs.length - 1 ? ' \\' : ''}`).join('\n')}

chown -R ${config.puid}:${config.pgid} "${appdata}"
chmod -R 775 "${appdata}"
echo "Folders created! Next, upload the FoundryDeck files into ${appdata}/app"
`;
}
