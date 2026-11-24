# Plan: v2 spec and real-terrain pipeline

Branch: `paper/agent-based-extension`. Spec: none yet — Task 3 writes it. The Publication Plan
doc (claude.ai, off-repo) is the design source; its binding content is copied into Global
Constraints and the task text below.

## Global Constraints

- The course study is frozen. Never modify `matlab/results/`, `matlab/figures/`, any existing
  `matlab/*.m`, `docs/requirement.md`, `docs/research-notes.md`, `docs/references/`, the `.docx`
  or `.pptx` files.
- New Python code lives in `terrain/`, managed by `uv`, Python pinned to 3.12, dependencies
  `numpy`, `rasterio`, `matplotlib`; dev dependency `pytest`. Run tests with
  `uv run pytest` from `terrain/`.
- Grid: 40 × 40 cells, 100 m per cell (4 km × 4 km). Row 1 = north edge, column 1 = west edge
  (same orientation as a MATLAB matrix shown with `imagesc`).
- Terrain codes (from `matlab/config.m`): 1 open, 2 forest, 3 urban, 4 water.
- WorldCover → code mapping (applied to every 10 m pixel BEFORE aggregation):
  - 10 tree cover, 20 shrubland, 95 mangroves → 2
  - 30 grassland, 40 cropland, 60 bare/sparse, 70 snow/ice, 100 moss/lichen → 1
  - 50 built-up → 3
  - 80 permanent water, 90 herbaceous wetland → 4
  - 0 = no data: excluded from the vote; any other value raises an error.
- Aggregation: each cell's code = majority of the mapped pixels whose centres fall inside the
  cell. Ties go to the class with the LOWER sweep-width multiplier, i.e. priority
  4 water > 3 urban > 2 forest > 1 open (the conservative choice for detection). A cell with no
  valid pixel raises an error.
- Box geometry: given centre (lat_c, lon_c) in degrees, half-side 2000 m.
  Δlat = 2000 / 111320 deg; Δlon = 2000 / (111320 · cos(lat_c)) deg. The box is split into 40
  equal latitude bands and 40 equal longitude bands.
- Data: ESA WorldCover 10 m v200 (2021), read remotely as a COG with rasterio, URL
  `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{TILE}_Map.tif`,
  `TILE = N{floor(lat/3)*3:02d}E{floor(lon/3)*3:03d}` (northern/eastern hemisphere only; raise
  otherwise). Tiles are EPSG:4326, pixel size 1/12000 deg. A box crossing a tile edge raises.
- Attribution string, verbatim, in every output's metadata and preview:
  `© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium`
- Study areas (provisional centres, to be refined in GIS later):
  | key | name | lat | lon |
  |---|---|---|---|
  | `dapeng` | Dapeng Peninsula, Xichong coast, Shenzhen | 22.48 | 114.55 |
  | `pat_sin_leng` | Pat Sin Leng and Plover Cove Country Park, Hong Kong | 22.49 | 114.22 |
  | `baiyun` | Baiyun Mountain, Guangzhou | 23.18 | 113.30 |

## Task 1: terrain core library with unit tests

Create the `terrain/` uv project (`pyproject.toml`, `.python-version` = 3.12) and a package
`terrain/sarterrain/` with pure functions, no network:

- `map_worldcover(arr) -> ndarray[uint8]`: applies the mapping above; 0 → 0; unknown value →
  `ValueError` naming the value.
- `tile_name(lat, lon) -> str` and `tile_url(lat, lon) -> str`.
- `box_bounds(lat_c, lon_c) -> (south, west, north, east)`.
- `aggregate(codes, pixel_lats, pixel_lons, bounds, n=40) -> (grid, fractions)`: `codes` is a
  2-D array of mapped codes (0 = no data) with per-row pixel-centre latitudes and per-column
  pixel-centre longitudes; returns `grid` (n×n uint8, row 0 = north) by the majority/tie rule
  and `fractions` (n×n×4 float, shares of codes 1..4 among valid pixels, summing to 1 per cell).
- `areas.py`: the three study areas exactly as in the table.

Tests (`terrain/tests/`): every mapping row; unknown value raises; tile name for each of the three
areas (dapeng and pat_sin_leng → `N21E114`, baiyun → `N21E111`) and for a lat/lon on an exact
multiple of 3; box size (north−south ≈ 0.035932 deg; east−west at lat 22.48 ≈ 0.038887 deg, to
1e-5); majority vote on a hand-built array; each tie order (4>3>2>1); no-data pixels ignored;
all-no-data cell raises; fractions sum to 1; row 0 is the northern band. Commit when green.

## Task 2: fetch real areas, write outputs

Add `sarterrain/fetch.py` (rasterio windowed read of the box from the remote COG, computing pixel
centres from the tile transform; raise if the box crosses a tile edge) and a CLI
`uv run python -m sarterrain build [--area KEY ...]` (default: all three) that writes, per area,
to `terrain/out/<key>/`:

- `terrain.csv`: 40 lines × 40 comma-separated integer codes, no header, line 1 = north.
- `fractions.csv`: header `row,col,open,forest,urban,water`, 1600 rows, `row`/`col` 1-based,
  fractions to 4 decimals.
- `meta.json`: key, name, centre, bounds, tile URL, WorldCover version `v200`, map year 2021,
  cell size 100 m, grid 40, cell count per code, pixel count used, no-data pixel count,
  attribution string, generation date (ISO).
- `preview.png`: the 40×40 grid with fixed colours (open #E8D9A0, forest #2E7D32, urban #9E9E9E,
  water #1E88E5), a legend, title = area name, attribution string in small text.

Also add one test marked `network` (deselected by default via pytest config) that builds `baiyun`
into a temp dir and checks the files exist and `terrain.csv` is 40×40 with codes in 1..4. Run the
CLI for all three areas, inspect the three previews (each must be mostly land, not open sea), and
commit the outputs (`terrain/out/`) together with a `terrain/README.md` covering: purpose, how to
run, the mapping and tie rule, output formats, licence and attribution, and that centres are
provisional. If a preview is mostly sea, record it in the report rather than moving the centre.

## Task 3: write `docs/requirement-v2.md`

The specification for the paper version, same style and section numbering approach as
`docs/requirement.md` (read it first; keep what is unchanged by reference, not by copy). It must
cover, each with proposed numbers, the reason for each number, and a `[to verify]` tag on any
number that still needs a citation:

1. Objective and the three research questions (verbatim):
   RQ1 How much does contract-net allocation raise detection probability over parallel track and
   static prior ranking, as fleet size grows? RQ2 How do communication range and message loss
   move the crossover fleet size? RQ3 How well does a mean-field ODE predict each strategy, and
   where does it fail?
2. Relation to the frozen course model: `develop` stays the course version; v2 must reproduce
   course Experiment 1 for the three old strategies within the Wilson 95% interval before any v2
   result is trusted (the Phase-1 gate).
3. Agent model: drone agent state (position, waypoint, assigned block, battery energy, mode:
   search / transit / return / swap) and its behaviour, written so it can later be drawn as an
   Agent Action Diagram (Li, Pu & Zhao 2019, SIMPAT 94:66–99).
4. Contract Net allocation: announce → bid → award → execute, over the existing 8 × 8 blocks. Bid
   = weighted function of block prior mass, travel distance and remaining battery; propose
   weights and a tie rule; say what happens when no bid arrives. Cite Smith (1980) for Contract
   Net and Li et al. (2012, IJCIS 5(6):985–995) for its use in agent-based battlefield
   reconnaissance simulation.
5. Communication: range in cells, per-message loss probability, base station at the launch cell;
   propose factor levels for the experiments.
6. Battery: dE/dt = −k(mode), integrated with explicit Euler at Δt = 20 s; capacity, drain rates,
   return threshold, swap time at base. Propose values for a small multirotor and tag them.
7. Real terrain: refer to `terrain/` and its outputs (format above); mapping and tie rule.
8. Prior: last-seen point at a trailhead per area (to be chosen in GIS) × distance-ring
   distribution for the "hiker" category from Koester's ISRID data × existing terrain weight;
   leave the ring numbers as `[to verify]`.
9. Detection law: keep Koopman exponential; add definite-range `erf(πW/2S)` as a sensitivity
   factor.
10. Experiments: factorial design strategy × N × comm range × message loss × terrain area ×
    detection law, with levels and replication count; common random numbers kept.
11. Statistics: Wilson 95% intervals; paired McNemar tests on CRN pairs; Holm correction across
    the comparison family.
12. Verification: the course's six checks; the Phase-1 reproduction gate; exact Markov-chain
    check of the random walk; mean-field ODE comparison.
13. Out of scope, and an Open Questions list (owners A–D unassigned).

Use only facts from the repo, the Global Constraints above and well-known references; never
invent a citation. Commit the file.
