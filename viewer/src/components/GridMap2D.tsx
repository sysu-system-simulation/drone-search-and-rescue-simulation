import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import type { MissionResult, Scenario } from '../sim/model';
import { DRONE_PALETTE } from '../scene/Mission3DViewport';

export type MapLayout = 'hidden' | 'corner' | 'split';

const TERRAIN_FILL: Record<string, string> = {
  open: '#47593a',
  forest: '#263d28',
  urban: '#4b5563',
  water: '#1b496e',
};
const FOUND = '#34d399';
const MISSING = '#f43f5e';
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

interface DrawOptions {
  scenario: Scenario;
  mission: MissionResult;
  currentStep: number;
  revealTargets: boolean;
  showContours: boolean;
  detailed: boolean;
}

/** Draws the 40x40 search grid at the current replay step (same data as the 3D view). */
function drawGrid(ctx: CanvasRenderingContext2D, px: number, o: DrawOptions) {
  const { scenario, mission, detailed } = o;
  const n = scenario.gridSize;
  const margin = detailed ? 22 : 0;
  const cell = (px - margin) / n;
  const X = (c: number) => margin + c * cell;
  const Y = (r: number) => margin + r * cell;
  const s = Math.max(0, Math.min(mission.steps, o.currentStep));

  ctx.clearRect(0, 0, px, px);

  let maxPrior = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) maxPrior = Math.max(maxPrior, scenario.prior[r][c]);

  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      ctx.fillStyle = TERRAIN_FILL[scenario.terrain[r][c]];
      ctx.fillRect(X(c), Y(r), cell + 0.5, cell + 0.5);
      const normP = maxPrior > 0 ? scenario.prior[r][c] / maxPrior : 0;
      if (o.showContours && normP > 0.25) {
        ctx.fillStyle = `rgba(245, 158, 11, ${normP * 0.42})`;
        ctx.fillRect(X(c), Y(r), cell, cell);
      }
    }

  // Visited cells up to this step (as search_app shades its map)
  if (detailed) {
    const seen = new Uint8Array(n * n);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
    for (const tr of mission.traces)
      for (let i = 1; i <= s; i++) {
        const k = tr[i].row * n + tr[i].col;
        if (!seen[k]) {
          seen[k] = 1;
          ctx.fillRect(X(tr[i].col), Y(tr[i].row), cell, cell);
        }
      }
    // light cell grid every 8 cells (the probability-based block size)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 1;
    for (let k = 0; k <= n; k += 8) {
      ctx.beginPath();
      ctx.moveTo(X(k), Y(0));
      ctx.lineTo(X(k), Y(n));
      ctx.moveTo(X(0), Y(k));
      ctx.lineTo(X(n), Y(k));
      ctx.stroke();
    }
    // 1-based axis labels, as in MATLAB
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 1; k <= n; k++) {
      if (k !== 1 && k % 5 !== 0) continue;
      ctx.fillText(String(k), X(k - 0.5), margin / 2);
      ctx.fillText(String(k), margin / 2, Y(k - 0.5));
    }
  }

  // Trails and current drone positions
  mission.traces.forEach((tr, d) => {
    const color = detailed ? hex(DRONE_PALETTE[d % DRONE_PALETTE.length]) : '#38bdf8';
    ctx.strokeStyle = color;
    ctx.globalAlpha = detailed ? 0.75 : 0.52;
    ctx.lineWidth = detailed ? Math.max(1, cell * 0.12) : 1;
    ctx.beginPath();
    for (let i = 0; i <= s; i++) {
      const x = X(tr[i].col + 0.5);
      const y = Y(tr[i].row + 0.5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    const cur = tr[s];
    ctx.fillStyle = color;
    if (detailed) {
      ctx.beginPath();
      ctx.arc(X(cur.col + 0.5), Y(cur.row + 0.5), Math.max(3, cell * 0.38), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0b1019';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillRect(X(cur.col), Y(cur.row), cell + 1, cell + 1);
    }
  });

  // Base cell (20, 20)
  const [br, bc] = [19, 19];
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = detailed ? 2 : 1.5;
  ctx.strokeRect(X(bc) - 1, Y(br) - 1, cell + 2, cell + 2);

  // People: shown once found (green), or before detection when revealed (red)
  for (const t of mission.targets) {
    const foundNow = t.foundStep !== null && s >= t.foundStep;
    if (!foundNow && !o.revealTargets) continue;
    ctx.fillStyle = foundNow ? FOUND : MISSING;
    ctx.beginPath();
    ctx.arc(X(t.col + 0.5), Y(t.row + 0.5), detailed ? Math.max(4, cell * 0.45) : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (detailed) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/** Square canvas that fills its parent (or a fixed size) and redraws on every step. */
function GridCanvas(props: DrawOptions & { fixedSize?: number }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<number>(props.fixedSize ?? 0);

  useEffect(() => {
    if (props.fixedSize) {
      setSize(props.fixedSize);
      return;
    }
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(Math.floor(Math.min(el.clientWidth, el.clientHeight))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [props.fixedSize]);

  const { scenario, mission, currentStep, revealTargets, showContours, detailed } = props;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGrid(ctx, size, { scenario, mission, currentStep, revealTargets, showContours, detailed });
  }, [size, scenario, mission, currentStep, revealTargets, showContours, detailed]);

  return (
    <div ref={wrapRef} className={props.fixedSize ? '' : 'flex h-full w-full items-center justify-center'}>
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block rounded border border-slate-800"
        aria-label="2D search grid"
      />
    </div>
  );
}

interface MapProps {
  scenario: Scenario;
  mission: MissionResult;
  currentStep: number;
  revealTargets: boolean;
  showContours: boolean;
  onLayoutChange: (layout: MapLayout) => void;
}

const iconBtn =
  'rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer';

/** Small corner panel over the 3D view. */
export function CornerMap(props: MapProps) {
  const cov = (props.mission.coverageByStep[props.currentStep] ?? 0) * 100;
  return (
    <div className="fixed top-16 right-4 z-20 rounded-lg border border-slate-700/80 bg-[#0c121d]/95 p-2.5 shadow-lg">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-300">
        <span className="whitespace-nowrap">2D Grid (40×40)</span>
        <div className="flex items-center gap-0.5">
          <button type="button" title="Side by side (G)" aria-label="Expand 2D map side by side" onClick={() => props.onLayoutChange('split')} className={iconBtn}>
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="Hide 2D map" aria-label="Hide 2D map" onClick={() => props.onLayoutChange('hidden')} className={iconBtn}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <button type="button" onClick={() => props.onLayoutChange('split')} className="block cursor-zoom-in" aria-label="Expand 2D map">
        <GridCanvas {...props} detailed={false} fixedSize={172} />
      </button>
      <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 font-mono tabular-nums">
        <span>Cov {cov.toFixed(1)}%</span>
        <span className="text-amber-400">Base 20,20</span>
      </div>
    </div>
  );
}

/** Full-height side-by-side panel with a draggable divider. */
export function SplitMap(props: MapProps & { widthPct: number; onWidthChange: (pct: number) => void }) {
  const { mission, currentStep } = props;
  const cov = (mission.coverageByStep[currentStep] ?? 0) * 100;
  const found = mission.targets.filter((t) => t.foundStep !== null && t.foundStep <= currentStep).length;

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => {
      const pct = (window.innerWidth - ev.clientX) / window.innerWidth;
      props.onWidthChange(Math.min(0.7, Math.max(0.25, pct)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <aside
      className="fixed right-0 bottom-0 z-10 flex flex-col border-l border-slate-800 bg-[#0b1019]"
      style={{ top: 52, width: `${props.widthPct * 100}vw` }}
      aria-label="2D search grid panel"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize 2D map"
        onPointerDown={startDrag}
        onDoubleClick={() => props.onWidthChange(0.5)}
        title="Drag to resize · double-click for 50/50"
        className="absolute left-0 top-0 bottom-0 z-10 w-1.5 -translate-x-1/2 cursor-col-resize bg-transparent hover:bg-sky-500/40"
      />
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <div>
          <div className="text-sm font-semibold text-white">2D search grid (40×40, 100 m cells)</div>
          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
            Step {currentStep}/{mission.steps} · Cov {cov.toFixed(1)}% · Found {found}/{mission.targets.length}
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button type="button" title="Back to mini map (G)" aria-label="Collapse 2D map to corner" onClick={() => props.onLayoutChange('corner')} className={iconBtn}>
            <Minimize2 className="h-4 w-4" />
          </button>
          <button type="button" title="Hide 2D map" aria-label="Hide 2D map" onClick={() => props.onLayoutChange('hidden')} className={iconBtn}>
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 p-4">
        <GridCanvas {...props} detailed />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-800 px-4 py-2.5 text-[11px] text-slate-400">
        {(['open', 'forest', 'urban', 'water'] as const).map((t) => (
          <span key={t} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TERRAIN_FILL[t] }} />
            {t[0].toUpperCase() + t.slice(1)}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-300/30" /> Visited
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/60" /> Likely location
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border-2 border-amber-400" /> Base (20, 20)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: MISSING }} /> Person (revealed)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: FOUND }} /> Found
        </span>
      </div>
    </aside>
  );
}
