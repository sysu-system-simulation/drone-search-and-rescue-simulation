function p = ext_config()
% EXT_CONFIG  Base parameters (config.m) plus the parameters of the extensions.
%
% Nothing in config.m is changed, so the original Experiments 1-3 still
% reproduce exactly.  The extensions only add fields.

p = config();

% ---- moving missing person: a Markov chain on the grid (Lesson 3-2) ------
% Each 20 s step the person either stays in the same cell or steps into one
% of the 8 neighbouring cells.  pMove is the probability of stepping.
%   pMove = 0.05 -> one move every 20 steps (400 s) on average, i.e. about
%   15 cells (1.5 km) of path in the 100-minute mission.  That is a slow,
%   mostly resting walker, in line with lost-person behaviour where a large
%   share of subjects are found stationary.  The value is uncertain, so
%   Experiment 5 sweeps it from 0 (static, the original model) to 0.20.
p.pMove     = 0.05;
p.pMoveList = [0 0.02 0.05 0.10 0.20];
% Where a moving person steps: the same terrain attractiveness that builds the
% search prior (make_scenario.m: open 1.0, forest 1.6, urban 1.2, water 0.05).
% Re-using it means the prior and the motion model tell the same story.
p.moveAttract = [1.0 1.6 1.2 0.05];

% ---- extension experiments -----------------------------------------------
p.nFixed   = 10;      % fleet size for Experiment 5 (middle of the 1..20 range,
                      % where strategies still differ; see fig1)
p.walkSeed = 2000;    % stream for target trajectories (common random numbers)
end
