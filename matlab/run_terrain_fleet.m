% RUN_TERRAIN_FLEET -- fleet-size saturation on every terrain
%
% Question: Experiment 1 finds N* on the open map. How far does N* move on
% the forest, urban and mixed maps, and how much detection probability does
% a fleet re-sized for the terrain gain over flying the open-map N*?
%
% Same protocol and random streams as run_experiment1 / run_experiment2, so
%   - the Open rows equal results/exp1_fleet_size.csv, and
%   - the rows at the open-map N* equal results/exp2_terrain.csv.
%
% Run in MATLAB:  run_terrain_fleet     (stand-alone, no .mat file needed)
%
% Outputs
%   results/exp5_terrain_fleet.csv
%   figures/fig6_terrain_fleet.png

clear; clc; close all;

p = config();

terrainKinds = {'open', 'forest', 'urban', 'mixed'};
terrainNames = {'Open', 'Forest', 'Urban', 'Mixed'};
names  = {'parallel', 'prior', 'random'};
labels = {'Parallel track', 'Probability-based', 'Random walk'};
nT = numel(terrainKinds);
nS = numel(names);

P  = zeros(nT, nS, p.nMax);      % detection probability
CI = zeros(nT, nS, p.nMax);      % half-width of the 95% interval

fprintf('Fleet-size saturation on every terrain (%d replications per point)\n', p.reps);

for t = 1:nT
    sc = make_scenario(terrainKinds{t}, p.mapSeed, p);

    % common random numbers: one target set per terrain, from its own prior
    rng(p.targetSeed, 'twister');
    cdf = cumsum(sc.prior(:));
    u   = rand(p.reps, 1);
    targets = zeros(p.reps, 1);
    for k = 1:p.reps
        targets(k) = find(cdf >= u(k), 1);
    end

    fprintf('%s:', terrainNames{t});
    for N = 1:p.nMax
        for s = 1:nS
            rng(p.targetSeed + 10000*s + 100*N, 'twister');
            hits = 0;
            for k = 1:p.reps
                r = simulate_once(sc, names{s}, N, p, targets(k));
                hits = hits + r.found;
            end
            [P(t,s,N), CI(t,s,N)] = wilson_ci(hits, p.reps);
        end
        fprintf(' %d', N);
    end
    fprintf('\n');
end

% ---- saturation point, and the gain from re-sizing the fleet -------------
Nstar = zeros(nT, nS);
gain  = zeros(nT, nS);           % percentage points over the open-map N*
for t = 1:nT
    for s = 1:nS
        Nstar(t,s) = optimal_n(squeeze(P(t,s,:))');
        gain(t,s)  = 100 * (P(t,s,Nstar(t,s)) - P(t,s,Nstar(1,s)));
    end
end

fprintf('\nN* per terrain (gain in pp over flying the open-map N*):\n');
fprintf('%8s', 'Terrain');
fprintf('%20s', labels{:});
fprintf('\n');
for t = 1:nT
    fprintf('%8s', terrainNames{t});
    for s = 1:nS
        fprintf('%12d (%+5.2f)', Nstar(t,s), gain(t,s));
    end
    fprintf('\n');
end

% ---- save ----------------------------------------------------------------
here   = fileparts(mfilename('fullpath'));
resDir = fullfile(here, 'results');
figDir = fullfile(here, 'figures');
if ~exist(resDir, 'dir'), mkdir(resDir); end
if ~exist(figDir, 'dir'), mkdir(figDir); end

terrain = reshape(repmat(terrainNames, p.nMax, 1), [], 1);
nUav    = repmat((1:p.nMax)', nT, 1);
col     = @(A, s) reshape(squeeze(A(:, s, :))', [], 1);   % terrain by terrain
T = table(terrain, nUav, col(P,1), col(CI,1), col(P,2), col(CI,2), col(P,3), col(CI,3), ...
    'VariableNames', {'terrain', 'nUav', 'parallel', 'parallel_ci', ...
                      'prior', 'prior_ci', 'random', 'random_ci'});
writetable(T, fullfile(resDir, 'exp5_terrain_fleet.csv'));

% ---- plot ----------------------------------------------------------------
figure('Color', 'w', 'Position', [100 100 1000 720]);
rgb = [0.11 0.42 0.75; 0.85 0.45 0.10; 0.35 0.35 0.35];
for t = 1:nT
    subplot(2, 2, t);
    hold on;
    for s = 1:nS
        errorbar(1:p.nMax, squeeze(P(t,s,:)), squeeze(CI(t,s,:)), 'o-', ...
            'Color', rgb(s,:), 'LineWidth', 1.4, 'MarkerSize', 4, 'CapSize', 2);
    end
    for s = 1:nS
        xline(Nstar(t,s), '--', 'Color', rgb(s,:), 'LineWidth', 1.1);
    end
    grid on;  box on;
    xlim([0.5 p.nMax+0.5]);  ylim([0 1]);
    xlabel('Number of drones N');
    ylabel('probability the target is found');
    title(sprintf('%s: N* = %d / %d / %d', terrainNames{t}, Nstar(t,:)));
    if t == 1
        legend(labels, 'Location', 'southeast');
    end
end
style_figure();
exportgraphics(gcf, fullfile(figDir, 'fig6_terrain_fleet.png'), 'Resolution', 300);

fprintf('\nSaved: results/exp5_terrain_fleet.csv\n');
fprintf('Saved: figures/fig6_terrain_fleet.png\n');
