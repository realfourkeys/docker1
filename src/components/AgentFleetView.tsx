import React, { useState } from 'react';
import { Plus, Trash2, Activity, Check, Power, Edit3, X } from 'lucide-react';
import type { AgentContainer, AgentProvider } from '../types/workforce';

interface AgentFleetViewProps {
  agents: AgentContainer[];
  defaultOllamaUrl: string;
  defaultComfyUrl: string;
  onCreateAgent: (agent: Partial<AgentContainer>) => Promise<void>;
  onUpdateAgent: (id: string, patch: Partial<AgentContainer>) => Promise<void>;
  onDeleteAgent: (id: string) => Promise<void>;
  onProbeAgent: (id: string) => Promise<void>;
}

export const AgentFleetView: React.FC<AgentFleetViewProps> = ({
  agents,
  defaultOllamaUrl,
  defaultComfyUrl,
  onCreateAgent,
  onUpdateAgent,
  onDeleteAgent,
  onProbeAgent,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [probingId, setProbingId] = useState<string | null>(null);

  const [formState, setFormState] = useState<Partial<AgentContainer>>({
    name: '',
    role: '',
    containerName: '',
    provider: 'ollama-docker',
    model: 'qwen3.6',
    endpointUrl: defaultOllamaUrl,
    memoryLimit: '2g',
    cpuLimit: '1.5',
    port: 11405,
    comfyCheckpoint: 'sd_xl_base_1.0.safetensors',
    comfySteps: 20,
    comfyWidth: 1024,
    comfyHeight: 768,
    systemPrompt: '',
  });

  const sortedAgents = [...agents].sort((a, b) => a.order - b.order);

  const startEdit = (agent: AgentContainer) => {
    setCreating(false);
    setEditingId(agent.id);
    setFormState({ ...agent });
  };

  const startCreate = (presetType: 'qwen' | 'comfyui') => {
    setEditingId(null);
    setCreating(true);
    if (presetType === 'comfyui') {
      setFormState({
        name: 'UI Mockup Designer',
        role: 'Generates layouts and concept art in ComfyUI',
        containerName: `foundry-designer-${agents.length + 1}`,
        provider: 'comfyui-docker',
        model: 'comfyui-sdxl',
        endpointUrl: defaultComfyUrl,
        memoryLimit: '4g',
        cpuLimit: '2.0',
        port: 11401 + agents.length,
        order: agents.length + 1,
        comfyCheckpoint: 'sd_xl_base_1.0.safetensors',
        comfySteps: 20,
        comfyWidth: 1024,
        comfyHeight: 768,
        systemPrompt:
          'You are a Visual Designer using ComfyUI. Design dark-mode visuals and write a clear COMFYUI_PROMPT: line.',
      });
    } else {
      setFormState({
        name: '',
        role: '',
        containerName: `foundry-agent-${agents.length + 1}`,
        provider: 'ollama-docker',
        model: 'qwen3.6',
        endpointUrl: defaultOllamaUrl,
        memoryLimit: '2g',
        cpuLimit: '1.5',
        port: 11401 + agents.length,
        order: agents.length + 1,
        systemPrompt: '',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name?.trim() || !formState.role?.trim()) return;

    if (creating) {
      await onCreateAgent(formState);
      setCreating(false);
    } else if (editingId) {
      await onUpdateAgent(editingId, formState);
      setEditingId(null);
    }
  };

  const handleProbe = async (id: string) => {
    setProbingId(id);
    try {
      await onProbeAgent(id);
    } finally {
      setProbingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111620] p-5">
        <div>
          <h2 className="text-lg font-semibold text-white">Your AI Team</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Main agents run on <span className="text-slate-200">Qwen 3.6</span> and designer agents connect to{' '}
            <span className="text-slate-200">ComfyUI</span>. Each one runs in its own Unraid Docker container.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => startCreate('qwen')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Qwen 3.6 Agent
          </button>
          <button
            type="button"
            onClick={() => startCreate('comfyui')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add ComfyUI Designer
          </button>
        </div>
      </section>

      {(creating || editingId) && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-blue-500/50 bg-[#111620] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white">
              {creating ? 'Add New Agent' : `Edit ${formState.name}`}
            </h3>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingId(null);
              }}
              className="text-slate-400 hover:text-white p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Agent Name
              </label>
              <input
                type="text"
                required
                value={formState.name || ''}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                placeholder="e.g., Project Planner"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                What this agent does
              </label>
              <input
                type="text"
                required
                value={formState.role || ''}
                onChange={(e) => setFormState({ ...formState, role: e.target.value })}
                placeholder="e.g., Turns ideas into simple steps"
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Docker Container Name
              </label>
              <input
                type="text"
                value={formState.containerName || ''}
                onChange={(e) =>
                  setFormState({ ...formState, containerName: e.target.value })
                }
                placeholder="foundry-planner"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Agent Type
              </label>
              <select
                value={formState.provider || 'ollama-docker'}
                onChange={(e) => {
                  const provider = e.target.value as AgentProvider;
                  setFormState({
                    ...formState,
                    provider,
                    model:
                      provider === 'comfyui-docker'
                        ? 'comfyui-sdxl'
                        : provider === 'gemini-free'
                        ? 'gemini-4-hydrogen'
                        : 'qwen3.6',
                    endpointUrl:
                      provider === 'comfyui-docker'
                        ? defaultComfyUrl
                        : defaultOllamaUrl,
                  });
                }}
                className="w-full px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="ollama-docker">Main Agent (Qwen 3.6 / Ollama)</option>
                <option value="comfyui-docker">Designer Agent (ComfyUI)</option>
                <option value="gemini-free">Cloud Preview Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {formState.provider === 'comfyui-docker'
                  ? 'ComfyUI Checkpoint'
                  : 'Model Name'}
              </label>
              {formState.provider === 'comfyui-docker' ? (
                <input
                  type="text"
                  value={formState.comfyCheckpoint || 'sd_xl_base_1.0.safetensors'}
                  onChange={(e) =>
                    setFormState({ ...formState, comfyCheckpoint: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              ) : (
                <input
                  type="text"
                  value={formState.model || 'qwen3.6'}
                  onChange={(e) => setFormState({ ...formState, model: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Unraid Container Address
              </label>
              <input
                type="text"
                disabled={formState.provider === 'gemini-free'}
                value={
                  formState.provider === 'gemini-free'
                    ? 'Built-in preview'
                    : formState.endpointUrl || ''
                }
                onChange={(e) =>
                  setFormState({ ...formState, endpointUrl: e.target.value })
                }
                placeholder={
                  formState.provider === 'comfyui-docker'
                    ? 'http://192.168.1.50:8188'
                    : 'http://192.168.1.50:11434/v1'
                }
                className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 disabled:opacity-50 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Step #
                </label>
                <input
                  type="number"
                  min={1}
                  value={formState.order ?? 1}
                  onChange={(e) =>
                    setFormState({ ...formState, order: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  RAM Cap
                </label>
                <input
                  type="text"
                  value={formState.memoryLimit || '2g'}
                  onChange={(e) =>
                    setFormState({ ...formState, memoryLimit: e.target.value })
                  }
                  className="w-full px-2.5 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {formState.provider === 'comfyui-docker' && (
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Image Width
                </label>
                <input
                  type="number"
                  value={formState.comfyWidth ?? 1024}
                  onChange={(e) =>
                    setFormState({ ...formState, comfyWidth: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Image Height
                </label>
                <input
                  type="number"
                  value={formState.comfyHeight ?? 768}
                  onChange={(e) =>
                    setFormState({ ...formState, comfyHeight: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Sampler Steps
                </label>
                <input
                  type="number"
                  value={formState.comfySteps ?? 20}
                  onChange={(e) =>
                    setFormState({ ...formState, comfySteps: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Instructions for this agent
            </label>
            <textarea
              rows={3}
              value={formState.systemPrompt || ''}
              onChange={(e) =>
                setFormState({ ...formState, systemPrompt: e.target.value })
              }
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingId(null);
              }}
              className="px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg border border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
            >
              <Check className="w-3.5 h-3.5" />
              Save Agent
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sortedAgents.map((agent) => {
          const isComfy = agent.provider === 'comfyui-docker';
          return (
            <article
              key={agent.id}
              className={`rounded-xl border bg-[#111620] p-5 flex flex-col justify-between gap-4 ${
                agent.enabled ? 'border-slate-800' : 'border-slate-800/50 opacity-65'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                      <span className="font-mono text-slate-500 tabular-nums">
                        Step {agent.order}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-200">
                        {isComfy ? 'ComfyUI Designer' : `Main Agent (${agent.model})`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{agent.containerName}</span>
                    </div>
                    <h3 className="text-base font-semibold text-white">
                      {agent.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">{agent.role}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAgent(agent.id, { enabled: !agent.enabled })
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      agent.enabled
                        ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
                        : 'border-slate-700 text-slate-400 bg-slate-800/60'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {agent.enabled ? 'Active' : 'Paused'}
                  </button>
                </div>

                <p className="text-xs text-slate-300/90 mt-3 leading-relaxed line-clamp-3">
                  {agent.systemPrompt}
                </p>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-mono text-slate-300 truncate">
                    {isComfy
                      ? `${agent.comfyCheckpoint || 'sd_xl_base_1.0.safetensors'} · ${agent.endpointUrl}`
                      : `${agent.model} · ${agent.endpointUrl}`}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                    RAM {agent.memoryLimit}
                  </div>
                </div>

                {agent.lastProbeMessage && (
                  <div
                    className={`text-[11px] font-mono px-2.5 py-1.5 rounded bg-[#0B0E14] border ${
                      agent.lastProbeStatus === 'reachable'
                        ? 'border-emerald-500/30 text-emerald-300'
                        : 'border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {agent.lastProbeMessage}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleProbe(agent.id)}
                    disabled={probingId === agent.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#0B0E14] border border-slate-800 hover:border-slate-700 rounded-lg transition-colors"
                  >
                    <Activity className="w-3.5 h-3.5 text-sky-400" />
                    {probingId === agent.id ? 'Checking...' : 'Check Connection'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(agent)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    {agents.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteAgent(agent.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-rose-400 hover:text-rose-300 rounded-lg hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
