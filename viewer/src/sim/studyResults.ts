/**
 * Frozen SE5207 results, read from the CSVs that matlab/run_all.m writes
 * (matlab/results/exp1..exp4). Numbers are never re-derived here: the paper
 * quotes the CSVs, so the workbench displays the CSVs.
 */
import { optimalN, STRATEGIES, type SearchStrategy } from './model';

export interface StrategyValue {
  P: number;
  ci: number; // Wilson 95% half-width, as written by wilson_ci.m
}
export type StrategyRow = Record<SearchStrategy, StrategyValue>;

export interface StudyResults {
  /** exp1: open map, N = 1..20 */
  fleet: Array<{ n: number } & StrategyRow>;
  nStar: Record<SearchStrategy, number>;
  plateau: Record<SearchStrategy, number>;
  /** exp2: each strategy at its own N*, four terrains */
  terrain: Array<{ terrain: string } & StrategyRow>;
  /** exp3: open map, each strategy at N*, sweep width x0.5 / x1 / x2 */
  sweep: Array<{ scale: number } & StrategyRow>;
  /** exp4: running estimate and Wilson half-width, N = 10 */
  convergence: Array<{ n: number } & Record<SearchStrategy, { P: number; hw: number }>>;
}

export interface StudyCsvText {
  exp1: string;
  exp2: string;
  exp3: string;
  exp4: string;
}

function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    return Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()]));
  });
}

const strategyRow = (row: Record<string, string>): StrategyRow =>
  Object.fromEntries(STRATEGIES.map((s) => [s, { P: Number(row[s]), ci: Number(row[`${s}_ci`]) }])) as StrategyRow;

export function parseStudyResults(csv: StudyCsvText): StudyResults {
  const fleet = parseCsv(csv.exp1).map((r) => ({ n: Number(r.nUav), ...strategyRow(r) }));
  const nStar = {} as Record<SearchStrategy, number>;
  const plateau = {} as Record<SearchStrategy, number>;
  for (const s of STRATEGIES) {
    const o = optimalN(fleet.map((r) => r[s].P));
    nStar[s] = fleet[o.nStar - 1].n;
    plateau[s] = o.plateau;
  }
  return {
    fleet,
    nStar,
    plateau,
    terrain: parseCsv(csv.exp2).map((r) => ({ terrain: r.terrain, ...strategyRow(r) })),
    sweep: parseCsv(csv.exp3).map((r) => ({ scale: Number(r.sweepScale), ...strategyRow(r) })),
    convergence: parseCsv(csv.exp4).map((r) => ({
      n: Number(r.n),
      parallel: { P: Number(r.P_parallel), hw: Number(r.hw_parallel) },
      prior: { P: Number(r.P_prior), hw: Number(r.hw_prior) },
      random: { P: Number(r.P_random), hw: Number(r.hw_random) },
    })),
  };
}
