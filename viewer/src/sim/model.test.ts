/**
 * Parity tests: the TypeScript port must reproduce the frozen MATLAB project
 * (../../../matlab) exactly. Reference values were produced by MATLAB R2026b.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MatlabTwister } from './mt19937';
import {
  SIM_CONFIG,
  STRATEGIES,
  makeScenario,
  optimalN,
  rankBlocks,
  runExperimentPoint,
  runMission,
  simulateOnceMatlab,
  validateSim,
  wilsonCI,
  type MapType,
} from './model';
import { parseStudyResults } from './studyResults';

const resultsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../matlab/results');
const readCsv = (name: string) => fs.readFileSync(path.join(resultsDir, name), 'utf8');
const study = parseStudyResults({
  exp1: readCsv('exp1_fleet_size.csv'),
  exp2: readCsv('exp2_terrain.csv'),
  exp3: readCsv('exp3_sweep_width.csv'),
  exp4: readCsv('exp4_convergence.csv'),
});

test("MatlabTwister matches MATLAB rng(seed, 'twister') rand and randi", () => {
  let r = new MatlabTwister(7);
  assert.deepEqual([r.rand(), r.rand(), r.rand()], [0.07630828937395717, 0.7799187922401146, 0.4384092314408935]);
  r = new MatlabTwister(7);
  assert.deepEqual(Array.from({ length: 8 }, () => r.randi(5, 35)), [7, 29, 18, 27, 35, 21, 20, 7]);
  r = new MatlabTwister(7);
  assert.deepEqual(Array.from({ length: 12 }, () => r.randi(-1, 1)), [-1, 1, 0, 1, 1, 0, 0, -1, -1, 0, 1, 1]);
  assert.equal(new MatlabTwister(0).rand(), 0.8147236863931789);
  assert.equal(new MatlabTwister(4294967295).rand(), 0.0976320289940138);
});

test('validate_sim port passes all six MATLAB self-checks with the same printed values', () => {
  const report = validateSim();
  assert.equal(report.summary, '6 / 6 checks passed.');
  assert.match(report.checks[1].detail, /simulated 0\.6310/);
  assert.match(report.checks[2].detail, /P = \[0\.052 0\.140 0\.205\]/);
  assert.match(report.checks[3].detail, /N=2: 0\.360, N=5: 0\.884/);
  assert.match(report.checks[5].detail, /N\* = 9/);
});

test('search_app mission matches MATLAB: rng(1000); simulate_once(mixed, prior, 5, 2 people)', () => {
  const m = runMission(makeScenario('mixed'), 'prior', 5, 1000, 2);
  assert.deepEqual(
    m.targets.map((t) => [t.row + 1, t.col + 1]),
    [
      [20, 23],
      [30, 9],
    ],
  );
  assert.deepEqual(
    m.targets.map((t) => t.foundStep),
    [124, null],
  );
  assert.equal(m.finalCoverage, 0.7525);
  assert.deepEqual(
    m.traces.map((tr) => [tr[50].row + 1, tr[50].col + 1]),
    [
      [30, 19],
      [29, 16],
      [37, 22],
      [37, 30],
      [37, 14],
    ],
  );
  assert.ok(m.traces.every((tr) => tr[0].row === SIM_CONFIG.base[0] - 1 && tr[0].col === SIM_CONFIG.base[1] - 1));
});

test('random-walk mission matches MATLAB: rng(77); simulate_once(urban, random, 3)', () => {
  const { res, trace } = simulateOnceMatlab(makeScenario('urban'), 'random', 3, SIM_CONFIG, new MatlabTwister(77), null, 1, true);
  assert.equal(res.coverage, 0.199375);
  assert.deepEqual(trace!.rows[299], [7, 19, 6]);
});

test('rank_blocks returns 25 blocks of 8x8 sorted by prior mass', () => {
  const blocks = rankBlocks(makeScenario('mixed').prior, 8);
  assert.equal(blocks.length, 25);
  for (let i = 1; i < blocks.length; i++) assert.ok(blocks[i - 1].score >= blocks[i].score);
});

test('N* from exp1_fleet_size.csv is 15 / 15 / 18 via optimal_n', () => {
  assert.deepEqual(study.nStar, { parallel: 15, prior: 15, random: 18 });
  assert.equal(optimalN(Array.from({ length: 20 }, (_, i) => 0.9 * (1 - Math.exp(-(i + 1) / 3)))).nStar, 9);
});

// writetable stores 15 significant digits, so half-widths are compared to 1e-12
const close = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-12, `${msg}: ${a} vs ${b}`);

test('wilson_ci port matches the exp1 CSV half-width', () => {
  close(wilsonCI(15, 400).half, study.fleet[0].parallel.ci, 'N=1 parallel');
});

test('experiment protocol reproduces every value in exp1, exp2 and exp3 CSVs exactly', () => {
  for (const row of study.fleet)
    for (const s of STRATEGIES) {
      const r = runExperimentPoint('open', s, row.n);
      assert.equal(r.P, row[s].P, `exp1 N=${row.n} ${s}`);
      close(r.ci, row[s].ci, `exp1 ci N=${row.n} ${s}`);
    }
  for (const row of study.terrain)
    for (const s of STRATEGIES)
      assert.equal(runExperimentPoint(row.terrain.toLowerCase() as MapType, s, study.nStar[s]).P, row[s].P, `exp2 ${row.terrain} ${s}`);
  for (const row of study.sweep)
    for (const s of STRATEGIES) assert.equal(runExperimentPoint('open', s, study.nStar[s], row.scale).P, row[s].P, `exp3 x${row.scale} ${s}`);
});
