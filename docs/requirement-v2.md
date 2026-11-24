# Drone Search and Rescue Simulation, v2 (paper version)

**Specification for the journal-paper extension of the SE5207 course model.**
Status: draft, branch `paper/agent-based-extension`. Authors: A, B, C, D (placeholders; no owners
assigned yet).

This file specifies what v2 adds to the frozen course model. Everything that is unchanged is
referenced to `docs/requirement.md` (the course spec, "v1") by section number, not copied. Where
the two disagree for v2 work, this file wins; for anything about the course paper, v1 wins.

**Tag convention.** `[to verify]` marks a proposed number, formula or reference detail that still
needs a citation, a calibration or a group check before it may appear in the paper. Every proposed
number carries a one-line reason. Untagged numbers come from `matlab/config.m`, the course CSVs or
`terrain/out/*/meta.json`.

**Sources.** The course's thirteen numbered sources keep their numbers [1]–[13]
(`docs/references/README.md`). Five further sources are *proposed* in §14 and cited here as
[S1]–[S5]. Adding any source beyond [1]–[13] to the paper is a group decision, as it was for the
course paper; until the group agrees, [S1]–[S5] are provisional.

---

## 1. Objective

The paper answers three questions, in this order:

1. **RQ1** How much does contract-net allocation raise detection probability over parallel track
   and static prior ranking, as fleet size grows?
2. **RQ2** How do communication range and message loss move the crossover fleet size?
3. **RQ3** How well does a mean-field ODE predict each strategy, and where does it fail?

The course paper found that the static prior ranking beats parallel track only for small fleets
and that the two are statistically tied at N = 20 (v1 headline results, `exp1_fleet_size.csv`).
v2 asks whether an allocation that reacts to position, battery and communication (Contract Net,
§4) keeps an advantage at larger fleets, how fragile that advantage is when messages fail (§5), and
whether a cheap deterministic model (§10.5) could have predicted the curves without simulation.

Cost-effectiveness stays out of scope, for the v1 reason (v1 §1): no reliable unit-cost data.

---

## 2. Relation to the frozen course model

### 2.1 Branches and frozen files

- `develop` stays the course version. Its code (`matlab/*.m`), results (`matlab/results/`),
  figures (`matlab/figures/`), `docs/requirement.md`, `docs/research-notes.md`,
  `docs/references/`, the outline `.docx` and the slides `.pptx` are frozen and are not edited on
  this branch.
- v2 code lives in new files on `paper/agent-based-extension`. Real-terrain preprocessing is the
  Python package in `terrain/` (§7). The v2 MATLAB entry points are new files; no existing `.m`
  file is modified.

### 2.2 What v2 keeps unchanged (by reference)

| Item | v1 reference | Value |
|---|---|---|
| Grid, cell size | v1 §2, `config.m` | 40 × 40 cells, 100 m per cell, 4 km × 4 km |
| Time step, mission length | v1 §2 | Δt = 20 s, 300 steps (100 min), always run in full |
| Speed and motion | v1 §3 | one king move (8-neighbour) per step, 5 m/s |
| Launch / base cell | v1 §2 | cell (20, 20) |
| Nominal sweep width | v1 §4.3, §9 | 1 cell, a modelling unit (C = 1), not a calibrated sensor figure [13] |
| Terrain multipliers | v1 §4.1 | open 1.00, forest 0.55, urban 0.45, water 0.20 |
| Search blocks | v1 §5 | 8 × 8 cells (`blockSize = 8`), 25 blocks |
| Strategies S1–S3 | v1 §5 | parallel track, static prior ranking ("probability-based"), random walk |
| Replications, seeds | v1 §2 | 400 per design point; map seed 7, target seed 1000 |
| Common random numbers | v1 §4.4 | one target index per replication, shared by every strategy and setting [1] |
| N\* rule | v1 §6 | 3-point smoothing, plateau = mean of last three smoothed points, smallest N reaching 95 % |
| Confidence interval | v1 §6 | Wilson score 95 % |

### 2.3 What v2 changes

| Item | v1 | v2 | Section |
|---|---|---|---|
| Drone state | position, waypoint | + assigned block, battery energy, mode | §3 |
| Strategies | S1–S3 | S1–S3 + S4 Contract Net | §4 |
| Coordination of S2 | implicit shared block counter | unchanged (kept idealised, see §5.4) | §5.4 |
| Communication | none | range and per-message loss, base station at (20, 20) | §5 |
| Battery | not modelled (v1 §3) | dE/dt = −k(mode), return and swap | §6 |
| Maps | four synthetic maps | three real 4 km × 4 km areas from ESA WorldCover | §7 |
| Prior | terrain weight × two random Gaussian hot spots | ISRID distance rings around a last-seen point × terrain weight, zero on water | §8 |
| Detection law | Koopman exponential only | Koopman exponential + Koopman's erf parallel-sweep law as a factor | §9 |
| Statistics | overlapping Wilson intervals | + paired McNemar tests with Holm correction | §11 |

### 2.4 Where v2 lives

| Path | Content |
|---|---|
| `matlab/v2/` | all v2 MATLAB code (new files only) |
| `matlab/v2/config_v2.m` | every new v2 constant (battery, communication, bid weights, ring distances, design levels); no other v2 file holds a tunable number |
| `matlab/v2/results/` | v2 CSV and MAT outputs |
| `matlab/v2/figures/` | v2 figures |
| `terrain/` | real-terrain preprocessing (Python, §7); outputs in `terrain/out/<key>/` |

v2 code may call v1 files in `matlab/` (`config.m`, `make_scenario.m`, `rank_blocks.m`,
`boustrophedon.m`, `wilson_ci.m`, `optimal_n.m`, …) but treats them as read-only. v2 never runs
or edits `run_all.m`, and never writes to v1's `matlab/results/` or `matlab/figures/`; the gate
compares against `matlab/results/exp1_fleet_size.csv` by reading it.

### 2.5 The Phase-1 gate

No v2 result is trusted until v2 reproduces course Experiment 1. With battery off, communication
perfect (range ∞, loss 0), the Koopman law, the v1 synthetic `open` map and the v1 seeds, the v2
code must reproduce Experiment 1 for S1, S2 and S3 at every N = 1 … 20.

The gate's scenario is v1's `make_scenario('open', 7, p)` called unchanged: v1's synthetic
terrain and v1's prior (terrain weight with water 0.05, times two random Gaussian hot spots). The
v2 prior of §8 is **not** used in the gate; it applies only to the real areas in D1–D3.

**Criterion.** Every one of the 60 v2 estimates (3 strategies × 20 fleet sizes) must lie inside the
course's Wilson 95 % interval from `matlab/results/exp1_fleet_size.csv` (the estimate ± the `*_ci`
half-width), and the v2 N\* must equal the course N\* for each strategy.

The anchor rows the gate must hit (from `matlab/results/exp1_fleet_size.csv`; N\* recomputed from
that file with the v1 rule):

| | Parallel track | Static prior ranking | Random walk |
|---|---|---|---|
| P(found), N = 1 | 0.040 ± 0.024 | 0.365 ± 0.048 | 0.048 ± 0.025 |
| P(found) at N\* | 0.905 ± 0.033 (N = 14) | 0.915 ± 0.031 (N = 15) | 0.530 ± 0.049 (N = 18) |
| P(found), N = 20 | 0.943 ± 0.027 | 0.963 ± 0.023 | 0.540 ± 0.049 |
| N\* | 14 | 15 | 18 |

All 60 rows of the file are part of the gate, not only these anchors.

**How v1 uses its random stream** (checked in `matlab/make_scenario.m:15` and
`matlab/run_experiment1.m:23-43`). `make_scenario` seeds the global generator with
`rng(7, 'twister')` and builds the map. `run_experiment1` then calls `rng(1000, 'twister')`, draws
all 400 target uniforms up front, and runs every mission on that one continuous global stream in
the loop order N = 1 … 20 → strategy (parallel, prior, random) → replication 1 … 400, with no
reseeding anywhere in the loop. S1 and S2 detection draws therefore share the stream with S3's
moves and detections, and every mission's draws depend on all the missions before it.

**Gate driver rules.** The gate driver G must:

- run **serially**, in exactly v1's loop order (N → strategy in the order parallel, prior,
  random → replication), on v1's single global Mersenne-Twister stream;
- seed it exactly as v1 does: `rng(7, 'twister')` inside `make_scenario`, then
  `rng(1000, 'twister')` before the 400 target draws, and never again;
- use no per-replication or per-strategy reseeding, no substreams and no `parfor`;
- keep the per-drone order move then detect inside each step (§3.5).

While G runs, nothing new in v2 may draw from that stream: communication is off, battery is off,
and every other v2 component is either off or deterministic (the CNP tie rule already is, §4.3).
Separate streams, substreams and parallel execution are allowed **only** in D1–D3 and the other
non-gate blocks (§10.3), where reproducibility comes from fixed per-block seeds instead. Under
these rules the v2 code path for S1–S3 consumes the v1 random sequence draw for draw, and on the
same MATLAB version the gate should reproduce the CSV exactly, not just within the interval.

**Caveat on the interval criterion.** If the random streams cannot be kept identical (another
MATLAB version, a changed draw order), the v2 run is an independent replicate. Two independent
estimates differ by more than one interval half-width with probability about 0.17 per point
(|Z| > 1.96/√2), so roughly 10 of the 60 points would fail by chance alone. In that case the gate
falls back to: no point differs significantly in a two-sample test on proportions after Holm
correction over the 60 points (§11), and each N\* agrees within ±2 drones (the v1 accuracy of
N\*, v1 §6). The fallback is used only if exact reproduction is impossible, and the paper says
which criterion was applied.

---

## 3. Agent model

Each drone is an agent with a small state and a fixed set of event → action rules, so that the
behaviour can be drawn as an Agent Action Diagram in the sense of Li, Pu and Zhao [S2]. The base
station is a second agent type with a block table and the Contract Net manager role (§4).

### 3.1 Drone state

| Field | Type | Meaning |
|---|---|---|
| `pos` | (row, col) | current cell |
| `wp` | (row, col) or empty | current waypoint (next cell of the active path) |
| `block` | 1 … 25 or empty | assigned search block (S2, S4); S1 uses its band index; S3 none |
| `ptr` | integer | index of the next cell inside the block or band path, so an interrupted sweep can resume |
| `E` | 0 … 1 | battery state of charge, normalised (§6) |
| `mode` | search / transit / return / swap | what the drone is doing this step |
| `swapLeft` | integer | steps left in a battery swap |

### 3.2 Base-station state

| Field | Meaning |
|---|---|
| block table | per block: status (open / awarded / done), holder, resume pointer, prior mass |
| round | sweep round counter (all blocks done → reopen all, round + 1, as v1's cyclic re-sweep) |

### 3.3 Modes

| Mode | Behaviour per step | Drain |
|---|---|---|
| **search** | one king move along the boustrophedon path of the assigned block or band; detection trial on arrival | k_search |
| **transit** | one king move toward the entry cell of the assigned block; or, with no block, toward the base (to get in range, §5.3) | k_transit |
| **return** | one king move toward the base cell (20, 20) | k_return |
| **swap** | on the base cell, no motion, no detection; `swapLeft` counts down | 0 |

Detection trials happen in every airborne mode (search, transit, return) on the cell the drone
arrives at, as in v1, because a sensor does not switch off in transit. Only the per-pass detection
probability depends on the cell (§9).

### 3.4 Event → action rules (the diagram's arrows)

Events are checked in the **Decide** sub-step of §3.5, before the drone's move in the same step;
an arrival is noticed in the step in which the move reaches the cell (rule 2 below).

| From | Event (checked in Decide, before the move) | Action | To |
|---|---|---|---|
| transit | reached entry cell of assigned block | set `ptr` to block's resume pointer | search |
| search | block path finished (S2, S4) | send completion report (§5, S4 only) ; clear `block` | transit (await next block) |
| search | band path finished (S1) | `ptr` = 1, cyclic re-sweep as v1 | search |
| search / transit | battery check fails (§6.3) | send progress report with `ptr` ; release block | return |
| return | reached base | battery out ; `swapLeft` = swap steps | swap |
| swap | `swapLeft` = 0 | E = 1 ; (S1 resume own band at `ptr`; S2/S4 await allocation) | transit |
| transit (no block) | award received (S4) or next block taken (S2) | set `block`, `ptr` | transit |
| any airborne | target cell reached, detection trial succeeds | record `T_found`; continue (mission runs all 300 steps) | unchanged |

**No lost steps compared with v1.** The modes are bookkeeping and must not change v1's timing. In
v1 (`simulate_once.m:83-107`), a drone chases its waypoint `path(ptr)`, advances `ptr` in the same
step in which a move lands on that waypoint, and an S2 drone that has no block takes the next block
and moves toward it in that same step. With battery and communication off, v2 therefore obeys
three rules:

1. **A mode change never uses up a move.** Transit → search, search → transit and any other
   change of mode is applied in Decide, and the drone still makes its one king move in the same
   step. Transit is simply "chasing `path(ptr)` while not yet at the block's entry or resume
   cell", exactly as v1 chases its first waypoint.
2. **Arrival advances the pointer in the same step.** When the move lands on `path(ptr)`, `ptr`
   is incremented immediately after the move, before the next drone acts, as in v1.
3. **A drone with no block claims one and moves in the same step.** Under S2 it takes the next
   block from the shared counter in Decide and moves toward it; under S4 a drone whose award
   arrived in the Communicate sub-step of this step moves toward the block in this step.

With battery and communication on, only the swap mode (no motion) and a drone that has no award
yet (moves toward the base, §4.3) differ from v1, and both are new behaviour, not lost steps.

### 3.5 Order of operations in one step

1. **Communicate** (base level, once per step): one Contract Net round (§4), message delivery and
   loss (§5), using only the communication random stream.
2. **Per drone, in index order i = 1 … N**, finishing drone i before drone i + 1 starts:
   1. **Decide:** apply the event → action rules of §3.4 to drone i (for S2, take the next block
      from the shared counter at this point, as v1 does).
   2. **Move:** if airborne, one king move (S3: the two `randi([-1 1])` draws, row then column,
      clamped at the edges); if the move lands on `path(ptr)`, advance `ptr` now (§3.4 rule 2).
   3. **Detect:** if drone i is on a not-yet-found target cell, one `rand()` draw against p_c
      (v1 §4.3). No draw is made on any other cell.
   4. **Drain:** battery update by explicit Euler (§6.2); no random numbers.

Step 2 follows the loop body of v1's `simulate_once.m` (`for t … for i …`: drone i moves, then
gets its detection trial, then drone i + 1 moves), including the rule that the detection draw
happens only on the target cell. With step 1, decision rules beyond v1's and the drain switched
off, S1–S3 therefore consume the v1 random sequence draw for draw (this is what the Phase-1 gate
checks). Moving all drones before any of them detects would reorder the draws for S3 with N ≥ 2
and break exact reproduction.

### 3.6 Strategies under the agent model

- **S1 parallel track:** band i as in v1; with battery on, a drone that returns keeps its band and
  resumes at its pointer after the swap. No messages.
- **S2 static prior ranking:** blocks in v1 rank order (`rank_blocks.m`), taken from a shared
  counter. The counter is global knowledge, i.e. perfect free communication, kept on purpose so S2
  stays the v1 strategy (see §5.4). A released (interrupted) block is put back at the head of the
  queue with its resume pointer.
- **S3 random walk:** as v1 (nine equally likely moves, clamped at the edges); with battery on it
  returns and swaps like the others.
- **S4 Contract Net:** §4.

---

## 4. Contract Net allocation (S4)

The Contract Net protocol [S1] allocates tasks by announcement, bidding and award between a manager
and contractors. Li et al. [S3] used it for task allocation in an agent-based battlefield
reconnaissance simulation; v2 transfers the same pattern to UAV search. Here the base station is
the manager, the drones are the contractors and the tasks are the existing 8 × 8 blocks. Using the
v1 blocks keeps S4 comparable with S2: both receive the same prior information, so RQ1 isolates
the value of *allocation* rather than of extra information.

### 4.1 Protocol, one round per step

1. **Announce.** The base sends the list of open blocks (status open, including released blocks
   with their resume pointers) to every drone that has no block.
2. **Bid.** Each drone that received the announcement computes a bid for every announced block
   it can usefully start (§4.2) and sends the bids.
3. **Award.** The base runs the award rule (§4.3) on the bids it received and sends awards.
4. **Acknowledge.** A drone that receives an award replies with an acknowledgement and enters
   transit. The base marks the block awarded only on receipt of the acknowledgement.
5. **Execute and report.** The drone sweeps the block. On completion it sends a completion
   report; on a battery return it sends a progress report with `ptr`. Reports that are lost are
   re-sent every step until delivered (§5.2).

### 4.2 Bid

For drone i and open block j:

```
b_ij = w_m · m̂_j − w_d · d̂_ij + w_e · f_ij
m̂_j  = m_j / max_k m_k              prior mass of block j, scaled to [0, 1] over open blocks
d̂_ij = d_ij / 39                    Chebyshev distance (king-move steps) from pos_i to the start cell s_j; 39 = largest on 40 × 40
f_ij = min(1, (E_i − E_res − k·Δt·(d_ij + d_j,base)) / (k·Δt·L_j))
```

The **start cell** s_j of block j is its entry cell (the first cell of its boustrophedon path) for
an untouched block, or its resume cell `path(ptr)` for a partly searched block. `L_j` is the number
of cells still to sweep in block j (64 for an untouched block) and `d_j,base` the Chebyshev
distance from s_j to the base cell (20, 20). Using s_j for the return leg is an approximation (the
drone will be elsewhere in the block when it turns back); a block is at most 8 cells wide, so the
error is at most 7 steps, and the in-flight return check of §6.2 protects the reserve regardless. `f_ij` is the fraction of the
remaining block the drone can sweep on its present charge and still return with the reserve; a
drone does not bid on a block with f_ij ≤ 0.

| Weight | Proposed | Reason |
|---|---|---|
| w_m | 1.0 (convention) | the scale of the bid: only the ratios w_d/w_m and w_e/w_m matter, so w_m is fixed at 1 and the prior mass, the information S2 also uses, sets the unit |
| w_d | 0.5 `[to verify]` | a cross-map transit (≤ 39 steps) costs about half a block sweep (64 steps), so distance should matter about half as much |
| w_e | 0.5 `[to verify]` | prefers a drone that can finish the block, to reduce hand-overs; same scale as distance |

The weights are design choices, not cited values. They are fixed by the pilot run P0 (§10.4)
before the main experiments and then frozen. The bid uses the static prior mass, not a posterior
updated by unsuccessful search, so S4 has exactly S2's information (posterior updating is listed
in §13.1).

### 4.3 Award rule and ties

The base awards greedily on the bids received this step: pick the (drone, block) pair with the
highest bid, award it, remove that drone and that block, repeat until no bids remain.

- **Tie rule:** bids within 1e−9 of each other are equal; the tie goes to the lower block rank
  (higher prior mass, then lower block index), then to the lower drone index. The rule is
  deterministic, so it uses no random numbers and cannot disturb the random streams (§2.5).
- **No bid arrives for a block** (no drone in range, every announcement or bid lost, or every
  drone's f ≤ 0): the block stays open and is announced again next step. Nothing else happens; the
  base does not force an assignment.
- **Drone receives no award** (announcement or award lost, or out of range): it stays in transit
  toward the base, so that it comes into range (§5.3), and bids again in the next round.
- **Award delivered but acknowledgement lost:** the drone executes; the base still sees the block
  as open and may award it again. The resulting duplicate effort is counted (§10.1) because it is
  the main cost of message loss.
- **All blocks done:** the base reopens all blocks with round + 1, matching v1's cyclic re-sweep.

---

## 5. Communication

### 5.1 Link model

- The base station sits on the launch cell (20, 20) and is the only manager.
- A message between the base and drone i can be delivered only if the Euclidean distance between
  the two cell centres is at most **R** cells. There is no drone-to-drone relay in the baseline
  (§13.2).
- Each message that is in range is lost independently with probability **q**, drawn from the
  dedicated communication random stream (§2.5).
- Delivery takes no time inside the step (one full round per 20 s step, §3.5).

### 5.2 Messages

announce (base → drone), bid (drone → base), award (base → drone), acknowledgement (drone → base),
completion report and progress report (drone → base). Reports are re-sent every step until one
gets through, so the block table is eventually correct but can be stale in between.

### 5.3 Proposed factor levels

| R (cells) | Coverage of the map from (20, 20) | Reason |
|---|---|---|
| ∞ | 1 600 cells, 100 % | ideal link; any R ≥ 29 is equivalent (farthest corner is 20√2 ≈ 28.3 cells) |
| 15 (1.5 km) | 709 cells, 44 % | about half the map reachable |
| 10 (1.0 km) | 317 cells, 20 % | a fifth of the map; most blocks need a trip back toward base to report |
| 5 (0.5 km) | 81 cells, 5 % | severe; allocation only near the base |

| q | P(a full announce–bid–award–ack exchange succeeds) = (1 − q)^4 | Reason |
|---|---|---|
| 0 | 1.000 | ideal link |
| 0.1 | 0.656 | mild loss |
| 0.3 | 0.240 | heavy loss |
| 0.5 | 0.063 | severe; tests whether S4 degrades gracefully |

Both sets are design levels chosen to span ideal to severe, not calibrated radio figures
`[to verify]`: no source in [1]–[13] gives a link budget for small UAVs over these terrains, and
real ranges depend on radio, antenna and terrain shadowing, which the model does not represent.

### 5.4 Which strategies the factors touch

R and q act only on S4. S1 and S3 send no messages, and S2 keeps v1's shared counter (perfect,
free coordination). This is deliberate (S2 stays the v1 strategy and the gate anchor) but it gives
S2 an advantage S4 does not have under loss; the paper must say so when it interprets RQ2. A
communication-limited S2 is listed in §13.1.

---

## 6. Battery

### 6.1 Model

Each drone's normalised state of charge E ∈ [0, 1] obeys

```
dE/dt = −k(mode)
```

integrated with explicit Euler at the simulation step Δt = 20 s:

```
E(t + Δt) = E(t) − k(mode(t)) · Δt
```

Because k is constant within a mode, Euler is exact between mode switches; the only
discretisation error is that a switch is aligned to the 20 s grid, at most k·Δt = 1/75 ≈ 0.013 of
a battery per switch. Capacity is normalised to 1, so only the endurance enters the model; a
physical capacity in Wh is not needed.

### 6.2 Proposed values for a small multirotor

| Parameter | Proposed | Reason |
|---|---|---|
| Endurance at 5 m/s | 25 min = 1 500 s = 75 steps `[to verify]` | typical published endurance for small camera multirotors is in the 20–30 min range; no source in [1]–[13] covers it |
| Capacity | E_max = 1 (normalised) | only endurance matters once drain is expressed per second |
| k_search | 1/1 500 s⁻¹ `[to verify]` | full battery lasts the endurance while searching |
| k_transit | 1/1 500 s⁻¹ `[to verify]` | same speed as search; multirotor power at 5 m/s is assumed close to hover power |
| k_return | 1/1 500 s⁻¹ `[to verify]` | same as transit; no reason to differ without a power model |
| k_swap | 0 | on the ground; the battery is replaced at the end of the swap |
| Reserve E_res | 0.20 `[to verify]` | a common landing-reserve practice for lithium-polymer packs; protects against model error in the return estimate |
| Return threshold | return when E − k·Δt·(1 + d_base) < E_res `[to verify]` | d_base = Chebyshev distance to (20, 20) ≤ 20 steps, so the drone always has one more step plus the trip home above the reserve |
| Swap time | 2 min = 6 steps `[to verify]` | manual pack exchange by a ground crew; spare packs unlimited |

### 6.3 Consequences worth stating in the paper

One sortie gives at most about (1 − 0.20) × 75 = 60 airborne steps, while a full 8 × 8 block takes
64 sweep steps plus transit. A block therefore usually cannot be finished in one sortie, which is
why blocks carry a resume pointer (§3.1) and why the bid has a battery term (§4.2). Over the
300-step mission each drone flies four to five sorties (about 60 airborne steps plus a 6-step
swap per cycle). The Phase-1 gate runs with the battery off
(E never drains); every other v2 experiment runs with it on, for all four strategies, except the
battery-off S3 arm D1b used for the RQ3 and V8 comparisons (§10.3).

---

## 7. Real terrain

v2 replaces the four synthetic maps with three real 4 km × 4 km areas built by the `terrain/`
package from ESA WorldCover 10 m v200 (2021) [S4]. `terrain/README.md` documents the pipeline; this
section fixes only what the simulation relies on.

### 7.1 Study areas

Centres are provisional (Open Question OQ1). Cell counts are from `terrain/out/<key>/meta.json`.

| key | Area | Centre (lat, lon) | Open | Forest | Urban | Water |
|---|---|---|---|---|---|---|
| `dapeng` | Dapeng Peninsula, Xichong coast, Shenzhen | 22.48, 114.55 | 70 | 646 | 18 | 866 |
| `pat_sin_leng` | Pat Sin Leng and Plover Cove Country Park, Hong Kong | 22.49, 114.22 | 80 | 1 469 | 39 | 12 |
| `baiyun` | Baiyun Mountain, Guangzhou | 23.18, 113.30 | 14 | 1 231 | 354 | 1 |

`dapeng` is 54 % water (most of the southern half of the box plus coastal inlets), and the base
cell (20, 20) itself is a water cell. Until OQ1 is settled, `pat_sin_leng` is the baseline area
for the experiments that use one area only (§10.3): it has the largest forest share of the three
(1 469 / 1 600 cells, 92 %), so terrain is closest to uniform and the strategy effects are least
mixed with terrain effects; it is a country park, the setting the ISRID hiker category (§8) fits
best; and its water is negligible (12 cells). `baiyun` has even less water (1 cell) but 354 urban
cells, which would mix urban detection effects into RQ2.

### 7.2 Mapping and tie rule

Each 10 m WorldCover pixel is mapped to a v1 terrain code before aggregation: tree cover (10),
shrubland (20) and mangroves (95) → 2 forest; grassland (30), cropland (40), bare/sparse (60),
snow/ice (70) and moss/lichen (100) → 1 open; built-up (50) → 3 urban; permanent water (80) and
herbaceous wetland (90) → 4 water. Value 0 (no data) is excluded; any other value is an error.

A cell's code is the majority of the mapped pixels whose centres fall inside it. Ties go to the
class with the lower sweep-width multiplier (4 water > 3 urban > 2 forest > 1 open), the
conservative choice for detection. A cell with no valid pixel is an error.

The box is 2 000 m either side of the centre (Δlat = 2000/111320°, Δlon = 2000/(111320·cos lat)°),
split into 40 equal latitude and 40 equal longitude bands. Row 1 is the north edge and column 1 the
west edge, the same orientation as a MATLAB matrix.

### 7.3 Files the simulation reads

- `terrain/out/<key>/terrain.csv`: 40 lines of 40 comma-separated codes 1–4, no header, line 1 =
  north. This is the v2 `terrain` matrix.
- `terrain/out/<key>/meta.json`: centre, bounds, cell counts and attribution; the v2 loader checks
  its cell counts against the CSV (V11, §12).
- `fractions.csv` and `preview.png` are for inspection and figures, not read by the simulation.

### 7.4 Licence

WorldCover is CC BY 4.0. Every figure or table derived from these grids carries, verbatim:

`© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium`

---

## 8. Search prior

### 8.1 Construction

The prior on a real area combines three parts: a last-seen point, ISRID distance rings around it,
and a terrain weight. The ring masses are kept: terrain weighting only redistributes mass *within*
a ring, never between rings. For cell c in ring k:

```
prior(c) = M_k · a_k · w(c) / Σ_{c' in A_k} w(c')        then renormalised over the box (§8.2)
```

where M_k is ring k's ISRID mass, A_k the cells of ring k inside the box (cells assigned by the
distance of their centre), w the terrain weight below, and a_k the share of ring k kept by the box
(§8.2).

1. **Last-seen point (LSP).** One LSP per area at a trailhead, to be chosen in GIS (OQ2). Distances
   are measured in metres from the LSP cell centre to each cell centre.
2. **Distance rings.** The "hiker" category of Koester's ISRID data [S5] gives the distances from
   the LSP within which 25 %, 50 %, 75 % and 95 % of hikers were found. With ring edges
   r25 < r50 < r75 < r95, rings 0–r25, r25–r50, r50–r75 and r75–r95 each receive 25, 25, 25 and
   20 % of the mass and the region beyond r95 receives 5 %. Inside a ring the mass is spread in
   proportion to the terrain weight, i.e. uniformly over equal-weight cells. Uniform within a ring
   is a convention `[to verify]`: ISRID gives only the ring quantiles, not a density inside a ring.
   r25, r50, r75, r95 = `[to verify]` (to be read from [S5] for the hiker category, with the
   terrain and ecoregion subtype that best matches subtropical coastal hills; which subtype applies
   is itself `[to verify]`).
3. **Terrain weight.** v1's terrain weight (`make_scenario.m`: open 1.0, forest 1.6, urban 1.2)
   with the **water weight set to 0** (v1 used 0.05). A person cannot be in open sea, so the
   prior is exactly zero on every code-4 cell and no target is ever drawn there.

v1's two random Gaussian hot spots are dropped: the LSP and rings replace them with a documented
source. The v1 terrain weights themselves are uncited illustrative values `[to verify]`.

### 8.2 Truncation by the box

ISRID distances for hikers can exceed the 2 km half-side of the box. For rings 1–4, a_k is the
geometric share of the annulus r_(k−1) … r_k that lies inside the box (area inside the box / area
of the annulus); for the open-ended tail beyond r95, a_5 = 1 if any tail cell lies in the box and
0 otherwise. These shares are a convention `[to verify]`. Ring mass outside the box is lost, and
the prior is then renormalised to sum to 1 over the box. In effect the model conditions on "the
person is inside the 4 km × 4 km area". A ring with no non-water cell in the box loses its mass
the same way. The paper reports, per area, the kept fraction Σ_k M_k · a_k before renormalisation,
so a reader can see how strong that conditioning is.

### 8.3 Target draws

As in v1 (§4.4), one target cell per replication is drawn from the prior by inverse transform with
the target seed 1000, once per area, and reused for every strategy, fleet size, communication
setting and detection law (common random numbers [1], [5]).

---

## 9. Detection law

### 9.1 Baseline: Koopman exponential (unchanged)

v1 §4.3 unchanged: one pass over a cell detects with p = 1 − exp(−W_eff/S), S = 1 cell,
W_eff = sweep width × terrain multiplier; k passes give 1 − (1 − p)^k. It remains labelled a
conservative lower bound for a systematic sweep [7], [10].

### 9.2 Sensitivity factor: Koopman's erf parallel-sweep law

The second level of the detection-law factor replaces the per-pass probability with Koopman's
result for an evenly spaced parallel sweep [7]:

```
p = erf( (√π / 2) · W_eff / S )          [to verify]
```

which gives 0.790 at C = W/S = 1 (vs 0.632 for the exponential), and per terrain: open 0.790,
forest 0.509, urban 0.427, water 0.198. Passes still accumulate as 1 − (1 − p)^k, i.e. repeated
passes are still treated as independent.

**Formula check needed before any paper text.** The course docs (`CLAUDE.md`,
`docs/requirement.md` §4.3, `docs/research-notes.md` Finding 3) write this law as `erf(πW/2S)`
and call it the "definite-range" result, quoting "about 78 % at C = 1". Those two statements do
not agree: erf(π/2) = 0.974, while erf((√π/2)·1) = 0.790 matches the quoted 78 %. In addition, the
erf form is usually derived from Koopman's inverse-cube detection law; a pure definite-range
("cookie-cutter") sensor swept at S = W would detect with probability 1. This spec therefore uses
the √π/2 form and the neutral name "Koopman's erf parallel-sweep law" until the formula and its name
are checked against [7] and [10] (OQ5). The frozen v1 documents are not edited.

The sweep width itself stays the v1 modelling unit (1 cell); no drone sweep-width table exists
[13], so the factor tests the *shape* of the law, not a calibrated sensor.

---

## 10. Experiments

### 10.1 Output metrics

v1 §6 metrics are kept (`P_found`, `T_found`, `coverage`, Wilson 95 % CI, N\* by the v1 rule).
New per-replication outputs:

| Metric | Definition |
|---|---|
| `dup` | fraction of search-mode drone-steps spent on a cell that another drone swept in the same round (duplicate effort) |
| `msgSent`, `msgLost` | messages sent and lost, by type |
| `airborne` | fraction of drone-steps not in swap mode |
| `sorties` | battery swaps per drone |

**Crossover fleet size N_x** (RQ2), defined, not discovered, in the spirit of N\*. With S4 and S1
curves P_S4(N), P_S1(N) for N = 1 … 20 on the same area, both smoothed by the v1 3-point moving
average, let Δ̃(N) = P̃_S4(N) − P̃_S1(N). N_x is the smallest N such that Δ̃(N') ≤ δ for every
N' ≥ N, with δ = 0.03 `[to verify]`: the fleet size from which allocation never again beats the
systematic sweep by more than noise. δ = 0.03 because the Wilson half-width near P = 0.9 with 400
replications is about ±3 pp (v1 §6), so smaller differences are inside the noise. If Δ̃(20) > δ,
N_x = "> 20"; N_x = 1 means S4 never beats S1 by more than δ.

The "stays below" clause matters. Applied to the v1 curves for S2 vs S1
(`exp1_fleet_size.csv`), a plain first-sign-change rule gives N = 13, but Δ̃ turns positive again
afterwards (+0.8 to +2.7 pp for N = 14 … 20); the rule above gives **N_x = 11** for v1, the
reference value v2 is compared with. Like N\*, N_x is treated as accurate to about ±2 drones
`[to verify]` (the ±2 figure is v1's for N\*; for a difference of two curves it is to be checked
with the bootstrap in OQ6). The per-N paired McNemar results (§11) are reported alongside, so a
reader sees where the difference stops being significant, not only where it shrinks.

### 10.2 Factors and levels

| Factor | Levels | Count | Reason |
|---|---|---|---|
| Strategy | S1 parallel, S2 static prior, S3 random, S4 Contract Net | 4 | RQ1 comparisons plus v1's null baseline |
| Fleet size N | 1, 2, …, 20 | 20 | v1 range; the N\* and N_x rules need every N |
| Comm range R | ∞, 15, 10, 5 cells | 4 | §5.3 |
| Message loss q | 0, 0.1, 0.3, 0.5 | 4 | §5.3 |
| Terrain area | `dapeng`, `pat_sin_leng`, `baiyun` | 3 | §7.1 |
| Detection law | Koopman exponential, erf parallel-sweep | 2 | §9 |
| Replications | 400 per design point | — | v1 value: Wilson half-width ≤ ±4.9 pp; keeps the gate comparable |

Fixed in every v2 experiment except G and D1b: battery on with §6.2 values, base (20, 20), 300 steps, nominal
sweep width 1 cell, bid weights from P0. Common random numbers are kept: within an area, every
design point uses the same 400 target cells (§8.3).

### 10.3 Cost of the full factorial, and the reduced design

**Full factorial:** 4 × 20 × 4 × 4 × 3 × 2 = **7 680 design points**, × 400 = **3 072 000
missions**. Course Experiment 1 was 3 × 20 × 400 = 24 000 missions, so this is 128 times Exp 1
(in drone-steps, 9.68 × 10⁹ against 7.56 × 10⁷).

Most of that is redundant: R and q do not change S1, S2 or S3 (§5.4), so crossing them is
repetition. The non-redundant full design is 20 × 16 × 3 × 2 = 1 920 points for S4 plus
3 × 20 × 3 × 2 = 360 for S1–S3, i.e. **2 280 points, 912 000 missions** (2.87 × 10⁹ drone-steps,
38 times Exp 1). That is still more than the questions need, so v2 uses a reduced design built
around a baseline (ideal communication, Koopman law), following the factorial-design guidance of
Kleijnen [6]:

| Block | Purpose | Design | Points | Missions |
|---|---|---|---|---|
| G | Phase-1 gate (§2.5) | S1–S3 × N 1…20, v1 open map, battery off | 60 | 24 000 |
| P0 | bid-weight pilot (§4.2) | S4 × N ∈ {4, 10} × 3 weight sets `[to verify]` × `pat_sin_leng` | 6 | 2 400 |
| D1 | RQ1, RQ3 | 4 strategies × N 1…20 × 3 areas, R = ∞, q = 0, Koopman | 240 | 96 000 |
| D2 | RQ2 | S4 × N 1…20 × the 15 non-ideal (R, q) pairs, `pat_sin_leng`, Koopman | 300 | 120 000 |
| D3 | detection-law sensitivity | 4 strategies × N 1…20 × 3 areas, R = ∞, q = 0, erf law | 240 | 96 000 |
| D1b | RQ3 for S3, V8 on real areas | S3 × N 1…20 × 3 areas, **battery off**, Koopman | 60 | 24 000 |
| **Total** | | | **906** | **362 400** |

D1–D3 together are 780 points and 312 000 missions (9.83 × 10⁸ drone-steps, 13 times Exp 1),
about a third of the non-redundant full design. D2 is a full 4 × 4 factorial in (R, q) on one area,
because RQ2 is about how the two communication factors move N_x and their interaction matters;
the ideal cell (∞, 0) is shared with D1. RQ2 therefore rests on one area; repeating D2's
one-factor-at-a-time arms on the other two areas (R levels at q = 0, q levels at R = ∞:
6 × 20 × 2 = 240 points, 96 000 missions) is an optional extension if run time allows (OQ7).

D1b exists so that the S3 mean-field comparison (§10.5) and the exact Markov-chain check V8 (§12)
on the real areas are run against a simulation with the same assumptions as the model: no battery.
It reuses D1's targets (common random numbers), so D1b vs D1 for S3 also measures what the battery
costs the random walk.

Wall-clock time is not estimated here: the course runs were not timed in the repo. P0 gives the
first measured time per mission, and the group decides on the optional block after it.

### 10.4 Experiment blocks in run order

1. **G** must pass before anything else is run or reported.
2. **P0** fixes w_d and w_e from three candidate sets, e.g. (w_d, w_e) ∈ {(0.25, 0.25),
   (0.5, 0.5), (1.0, 0.5)} `[to verify]`, by P_found at N = 4 and N = 10 `[to verify]` (one small
   fleet where v1 showed the prior paying off, one mid-size fleet below the v1 N\* of 14–15). The
   chosen set is frozen
   and P0's results are reported as tuning, not as evidence for RQ1.
3. **D1** answers RQ1 (S4 against S1 and S2 at every N on every area) and provides the curves for
   RQ3.
4. **D2** answers RQ2 (N_x as a function of R and q).
5. **D3** checks whether the RQ1 conclusions survive the other detection law.
6. **D1b** gives the battery-off S3 curves for the S3 ODE comparison and V8 on the real areas.

### 10.5 RQ3: the mean-field ODE

For each strategy, a deterministic model predicts P_found(N) without agents. Let U_c(t) be the
probability that the target is in cell c and not yet detected, U_c(0) = prior(c):

```
dU_c/dt = −λ_c(t) · U_c,     λ_c(t) = ρ_c(t) · ln(1/(1 − p_c)) / Δt,     P(t) = 1 − Σ_c U_c(t)
```

where p_c is the per-pass detection probability of cell c (§9) and ρ_c(t) the expected number of
drone visits to cell c per step. The mean-field step is replacing the random visit process by its
mean rate. Strategy enters only through ρ_c(t):

- **S3 random walk:** ρ_c(t) = N · π_c(t), with π(t) the single walker's occupancy from the
  walk's transition matrix (the same matrix as V8, §12). This occupancy has no battery (no returns
  or swaps), so the S3 ODE is compared with the **battery-off arm D1b** (§10.3), not with D1. A
  gap between the S3 ODE and D1b is then due to the mean-field closure itself, not to the battery
  being left out of the model. The battery-on D1 curve for S3 is shown alongside, labelled as
  outside the ODE's assumptions.
- **S1 parallel track:** after each band's first-arrival delay, effort spread uniformly at
  N · η / 1 600 visits per cell per step.
- **S2 static prior ranking:** a fluid version of rank-ordered sweeping: total effort N · η
  cell-visits per step is poured into the blocks in rank order, 64 visits per block per round,
  spread uniformly over the block.
- **S4 Contract Net:** as S2 but in bid order, with the effort rate multiplied by a predicted
  allocation efficiency a(R, q) derived from the range-disk coverage of §5.3 and the exchange
  success (1 − q)^4.

η is the battery duty factor (airborne search time / (search + transit + return + swap time) per
sortie), derived from §6.2, not fitted. It enters the S1, S2 and S4 models; the S3 model has no
battery and is compared with D1b instead (above).

**Integration.** Over 300 steps of Δt = 20 s, two integrators are run and both are reported:

- **Reference: exact exponential update.** Within a step, ρ_c is held constant, so the linear ODE
  has the exact solution `U_c(t + Δt) = U_c(t) · exp(−λ_c Δt) = U_c(t) · (1 − p_c)^ρ_c(t)`.
  It cannot go negative and is the value compared with the simulation.
- **Course-method comparison: explicit Euler with sub-steps.** The step is split into m sub-steps
  of Δt/m, each `U_c ← U_c · (1 − λ_c Δt/m)`. One Euler step without sub-steps multiplies U_c by
  1 − ρ_c · ln(1/(1 − p_c)), which goes negative whenever ρ_c · ln(1/(1 − p_c)) > 1. For example,
  S3 at N = 20 has ρ_c ≈ 20/9 ≈ 2.2 next to the base in the first step, and with the open-terrain
  Koopman p = 0.632 (ln(1/(1 − p)) = 1) U_c would turn negative and P_found exceed 1. The
  stability (non-negativity) condition is therefore

  ```
  ρ_c(t) · ln(1/(1 − p_c)) / m ≤ 1   for every cell c and step t
  ```

  m is chosen at run time as the ceiling of the largest ρ_c · ln(1/(1 − p_c)) over the run. A
  safe upper bound is m = ⌈N · ln(1/(1 − p_max))⌉: 20 at N = 20 under the Koopman law
  (p_max = 0.632) and 32 under the erf law (p_max = 0.790, ln(1/0.210) = 1.56). The paper reports
  the Euler-vs-exact difference as a check of the integrator, not as part of the RQ3 result.

**Comparison.** For each strategy and area, compare P_ODE(N, t = 300) with D1 (D1b for S3) for
N = 1 … 20:
maximum absolute error, RMSE, and the number of N where P_ODE falls outside the simulation's
Wilson interval. "Fails" means outside the interval. If a(R, q) has to be measured from the
simulation instead of derived, the result is labelled a calibrated ODE and reported separately
from the predictive one.

Expected failure loci, to be tested, not assumed: small N (discrete arrival effects), the random
walk (mean field ignores that one walker revisits the same cells, so visits are positively
correlated), and S4 under loss (duplicate effort is not in the mean rate).

---

## 11. Statistics

- **Intervals.** Wilson score 95 % interval on every P_found, as v1 (v1 §6). Reported per point
  and not adjusted for multiplicity; they are descriptive.
- **Paired tests.** Strategy comparisons at the same (N, area, R, q, law) share target cells
  through common random numbers [1], so each replication gives a pair of binary outcomes. The test
  is McNemar's on the discordant pairs (b = found by A only, c = found by B only): the exact
  binomial version when b + c < 25, otherwise the χ² version with continuity correction (the 25
  cut-off is a common rule of thumb `[to verify]`; using the exact test for every comparison is an
  acceptable, slightly conservative alternative). Pairing
  removes the target-to-target variance that makes v1's overlapping intervals conservative.
- **Multiplicity.** Holm's step-down correction at family-wise α = 0.05, applied within each
  pre-declared family:
  - F1 (RQ1, D1): S4 vs S1 and S4 vs S2 at every N, on every area: 2 × 20 × 3 = 120 tests.
  - F2 (RQ2, D2): S4 at each non-ideal (R, q) vs S4 at (∞, 0), at every N: 15 × 20 = 300 tests.
  - F3 (D3): the F1 comparisons under the erf law: 120 tests.
  - G (gate fallback only, §2.5): 60 tests.
  The families are fixed here, before any run, so the correction cannot be chosen after seeing
  the results.
- **Reporting.** Probabilities to three decimals with the Wilson half-width, as in v1. Conclusions
  rest on the corrected paired tests and on interval overlap, never on which bar is taller.

Wilson, McNemar and Holm are standard methods; none is among [1]–[13], so whether to cite an
original source for each is part of the group's source decision `[to verify]`.

---

## 12. Verification

v2 runs every check below before any result is used [4]. The summary must report all of them as
passing.

| ID | Check | Source |
|---|---|---|
| V1–V6 | the course's six checks, unchanged (prior sums to 1 and detP matches 1 − exp(−W); Monte Carlo of the per-pass detection; random walk below the independence bound; coverage rises with N for S1; fixed seed reproduces a mission; N\* rule finds a synthetic knee) | v1 §8, `validate_sim.m` |
| V7 | Phase-1 gate: v2 reproduces Experiment 1 for S1–S3 | §2.5 |
| V8 | exact Markov-chain check of the random walk | below |
| V9 | mean-field ODE comparison runs and is reported for every strategy | §10.5 |
| V10 | v2 prior: sums to 1, is exactly 0 on every code-4 cell, and no drawn target lies on water | §8 |
| V11 | terrain loader: each `terrain.csv` is 40 × 40 with codes in 1–4 and its counts equal `meta.json` | §7.3 |
| V12 | battery: E never below 0; no drone below E_res on arrival at base; with k = 0 every v2 mission equals the battery-off mission | §6 |
| V13 | Contract Net: with R = ∞, q = 0 no block is held by two drones at once and `dup` from double awards is 0; every round's awards respect the tie rule | §4 |

**V8, exact Markov-chain check.** With battery off, one random walker on the 40 × 40 grid is a
Markov chain on 1 600 states: from each cell the nine moves (including staying) are equally likely
and moves off the grid are clamped, as in `simulate_once.m`. For each target cell c, start the
occupancy at the base, and for t = 1 … 300 apply the transition matrix, then multiply the mass on
c by (1 − p_c) (move, then detect, as in v1). This gives the exact single-drone detection
probability q_c. Because drones are independent given the target, the exact fleet value is

```
P_N = Σ_c prior(c) · [1 − (1 − q_c)^N]
```

Because P_N is exact, each simulated S3 point is tested against it with an exact one-sample
binomial test (400 trials); the check passes if no point is significant after Holm correction over
the 20 fleet sizes. The same calculation
explains why v1's check V3 is a bound: 1 − (1 − q)^N is concave in q, so by Jensen
Σ prior · [1 − (1 − q_c)^N] ≤ 1 − (1 − Σ prior · q_c)^N. V8 is run on the v1 open map (against
the gate G's S3 curve) and on each real area (against D1b, battery off).

---

## 13. Out of scope and open questions

### 13.1 Out of scope for v2

- Posterior (Bayesian) updating of the prior after unsuccessful search; S4 bids on the static
  prior so that RQ1 measures allocation alone (§4.2).
- A communication-limited S2; S2 keeps v1's free shared counter (§5.4).
- Drone-to-drone relaying and multi-hop links.
- Moving targets, several missing people (the `search_app` demo path stays outside the study, as
  in v1), wind, collisions, terrain-dependent speed, hills or elevation.
- Endurance and swap time as experimental factors (fixed at §6.2; see OQ8).
- Validation against real SAR outcome data; v2, like v1, verifies the implementation [4].
- Cost-effectiveness.

### 13.2 Open questions

All owners are **unassigned (A–D)**.

| ID | Question | Owner |
|---|---|---|
| OQ1 | **Study-area centres.** Shift the `dapeng` centre about 0.01° north so that the box is mostly land, or keep it and state how water is handled (the prior is already zero on water, §8.1, but 54 % of the box would be unsearchable sea for S1 and S3, and the base cell (20, 20) is a water cell). Then refine all three centres in GIS and rebuild `terrain/out/`. | unassigned (A–D) |
| OQ2 | Choose one trailhead LSP per area in GIS and record its cell. | unassigned (A–D) |
| OQ3 | Read the ISRID hiker ring distances r25, r50, r75, r95 from [S5] and decide the matching terrain/ecoregion subtype. | unassigned (A–D) |
| OQ4 | Base cell: keep (20, 20) for comparability with v1, or move it to a road-access or LSP cell per area (forced if `dapeng` keeps a sea base). | unassigned (A–D) |
| OQ5 | Check the erf parallel-sweep formula and its name against [7] and [10] (§9.2): `erf(πW/2S)` in the course docs vs `erf((√π/2)·W/S)` here. | unassigned (A–D) |
| OQ6 | Accuracy of N_x: bootstrap the 400 replications to get an interval on N_x and confirm or replace the ±2 drones figure. | unassigned (A–D) |
| OQ7 | Run D2's one-factor arms on the two other areas (240 points), decided after P0 gives a time per mission. | unassigned (A–D) |
| OQ8 | Find sources for battery endurance, reserve and swap time (§6.2), or keep them as labelled assumptions and add a ±20 % endurance sensitivity run. | unassigned (A–D) |
| OQ9 | Find a source for small-UAV link range and loss, or state in the paper that R and q are design levels only (§5.3). | unassigned (A–D) |
| OQ10 | Whether S1's bands should skip all-water rows on real areas (a planner would not sweep open sea when the prior is zero there). | unassigned (A–D) |
| OQ11 | Group decision on adding [S1]–[S5] (and any sources for Wilson, McNemar, Holm) to the numbered reference list. | unassigned (A–D) |

---

## 14. Sources

### 14.1 Course sources used in this spec (numbers fixed, `docs/references/README.md`)

[1] Law (2015), common random numbers · [4] Sargent (2013), verification · [5] Rubinstein &
Kroese (2016), inverse transform and variance reduction · [6] Kleijnen (2015), factorial and
reduced designs · [7] Koopman (1956), detection laws · [10] Frost & Stone (2001), sweep width and
coverage ratio · [13] Sulaiman & Pierce (2023), no drone sweep-width table.

### 14.2 Proposed new sources (provisional; adding them is a group decision)

- **[S1]** R. G. Smith, "The Contract Net Protocol: High-Level Communication and Control in a
  Distributed Problem Solver", *IEEE Transactions on Computers* C-29(12):1104–1113, 1980.
- **[S2]** Li, Pu & Zhao (2019), *Simulation Modelling Practice and Theory* 94:66–99; source of
  the Agent Action Diagram. Full author names and title `[to verify]`.
- **[S3]** Li et al. (2012), *International Journal of Computational Intelligence Systems*
  5(6):985–995; Contract Net in an agent-based battlefield reconnaissance simulation. Full author
  list and title `[to verify]`.
- **[S4]** D. Zanaga et al., *ESA WorldCover 10 m 2021 v200*, Zenodo, 2022, CC BY 4.0. DOI
  `[to verify]`.
- **[S5]** R. J. Koester, *Lost Person Behavior: A Search and Rescue Guide on Where to Look — for
  Land, Air and Water*, dbS Productions, 2008 (ISRID data). Subtitle and publisher `[to verify]`.
