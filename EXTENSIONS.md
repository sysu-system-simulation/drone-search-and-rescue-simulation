# Extensions: course-method additions (branch `sar-extensions`)

This branch adds four course methods to the simulation. Nothing in the original model changes:
`validate_sim` and `run_all` give the same numbers as on `main`, and Experiment 4 checks this
by reproducing Experiment 1 run for run.

## What was added

| Addition | Course lesson | What it does | Figure |
|---|---|---|---|
| Moving missing person | 3-2 Markov chain | the person stays or steps to a neighbouring cell each 20 s, favouring cover; checked against the exact a(n) = a(0)P^n | fig6, fig9 |
| Belief-map agents | 6 Agent-based | a 4th strategy: drones share one probability map, update it with Bayes after every unsuccessful pass, and bid for the most promising block | fig7, fig8, fig11 |
| ODE check | 5 Differential equations | Koopman's search law dP/dt = λ(1−P), solved with ode45, against the simulation | fig10 |
| Paired test | result analysis | McNemar's test on the same targets replaces "do the confidence intervals overlap" | fig8, fig11 |

## Files

New, all in `matlab/extensions/`: `ext_config`, `target_chain`, `target_path`, `simulate_ext`,
`make_blocks`, `paired_test`, `check_markov`, `check_ode`, `run_experiment4`, `run_experiment5`,
`plot_terrain4`, `run_extensions`, `save_fig`, `res_path`, `README.md`.

Changed: `matlab/search_app.m`. It adds a **Belief-map agents** option, a **Person moves**
checkbox and a purple belief-map overlay, and the display checkboxes moved above the Results
panel. The original three strategies run exactly as before. The previous version is kept as
`matlab/search_app_original.m`; to go back, rename it to `search_app.m`.

Not changed: every other file in `matlab/`, including `simulate_once.m`, `config.m` and
Experiments 1 to 3.

## How to run

In MATLAB, from `matlab/`:

```matlab
run_all                                  % original experiments, as before
addpath('extensions'); run_extensions    % checks + Experiments 4 and 5 + fig11
search_app                               % demo: try Belief-map agents with Person moves
```

New outputs: `results/exp4..exp7` and `figures/fig6..fig11`.

## Headline results (400 replications)

- The agents beat probability-based search on all four terrains: open +4.8, forest +7.5,
  urban +7.3, mixed +7.0 points (McNemar p from 0.006 to 0.020, all significant after a Holm correction).
- When the person moves, probability-based search loses about 8 points (0.75 to 0.67 at
  N = 10); the agents stay highest at most movement rates, but beat probability-based significantly only at
  p_move = 0.10.
- Both exact checks pass: Markov chain (fig6) and ODE (fig10, whole curve within the 95%
  DKW band).
- Experiments 1 to 3 are unchanged: N* = 14 / 15 / 18; the two fixed plans tie at saturation.

## For each part of the presentation and paper

The full explainer (research questions, method equations, every figure and what it means) is
[`docs/STUDY_GUIDE.md`](docs/STUDY_GUIDE.md).


- **Methods:** sections M4 (Markov chain), M5 (agents), M7 (paired test) and M9 (ODE) of
  `docs/STUDY_GUIDE.md`, each with its equation.
- **Verification:** fig5, fig6, fig10 and the Experiment 4 reproduction check: three exact
  checks against theory.
- **Results:** fig7 can replace fig1 (same three curves plus the agents); fig11 can replace
  fig2; fig9 is a supporting result.
- **Demo:** `search_app` with Belief-map agents shows the belief map fading where drones
  have searched without finding anyone.

## References to agree on

The extensions need five sources that are not yet in `docs/references/` (team rule: agree
before adding): Brown 1980 (moving-target search), Kratzke, Stone & Frost 2010 (SAROPS),
Waharte & Trigoni 2010 (UAV probability maps), Smith 1980 (contract net), and McNemar 1947.
They reuse [1], [2], [4], [5], [7], [8], [9], [10] and [13] from the existing list.

## Assumptions to state

The movement rate p_move (base value 0.05, swept from 0 to 0.20 in Experiment 5) has no published source.
The agents are assumed to know the person's movement model.
