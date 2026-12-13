# 3D viewer (display only)

A browser view of the MATLAB simulation: a 3D replay of one mission and the study results.
It is a display layer. It does not change the model, the results or the paper.

## Open it

Double-click `dist/index.html`. It is one self-contained file (no server, no install). It needs a
browser with WebGL; the fonts load from Google Fonts when online and fall back otherwise.

- **3D Mission**: choose terrain, strategy, drones (1–20), people (1–5), sweep width and seed.
  The mission is the one `search_app` produces for the same settings. Cameras: overview, chase,
  onboard. **Fly manually** is the keyboard sandbox (outside the study rules).
- **Statistics**: tables and curves read from `matlab/results/*.csv`, the five figures from
  `matlab/figures/`, the six `validate_sim` checks run in the browser, a "reproduce a CSV entry"
  run, and the same statistical analysis as `search_app`.

## How it relates to `matlab/`

- `src/sim/model.ts` is a line-by-line port of `make_scenario`, `simulate_once`, `boustrophedon`,
  `rank_blocks`, `wilson_ci`, `optimal_n` and `validate_sim`. `src/sim/mt19937.ts` reproduces
  MATLAB's `rng(seed, 'twister')`, so maps, targets and drone paths match MATLAB exactly.
- `npm test` checks that: it reruns the experiment protocol and must reproduce every value in
  `exp1`–`exp3` exactly, plus the `validate_sim` output and two missions checked against MATLAB.
- Hills, trees, buildings, flight altitude and cameras are cosmetic. The model has no elevation,
  altitude or camera; terrain only scales the sweep width.

## Rebuild

Rebuild after `run_all` changes the CSVs or figures, or after a model change (then also port the
change to `src/sim/model.ts`; `npm test` fails until the port matches):

```bash
cd viewer
npm install
npm test          # parity with matlab/ (results CSVs)
npm run build     # writes dist/index.html
npm run dev       # optional: live development server
```
