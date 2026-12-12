# UAV SAR simulation: study guide

Last updated 12 December 2026. Numbers are from the MATLAB run on that date (`run_all` + `run_extensions`).

This guide explains the whole project as it stands now: the original study plus the four extensions. Read it top to bottom once, then use the Results section as the script for the figures.

## Research questions

The project asks one main question: **how should a small drone fleet be sized and coordinated to find a missing person within 100 minutes, and how sure can we be of the answer?** It splits into five questions, each answered by one experiment.

| # | Question | Answered by | Course method |
| --- | --- | --- | --- |
| RQ1 | How does the chance of finding the person grow with the number of drones, and where does adding drones stop helping? | Experiment 1 (fig1) | Monte Carlo (3-1) |
| RQ2 | Does the ranking of search strategies hold when the terrain changes? | Experiment 2 (fig2) | Monte Carlo (3-1) |
| RQ3 | How much do the conclusions depend on sensor quality, the least certain input? | Experiment 3 (fig3) | sensitivity analysis |
| RQ4 | Do drones that share what they have already searched (cooperative agents) find the person more often than drones following a fixed plan? | Experiment 4 (fig7, fig8) | agent-based simulation (6) |
| RQ5 | How does each strategy cope when the missing person keeps moving? | Experiment 5 (fig9) | Markov chain (3-2) |

Two supporting questions make the answers trustworthy: **is the code correct?** (fig5, fig6, fig10: checks against exact theory, Lessons 3-1, 3-2 and 5) and **are 400 runs enough?** (fig4: convergence).

## Rationale

Simulation is the right tool here because the outcome is random and has no formula once terrain, strategy and fleet size interact.

- **The problem.** A missing person's survival falls quickly with time, so the first hours of a search matter most. Drones are cheap and fast, but a rescue team still has to decide how many to launch and how to send them out.
- **Why not a formula.** Two things are random: where the person is, and whether a drone flying over them actually spots them. Search theory gives exact answers only for simple cases, such as one searcher moving at random. With several drones, several strategies and mixed terrain there is no closed form.
- **Why not real trials.** Real searches cannot be repeated hundreds of times under controlled conditions. A simulation can run the same mission 400 times with only one thing changed.
- **Why these course methods.** Each random event (a detection, a starting position, a move) is a Monte Carlo event from Lesson 3-1. The moving person is a Markov chain from Lesson 3-2. The mission advances on a simulation clock from Lesson 4. The search law is a differential equation from Lesson 5. The cooperating drones are agents from Lesson 6.
- **What makes it more than an application.** The project does not just show drones flying. It measures how uncertain every answer is, and it checks the code against exact theory in three places.

## Problem formulation

The system is a fleet of N drones searching a 4 km × 4 km area for one missing person during a 100-minute mission. The output is the probability that the person is found before time runs out.

In the vocabulary of Lesson 4 (discrete-event systems):

| Element | In this model |
| --- | --- |
| Permanent entities | the N drones; the map of 40 × 40 cells, each 100 m |
| Temporary entity | the missing person (exists until found) |
| Attributes | drone: position, assigned block, place in its path; cell: terrain type, prior probability, detection probability |
| State | positions of all drones and of the person, cells visited, found or not; for the agents, the shared belief map |
| Events | drone enters a cell; detection trial succeeds or fails; drone finishes a block and picks the next; person moves |
| Simulation clock | fixed increment of 20 s, 300 ticks |
| Statistical counters | found (0/1), time of detection, fraction of the map visited |

The quantity estimated:

```math
P_{found}(N, s, \theta) = \Pr\{\text{person detected by } t = 300 \mid N \text{ drones}, \text{strategy } s, \text{settings } \theta\}
```

Here s is one of four strategies and θ collects the settings that experiments vary: terrain, sweep width and the person's movement rate. Each replication gives one 0/1 outcome, so P\_found is estimated as the fraction of replications in which the person was found.

## Methods

The model has nine parts. Each one below gives the equation and then the same idea in plain words.

### M1. Search prior: where the person probably is

```math
\pi(c) = \frac{w_{terrain(c)}\,\bigl(1 + h(c)\bigr)}{\sum_{c'} w_{terrain(c')}\,\bigl(1 + h(c')\bigr)}, \qquad h(c) = \sum_{k=1}^{2} 10\, e^{-\lVert c - \mu_k \rVert^2 / 2\sigma_k^2}
```

Every cell gets a weight: forest 1.6, urban 1.2, open 1.0, water 0.05, because lost people shelter in cover and rarely end up in water. Two "last seen" hot spots (Gaussian bumps) add weight around witness reports. Dividing by the total makes the map a probability distribution that sums to 1. At the start of each replication the person's cell is drawn from this map by the inverse-transform method (Lesson 3-1): draw u \~ U(0,1) and take the first cell whose cumulative probability reaches u.

### M2. Detection law: does a pass over the person spot them?

```math
p_{det}(c) = 1 - e^{-W\,m_{terrain(c)}}, \qquad P(\text{found after } k \text{ passes}) = 1 - (1 - p_{det})^{k}
```

W is the sweep width, the width of ground the camera effectively covers, here 1 cell (100 m). The terrain factor m shrinks it: open 1.00, forest 0.55, urban 0.45, water 0.20. On open ground one pass spots the person 63% of the time; in forest only 42%. Each pass is an independent trial, simulated as "found if u ≤ p" (Lesson 3-1). This is Koopman's random-search law, a deliberately cautious estimate.

### M3. Drone movement and the three original strategies

Each 20 s step a drone moves one cell, including diagonals. What changes between strategies is where it moves to:

- **Random walk:** a random neighbouring cell. This is the baseline with no planning at all.
- **Parallel track:** the map is cut into N horizontal strips, one per drone. Each drone sweeps its strip back and forth like a lawn mower, the IAMSAR multi-aircraft pattern.
- **Probability-based:** the map is cut into 25 blocks of 8 × 8 cells, ranked by prior mass. Each free drone takes the most likely block not yet assigned and mows it, so the likely areas are searched first.

### M4. Moving person: a Markov chain (Lesson 3-2)

```math
P_{ii} = 1 - p_{move}, \qquad P_{ij} = p_{move}\,\frac{a_j}{\sum_{k \in N(i)} a_k}, \qquad a(n+1) = a(n)\,P
```

Every step the person stays put with probability 1 − p\_move. Otherwise they step to one of the 8 neighbouring cells, preferring cover over open ground and avoiding water. The next move depends only on the current cell, which is the Markov property. The lesson's basic equation a(n+1) = a(n)P then gives the exact probability of every position at every step, and the simulation is checked against it.

### M5. Belief-map agents (Lesson 6)

```math
b(c) \leftarrow \frac{b(c)\,\bigl(1 - p_{det}(c)\bigr)}{\sum_{c'} b(c')\,\bigl(1 - p_{det}(c')\bigr)}, \qquad b \leftarrow b\,P, \qquad \text{score}(B) = \frac{\sum_{c \in B} b(c)}{\text{travel} + 64}
```

The drones share one map of where the person could still be, the blackboard. **Perceive:** when a drone flies over a cell and sees nothing, Bayes' rule lowers that cell's probability, and every other cell rises after renormalising. **Predict:** if the person can move, the map is pushed one step through the Markov chain. **Decide:** a drone that finishes its block picks the block with the most remaining probability per step of flying time, skipping blocks another drone already holds (a simple contract net). **Act:** it mows that block. The difference from the probability-based strategy is that the plan updates itself as evidence arrives.

### M6. Monte Carlo estimate and its uncertainty

```math
\hat P = \frac{1}{n}\sum_{k=1}^{n} Y_k, \qquad \text{Wilson 95\%: } \frac{\hat P + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat P(1-\hat P)}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}, \quad z = 1.96
```

Y\_k is 1 if replication k found the person, otherwise 0. With n = 400 the interval is at most ±4.9 percentage points wide. The Wilson form is used because the simple p ± 1.96√(p(1−p)/n) breaks down near 0 and 1.

### M7. Comparing strategies fairly: common random numbers and the paired test

```math
d_k = Y_k^{A} - Y_k^{B}, \qquad \hat d = \bar d, \qquad p_{McNemar} = 2\,\Pr\{\text{Bin}(n_{10}+n_{01},\, 0.5) \le \min(n_{10}, n_{01})\}
```

Replication k uses the same person, and the same movement path when the person moves, for every strategy. Two strategies are then compared run by run. Only the runs where one found the person and the other did not (n₁₀ and n₀₁) carry information. If the strategies were equal, those runs would split 50/50, and McNemar's test asks how unlikely the observed split is.

### M8. Saturation fleet size N\*

The curve P(N) is smoothed with a 3-point moving average. The plateau is the mean of the last three smoothed points. N\* is the smallest N reaching 95% of that plateau: the point where extra drones stop paying off.

### M9. ODE model of search (Lesson 5)

```math
\frac{dP_k}{dt} = \frac{N\,p_k}{A}\,\bigl(1 - P_k\bigr), \qquad P(t) = \sum_{k} \pi_k\,P_k(t), \qquad A = 1600 \text{ cells}
```

This has the same shape as the epidemic models in Lesson 5: the not-yet-found probability (1 − P) shrinks at a rate set by the search effort. It is exact only for drones that land on a random cell each step, so the simulation is run that way and compared with the ode45 solution. This is an independent check that the simulation computes what the theory says.

## Experiment setup

Every experiment changes one or two settings and fixes the rest. Fixed in all of them: 300 steps of 20 s (100 minutes), all drones launch from the map centre, sweep width 1 cell, 400 replications per setting unless stated, map seed 7 and target seed 1000.

| Experiment | Question | Varies | Fixed | Figures |
| --- | --- | --- | --- | --- |
| 1. Fleet size | RQ1 | N = 1 to 20; 3 strategies | open map | fig1 |
| 2. Terrain | RQ2 | 4 maps: open, forest, urban, mixed | each strategy at its own N\* | fig2 |
| 3. Sensor | RQ3 | sweep width ×0.5, ×1, ×2 | open map, each strategy at its N\* | fig3 |
| 4. Cooperative agents | RQ4 | N = 1 to 20 (open), then 4 maps at each N\*; 4 strategies | same targets as Experiments 1 and 2 | fig7, fig8 |
| 5. Moving person | RQ5 | p\_move = 0, 0.02, 0.05, 0.10, 0.20; 4 strategies | mixed map, N = 10 | fig9 |
| Convergence check | are 400 runs enough? | number of runs n = 1 to 400 | open map, N = 10 | fig4 |
| Sampling check | is the person placed correctly? | 20,000 draws from the prior | mixed map | fig5 |
| Markov check | does the person move correctly? | 20,000 walkers, compared with a(0)Pⁿ | mixed map, p\_move = 0.10 | fig6 |
| ODE check | does the simulation agree with theory? | time t = 1 to 300; 1,000 runs | mixed map, N = 10 | fig10 |

Why N = 10 in Experiment 5: it is the middle of the range, where strategies still differ. At 20 drones every planned strategy is near its ceiling and the differences disappear.

## Results, figure by figure

The headline: planning beats random search by 35 to 40 points, the shared-belief agents beat the fixed plans by about 7 points on every terrain with cover, and sensor quality matters more than the choice between the two fixed plans. All numbers are from the MATLAB run of 12 December, 400 replications per point.

### Checks first: can the numbers be trusted?

**fig4, convergence.** Left: the running estimate of P\_found settles as runs accumulate. Right: the interval half-width falls along the 1/√n line, from ±0.13 at 50 runs to ±0.044 at 400. *Meaning:* 400 runs is enough to separate differences of about 5 points, and four times more runs would only halve the error.

![fig4: Monte Carlo convergence](../matlab/figures/fig4_convergence.png)

**fig5, prior sampling.** 20,000 simulated starting positions against the prior map they should follow. The largest cell difference (0.0007) is consistent with sampling noise. *Meaning:* the inverse-transform step places the person correctly.

![fig5: inverse-transform sampling check](../matlab/figures/fig5_prior_sampling.png)

**fig6, Markov check.** The exact a(0)Pⁿ next to 20,000 simulated walkers after 300 steps, plus their column profiles. At every checkpoint the gap is within sampling noise (at step 300: 0.104 against a noise ceiling of 0.111). *Meaning:* the moving-person code does exactly what the Lesson 3-2 equation says.

![fig6: Markov chain check](../matlab/figures/fig6_markov_check.png)

**fig10, ODE check.** The ode45 solution (dashed) against simulated detection curves over 100 minutes. Uniform random search stays within 0.034 of the ODE everywhere, inside the whole-curve 95% band of ±0.043. At 100 minutes: ODE 0.615, uniform 0.604, random walk 0.397, parallel track 0.698. *Meaning:* where the theory's assumptions hold, simulation and theory agree, which verifies the code. Where they don't hold, the gap is itself a result: a random walk wastes effort re-searching its own neighbourhood, and a planned sweep beats random search, as Koopman predicted.

![fig10: simulation vs ODE](../matlab/figures/fig10_ode_check.png)

### RQ1: how many drones? (fig1)

P\_found against fleet size for the three original strategies, with 95% intervals and N\* marked. With one drone, probability-based search finds the person 36.5% of the time, against 4% for parallel track. With 20 drones the planned strategies reach 0.94 and 0.96, while random walk reaches only 0.54. N\* is 14 for parallel track, 15 for probability-based and 18 for random walk. *Meaning:* after about 15 drones each extra drone buys little. Using the prior matters most when drones are scarce.

![fig1: fleet-size saturation](../matlab/figures/fig1_fleet_size.png)

### RQ2: does terrain change the ranking? (fig2)

Each strategy at its own N\* on four maps. Open: 0.895, 0.885, 0.525 (parallel, probability-based, random). Forest: 0.773, 0.783, 0.458. Urban: 0.760, 0.730, 0.635. Mixed: 0.820, 0.810, 0.573. The paired test finds no significant difference between the two fixed plans on any map (p = 0.36 to 0.80). *Meaning:* cover costs 7 to 15 points because it hides the person. The two fixed plans stay tied, and random walk stays far behind.

![fig2: strategies across terrains](../matlab/figures/fig2_terrain.png)

### RQ3: how much does the sensor matter? (fig3)

Halving the sweep width drops the planned strategies from about 0.89 to 0.70. Doubling it raises them to 0.98. *Meaning:* a 19-point loss from a worse camera is larger than any difference between the two fixed plans, so sensor quality is the input most worth getting right.

![fig3: sweep-width sensitivity](../matlab/figures/fig3_sweep_width.png)

### RQ4: do cooperating agents help? (fig7, fig8)

**fig7** adds the belief-map agents to the fleet-size curve. They are at or above every other strategy at nearly every fleet size, for example 0.68 against 0.61 (probability-based) and 0.54 (parallel) at N = 5. They reach N\* = 15 with the highest plateau, about 0.96. The three original columns match Experiment 1 exactly, which confirms the new code.

![fig7: fleet size with belief-map agents](../matlab/figures/fig7_belief_fleet.png)

**fig8** plots paired differences with 95% intervals. Orange, probability-based minus parallel, is large for small fleets (+0.33 at N = 1) and vanishes from about 6 drones onward. Green, agents minus probability-based, is positive almost everywhere (+5 to +7 points between 3 and 12 drones, significant at N = 3, 5, 8 and 12). It shrinks to zero near 20 drones, where everyone already finds the person.

![fig8: paired differences](../matlab/figures/fig8_paired_difference.png)

On the four terrains at each N\*, the agents beat probability-based search everywhere:

| Terrain | Agents | Probability-based | Difference | McNemar p |
| --- | --- | --- | --- | --- |
| Open | 0.933 | 0.885 | +4.8 | 0.020 |
| Forest | 0.858 | 0.783 | +7.5 | 0.006 |
| Urban | 0.803 | 0.730 | +7.3 | 0.014 |
| Mixed | 0.880 | 0.810 | +7.0 | 0.010 |

![fig11: four strategies across terrains](../matlab/figures/fig11_terrain_four.png)

All four stay significant after a Holm correction for testing four terrains. *Meaning:* sharing evidence is worth about 7 points where cover makes single passes unreliable. A fixed plan revisits blocks on a schedule, while the agents return to the blocks where a miss was most likely. This is the project's main new finding.

### RQ5: what if the person moves? (fig9)

P\_found at N = 10 on the mixed map as the movement rate rises from 0 to 0.20 per step.

![fig9: moving missing person](../matlab/figures/fig9_moving_target.png)

| p\_move | Parallel | Probability-based | Random | Agents |
| --- | --- | --- | --- | --- |
| 0.00 | 0.700 | 0.750 | 0.385 | 0.773 |
| 0.05 | 0.668 | 0.723 | 0.378 | 0.730 |
| 0.10 | 0.655 | 0.675 | 0.395 | 0.748 |
| 0.20 | 0.665 | 0.673 | 0.383 | 0.700 |

Probability-based search loses about 8 points as movement rises, because its plan is built on where the person started. Parallel track and random walk barely change: they never used the prior. The agents stay highest at most rates, but their lead over probability-based is significant only at p\_move = 0.10 (+7.3, p = 0.020); against parallel track it is significant at 0, 0.02 and 0.10. *Meaning:* movement erodes the value of a fixed prior plan. Updating the belief with the motion model recovers part of it. Present this as a supporting result, not the headline.

### A note on common random numbers

The paired tests report a variance-reduction factor of 1.0 to 1.2, so sharing targets between strategies made comparisons only slightly sharper. The reason is that most of the randomness comes from the detection trials, which are not shared. The paired test is still the correct test, because the runs are paired.

## Limitations

State these before the examiner does. Each one comes with what the project did about it.

| Limitation | Why it is acceptable | What we did |
| --- | --- | --- |
| No real rescue data, so the model is verified, not validated | no public UAV SAR outcome data exists at this level of detail | three exact checks against theory (fig5, fig6, fig10) |
| Sweep width is a modelling unit, not a measured value | no sweep-width table exists for small drones (Sulaiman & Pierce 2023) | Experiment 3 halves and doubles it |
| Terrain factors and prior weights are assumptions | their order is defensible (open sees best, water worst) | conclusions are reported only where they hold on all four maps |
| Movement rate p\_move is assumed | no published rate for this setting | Experiment 5 sweeps it from 0 to 0.20 |
| One fixed map per terrain type | keeps experiments comparable | stated as future work: a new map per replication |
| No battery, wind or communication delay | the question is where to search, not flight dynamics | future work: battery as discrete events (Lesson 4), wind as a disturbance |
| The agents know the person's movement model | real SAR planners use lost-person behaviour statistics in the same way | the static case (p\_move = 0) shows the gain without that knowledge |
