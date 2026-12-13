import { useMemo, useState } from 'react';
import { CheckCircle2, Play, ShieldCheck, XCircle } from 'lucide-react';
import {
  MAP_LABELS,
  MAP_TYPES,
  SIM_CONFIG,
  STRATEGIES,
  STRATEGY_LABELS,
  SWEEP_SCALES,
  type ExperimentPoint,
  type MapType,
  type SearchStrategy,
  type ValidationReport,
  type WilsonResult,
  runAnalysis,
  runExperimentPoint,
  validateSim,
} from '../sim/model';
import { parseStudyResults, type StudyResults } from '../sim/studyResults';
import { MATLAB_FIGURES, MATLAB_RESULT_CSV } from '../matlab/matlabProjectFiles';

const STUDY: StudyResults = parseStudyResults({
  exp1: MATLAB_RESULT_CSV['exp1_fleet_size.csv'],
  exp2: MATLAB_RESULT_CSV['exp2_terrain.csv'],
  exp3: MATLAB_RESULT_CSV['exp3_sweep_width.csv'],
  exp4: MATLAB_RESULT_CSV['exp4_convergence.csv'],
});

const COLOR: Record<SearchStrategy, { text: string; bar: string; stroke: string }> = {
  parallel: { text: 'text-emerald-400', bar: 'bg-emerald-500', stroke: '#34d399' },
  prior: { text: 'text-sky-400', bar: 'bg-sky-500', stroke: '#38bdf8' },
  random: { text: 'text-rose-400', bar: 'bg-rose-500', stroke: '#fb7185' },
};

// Round half up like MATLAB's fprintf/round, so 0.0375 shows as 0.038 (as in the paper)
const roundTo = (v: number, d: number) => (Math.round(v * 10 ** d + 1e-9) / 10 ** d).toFixed(d);
const fmt = (v: number) => roundTo(v, 3);
const pp = (v: number) => roundTo(v * 100, 1);

function FleetChart() {
  const data = STUDY.fleet;
  const w = 560;
  const h = 260;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 36;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const nMax = data[data.length - 1].n;
  const xPos = (n: number) => padL + ((n - 1) / (nMax - 1)) * innerW;
  const yPos = (p: number) => padT + (1 - Math.max(0, Math.min(1, p))) * innerH;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Experiment 1 fleet-size saturation">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={padL} y1={yPos(v)} x2={w - padR} y2={yPos(v)} stroke="#1e293b" />
          <text x={padL - 8} y={yPos(v) + 4} textAnchor="end" className="fill-slate-400 font-mono text-[10px]">
            {v.toFixed(2)}
          </text>
        </g>
      ))}
      {data.map((d) => (
        <text key={d.n} x={xPos(d.n)} y={h - padB + 15} textAnchor="middle" className="fill-slate-500 font-mono text-[9px]">
          {d.n}
        </text>
      ))}
      {STRATEGIES.map((s) => {
        const c = COLOR[s].stroke;
        const band =
          data.map((d, i) => `${i ? 'L' : 'M'} ${xPos(d.n)} ${yPos(d[s].P + d[s].ci)}`).join(' ') +
          ' ' +
          [...data].reverse().map((d) => `L ${xPos(d.n)} ${yPos(d[s].P - d[s].ci)}`).join(' ') +
          ' Z';
        const line = data.map((d, i) => `${i ? 'L' : 'M'} ${xPos(d.n)} ${yPos(d[s].P)}`).join(' ');
        return (
          <g key={s}>
            <path d={band} fill={c} opacity={0.12} />
            <path d={line} fill="none" stroke={c} strokeWidth={2} strokeDasharray={s === 'random' ? '5 3' : undefined} />
            {data.map((d) => (
              <circle key={d.n} cx={xPos(d.n)} cy={yPos(d[s].P)} r={2.4} fill={c} />
            ))}
            <line
              x1={xPos(STUDY.nStar[s])}
              x2={xPos(STUDY.nStar[s])}
              y1={padT}
              y2={h - padB}
              stroke={c}
              strokeDasharray="3 4"
              opacity={0.65}
            />
          </g>
        );
      })}
      <text x={padL + innerW / 2} y={h - 4} textAnchor="middle" className="fill-slate-400 text-[10px]">
        Number of drones N (open map, 400 replications, shaded = Wilson 95% CI)
      </text>
    </svg>
  );
}

function GroupedBars({ rows }: { rows: Array<{ label: string; values: Record<SearchStrategy, { P: number; ci: number }> }> }) {
  return (
    <div className="mt-4 space-y-4">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="mb-1.5 text-xs text-slate-200">{row.label}</div>
          <div className="space-y-1">
            {STRATEGIES.map((s) => (
              <div key={s} className="flex items-center gap-2 text-[11px]">
                <div className="h-2 flex-1 overflow-hidden rounded bg-slate-800">
                  <div className={`h-full ${COLOR[s].bar}`} style={{ width: `${row.values[s].P * 100}%` }} />
                </div>
                <span className={`w-28 text-right font-mono tabular-nums ${COLOR[s].text}`}>
                  {fmt(row.values[s].P)} ± {fmt(row.values[s].ci)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11px]">
      {STRATEGIES.map((s) => (
        <span key={s} className={COLOR[s].text}>
          ■ {STRATEGY_LABELS[s]}
        </span>
      ))}
    </div>
  );
}

/** Which CSV cell (if any) a reproduction run corresponds to. */
function csvReference(map: MapType, s: SearchStrategy, n: number, scale: number): { file: string; P: number } | null {
  if (map === 'open' && scale === 1) {
    const row = STUDY.fleet.find((r) => r.n === n);
    if (row) return { file: 'exp1_fleet_size.csv', P: row[s].P };
  }
  if (n === STUDY.nStar[s] && scale === 1) {
    const row = STUDY.terrain.find((r) => r.terrain.toLowerCase() === map);
    if (row) return { file: 'exp2_terrain.csv', P: row[s].P };
  }
  if (map === 'open' && n === STUDY.nStar[s]) {
    const row = STUDY.sweep.find((r) => r.scale === scale);
    if (row) return { file: 'exp3_sweep_width.csv', P: row[s].P };
  }
  return null;
}

const selectCls = 'rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100';

export function StatisticsView() {
  const [validation, setValidation] = useState<ValidationReport>(() => validateSim());

  // Experiment reproduction (run_experiment1/2/3 protocol)
  const [rMap, setRMap] = useState<MapType>('open');
  const [rStrat, setRStrat] = useState<SearchStrategy>('prior');
  const [rN, setRN] = useState<number>(15);
  const [rScale, setRScale] = useState<number>(1);
  const [repro, setRepro] = useState<(ExperimentPoint & { ref: ReturnType<typeof csvReference> }) | null>(null);

  // search_app "Run statistical analysis"
  const [aMap, setAMap] = useState<MapType>('mixed');
  const [aStrat, setAStrat] = useState<SearchStrategy>('parallel');
  const [aN, setAN] = useState<number>(5);
  const [aPeople, setAPeople] = useState<number>(1);
  const [aSeed, setASeed] = useState<number>(SIM_CONFIG.targetSeed);
  const [aCount, setACount] = useState<number>(100);
  const [analysis, setAnalysis] = useState<{
    hits: number;
    count: number;
    wilson: WilsonResult;
    meanFound: number;
    meanCoverage: number;
    people: number;
  } | null>(null);

  const terrainRows = useMemo(
    () => STUDY.terrain.map((r) => ({ label: r.terrain, values: r })),
    [],
  );
  const sweepRows = useMemo(
    () => STUDY.sweep.map((r) => ({ label: `Sweep width ×${r.scale}${r.scale === 1 ? ' (baseline)' : ''}`, values: r })),
    [],
  );
  const open = STUDY.terrain.find((r) => r.terrain === 'Open')!;
  const half = STUDY.sweep.find((r) => r.scale === 0.5)!;
  const base = STUDY.sweep.find((r) => r.scale === 1)!;
  const n1 = STUDY.fleet[0];
  const n20 = STUDY.fleet[STUDY.fleet.length - 1];

  return (
    <div className="mx-auto max-w-[1240px] px-6 pb-14 pt-20 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">SE5207 study results</h1>
          <p className="mt-1 text-sm text-slate-400">
            Read from matlab/results/*.csv (written by run_all.m) · {SIM_CONFIG.reps} replications per point · Wilson 95% intervals ·
            common random numbers
          </p>
        </div>
        <button
          type="button"
          onClick={() => setValidation(validateSim())}
          className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Re-run validate_sim ({validation.summary})</span>
        </button>
      </div>

      {/* Headline + Experiment 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0e1522] p-5">
          <h2 className="text-sm font-semibold text-white">Headline results (exp1_fleet_size.csv)</h2>
          <table className="mt-4 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 font-medium" />
                {STRATEGIES.map((s) => (
                  <th key={s} className={`py-2 text-right font-medium ${COLOR[s].text}`}>
                    {STRATEGY_LABELS[s]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              <tr>
                <td className="py-2.5 font-sans text-slate-200">P(found), N = 1</td>
                {STRATEGIES.map((s) => (
                  <td key={s} className="py-2.5 text-right text-slate-100">
                    {fmt(n1[s].P)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 font-sans text-slate-200">P(found), N = {n20.n}</td>
                {STRATEGIES.map((s) => (
                  <td key={s} className="py-2.5 text-right text-slate-100">
                    {fmt(n20[s].P)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 font-sans text-slate-200">N* (optimal_n)</td>
                {STRATEGIES.map((s) => (
                  <td key={s} className="py-2.5 text-right text-slate-100">
                    {STUDY.nStar[s]}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <div className="mt-5 space-y-2 border-t border-slate-800 pt-4 text-xs text-slate-300 leading-relaxed">
            <p>
              <strong className="text-white">RQ1:</strong> the prior pays off only for small fleets ({fmt(n1.prior.P)} vs{' '}
              {fmt(n1.parallel.P)} at N = 1); at N = {n20.n} the planned strategies overlap ({fmt(n20.parallel.P)} ±{' '}
              {fmt(n20.parallel.ci)} vs {fmt(n20.prior.P)} ± {fmt(n20.prior.ci)}).
            </p>
            <p>
              <strong className="text-white">RQ2:</strong> terrain lowers the planned strategies by{' '}
              {pp(Math.min(...STUDY.terrain.filter((r) => r.terrain !== 'Open').flatMap((r) => [open.parallel.P - r.parallel.P, open.prior.P - r.prior.P])))}–
              {pp(Math.max(...STUDY.terrain.filter((r) => r.terrain !== 'Open').flatMap((r) => [open.parallel.P - r.parallel.P, open.prior.P - r.prior.P])))}{' '}
              pp vs open without reordering them.
            </p>
            <p>
              <strong className="text-white">RQ3:</strong> halving the sweep width costs {pp(base.parallel.P - half.parallel.P)} pp
              (parallel), {pp(base.prior.P - half.prior.P)} pp (probability-based) and {pp(base.random.P - half.random.P)} pp (random).
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0e1522] p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Experiment 1: fleet-size saturation (open map)</h2>
              <p className="text-xs text-slate-400">
                Dashed verticals: N* = {STUDY.nStar.parallel} / {STUDY.nStar.prior} / {STUDY.nStar.random} (3-point moving average, 95% of
                plateau, about ±2 drones)
              </p>
            </div>
            <Legend />
          </div>
          <FleetChart />
        </div>
      </div>

      {/* Experiments 2 and 3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0e1522] p-5">
          <h2 className="text-sm font-semibold text-white">Experiment 2: terrain (each strategy at its own N*)</h2>
          <p className="mt-1 text-xs text-slate-400">exp2_terrain.csv · P(found) ± Wilson half-width</p>
          <GroupedBars rows={terrainRows} />
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0e1522] p-5">
          <h2 className="text-sm font-semibold text-white">Experiment 3: sweep-width sensitivity (open map, N*)</h2>
          <p className="mt-1 text-xs text-slate-400">exp3_sweep_width.csv · P(found) ± Wilson half-width</p>
          <GroupedBars rows={sweepRows} />
        </div>
      </div>

      {/* Reproduce + analysis */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0e1522] p-5">
          <h2 className="text-sm font-semibold text-white">Reproduce a CSV entry</h2>
          <p className="mt-1 text-xs text-slate-400">
            Runs the run_experiment protocol in the browser: targets from rng({SIM_CONFIG.targetSeed}), stream rng(
            {SIM_CONFIG.targetSeed} + 10000·s + 100·N), {SIM_CONFIG.reps} replications. Bit-exact with MATLAB.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3 text-xs text-slate-400">
            <label className="space-y-1">
              <div>Map</div>
              <select value={rMap} onChange={(e) => setRMap(e.target.value as MapType)} className={selectCls}>
                {MAP_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {MAP_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <div>Strategy</div>
              <select value={rStrat} onChange={(e) => setRStrat(e.target.value as SearchStrategy)} className={selectCls}>
                {STRATEGIES.map((s) => (
                  <option key={s} value={s}>
                    {STRATEGY_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <div>N</div>
              <input
                type="number"
                min={1}
                max={SIM_CONFIG.nMax}
                value={rN}
                onChange={(e) => setRN(Math.max(1, Math.min(SIM_CONFIG.nMax, Math.round(Number(e.target.value) || 1))))}
                className={`${selectCls} w-16 font-mono`}
              />
            </label>
            <label className="space-y-1">
              <div>Sweep</div>
              <select value={rScale} onChange={(e) => setRScale(Number(e.target.value))} className={selectCls}>
                {SWEEP_SCALES.map((v) => (
                  <option key={v} value={v}>
                    ×{v}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() =>
                setRepro({ ...runExperimentPoint(rMap, rStrat, rN, rScale), ref: csvReference(rMap, rStrat, rN, rScale) })
              }
              className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" /> Run
            </button>
          </div>
          {repro && (
            <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/40 p-3 font-mono text-xs text-slate-200">
              <div>
                P = {fmt(repro.P)} ± {fmt(repro.ci)} ({repro.hits}/{repro.reps}) · mean coverage {pp(repro.meanCoverage)}%
              </div>
              <div className={`mt-1 flex items-center gap-1.5 ${repro.ref ? (repro.ref.P === repro.P ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-400'}`}>
                {repro.ref ? (
                  <>
                    {repro.ref.P === repro.P ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                    {repro.ref.file}: {fmt(repro.ref.P)} {repro.ref.P === repro.P ? '(identical)' : '(differs)'}
                  </>
                ) : (
                  'Not a configuration the study reports (no CSV entry to compare).'
                )}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0e1522] p-5">
          <h2 className="text-sm font-semibold text-white">Statistical analysis (as in search_app)</h2>
          <p className="mt-1 text-xs text-slate-400">
            rng(seed), then independent missions on one stream; reports the rate of finding everyone with its Wilson 95% interval.
            More than one person is outside the verified study.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3 text-xs text-slate-400">
            <label className="space-y-1">
              <div>Map</div>
              <select value={aMap} onChange={(e) => setAMap(e.target.value as MapType)} className={selectCls}>
                {MAP_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {MAP_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <div>Strategy</div>
              <select value={aStrat} onChange={(e) => setAStrat(e.target.value as SearchStrategy)} className={selectCls}>
                {STRATEGIES.map((s) => (
                  <option key={s} value={s}>
                    {STRATEGY_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <div>Drones</div>
              <input
                type="number"
                min={1}
                max={SIM_CONFIG.nMax}
                value={aN}
                onChange={(e) => setAN(Math.max(1, Math.min(SIM_CONFIG.nMax, Math.round(Number(e.target.value) || 1))))}
                className={`${selectCls} w-14 font-mono`}
              />
            </label>
            <label className="space-y-1">
              <div>People</div>
              <input
                type="number"
                min={1}
                max={5}
                value={aPeople}
                onChange={(e) => setAPeople(Math.max(1, Math.min(5, Math.round(Number(e.target.value) || 1))))}
                className={`${selectCls} w-12 font-mono`}
              />
            </label>
            <label className="space-y-1">
              <div>Seed</div>
              <input
                type="number"
                min={0}
                value={aSeed}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isInteger(v) && v >= 0 && v <= 4294967295) setASeed(v);
                }}
                className={`${selectCls} w-24 font-mono`}
              />
            </label>
            <label className="space-y-1">
              <div>Missions</div>
              <select value={aCount} onChange={(e) => setACount(Number(e.target.value))} className={selectCls}>
                {[100, 400, 1000].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setAnalysis({ ...runAnalysis(aMap, aStrat, aN, aCount, aSeed, aPeople), people: aPeople })}
              className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" /> Run
            </button>
          </div>
          {analysis && (
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-900/40 p-3 font-mono text-xs text-slate-200">
              <div>
                Everyone found: {(100 * analysis.wilson.phat).toFixed(1)}% ({analysis.hits} / {analysis.count})
              </div>
              <div>
                95% CI: {(100 * analysis.wilson.lo).toFixed(1)}–{(100 * analysis.wilson.hi).toFixed(1)}%
              </div>
              <div>
                Mean found: {analysis.meanFound.toFixed(1)} / {analysis.people}
              </div>
              <div>Mean coverage: {pp(analysis.meanCoverage)}%</div>
            </div>
          )}
        </div>
      </div>

      {/* validate_sim */}
      <div className="rounded-xl border border-slate-800 bg-[#0e1522] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">validate_sim.m self-checks (run in the browser)</h2>
          <span className="font-mono text-xs font-semibold text-emerald-400">{validation.summary}</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {validation.checks.map((check) => (
            <div key={check.id} className="flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-900/40 p-3">
              {check.passed ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <div>
                <div className="text-xs font-medium text-slate-100">
                  [{check.passed ? 'PASS' : 'FAIL'}] {check.name}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400">{check.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MATLAB figures */}
      <div className="rounded-xl border border-slate-800 bg-[#0e1522] p-5">
        <h2 className="text-sm font-semibold text-white">Figures from run_all.m (matlab/figures)</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {MATLAB_FIGURES.map((fig) => (
            <figure key={fig.filename} className="overflow-hidden rounded-lg border border-slate-800 bg-white">
              <a href={fig.url} target="_blank" rel="noreferrer">
                <img src={fig.url} alt={fig.caption || fig.filename} className="w-full" loading="lazy" />
              </a>
              <figcaption className="bg-[#0e1522] px-3 py-2 text-[11px] text-slate-400">
                <span className="font-mono text-slate-300">{fig.filename}</span>
                {fig.caption && ` · ${fig.caption}`}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
