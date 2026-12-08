import React, { useState } from 'react';
import { Copy, Download, Check, Save } from 'lucide-react';
import type { AgentContainer, UnraidConfig } from '../types/workforce';
import { FREE_MODEL_CATALOG } from '../data/models';
import {
  generateUnraidCompose,
  generateUnraidPrepScript,
} from '../utils/composeGenerator';

interface UnraidStackViewProps {
  agents: AgentContainer[];
  config: UnraidConfig;
  onSaveConfig: (patch: Partial<UnraidConfig>) => Promise<void>;
}

export const UnraidStackView: React.FC<UnraidStackViewProps> = ({
  agents,
  config,
  onSaveConfig,
}) => {
  const [draft, setDraft] = useState<UnraidConfig>(config);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeCodeTab, setActiveCodeTab] = useState<'compose' | 'prep'>('compose');

  const composeYaml = generateUnraidCompose(agents, draft);
  const prepScript = generateUnraidPrepScript(agents, draft);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownloadCompose = () => {
    const blob = new Blob([composeYaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'docker-compose.yml';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Simple 3-Step Guide */}
      <section className="rounded-xl border border-slate-800 bg-[#111620] p-5">
        <h2 className="text-lg font-semibold text-white">
          How to Upload &amp; Run on Unraid
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-xs text-slate-300">
          <div className="p-3.5 rounded-lg bg-[#0B0E14] border border-slate-800/80">
            <div className="font-semibold text-white mb-1">1. Create Folders &amp; Upload App</div>
            <p className="text-slate-400 leading-relaxed">
              Run <span className="font-mono text-slate-200">setup-folders.sh</span> in the Unraid Terminal, then download this project and copy the files into{' '}
              <span className="font-mono text-slate-200">{draft.appdataPath}/app</span>.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0B0E14] border border-slate-800/80">
            <div className="font-semibold text-white mb-1">2. Start with Compose Manager</div>
            <p className="text-slate-400 leading-relaxed">
              Install the <span className="text-slate-200">Docker Compose Manager</span> plugin from Unraid Apps, paste <span className="font-mono text-slate-200">docker-compose.yml</span>, and click <span className="text-slate-200">Compose Up</span>.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[#0B0E14] border border-slate-800/80">
            <div className="font-semibold text-white mb-1">3. Pull Qwen 3.6 &amp; Open Port 3000</div>
            <p className="text-slate-400 leading-relaxed">
              Run <span className="font-mono text-slate-200">docker exec -it foundry-ollama ollama pull qwen3.6</span>, put a checkpoint in <span className="font-mono text-slate-200">comfyui/models/checkpoints</span>, and open <span className="font-mono text-slate-200">http://{draft.hostIp}:3000</span>.
            </p>
          </div>
        </div>
      </section>

      {/* Unraid Server Settings */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-800 bg-[#111620] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Your Unraid Server Info
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Changing these updates your Docker Compose file automatically.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Saved
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                Save Settings
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Unraid Server IP
            </label>
            <input
              type="text"
              value={draft.hostIp}
              onChange={(e) => setDraft({ ...draft, hostIp: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Appdata Folder
            </label>
            <input
              type="text"
              value={draft.appdataPath}
              onChange={(e) => setDraft({ ...draft, appdataPath: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              GPU Type
            </label>
            <select
              value={draft.gpuAcceleration}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  gpuAcceleration: e.target.value as UnraidConfig['gpuAcceleration'],
                })
              }
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="nvidia">NVIDIA GPU</option>
              <option value="intel-igpu">Intel QuickSync / iGPU</option>
              <option value="amd-rocm">AMD GPU (ROCm)</option>
              <option value="none">CPU Only</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Ollama URL (for Qwen 3.6 main agents)
            </label>
            <input
              type="text"
              value={draft.ollamaSharedUrl}
              onChange={(e) =>
                setDraft({ ...draft, ollamaSharedUrl: e.target.value })
              }
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              ComfyUI URL (for Designer agents)
            </label>
            <input
              type="text"
              value={draft.comfyuiSharedUrl}
              onChange={(e) =>
                setDraft({ ...draft, comfyuiSharedUrl: e.target.value })
              }
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#0B0E14] border border-slate-800 text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </form>

      {/* Generated Compose / Prep Script */}
      <section className="rounded-xl border border-slate-800 bg-[#111620] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B0E14] rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveCodeTab('compose')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeCodeTab === 'compose'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              docker-compose.yml
            </button>
            <button
              type="button"
              onClick={() => setActiveCodeTab('prep')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeCodeTab === 'prep'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              setup-folders.sh
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  activeCodeTab,
                  activeCodeTab === 'compose' ? composeYaml : prepScript
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors"
            >
              {copiedKey === activeCodeTab ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
            {activeCodeTab === 'compose' && (
              <button
                type="button"
                onClick={handleDownloadCompose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download YAML
              </button>
            )}
          </div>
        </div>

        <pre className="p-5 overflow-x-auto text-xs font-mono text-slate-200 bg-[#090C11] leading-relaxed max-h-[440px]">
          <code>{activeCodeTab === 'compose' ? composeYaml : prepScript}</code>
        </pre>
      </section>

      {/* Models Overview */}
      <section className="rounded-xl border border-slate-800 bg-[#111620] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-white">
            Free Models Used by Your Team
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B0E14]/50">
                <th className="py-2.5 px-4">Model</th>
                <th className="py-2.5 px-4 text-right">RAM</th>
                <th className="py-2.5 px-4 text-right">VRAM</th>
                <th className="py-2.5 px-4">Used For</th>
                <th className="py-2.5 px-4">Setup Command</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {FREE_MODEL_CATALOG.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 font-medium text-slate-100">{item.name}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                    {item.ramRequired}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                    {item.vramRequired}
                  </td>
                  <td className="py-3 px-4 text-slate-300">{item.bestFor}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <code className="text-[11px] font-mono text-slate-400">
                        {item.pullCommand}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.pullCommand)}
                        className="text-slate-400 hover:text-white shrink-0"
                        title="Copy"
                      >
                        {copiedKey === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
