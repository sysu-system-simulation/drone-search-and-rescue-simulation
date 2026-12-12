# Extensions: course-method additions

New code only. Nothing in `matlab/` is changed, so `validate_sim` and `run_all` give the
same numbers as before. The extensions write new files: `results/exp4..exp7`,
`figures/fig6..fig10`.

## Run

In MATLAB, with the current folder set to `matlab/`:

```matlab
run_all                          % first: the original experiments (writes exp1 .mat)
addpath('extensions')
run_extensions                   % all four extensions, in order
```

Or one at a time: `check_markov`, `check_ode`, `run_experiment4`, `run_experiment5`.
Experiments 4 and 5 take the longest. For a quick test pass a smaller number of
replications, e.g. `run_experiment4(50)`. The reproduction check in Experiment 4 only
runs at the full 400.

## What each adds

| File | Lesson | What it does | Output |
|---|---|---|---|
| `target_chain.m`, `target_path.m` | 3-2 Markov chain | the missing person moves: stay with 1-pMove, else step to a neighbour weighted by terrain | used by the others |
| `check_markov.m` | 3-2 | 20,000 simulated walkers vs the exact a(n) = a(0)P^n | fig6, exp6 |
| `check_ode.m` | 5 ODE | Koopman's search ODE dP/dt = lambda(1-P), solved with ode45, vs the simulation | fig10, exp7 |
| `simulate_ext.m` | 6 agents | `simulate_once` + moving target + `belief` (shared Bayesian map, contract-net block bids) + `uniform` (ODE check only) | |
| `run_experiment4.m` | 6 + rigour | belief agents across fleet size and terrain; paired McNemar tests | fig7, fig8, exp4 |
| `run_experiment5.m` | 3-2 | all strategies vs a moving person, pMove = 0 ... 0.20 | fig9, exp5 |
| `plot_terrain4.m` | 6 | four strategies on four terrains from the saved Experiment 4 runs; stars = significant agents vs probability-based (Holm) | fig11 |
| `paired_test.m` | rigour | McNemar exact test, paired-difference CI, CRN variance reduction | |
| `ext_config.m` | | `config.m` + the new parameters (pMove, nFixed, walkSeed) | |

`simulate_ext` was checked to give exactly the same outcome as `simulate_once`, run for
run, for the three original strategies with the same seed.

The design reasons for every choice are in the team's "why" document.

## Demo app

`search_app` (in `matlab/`) now also offers **Belief-map agents** and a **Person moves**
checkbox. With the agents, the map turns purple where they believe the person is, and
the purple fades from each cell as drones search it without finding anyone. Both options
work with one person. The original strategies run exactly as before (`simulate_once`).
The app as it was before this change is kept as `search_app_original.m`.
