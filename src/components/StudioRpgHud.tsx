import React, { useState } from 'react';
import {
  Award,
  Coins,
  Flame,
  ShoppingBag,
  Volume2,
  VolumeX,
  Check,
  ArrowUpCircle,
} from 'lucide-react';
import type { AgentContainer, RpgProfile } from '../types/workforce';

interface StudioRpgHudProps {
  rpgProfile: RpgProfile;
  agents: AgentContainer[];
  muted: boolean;
  onToggleMute: () => void;
  onBuyUpgrade: (upgradeId: string) => Promise<void>;
  onTrainAgent: (agentId: string, stat: 'clarity' | 'depth' | 'speed') => Promise<void>;
}

function getStudioTitle(level: number): string {
  if (level >= 5) return 'Unraid Legend';
  if (level === 4) return 'Swarm Commander';
  if (level === 3) return 'Docker Architect';
  if (level === 2) return 'Homelab Builder';
  return 'Garage Studio';
}

export const StudioRpgHud: React.FC<StudioRpgHudProps> = ({
  rpgProfile,
  agents,
  muted,
  onToggleMute,
  onBuyUpgrade,
  onTrainAgent,
}) => {
  const [shopOpen, setShopOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const xpPct = Math.min(
    100,
    Math.round((rpgProfile.studioXp / Math.max(1, rpgProfile.studioXpToNext)) * 100)
  );

  const handleBuy = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await onBuyUpgrade(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not buy upgrade.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTrain = async (
    agentId: string,
    stat: 'clarity' | 'depth' | 'speed'
  ) => {
    setBusyId(`${agentId}-${stat}`);
    setError(null);
    try {
      await onTrainAgent(agentId, stat);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not train agent.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#111620]">
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* Level + XP Progress */}
        <div className="flex items-center gap-4 min-w-[240px]">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-white">
                Lv.{rpgProfile.studioLevel} · {getStudioTitle(rpgProfile.studioLevel)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400">
                {rpgProfile.studioXp} / {rpgProfile.studioXpToNext} XP
              </div>
            </div>
          </div>

          <div className="w-28 sm:w-36 h-2 rounded-full bg-[#0B0E14] border border-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        {/* Gold + Learning Streak + Shop + Mute */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-amber-300 font-medium">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            {rpgProfile.gold} Gold
          </div>

          <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-emerald-300 font-medium">
            <Flame className="w-3.5 h-3.5 text-emerald-400" />
            {rpgProfile.learningStreak} Streak
          </div>

          <button
            type="button"
            onClick={() => setShopOpen(!shopOpen)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              shopOpen
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                : 'bg-[#0B0E14] border-slate-800 text-slate-200 hover:border-slate-700'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            {shopOpen ? 'Close Upgrades' : 'Studio Upgrades & Training'}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-1.5 text-slate-400 hover:text-white border border-slate-800 rounded-lg bg-[#0B0E14]"
            title={muted ? 'Unmute game chimes' : 'Mute game chimes'}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-sky-400" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable RPG Shop & Agent Stat Training */}
      {shopOpen && (
        <div className="p-4 border-t border-slate-800 bg-[#0B0E14]/60 space-y-5">
          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {/* Studio Upgrades */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-white">
                Studio &amp; Prompt Upgrades (Spend Gold)
              </h3>
              <span className="text-[11px] text-slate-400">
                Upgrades unlock visual office gear and boost how your agents work
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {rpgProfile.upgrades.map((upg) => (
                <div
                  key={upg.id}
                  className={`p-3.5 rounded-lg border flex flex-col justify-between gap-3 ${
                    upg.unlocked
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-slate-800 bg-[#111620]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        {upg.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 uppercase">
                        {upg.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {upg.description}
                    </p>
                  </div>

                  {upg.unlocked ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      Unlocked
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === upg.id || rpgProfile.gold < upg.cost}
                      onClick={() => handleBuy(upg.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-500 disabled:opacity-45 rounded-md transition-colors"
                    >
                      <Coins className="w-3 h-3" />
                      Unlock for {upg.cost} Gold
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Per-Agent Stat Training */}
          <div className="pt-3 border-t border-slate-800/80">
            <h3 className="text-xs font-semibold text-white mb-2.5">
              Train Agent Skills (25 Gold per +1 Stat)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {agents
                .filter((a) => a.enabled)
                .sort((a, b) => a.order - b.order)
                .map((agent) => {
                  const rpg = agent.rpg || {
                    level: 1,
                    xp: 0,
                    xpToNext: 100,
                    clarity: 2,
                    depth: 2,
                    speed: 2,
                    tasksCompleted: 0,
                  };
                  return (
                    <div
                      key={agent.id}
                      className="p-3 rounded-lg border border-slate-800 bg-[#111620] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {agent.name}
                        </span>
                        <span className="font-mono text-[11px] text-sky-400 tabular-nums shrink-0">
                          Lv.{rpg.level} ({rpg.xp}/{rpg.xpToNext} XP)
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        {(['clarity', 'depth', 'speed'] as const).map((stat) => (
                          <button
                            key={stat}
                            type="button"
                            disabled={
                              rpgProfile.gold < 25 ||
                              busyId === `${agent.id}-${stat}`
                            }
                            onClick={() => handleTrain(agent.id, stat)}
                            className="px-2 py-1.5 rounded bg-[#0B0E14] border border-slate-800 hover:border-blue-500/60 disabled:opacity-50 text-left transition-colors"
                            title={`Spend 25 Gold to boost ${stat}`}
                          >
                            <div className="text-slate-400 capitalize">{stat}</div>
                            <div className="font-mono text-white font-semibold flex items-center justify-between mt-0.5 tabular-nums">
                              <span>{rpg[stat]}</span>
                              <ArrowUpCircle className="w-3 h-3 text-amber-400" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
