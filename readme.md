<div align="center">

# SYSU System Simulation

![Particle Simulation](./assets/sysu_particle_simulation.gif)

**Modeling · Simulation · Dynamic Systems**

</div>

---

## SE5207 team project: cooperative UAV search and rescue

A discrete-time Monte Carlo simulation of a small UAV fleet searching for one missing person on a
gridded map. Three search strategies are compared across four terrain types, at fleet sizes from
one to twenty aircraft, with 400 replications per configuration and 95% confidence intervals.

The study asks three questions: how detection probability saturates with fleet size, whether the
strategy ranking survives a change of terrain, and how sensitive the conclusions are to sensor
quality.

## Repository layout

| Path | Contents |
|---|---|
| [`docs/UAV_SAR_Final_Report.pdf`](docs/UAV_SAR_Final_Report.pdf) | final submitted research report (18 pages, LaTeX-typeset PDF) |
| [`docs/UAV_SAR_Slides.pdf`](docs/UAV_SAR_Slides.pdf) | latest presentation slides exported from Google Slides (32 slides incl. references, 3D demo & Q&A appendix) |
| [`docs/UAV_SAR_Slides.pptx`](docs/UAV_SAR_Slides.pptx) | editable PowerPoint export of the latest presentation slides |
| [`docs/requirement.md`](docs/requirement.md) | the full specification: model, detection law, strategies, N* rule, experiments, verification, limitations |
| [`matlab/`](matlab) | the simulation as run: model, experiments (incl. `run_terrain_fleet.m`), two methodological checks, verification suite |
| [`viewer/`](viewer) | browser 3D replay and results viewer (display only); open `viewer/dist/index.html` |
| [`assets/demo/`](assets/demo) | demo videos of the viewer, one per terrain, used in the slides (one example run each) |
| [`docs/UAV_SAR_Paper_Outline.docx`](docs/UAV_SAR_Paper_Outline.docx) | writing plan: section prompts, word budgets, member split |
| [`docs/references/`](docs/references) | the 16 sources, what each supports and where it is cited |
| [`docs/research-notes.md`](docs/research-notes.md) | why the design is what it is: the evidence behind each decision |
| [`archive/`](archive) | superseded first-draft stub, kept for reference only |

## Collaboration documents

| Document | Link |
|---|---|
| Final report (working copy) | [Google Doc](https://docs.google.com/document/d/1zsNmqs_ZLxYQ7wj39ZbJgL8mKtq8ZukaGL9-3HbQgms/edit) |
| Team roles and plan | [Google Doc](https://docs.google.com/document/d/1cKCjBaCZrian9eQxZ94Oi0Pwl0C1RkQFMKTqkF32dhI/edit?usp=sharing) |
| Paper outline and writing plan | [Google Doc](https://docs.google.com/document/d/1JtkWTIxIGMWLt9Xu458Zk6RXfgl2n35RyDgKpGXHlS8/edit?usp=sharing) |
| Presentation slides (32 slides) | [Google Slides](https://docs.google.com/presentation/d/1unS2uL7YkRAmsQtozXjHMEFqNBwOzTHXH4UYzHw9Tdo/edit?usp=sharing) |

All three are edited online. The repository holds the fixed inputs — specification, code, results — and
the documents hold the writing.

## Run it

### Requirements

| To | You need |
|---|---|
| Run the simulation, the experiments or `search_app` | MATLAB R2026b, base MATLAB only (no toolboxes) |
| Open the 3D viewer | any recent browser with WebGL (Chrome, Edge, Firefox, Safari) |
| Rebuild the 3D viewer | Node.js 20.19+ or 22.12+, with npm |

### 1. Check the simulation

Open MATLAB, set the current folder to `matlab/`, and run the self-checks:

```matlab
cd matlab
validate_sim     % six self-checks, must print "6 / 6 checks passed."
```

### 2. Interactive app (MATLAB)

```matlab
cd matlab
search_app
```

Pick a map, strategy, number of drones and people, then **Start mission** to animate one search.
The **Statistical analysis** tab repeats a configuration many times and reports the success rate
with its 95% interval. The same seed and settings always reproduce the same run.

### 3. 3D viewer (browser)

Open it online at **<https://sysu-system-simulation.github.io/drone-search-and-rescue-simulation/>**,
or double-click [`viewer/dist/index.html`](viewer/dist/index.html). It is one self-contained file: no
MATLAB, server or install is needed.

- **3D Mission** replays the same mission `search_app` produces for the same map, strategy,
  fleet size, people and seed, over a 3D landscape. Use the dock to change the settings and the
  playback speed; **Overview / Chase / Onboard** switch the camera; **2D Grid** shows the grid
  map as a corner mini map or side by side with the 3D view (key **G**). **Fly manually** is a
  keyboard sandbox (W/S move, A/D turn, R/F climb, Esc stops) outside the study.
- **Statistics** shows the results from `matlab/results/*.csv` and the figures from
  `matlab/figures/`, and can rerun `validate_sim` or reproduce any CSV entry in the browser.

The 3D scenery (hills, trees, buildings, altitude, cameras) is display only. The model has no
elevation or altitude, and a drone detects a person only in the cell below it.

To rebuild the viewer after the CSVs or figures change, or to work on it:

```bash
cd viewer
npm install       # first time only
npm test          # must pass: the web model reproduces every exp1–exp3 value exactly
npm run build     # writes viewer/dist/index.html
npm run dev       # optional: live dev server at http://localhost:5173
```

The online copy is published by [`.github/workflows/pages.yml`](.github/workflows/pages.yml) on every
push to `develop` that touches `viewer/`, `matlab/results/` or `matlab/figures/`. It runs the
tests first, so a viewer that no longer reproduces the CSVs is not published.

### 4. Reproduce the experiments

```matlab
cd matlab
run_all             % verification, three experiments, convergence and sampling checks
run_terrain_fleet   % terrain-specific N* sweep across all four maps (Table 7, Fig. 5)
```

Every table and figure in the final report is regenerated by `run_all` and `run_terrain_fleet`; the
seeds are fixed, so the numbers are identical on any machine running the same MATLAB version. They
overwrite `matlab/results/` and `matlab/figures/`, which the report quotes, so run them only when a
model change has been agreed. Afterwards rebuild the viewer (step 3) so it shows the new numbers.

## Headline results (400 replications)

| | Parallel track | Probability-based | Random walk |
|---|---|---|---|
| N = 1 | 0.038 | 0.258 | 0.053 |
| N = 20 | 0.938 | 0.943 | 0.675 |
| Saturation N* | 15 | 15 | 18 |

- Prior-guided search wins only for small fleets; at saturation the two planned strategies are
  statistically indistinguishable on every terrain.
- Repeating the `N = 1..20` sweep on every map yields terrain-specific saturation sizes `N*`
  (Open: `15/15/18`, Forest: `18/17/18`, Urban: `18/16/18`, Mixed: `17/16/17`); planned strategies
  exceed random walk by 23.3 to 29.5 percentage points across all terrains.
- Terrain lowers success for the planned strategies by 6.8 to 11.5 percentage points without
  reordering them, and random walk finishes last on every terrain.
- Halving the sweep width costs 19.5 to 22.5 percentage points for the planned strategies — more
  than any strategy choice.

## Notes

- The simulation is MATLAB-only. `viewer/` is a display layer: it ports the model to reproduce
  MATLAB's runs exactly and never feeds a reported number. An earlier Python prototype is kept
  locally and is not part of the deliverable.
- The original `app/` stub has been moved to [`archive/`](archive); it is not used by the simulation.
