import React, { useEffect, useRef, useState } from 'react';
import type {
  AgentContainer,
  AgentStageResult,
  DesignRun,
  RpgProfile,
} from '../types/workforce';

interface PixelOfficeCanvasProps {
  agents: AgentContainer[];
  activeRun: DesignRun | null;
  rpgProfile: RpgProfile;
  selectedAgentId: string | null;
  onSelectAgent: (agentId: string) => void;
}

interface OfficeSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  deskX: number;
  deskY: number;
  seatX: number;
  seatY: number;
  loungeX: number;
  loungeY: number;
  shirt: string;
  hair: string;
  accent: string;
}

const LOGICAL_W = 640;
const LOGICAL_H = 290;

const OFFICE_SLOTS: OfficeSlot[] = [
  // Top-Left: Planner
  {
    x: 16,
    y: 16,
    w: 224,
    h: 120,
    deskX: 74,
    deskY: 46,
    seatX: 98,
    seatY: 74,
    loungeX: 276,
    loungeY: 112,
    shirt: '#3b82f6',
    hair: '#f59e0b',
    accent: '#60a5fa',
  },
  // Top-Right: Visual Designer (ComfyUI)
  {
    x: 400,
    y: 16,
    w: 224,
    h: 120,
    deskX: 462,
    deskY: 46,
    seatX: 486,
    seatY: 74,
    loungeX: 356,
    loungeY: 112,
    shirt: '#ec4899',
    hair: '#e2e8f0',
    accent: '#f472b6',
  },
  // Bottom-Left: Unraid Builder
  {
    x: 16,
    y: 154,
    w: 224,
    h: 120,
    deskX: 74,
    deskY: 184,
    seatX: 98,
    seatY: 212,
    loungeX: 276,
    loungeY: 184,
    shirt: '#10b981',
    hair: '#94a3b8',
    accent: '#34d399',
  },
  // Bottom-Right: Final Reviewer
  {
    x: 400,
    y: 154,
    w: 224,
    h: 120,
    deskX: 462,
    deskY: 184,
    seatX: 486,
    seatY: 212,
    loungeX: 356,
    loungeY: 184,
    shirt: '#f59e0b',
    hair: '#cbd5e1',
    accent: '#fbbf24',
  },
];

function drawPixelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawAgentSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shirt: string,
  hair: string,
  frame: number,
  isWorking: boolean,
  isComfy: boolean
) {
  const px = Math.round(x);
  const py = Math.round(y);
  const bob = isWorking ? (frame % 2 === 0 ? 0 : -1) : frame % 4 < 2 ? 0 : -1;

  // Shadow
  drawPixelRect(ctx, px - 6, py + 11, 12, 3, 'rgba(0,0,0,0.45)');

  // Legs
  drawPixelRect(ctx, px - 4, py + 6, 3, 6, '#1e293b');
  drawPixelRect(ctx, px + 1, py + 6, 3, 6, '#1e293b');

  // Torso / Shirt
  drawPixelRect(ctx, px - 5, py - 2 + bob, 10, 9, shirt);
  // Arms typing or resting
  const armOffset = isWorking && frame % 2 === 1 ? -1 : 0;
  drawPixelRect(ctx, px - 7, py - 1 + bob + armOffset, 2, 6, shirt);
  drawPixelRect(ctx, px + 5, py - 1 + bob - armOffset, 2, 6, shirt);

  // Head
  drawPixelRect(ctx, px - 5, py - 11 + bob, 10, 9, '#f1c27d');
  // Hair / Designer beret
  if (isComfy) {
    drawPixelRect(ctx, px - 6, py - 14 + bob, 12, 4, '#be185d');
    drawPixelRect(ctx, px - 4, py - 12 + bob, 8, 2, hair);
  } else {
    drawPixelRect(ctx, px - 5, py - 13 + bob, 10, 3, hair);
    drawPixelRect(ctx, px - 6, py - 11 + bob, 2, 3, hair);
  }

  // Eyes
  drawPixelRect(ctx, px - 3, py - 7 + bob, 2, 2, '#0f172a');
  drawPixelRect(ctx, px + 1, py - 7 + bob, 2, 2, '#0f172a');
}

export const PixelOfficeCanvas: React.FC<PixelOfficeCanvasProps> = ({
  agents,
  activeRun,
  rpgProfile,
  selectedAgentId,
  onSelectAgent,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);

  // Store animated positions outside React state for smooth 30fps loop
  const positionsRef = useRef<Record<string, { x: number; y: number }>>({});
  const scrollAnimRef = useRef<{
    active: boolean;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    progress: number;
  } | null>(null);
  const lastHandoffCountRef = useRef<number>(0);

  const visibleAgents = [...agents].sort((a, b) => a.order - b.order).slice(0, 4);

  // Trigger scroll delivery animation when a handoff occurs
  useEffect(() => {
    const handoffs = activeRun?.handoffs || [];
    if (handoffs.length > lastHandoffCountRef.current && handoffs.length > 0) {
      const latest = handoffs[handoffs.length - 1];
      const fromIdx = visibleAgents.findIndex((a) => a.id === latest.fromAgentId);
      const toIdx = visibleAgents.findIndex((a) => a.id === latest.toAgentId);
      if (toIdx !== -1) {
        const fromSlot = fromIdx !== -1 ? OFFICE_SLOTS[fromIdx] : null;
        const toSlot = OFFICE_SLOTS[toIdx];
        scrollAnimRef.current = {
          active: true,
          fromX: fromSlot ? fromSlot.seatX : 320,
          fromY: fromSlot ? fromSlot.seatY : 145,
          toX: toSlot.seatX,
          toY: toSlot.seatY,
          progress: 0,
        };
      }
    }
    lastHandoffCountRef.current = handoffs.length;
  }, [activeRun?.handoffs?.length]);

  useEffect(() => {
    let rafId = 0;
    let tick = 0;

    const hasDualMonitors = rpgProfile.upgrades.some(
      (u) => u.id === 'upg-dual-monitors' && u.unlocked
    );
    const hasEspressoBar = rpgProfile.upgrades.some(
      (u) => u.id === 'upg-espresso-bar' && u.unlocked
    );

    const render = () => {
      tick++;
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = false;

      // 1. Studio Floor Background + Pixel Tile Grid
      drawPixelRect(ctx, 0, 0, LOGICAL_W, LOGICAL_H, '#0d121b');
      ctx.fillStyle = '#131a26';
      for (let gx = 0; gx < LOGICAL_W; gx += 16) {
        for (let gy = 0; gy < LOGICAL_H; gy += 16) {
          if (((gx + gy) / 16) % 2 === 0) {
            ctx.fillRect(gx, gy, 16, 16);
          }
        }
      }

      // 2. Center Hallway & Lounge Rug
      drawPixelRect(ctx, 250, 16, 140, 258, '#161f2e');
      drawPixelRect(ctx, 254, 20, 132, 250, '#192334');
      // Lounge carpet
      drawPixelRect(ctx, 268, 94, 104, 104, '#1e293b');
      drawPixelRect(ctx, 272, 98, 96, 96, '#233044');

      // Central Idea Board at top of hallway
      drawPixelRect(ctx, 278, 26, 84, 34, '#334155');
      drawPixelRect(ctx, 281, 29, 78, 28, '#0f172a');
      drawPixelRect(ctx, 286, 34, 14, 10, '#f59e0b');
      drawPixelRect(ctx, 304, 34, 18, 10, '#38bdf8');
      drawPixelRect(ctx, 326, 34, 24, 10, '#10b981');
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('QUEST BOARD', 292, 54);

      // Lounge Table & Espresso Bar / Watercooler
      drawPixelRect(ctx, 304, 134, 32, 22, '#475569');
      drawPixelRect(ctx, 306, 136, 28, 18, '#64748b');
      if (hasEspressoBar) {
        drawPixelRect(ctx, 274, 68, 36, 18, '#78350f');
        drawPixelRect(ctx, 278, 62, 12, 8, '#cbd5e1');
        drawPixelRect(ctx, 294, 62, 10, 8, '#f59e0b');
        if (tick % 24 < 12) {
          drawPixelRect(ctx, 282, 56, 2, 4, 'rgba(255,255,255,0.45)');
          drawPixelRect(ctx, 298, 55, 2, 4, 'rgba(255,255,255,0.45)');
        }
      } else {
        // Basic watercooler
        drawPixelRect(ctx, 280, 68, 12, 18, '#cbd5e1');
        drawPixelRect(ctx, 282, 60, 8, 8, '#38bdf8');
      }

      // Studio Level Trophy Shelf at bottom hallway
      drawPixelRect(ctx, 278, 240, 84, 24, '#1e293b');
      for (let t = 0; t < Math.min(5, rpgProfile.studioLevel); t++) {
        drawPixelRect(ctx, 286 + t * 14, 245, 8, 10, '#fbbf24');
        drawPixelRect(ctx, 288 + t * 14, 255, 4, 3, '#b45309');
      }

      // 3. Draw Each Agent's Sims-Style Pixel Office
      visibleAgents.forEach((agent, idx) => {
        const slot = OFFICE_SLOTS[idx];
        if (!slot) return;

        const stage: AgentStageResult | undefined = activeRun?.stages.find(
          (s) => s.agentId === agent.id
        );
        const status = stage?.status || 'idle';
        const isWorking = status === 'running';
        const isDone = status === 'completed';
        const isError = status === 'error';
        const isComfy = agent.provider === 'comfyui-docker';
        const isSelected = selectedAgentId === agent.id;
        const isHovered = hoveredSlotIdx === idx;

        // Room floor & walls
        drawPixelRect(ctx, slot.x, slot.y, slot.w, slot.h, '#141c2b');
        // Subtle office rug scaled with studio level
        if (rpgProfile.studioLevel >= 2 || isSelected) {
          drawPixelRect(ctx, slot.x + 28, slot.y + 34, slot.w - 56, slot.h - 46, '#1a2436');
        }

        // Office border (highlights on working / selected / hover)
        ctx.strokeStyle = isWorking
          ? '#38bdf8'
          : isSelected
          ? '#3b82f6'
          : isHovered
          ? '#64748b'
          : isDone
          ? '#10b981'
          : isError
          ? '#f43f5e'
          : '#263244';
        ctx.lineWidth = isWorking || isSelected ? 2 : 1;
        ctx.strokeRect(slot.x + 0.5, slot.y + 0.5, slot.w - 1, slot.h - 1);

        // Doorway gap facing hallway
        const doorX = idx % 2 === 0 ? slot.x + slot.w - 2 : slot.x - 1;
        drawPixelRect(ctx, doorX, slot.y + 44, 4, 30, '#161f2e');

        // Office furniture based on role
        // Potted pixel plant in corner
        const plantX = idx % 2 === 0 ? slot.x + 10 : slot.x + slot.w - 24;
        drawPixelRect(ctx, plantX, slot.y + 18, 12, 10, '#9a3412');
        drawPixelRect(ctx, plantX - 2, slot.y + 10, 16, 10, '#15803d');
        drawPixelRect(ctx, plantX + 2, slot.y + 6, 8, 6, '#22c55e');

        if (isComfy) {
          // ComfyUI Art Studio: Drawing Easel + GPU Tower
          drawPixelRect(ctx, slot.x + slot.w - 48, slot.y + 16, 26, 28, '#78350f');
          drawPixelRect(ctx, slot.x + slot.w - 45, slot.y + 18, 20, 18, '#f8fafc');
          drawPixelRect(ctx, slot.x + slot.w - 43, slot.y + 20, 7, 7, '#ec4899');
          drawPixelRect(ctx, slot.x + slot.w - 35, slot.y + 22, 8, 10, '#38bdf8');
          // GPU tower
          drawPixelRect(ctx, slot.x + 14, slot.y + 52, 16, 28, '#1e293b');
          if (isWorking && tick % 10 < 5) {
            drawPixelRect(ctx, slot.x + 17, slot.y + 58, 10, 3, '#f472b6');
          } else {
            drawPixelRect(ctx, slot.x + 17, slot.y + 58, 10, 3, '#475569');
          }
        } else if (agent.id.includes('builder')) {
          // Unraid Builder: Blinking Server Rack
          drawPixelRect(ctx, slot.x + 12, slot.y + 38, 24, 54, '#0f172a');
          drawPixelRect(ctx, slot.x + 15, slot.y + 42, 18, 46, '#1e293b');
          for (let r = 0; r < 5; r++) {
            const ledColor =
              isWorking && (tick + r * 3) % 12 < 6 ? '#34d399' : '#10b981';
            drawPixelRect(ctx, slot.x + 17, slot.y + 45 + r * 8, 14, 5, '#090d14');
            drawPixelRect(ctx, slot.x + 19, slot.y + 47 + r * 8, 3, 2, ledColor);
          }
        } else {
          // Planner / Reviewer: Whiteboard or Bookshelf
          drawPixelRect(ctx, slot.x + 14, slot.y + 38, 28, 36, '#451a03');
          drawPixelRect(ctx, slot.x + 17, slot.y + 42, 6, 8, '#3b82f6');
          drawPixelRect(ctx, slot.x + 24, slot.y + 42, 6, 8, '#f59e0b');
          drawPixelRect(ctx, slot.x + 31, slot.y + 42, 6, 8, '#10b981');
          drawPixelRect(ctx, slot.x + 17, slot.y + 55, 20, 8, '#94a3b8');
        }

        // Desk
        drawPixelRect(ctx, slot.deskX, slot.deskY, 56, 20, '#6b4423');
        drawPixelRect(ctx, slot.deskX + 2, slot.deskY + 2, 52, 14, '#855830');

        // Monitor(s) on Desk
        const screenColor = isWorking
          ? tick % 14 < 7
            ? '#38bdf8'
            : '#22d3ee'
          : isDone
          ? '#10b981'
          : '#1e293b';

        drawPixelRect(ctx, slot.deskX + 18, slot.deskY - 12, 20, 14, '#0f172a');
        drawPixelRect(ctx, slot.deskX + 20, slot.deskY - 10, 16, 10, screenColor);

        if (hasDualMonitors || (agent.rpg?.level ?? 1) >= 2) {
          drawPixelRect(ctx, slot.deskX + 40, slot.deskY - 11, 14, 12, '#0f172a');
          drawPixelRect(ctx, slot.deskX + 42, slot.deskY - 9, 10, 8, screenColor);
        }

        // Office Label + Agent Level
        const lv = agent.rpg?.level ?? 1;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(
          `${agent.name.toUpperCase()} · LV.${lv}`,
          slot.x + 10,
          slot.y + 13
        );

        // Animate Agent Position (Walk to desk when working/queued, chill in lounge when idle/done)
        const targetX =
          isWorking || status === 'queued'
            ? slot.seatX
            : slot.loungeX + Math.sin(tick * 0.03 + idx) * 6;
        const targetY =
          isWorking || status === 'queued' ? slot.seatY : slot.loungeY;

        const curr = positionsRef.current[agent.id] || {
          x: slot.loungeX,
          y: slot.loungeY,
        };
        curr.x += (targetX - curr.x) * 0.12;
        curr.y += (targetY - curr.y) * 0.12;
        positionsRef.current[agent.id] = curr;

        drawAgentSprite(
          ctx,
          curr.x,
          curr.y,
          slot.shirt,
          slot.hair,
          Math.floor(tick / 10),
          isWorking,
          isComfy
        );

        // Floating Pixel Speech Bubble above Agent when Working or Done
        if (isWorking) {
          const bx = curr.x - 32;
          const by = curr.y - 32;
          drawPixelRect(ctx, bx, by, 68, 14, '#0f172a');
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, 67, 13);
          ctx.fillStyle = '#e0f2fe';
          ctx.font = 'bold 8px monospace';
          ctx.fillText(isComfy ? 'COMFYUI...' : 'QWEN 3.6...', bx + 6, by + 10);
        } else if (isDone && stage?.xpAwarded) {
          const bx = curr.x - 24;
          const by = curr.y - 29;
          drawPixelRect(ctx, bx, by, 52, 12, '#064e3b');
          ctx.fillStyle = '#6ee7b7';
          ctx.font = 'bold 8px monospace';
          ctx.fillText(`+${stage.xpAwarded} XP`, bx + 6, by + 9);
        }
      });

      // 4. Handoff Pixel Scroll Delivery Animation
      if (scrollAnimRef.current && scrollAnimRef.current.active) {
        const s = scrollAnimRef.current;
        s.progress += 0.035;
        if (s.progress >= 1) {
          s.active = false;
        } else {
          const sx = s.fromX + (s.toX - s.fromX) * s.progress;
          const sy = s.fromY + (s.toY - s.fromY) * s.progress - Math.sin(s.progress * Math.PI) * 18;
          drawPixelRect(ctx, sx - 6, sy - 4, 12, 8, '#fbbf24');
          drawPixelRect(ctx, sx - 4, sy - 2, 8, 4, '#fef3c7');
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [visibleAgents, activeRun, rpgProfile, selectedAgentId, hoveredSlotIdx]);

  const getSlotAtMouse = (e: React.MouseEvent<HTMLCanvasElement>): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;

    for (let i = 0; i < visibleAgents.length; i++) {
      const slot = OFFICE_SLOTS[i];
      if (
        slot &&
        x >= slot.x &&
        x <= slot.x + slot.w &&
        y >= slot.y &&
        y <= slot.y + slot.h
      ) {
        return i;
      }
    }
    return null;
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0d121b] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-800/90 bg-[#111620] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white">
            Pixel Studio Map
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400">
            Click any agent&apos;s office to inspect their work or train their skills
          </span>
        </div>
        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
          Studio Lv.{rpgProfile.studioLevel} · {visibleAgents.length} Offices
        </div>
      </div>

      <div className="p-3 bg-[#090C11] flex justify-center">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          onMouseMove={(e) => setHoveredSlotIdx(getSlotAtMouse(e))}
          onMouseLeave={() => setHoveredSlotIdx(null)}
          onClick={(e) => {
            const idx = getSlotAtMouse(e);
            if (idx !== null && visibleAgents[idx]) {
              onSelectAgent(visibleAgents[idx].id);
            }
          }}
          className="w-full max-w-[980px] aspect-[640/290] rounded-lg border border-slate-800 cursor-pointer"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
    </div>
  );
};
