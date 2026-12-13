# UAV Search and Rescue Simulation (MATLAB)

Discrete-time Monte Carlo simulation of a small UAV fleet searching for one missing person on a
gridded map. Three search strategies are compared across four terrain types.

Course project for **System Simulation Technology (SE5207)**.

## Model

- 40 x 40 grid, 100 m cells (4 km x 4 km), 300 steps of 20 s per mission.
- Detection of one pass: `p = 1 - exp(-W_eff / S)`, with `W_eff` the sweep width multiplied by a
  terrain factor (open 1.00, forest 0.55, urban 0.45, water 0.20). Repeated passes compound as
  `1 - (1-p)^k`.
- Strategies: parallel track, probability-based (blocks ranked by the search prior), random walk.
- 400 replications per configuration, Wilson 95% confidence intervals.

## Run

To open the interactive interface, set MATLAB's current folder to `matlab/` and run:

```matlab
search_app
```

Choose terrain, strategy, drone count, number of people (1–5), playback delay,
and a random seed. **Run animated mission** shows one search, the number of
people found, the time to find everyone when successful, and coverage. Targets
are visible in red before detection and turn green when found; these locations
are shown for visualization and are not given to the search strategies.
**Run statistical analysis** runs the selected number of independent missions
and reports the rate of finding everyone, its Wilson 95% confidence interval,
the average number of people found, and average coverage. Each person is sampled
independently from the same prior, so multiple people may occupy the same cell.
Mission and analysis results appear in separate tables with their run settings.
The **3D view** tab replays the same mission over a landscape built from the
terrain map: textured hills (grass, dirt, sandy shores), layered conifers on forest
cells, round trees in open land, buildings with windows and streets on
urban cells and lakes on water cells, with one coloured trail per drone. Drag to
rotate and scroll to zoom. The **Camera** menu switches between the overview,
**Follow drone** (a chase camera behind the chosen drone) and **Drone camera**
(that drone's forward-down view as it flies).

**Fly manually** (beside Start mission) is a free-flight sandbox outside the
simulation rules. You fly one drone with the keyboard (W/S or arrows to move,
A/D to turn, R/F to climb, Shift for speed, Esc to stop) and look for a hidden
person drawn from the same prior. Passing over the person's cell detects them
with the model's per-pass probability. The sandbox is not part of any reported
result.

Everything in the 3D tab is display only. Hills, trees, buildings, altitude and
the cameras are cosmetic: the model has no elevation, altitude or camera,
terrain only scales the sweep width, and a drone detects the person only in the
cell below it. The 3D scene uses its own random stream, so it never changes the
mission a seed produces.
The same seed and settings reproduce a run; **New seed** chooses a
fresh one. Pause and resume playback, adjust its delay while it runs, or stop
playback or analysis. The map key identifies terrain and search markers; use
**Show target-likelihood contours** to toggle the red prior contours. These
contours show likely locations, not the person's actual position. The map is
fixed for each terrain type; the seed controls mission randomness.

To run the command-line experiments:

1. Open MATLAB and set the current folder to `matlab/`.
2. Run the self-checks first:

   ```matlab
   validate_sim
   ```

   It must print `6 / 6 checks passed`.

3. Run the three experiments and methodological checks:

   ```matlab
   run_all
   ```

4. Run the terrain-specific fleet-size sweep across all four maps (Table 7 and Figure 5 in the final report):

   ```matlab
   run_terrain_fleet
   ```

5. Optional scenario figure:

   ```matlab
   plot_scenario('mixed', 5)
   ```

6. Watch one simulated mission:

   ```matlab
   animate_search('mixed', 'parallel', 5)
   ```

   The map shows the drones, visited cells, and the person once detected. Red
   contours show likely target locations. Choose `open`, `forest`, `urban`, or
   `mixed` terrain and `parallel`, `prior`, or `random` search. A fourth argument
   controls the pause per step in seconds, for example `animate_search('mixed',
   'prior', 5, 0.02)`. The mission continues after detection to show full coverage.

Outputs are written to `results/` (CSV and MAT) and `figures/` (PNG).

## Results (400 replications per point)

| | Parallel track | Probability-based | Random walk |
|---|---|---|---|
| N = 1 | 0.038 | 0.258 | 0.053 |
| N = 20 | 0.938 | 0.943 | 0.675 |
| N* | 15 | 15 | 18 |

Detection probability at each strategy's own Open-map N*, by terrain (`results/exp2_terrain.csv`):

| Terrain | Parallel | Probability-based | Random |
|---|---|---|---|
| Open | 0.890 | 0.883 | 0.625 |
| Forest | 0.780 | 0.783 | 0.563 |
| Urban | 0.780 | 0.768 | 0.565 |
| Mixed | 0.793 | 0.815 | 0.578 |

Terrain-specific saturation fleet size N* and detection probability (`run_terrain_fleet.m` → `results/exp5_terrain_fleet.csv`):

| Terrain | Parallel N* (rate) | Probability-based N* (rate) | Random N* (rate) |
|---|---|---|---|
| Open | 15 (0.890 ± 0.034) | 15 (0.883 ± 0.035) | 18 (0.625 ± 0.048) |
| Forest | 18 (0.840 ± 0.039) | 17 (0.848 ± 0.039) | 18 (0.563 ± 0.049) |
| Urban | 18 (0.798 ± 0.042) | 16 (0.815 ± 0.041) | 18 (0.565 ± 0.049) |
| Mixed | 17 (0.833 ± 0.040) | 16 (0.888 ± 0.035) | 17 (0.593 ± 0.049) |

Sweep width x0.5 / x1 / x2: parallel 0.665 / 0.890 / 0.983, probability-based
0.688 / 0.883 / 0.973, random 0.568 / 0.625 / 0.683.

Three findings: prior-guided search wins only for small fleets; the two planned strategies are
statistically tied at saturation on every terrain; sensor quality matters more than strategy choice.

N* is defined, not discovered: the curve is smoothed with a 3-point moving average, the plateau is
the mean of the last three points, and N* is the smallest fleet reaching 95% of that plateau.

## Figures

| File | Content |
|---|---|
| `figures/fig1_fleet_size.png` | detection probability vs fleet size, three strategies, N* marked |
| `figures/fig2_terrain.png` | strategy comparison across four terrains |
| `figures/fig3_sweep_width.png` | sensitivity to sweep width |
| `figures/fig4_convergence.png` | running estimate and 1/sqrt(n) half-width |
| `figures/fig5_prior_sampling.png` | inverse-transform validation |
| `figures/fig6_terrain_fleet.png` | detection probability vs fleet size across all four terrains (terrain-specific N*) |

## Related documents

The writing outline and the slide deck are in [`../docs/`](../docs). The paper draft is kept
off-repo; see the top-level README for the collaboration links.

## Files

| File | Purpose |
|---|---|
| `config.m` | all parameters |
| `make_scenario.m` | terrain, search prior, detection map |
| `boustrophedon.m` | lawn-mower path over a rectangle |
| `rank_blocks.m` | map blocks sorted by prior mass |
| `simulate_once.m` | one mission of the fleet |
| `animate_search.m` | animate one mission using the simulation's recorded positions |
| `search_app.m` | interactive mission animation and statistical analysis |
| `scene3d.m` | 3D cuboid-world replay drawn by `search_app` (display only) |
| `optimal_n.m` | saturation fleet size N* (95%-of-plateau rule) |
| `wilson_ci.m` | 95% confidence interval |
| `run_experiment1.m` | fleet-size saturation |
| `run_experiment2.m` | strategy comparison across terrain |
| `run_experiment3.m` | sweep-width sensitivity |
| `run_terrain_fleet.m` | terrain-specific fleet-size sweep (`N = 1..20`) across all four maps (`results/exp5_terrain_fleet.csv`) |
| `run_convergence.m` | Monte Carlo convergence: running estimate and 1/sqrt(n) uncertainty |
| `check_sampling.m` | inverse-transform validation: simulated vs analytical prior |
| `validate_sim.m` | six model self-checks |
| `plot_scenario.m` | scenario figure |
| `style_figure.m` | light, print-friendly figure styling |
| `run_all.m` | verification + the three experiments + course-method checks |

## References

- IAMSAR Manual, Vol. II, Ch. 5 (search patterns and sweep width), 2019.
- B. O. Koopman, "The theory of search II", *Operations Research* 4(5), 1956.
- L. D. Stone, *Theory of Optimal Search*, Academic Press, 1975.
- M. N. Haddad et al., *Sensors* 23(23):9540, 2023.
- R. Shao et al., *EURASIP J. Adv. Signal Process.*, 2021.
- A. Sulaiman & K. Pierce, arXiv:2304.00983, 2023 (no drone sweep-width tables exist).
