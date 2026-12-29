/**
 * Line-by-line TypeScript port of the frozen SE5207 MATLAB model in ../../../matlab
 * (config.m, make_scenario.m, boustrophedon.m, rank_blocks.m, simulate_once.m,
 * wilson_ci.m, optimal_n.m, validate_sim.m and the run_experiment* protocol).
 *
 * Random numbers come from MatlabTwister, which reproduces MATLAB's
 * rng(seed, 'twister') stream bit-for-bit, so a given map, strategy, fleet
 * size and seed gives the same mission here as in MATLAB's search_app.
 * Internally all grid coordinates are 1-based, exactly as in MATLAB;
 * toMissionResult() converts them to the 0-based indices the 3D view uses.
 */
import { MatlabTwister } from './mt19937';

export type TerrainClass = 'open' | 'forest' | 'urban' | 'water';
export type MapType = 'open' | 'forest' | 'urban' | 'mixed';
/** Strategy keys exactly as in simulate_once.m. */
export type SearchStrategy = 'parallel' | 'prior' | 'random';

export const MAP_TYPES: MapType[] = ['open', 'forest', 'urban', 'mixed'];
export const STRATEGIES: SearchStrategy[] = ['parallel', 'prior', 'random'];
export const STRATEGY_LABELS: Record<SearchStrategy, string> = {
  parallel: 'Parallel track',
  prior: 'Probability-based',
  random: 'Random walk',
};
export const MAP_LABELS: Record<MapType, string> = {
  open: 'Open',
  forest: 'Forest',
  urban: 'Urban',
  mixed: 'Mixed',
};
/** Sweep-width scales studied in run_experiment3.m. */
export const SWEEP_SCALES = [0.5, 1, 2] as const;
const TERRAIN_BY_CODE: TerrainClass[] = ['open', 'open', 'forest', 'urban', 'water']; // 1-based

/** config.m: every tunable number of the simulation. */
export interface SimParams {
  H: number;
  W: number;
  cellSize: number;
  base: [number, number];
  dt: number;
  tMax: number;
  sweepW: number;
  terrainMult: [number, number, number, number];
  blockSize: number;
  reps: number;
  nMax: number;
  mapSeed: number;
  targetSeed: number;
}

export function config(): SimParams {
  return {
    H: 40,
    W: 40,
    cellSize: 100,
    base: [20, 20],
    dt: 20,
    tMax: 300,
    sweepW: 1.0,
    terrainMult: [1.0, 0.55, 0.45, 0.2],
    blockSize: 8,
    reps: 400,
    nMax: 20,
    mapSeed: 7,
    targetSeed: 1000,
  };
}

export const SIM_CONFIG = config();

export interface Scenario {
  mapType: MapType;
  mapSeed: number;
  sweepScale: number;
  gridSize: number;
  /** terrain code 1..4 per cell, [row][col] 0-based arrays holding MATLAB codes */
  terrainCode: number[][];
  terrain: TerrainClass[][];
  /** search prior, sums to 1 */
  prior: number[][];
  /** probability of detecting the target in one pass */
  pDetect: number[][];
  /** cumsum(sc.prior(:)) in MATLAB column-major order */
  priorCdf: Float64Array;
}

export interface GridPoint {
  row: number; // 0-based
  col: number; // 0-based
}

/** One pass detection probability, as in make_scenario.m. */
export function koopmanDetectionProb(sweepScale: number, cls: TerrainClass, p = SIM_CONFIG): number {
  const code = TERRAIN_BY_CODE.indexOf(cls, 1);
  return 1 - Math.exp(-p.sweepW * sweepScale * p.terrainMult[code - 1]);
}

const matrix = (h: number, w: number, v = 0): number[][] =>
  Array.from({ length: h }, () => new Array<number>(w).fill(v));

/** make_scenario.m */
export function makeScenario(kind: MapType, seed = SIM_CONFIG.mapSeed, p = SIM_CONFIG, sweepScale = 1): Scenario {
  const rng = new MatlabTwister(seed);
  const { H, W } = p;
  let terrain: number[][];
  // terrain((rr-r0).^2 + (cc-c0).^2 < rad2) = value
  const disk = (r0: number, c0: number, rad2: number, value: number) => {
    for (let r = 1; r <= H; r++)
      for (let c = 1; c <= W; c++) if ((r - r0) ** 2 + (c - c0) ** 2 < rad2) terrain[r - 1][c - 1] = value;
  };

  switch (kind) {
    case 'open':
      terrain = matrix(H, W, 1);
      for (let k = 0; k < 5; k++) {
        const r0 = rng.randi(5, H - 5);
        const c0 = rng.randi(5, W - 5);
        const rad = rng.randi(3, 6);
        disk(r0, c0, rad ** 2, 2);
      }
      break;
    case 'forest':
      terrain = matrix(H, W, 2);
      for (let k = 0; k < 6; k++) {
        const r0 = rng.randi(5, H - 5);
        const c0 = rng.randi(5, W - 5);
        const rad = rng.randi(4, 7);
        disk(r0, c0, rad ** 2, 1);
      }
      disk(32, 9, 16, 4);
      break;
    case 'urban':
      terrain = matrix(H, W, 3);
      for (let r = 1; r <= H; r++)
        for (let c = 1; c <= W; c++) if ((r - 1) % 8 === 0 || (c - 1) % 8 === 0) terrain[r - 1][c - 1] = 1;
      for (let k = 0; k < 3; k++) {
        const r0 = rng.randi(5, H - 5);
        const c0 = rng.randi(5, W - 5);
        disk(r0, c0, 25, 1);
      }
      break;
    case 'mixed':
      terrain = matrix(H, W, 1);
      for (let r = 1; r <= H; r++)
        for (let c = 1; c <= W; c++) {
          if (r > 24 && c < 20) terrain[r - 1][c - 1] = 2;
          if (r < 14 && c > 24) terrain[r - 1][c - 1] = 3;
        }
      disk(28, 30, 20, 4);
      break;
    default:
      throw new Error(`make_scenario: unknown map kind "${kind as string}"`);
  }

  // ---- search prior: hotspots use seed + 25 so all maps share them
  rng.seed(seed + 25);
  const baseW = [1.0, 1.6, 1.2, 0.05];
  const hot = matrix(H, W);
  for (let k = 0; k < 2; k++) {
    const r0 = rng.randi(6, H - 6);
    const c0 = rng.randi(6, W - 6);
    const s = 4 + 2 * rng.rand();
    for (let r = 1; r <= H; r++)
      for (let c = 1; c <= W; c++)
        hot[r - 1][c - 1] = hot[r - 1][c - 1] + 10 * Math.exp(-((r - r0) ** 2 + (c - c0) ** 2) / (2 * s ** 2));
  }
  const prior = matrix(H, W);
  let total = 0;
  for (let c = 0; c < W; c++)
    for (let r = 0; r < H; r++) {
      prior[r][c] = baseW[terrain[r][c] - 1] * (1 + hot[r][c]);
      total += prior[r][c];
    }
  const priorCdf = new Float64Array(H * W);
  let acc = 0;
  for (let c = 0; c < W; c++)
    for (let r = 0; r < H; r++) {
      prior[r][c] /= total;
      acc += prior[r][c];
      priorCdf[c * H + r] = acc;
    }

  const pDetect = terrain.map((row) => row.map((code) => 1 - Math.exp(-p.sweepW * sweepScale * p.terrainMult[code - 1])));

  return {
    mapType: kind,
    mapSeed: seed,
    sweepScale,
    gridSize: H,
    terrainCode: terrain,
    terrain: terrain.map((row) => row.map((code) => TERRAIN_BY_CODE[code])),
    prior,
    pDetect,
    priorCdf,
  };
}

/** find(cdf >= u, 1): 1-based column-major linear index. */
export function sampleTargetIndex(sc: Scenario, u: number): number {
  const cdf = sc.priorCdf;
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cdf[mid] >= u) hi = mid;
    else lo = mid + 1;
  }
  return lo + 1;
}

/** ind2sub([H W], idx) -> 1-based [row, col]. */
export function ind2sub(idx: number, H = SIM_CONFIG.H): [number, number] {
  return [((idx - 1) % H) + 1, Math.floor((idx - 1) / H) + 1];
}

/** boustrophedon.m: lawn-mower sweep of rows r0..r1, cols c0..c1 (1-based). */
export function boustrophedon(r0: number, r1: number, c0: number, c1: number): Array<[number, number]> {
  const path: Array<[number, number]> = [];
  for (let j = 0, r = r0; r <= r1; r++, j++) {
    if (j % 2 === 0) for (let c = c0; c <= c1; c++) path.push([r, c]);
    else for (let c = c1; c >= c0; c--) path.push([r, c]);
  }
  return path;
}

export interface RankedBlock {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  score: number;
  path: Array<[number, number]>;
}

/** rank_blocks.m: b x b blocks sorted by prior mass (highest first, stable). */
export function rankBlocks(prior: number[][], b: number): RankedBlock[] {
  const H = prior.length;
  const W = prior[0].length;
  const blocks: RankedBlock[] = [];
  for (let r0 = 1; r0 <= H; r0 += b)
    for (let c0 = 1; c0 <= W; c0 += b) {
      const r1 = Math.min(r0 + b - 1, H);
      const c1 = Math.min(c0 + b - 1, W);
      // sum(sum(prior(r0:r1, c0:c1))): column sums first, then their total
      let score = 0;
      for (let c = c0; c <= c1; c++) {
        let col = 0;
        for (let r = r0; r <= r1; r++) col += prior[r - 1][c - 1];
        score += col;
      }
      blocks.push({ r0, c0, r1, c1, score, path: boustrophedon(r0, r1, c0, c1) });
    }
  return blocks.map((blk, i) => ({ blk, i })).sort((a, b2) => b2.blk.score - a.blk.score || a.i - b2.i).map((x) => x.blk);
}

/** round(linspace(0, H, n + 1)) */
function bandEdges(H: number, n: number): number[] {
  const edges: number[] = [];
  for (let i = 0; i <= n; i++) edges.push(Math.round(i === n ? H : (i * H) / n));
  return edges;
}

export interface MatlabMissionResult {
  found: boolean;
  foundCount: number;
  targetCount: number;
  timesFound: Array<number | null>; // step 1..tMax
  tFound: number | null;
  coverage: number;
}

export interface MatlabTrace {
  rows: number[][]; // [t-1][i], 1-based cells after step t
  cols: number[][];
  targets: Array<[number, number]>; // 1-based [row, col]
}

/**
 * simulate_once.m. `rng` is MATLAB's global stream: pass the same instance
 * across calls to reproduce a MATLAB loop of simulate_once calls.
 */
export function simulateOnceMatlab(
  sc: Scenario,
  strat: SearchStrategy,
  nUav: number,
  p: SimParams,
  rng: MatlabTwister,
  tgtIdxIn?: number[] | null,
  nTargets = 1,
  wantTrace = false,
): { res: MatlabMissionResult; trace: MatlabTrace | null } {
  const { H, W } = p;

  // ---------- 0. target
  let tgtIdx: number[];
  if (!tgtIdxIn || tgtIdxIn.length === 0) {
    tgtIdx = [];
    for (let j = 0; j < nTargets; j++) tgtIdx.push(sampleTargetIndex(sc, rng.rand()));
  } else {
    tgtIdx = tgtIdxIn;
  }
  nTargets = tgtIdx.length;
  const tr: number[] = [];
  const tc: number[] = [];
  const pTarget: number[] = [];
  for (const idx of tgtIdx) {
    const [r, c] = ind2sub(idx, H);
    tr.push(r);
    tc.push(c);
    pTarget.push(sc.pDetect[r - 1][c - 1]);
  }

  // ---------- 1. plans
  const isParallel = strat === 'parallel';
  const isPrior = strat === 'prior';
  const isRandom = strat === 'random';
  if (!isParallel && !isPrior && !isRandom) throw new Error(`simulate_once: unknown strategy "${strat as string}"`);

  const posR = new Array<number>(nUav).fill(p.base[0]);
  const posC = new Array<number>(nUav).fill(p.base[1]);
  const visited = new Uint8Array(H * W);
  let visitedCount = 0;

  let plans: Array<Array<[number, number]>> = [];
  let slot: number[] = [];
  let ptr: number[] = [];
  let nextBlock = 1;
  if (isParallel) {
    const edges = bandEdges(H, nUav);
    for (let i = 0; i < nUav; i++) {
      const r0 = edges[i] + 1;
      const r1 = Math.max(edges[i + 1], r0);
      plans.push(boustrophedon(r0, r1, 1, W));
    }
    slot = Array.from({ length: nUav }, (_, i) => i + 1);
    ptr = new Array<number>(nUav).fill(1);
  } else if (isPrior) {
    plans = rankBlocks(sc.prior, p.blockSize).map((b) => b.path);
    slot = new Array<number>(nUav).fill(0);
    ptr = new Array<number>(nUav).fill(1);
  }

  const found = new Array<boolean>(nTargets).fill(false);
  const timesFound: Array<number | null> = new Array(nTargets).fill(null);
  const trace: MatlabTrace | null = wantTrace
    ? { rows: [], cols: [], targets: tr.map((r, j) => [r, tc[j]] as [number, number]) }
    : null;

  // ---------- 2. time loop
  for (let t = 1; t <= p.tMax; t++) {
    const rowT: number[] = [];
    const colT: number[] = [];
    for (let i = 0; i < nUav; i++) {
      if (isRandom) {
        posR[i] = Math.min(Math.max(posR[i] + rng.randi(-1, 1), 1), H);
        posC[i] = Math.min(Math.max(posC[i] + rng.randi(-1, 1), 1), W);
      } else {
        if (isPrior) {
          if (slot[i] === 0 || ptr[i] > plans[slot[i] - 1].length) {
            slot[i] = nextBlock;
            nextBlock = nextBlock + 1;
            if (nextBlock > plans.length) nextBlock = 1;
            ptr[i] = 1;
          }
        }
        if (isParallel && ptr[i] > plans[i].length) ptr[i] = 1;
        const path = plans[slot[i] - 1];
        const [gr, gc] = path[ptr[i] - 1];
        posR[i] = posR[i] + Math.sign(gr - posR[i]);
        posC[i] = posC[i] + Math.sign(gc - posC[i]);
        if (posR[i] === gr && posC[i] === gc) ptr[i] = ptr[i] + 1;
      }

      const v = (posC[i] - 1) * H + (posR[i] - 1);
      if (!visited[v]) {
        visited[v] = 1;
        visitedCount++;
      }
      rowT.push(posR[i]);
      colT.push(posC[i]);

      for (let j = 0; j < nTargets; j++) {
        if (!found[j] && posR[i] === tr[j] && posC[i] === tc[j] && rng.rand() < pTarget[j]) {
          found[j] = true;
          timesFound[j] = t;
        }
      }
    }
    if (trace) {
      trace.rows.push(rowT);
      trace.cols.push(colT);
    }
  }

  const allFound = found.every(Boolean);
  return {
    res: {
      found: allFound,
      foundCount: found.filter(Boolean).length,
      targetCount: nTargets,
      timesFound,
      tFound: allFound ? Math.max(...(timesFound as number[])) : null,
      coverage: visitedCount / (H * W),
    },
    trace,
  };
}

// ---------------------------------------------------------------------------
// Display adapter for the 3D replay / dock (0-based cells, step 0 = base)

export interface TargetOutcome {
  id: number;
  row: number; // 0-based
  col: number;
  terrain: TerrainClass;
  pDetectCell: number;
  foundStep: number | null; // 1..tMax, or null
}

export interface MissionResult {
  mapType: MapType;
  strategy: SearchStrategy;
  numDrones: number;
  sweepScale: number;
  seed: number;
  steps: number;
  /** traces[drone][step], step 0 = launch base, step t = cell after MATLAB step t */
  traces: GridPoint[][];
  targets: TargetOutcome[];
  timeFound: number | null;
  allTargetsFoundStep: number | null;
  foundPrimary: boolean;
  foundCount: number;
  coverageByStep: number[];
  finalCoverage: number;
}

/**
 * One animated mission exactly as search_app.m runs it:
 *   rng(seed, 'twister'); [res, trace] = simulate_once(sc, strat, n, p, [], nPeople)
 */
export function runMission(
  sc: Scenario,
  strategy: SearchStrategy,
  numDrones: number,
  seed: number,
  nPeople = 1,
  p = SIM_CONFIG,
): MissionResult {
  const rng = new MatlabTwister(seed);
  const { res, trace } = simulateOnceMatlab(sc, strategy, numDrones, p, rng, null, nPeople, true);
  const tr = trace!;
  const base: GridPoint = { row: p.base[0] - 1, col: p.base[1] - 1 };
  const traces: GridPoint[][] = Array.from({ length: numDrones }, (_, i) => [
    base,
    ...tr.rows.map((row, t) => ({ row: row[i] - 1, col: tr.cols[t][i] - 1 })),
  ]);

  const seen = new Uint8Array(p.H * p.W);
  let count = 0;
  const coverageByStep = [0];
  for (let t = 0; t < p.tMax; t++) {
    for (let i = 0; i < numDrones; i++) {
      const v = (tr.cols[t][i] - 1) * p.H + (tr.rows[t][i] - 1);
      if (!seen[v]) {
        seen[v] = 1;
        count++;
      }
    }
    coverageByStep.push(count / (p.H * p.W));
  }

  const targets: TargetOutcome[] = tr.targets.map(([r, c], j) => ({
    id: j + 1,
    row: r - 1,
    col: c - 1,
    terrain: sc.terrain[r - 1][c - 1],
    pDetectCell: sc.pDetect[r - 1][c - 1],
    foundStep: res.timesFound[j],
  }));

  return {
    mapType: sc.mapType,
    strategy,
    numDrones,
    sweepScale: sc.sweepScale,
    seed,
    steps: p.tMax,
    traces,
    targets,
    timeFound: targets[0].foundStep,
    allTargetsFoundStep: res.tFound,
    foundPrimary: targets[0].foundStep !== null,
    foundCount: res.foundCount,
    coverageByStep,
    finalCoverage: res.coverage,
  };
}

// ---------------------------------------------------------------------------
// Statistics helpers

export interface WilsonResult {
  phat: number;
  half: number;
  lo: number;
  hi: number;
}

/** wilson_ci.m */
export function wilsonCI(k: number, n: number, z = 1.96): WilsonResult {
  const phat = k / n;
  const denom = 1 + z ** 2 / n;
  const centre = (phat + z ** 2 / (2 * n)) / denom;
  const hw = (z * Math.sqrt((phat * (1 - phat)) / n + z ** 2 / (4 * n ** 2))) / denom;
  const lo = Math.max(0, centre - hw);
  const hi = Math.min(1, centre + hw);
  return { phat, half: Math.max(phat - lo, hi - phat), lo, hi };
}

/** optimal_n.m: P is indexed by fleet size 1..n. Returns 1-based N*. */
export function optimalN(P: number[]): { nStar: number; plateau: number; smoothed: number[] } {
  const n = P.length;
  const Ps = P.slice();
  if (n >= 3) for (let i = 1; i < n - 1; i++) Ps[i] = (P[i - 1] + P[i] + P[i + 1]) / 3;
  const tail = Ps.slice(Math.max(0, n - 3));
  const plateau = tail.reduce((a, b) => a + b, 0) / tail.length;
  const idx = Ps.findIndex((v) => v >= 0.95 * plateau);
  return { nStar: idx === -1 ? n : idx + 1, plateau, smoothed: Ps };
}

/** Index of a strategy in names = {'parallel','prior','random'} (1-based, as in the experiments). */
export const strategyIndex = (s: SearchStrategy): number => STRATEGIES.indexOf(s) + 1;

/** The common-random-number target set every experiment draws: rng(targetSeed); rand(reps,1). */
export function crnTargets(sc: Scenario, reps: number, p = SIM_CONFIG): number[] {
  const rng = new MatlabTwister(p.targetSeed);
  return Array.from({ length: reps }, () => sampleTargetIndex(sc, rng.rand()));
}

export interface ExperimentPoint {
  hits: number;
  reps: number;
  P: number;
  ci: number;
  lo: number;
  hi: number;
  meanCoverage: number;
}

/**
 * One cell of run_experiment1/2/3: CRN targets from rng(targetSeed), then the
 * isolated stream rng(targetSeed + 10000*s + 100*N). With reps = 400 this
 * reproduces the corresponding results/*.csv entry.
 */
export function runExperimentPoint(
  kind: MapType,
  strategy: SearchStrategy,
  N: number,
  sweepScale = 1,
  reps = SIM_CONFIG.reps,
  p = SIM_CONFIG,
): ExperimentPoint {
  const sc = makeScenario(kind, p.mapSeed, p, sweepScale);
  const targets = crnTargets(sc, reps, p);
  const rng = new MatlabTwister(p.targetSeed + 10000 * strategyIndex(strategy) + 100 * N);
  let hits = 0;
  let cov = 0;
  for (let k = 0; k < reps; k++) {
    const { res } = simulateOnceMatlab(sc, strategy, N, p, rng, [targets[k]]);
    hits += res.found ? 1 : 0;
    cov += res.coverage;
  }
  const w = wilsonCI(hits, reps);
  return { hits, reps, P: w.phat, ci: w.half, lo: w.lo, hi: w.hi, meanCoverage: cov / reps };
}

/**
 * search_app.m "Run statistical analysis": rng(seed) once, then `count`
 * independent missions on the global stream.
 */
export function runAnalysis(
  kind: MapType,
  strategy: SearchStrategy,
  N: number,
  count: number,
  seed: number,
  nPeople = 1,
  p = SIM_CONFIG,
): { hits: number; count: number; wilson: WilsonResult; meanFound: number; meanCoverage: number } {
  const sc = makeScenario(kind, p.mapSeed, p);
  const rng = new MatlabTwister(seed);
  let hits = 0;
  let cov = 0;
  let people = 0;
  for (let k = 0; k < count; k++) {
    const { res } = simulateOnceMatlab(sc, strategy, N, p, rng, null, nPeople);
    hits += res.found ? 1 : 0;
    cov += res.coverage;
    people += res.foundCount;
  }
  return { hits, count, wilson: wilsonCI(hits, count), meanFound: people / count, meanCoverage: cov / count };
}

// ---------------------------------------------------------------------------
// validate_sim.m

export interface ValidationCheck {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidationReport {
  passedCount: number;
  totalCount: number;
  summary: string;
  checks: ValidationCheck[];
}

export function validateSim(p = SIM_CONFIG): ValidationReport {
  const checks: ValidationCheck[] = [];
  const add = (name: string, passed: boolean, detail = '') =>
    checks.push({ id: checks.length + 1, name, passed, detail });

  // 1. scenario integrity
  let ok = true;
  for (const kind of MAP_TYPES) {
    const s = makeScenario(kind, p.mapSeed, p);
    const sum = s.prior.flat().reduce((a, b) => a + b, 0);
    ok = ok && Math.abs(sum - 1) < 1e-9;
    ok = ok && s.pDetect.flat().every((v) => v > 0 && v < 1);
    ok = ok && s.terrainCode.flat().every((v) => v >= 1 && v <= 4);
    for (let r = 0; r < p.H; r++)
      for (let c = 0; c < p.W; c++) {
        const expected = 1 - Math.exp(-p.sweepW * p.terrainMult[s.terrainCode[r][c] - 1]);
        ok = ok && Math.abs(s.pDetect[r][c] - expected) < 1e-12;
      }
  }
  add('scenario: prior sums to 1, detP matches 1-exp(-W)', ok, 'all four maps');

  // 2. detection formula inside simulate_once
  const sc = makeScenario('open', p.mapSeed, p);
  const pOne: SimParams = { ...p, tMax: 1 };
  const tgt1 = (p.base[1] - 2) * p.H + (p.base[0] - 1); // sub2ind([H W], base-1, base-1)
  const p0 = sc.pDetect[p.base[0] - 2][p.base[1] - 2];
  const n = 4000;
  let rng = new MatlabTwister(42);
  let hits = 0;
  for (let k = 0; k < n; k++) hits += simulateOnceMatlab(sc, 'parallel', 1, pOne, rng, [tgt1]).res.found ? 1 : 0;
  const se = Math.sqrt((p0 * (1 - p0)) / n);
  add(
    'detection: simulate_once reproduces the per-pass p',
    Math.abs(hits / n - p0) < 3 * se,
    `target p = ${p0.toFixed(4)}, simulated ${(hits / n).toFixed(4)} (3*SE = ${(3 * se).toFixed(4)})`,
  );

  // 3. random-walk fleet below the independence bound
  const nVal = p.reps;
  const targets = crnTargets(sc, nVal, p);
  const Ns = [1, 2, 4];
  const Pf = Ns.map((N) => {
    rng = new MatlabTwister(p.targetSeed + 30000 + 100 * N);
    let h = 0;
    for (let k = 0; k < nVal; k++) h += simulateOnceMatlab(sc, 'random', N, p, rng, [targets[k]]).res.found ? 1 : 0;
    return h / nVal;
  });
  const bound = Ns.map((N) => 1 - (1 - Pf[0]) ** N);
  const seP = Pf.map((v) => Math.sqrt((v * (1 - v)) / nVal));
  const seBound = Ns.map((N) => N * (1 - Pf[0]) ** (N - 1) * seP[0]);
  const margin = seP.map((v, j) => 3 * Math.sqrt(v ** 2 + seBound[j] ** 2));
  add(
    'overlap: random-walk fleet stays below 1-(1-P1)^N',
    Pf.every((v, j) => v <= bound[j] + margin[j]),
    `P = [${Pf.map((v) => v.toFixed(3)).join(' ')}], bound = [${bound.map((v) => v.toFixed(3)).join(' ')}]`,
  );

  // 4. coverage grows with the fleet (continues the global stream, as in MATLAB)
  const covMean = [2, 5].map((N) => {
    let s = 0;
    for (let k = 0; k < 50; k++) s += simulateOnceMatlab(sc, 'parallel', N, p, rng, [targets[k]]).res.coverage;
    return s / 50;
  });
  add(
    'coverage: a larger systematic fleet covers more',
    covMean[1] > covMean[0],
    `coverage N=2: ${covMean[0].toFixed(3)}, N=5: ${covMean[1].toFixed(3)}`,
  );

  // 5. reproducibility
  const a = simulateOnceMatlab(sc, 'prior', 5, p, new MatlabTwister(123), [targets[0]]).res;
  const b = simulateOnceMatlab(sc, 'prior', 5, p, new MatlabTwister(123), [targets[0]]).res;
  add('reproducibility: same seed gives the same mission', a.found === b.found && a.tFound === b.tFound, `tFound = ${a.tFound ?? 'NaN'}`);

  // 6. saturation rule on a known curve
  const { nStar } = optimalN(Array.from({ length: 20 }, (_, i) => 0.9 * (1 - Math.exp(-(i + 1) / 3))));
  add('optimal_n: finds the knee of a known curve', nStar >= 4 && nStar <= 12, `synthetic saturation curve -> N* = ${nStar}`);

  const passedCount = checks.filter((c) => c.passed).length;
  return { passedCount, totalCount: checks.length, summary: `${passedCount} / ${checks.length} checks passed.`, checks };
}
