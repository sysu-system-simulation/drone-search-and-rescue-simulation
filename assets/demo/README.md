# Demo videos

Screen recordings of `viewer/dist/index.html` for the slides. Left: the 3D view (display only).
Right: the 2D grid, which is what the MATLAB model computes. Each video plays one mission per
strategy (parallel track, then probability-based, then random walk) on one terrain, with
5 drones, seed 1000, one person, sweep width ×1, overview camera, 4× playback.

| Terrain | Video | Parallel track | Probability-based | Random walk |
|---|---|---|---|---|
| Open | [open_all_strategies.mp4](open_all_strategies.mp4) | found at step 284 | found at step 54 | not found |
| Forest | [forest_all_strategies.mp4](forest_all_strategies.mp4) | not found | found at step 76 | not found |
| Urban | [urban_all_strategies.mp4](urban_all_strategies.mp4) | not found | found at step 224 | not found |
| Mixed | [mixed_all_strategies.mp4](mixed_all_strategies.mp4) | found at step 156 | found at step 124 | not found |

Each is one example run, not a result. Random walk misses in this seed, but over 400
replications it finds the person 0.250 ± 0.045 of the time with 5 drones
(`matlab/results/exp1_fleet_size.csv`) and 0.563–0.625 at its N\* = 18 (`matlab/results/exp2_terrain.csv`). The study's
conclusions come from those experiments, where the two planned strategies are statistically tied
at N = 20.
