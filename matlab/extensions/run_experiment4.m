function run_experiment4(reps)
% RUN_EXPERIMENT4  Cooperative belief-map agents + paired strategy tests.
%
% Part A (open map, N = 1..20): the three original strategies plus the new
% 'belief' agents (Lesson 6).  The loop order and random-number use are the
% same as run_experiment1, so the first three strategies reproduce
% results/exp1_fleet_size.csv exactly; the script checks that.
%
% Part B (four terrains, each strategy at its own N*): the same as
% run_experiment2 plus 'belief'; the first three reproduce exp2_terrain.csv.
%
% Every replication outcome is kept, so the strategies are compared with a
% PAIRED test (paired_test.m: McNemar + CI of the paired difference) instead
% of checking whether two confidence intervals overlap.
%
% Outputs
%   results/exp4_belief_fleet.csv, results/exp4_paired_fleet.csv
%   results/exp4_paired_terrain.csv, results/exp4_belief.mat
%   figures/fig7_belief_fleet.png, figures/fig8_paired_difference.png

p = ext_config();
if nargin >= 1 && ~isempty(reps), p.reps = reps; end
names  = {'parallel', 'prior', 'random', 'belief'};
labels = {'Parallel track', 'Probability-based', 'Random walk', 'Belief-map agents'};
nS = numel(names);

% ================= Part A: fleet size, open map ==========================
sc = make_scenario('open', p.mapSeed, p);
rng(p.targetSeed, 'twister');
cdf = cumsum(sc.prior(:));
u = rand(p.reps, 1);
targets = arrayfun(@(x) find(cdf >= x, 1), u);

Y = false(nS, p.nMax, p.reps);              % every replication outcome
fprintf('Experiment 4A: fleet size with belief agents (%d reps)\n', p.reps);
for N = 1:p.nMax
    fprintf('%4d', N);
    for s = 1:nS
        % The belief agents draw random numbers too.  Save the generator state
        % before them and restore it after, so the three original strategies
        % see exactly the random stream they saw in run_experiment1.
        if strcmp(names{s}, 'belief'), rngState = rng; end
        for k = 1:p.reps
            r = simulate_ext(sc, names{s}, N, p, targets(k));
            Y(s, N, k) = r.found;
        end
        if strcmp(names{s}, 'belief'), rng(rngState); end
        fprintf('  %6.3f', mean(Y(s, N, :)));
    end
    fprintf('\n');
end
P = mean(Y, 3);
CI = zeros(nS, p.nMax);
for s = 1:nS
    for N = 1:p.nMax
        [~, CI(s,N)] = wilson_ci(sum(Y(s,N,:)), p.reps);
    end
end
Nstar = zeros(1, nS);
for s = 1:nS, Nstar(s) = optimal_n(P(s,:)); end
fprintf('N*:');
for s = 1:nS, fprintf('  %s=%d', names{s}, Nstar(s)); end
fprintf('\n');

% reproduction check against Experiment 1
ref = res_path('exp1_fleet_size.csv');
base = config();
if exist(ref, 'file') && p.reps == base.reps
    R = csvread(ref, 1, 0);                  % nUav,parallel,ci,prior,ci,random,ci
    dev = max(max(abs(R(:, [2 4 6])' - P(1:3, :))));
    if dev < 1e-12
        fprintf('[PASS] parallel/prior/random reproduce exp1_fleet_size.csv exactly\n');
    else
        fprintf('[WARN] differs from exp1_fleet_size.csv by up to %.3f (re-run run_all first?)\n', dev);
    end
end

% paired tests along the fleet-size curve
pairs = [2 1; 4 2; 4 1];                    % prior-parallel, belief-prior, belief-parallel
pairNames = {'prior_minus_parallel', 'belief_minus_prior', 'belief_minus_parallel'};
D = zeros(3, p.nMax); LO = D; HI = D; PV = D; VRF = D;
for q = 1:3
    for N = 1:p.nMax
        t = paired_test(squeeze(Y(pairs(q,1), N, :)), squeeze(Y(pairs(q,2), N, :)));
        D(q,N) = t.diff; LO(q,N) = t.lo; HI(q,N) = t.hi; PV(q,N) = t.p; VRF(q,N) = t.vrf;
    end
end

fid = fopen(res_path('exp4_belief_fleet.csv'), 'w');
fprintf(fid, 'nUav,parallel,parallel_ci,prior,prior_ci,random,random_ci,belief,belief_ci\n');
for N = 1:p.nMax
    fprintf(fid, '%d', N);
    fprintf(fid, ',%.4f,%.4f', [P(:,N) CI(:,N)]');
    fprintf(fid, '\n');
end
fclose(fid);
fid = fopen(res_path('exp4_paired_fleet.csv'), 'w');
fprintf(fid, 'nUav,comparison,diff,ci_lo,ci_hi,mcnemar_p,crn_variance_reduction\n');
for q = 1:3
    for N = 1:p.nMax
        fprintf(fid, '%d,%s,%.4f,%.4f,%.4f,%.4g,%.2f\n', N, pairNames{q}, D(q,N), LO(q,N), HI(q,N), PV(q,N), VRF(q,N));
    end
end
fclose(fid);

% ================= Part B: terrains at each strategy's own N* ============
% Strategies 1-3 use the N* of Experiment 1 (from the same curve, so equal).
terr = {'open', 'forest', 'urban', 'mixed'};
nT = numel(terr);
YT = false(nT, nS, p.reps);
fprintf('\nExperiment 4B: terrains, each at its own N*\n');
for t = 1:nT
    sct = make_scenario(terr{t}, p.mapSeed, p);
    rng(p.targetSeed, 'twister');
    cdf = cumsum(sct.prior(:));
    u = rand(p.reps, 1);
    tg = arrayfun(@(x) find(cdf >= x, 1), u);
    fprintf('%8s', terr{t});
    for s = 1:nS
        for k = 1:p.reps
            r = simulate_ext(sct, names{s}, Nstar(s), p, tg(k));
            YT(t, s, k) = r.found;
        end
        fprintf('  %6.3f', mean(YT(t, s, :)));
    end
    fprintf('\n');
end
fid = fopen(res_path('exp4_paired_terrain.csv'), 'w');
fprintf(fid, 'terrain,comparison,p_a,p_b,diff,ci_lo,ci_hi,mcnemar_p,crn_variance_reduction\n');
fprintf('\nPaired comparisons (each strategy at its own N*):\n');
for t = 1:nT
    for q = 1:3
        a = squeeze(YT(t, pairs(q,1), :));  b = squeeze(YT(t, pairs(q,2), :));
        r = paired_test(a, b);
        fprintf(fid, '%s,%s,%.4f,%.4f,%.4f,%.4f,%.4f,%.4g,%.2f\n', terr{t}, pairNames{q}, ...
            mean(a), mean(b), r.diff, r.lo, r.hi, r.p, r.vrf);
        fprintf('  %-7s %-22s diff %+.3f  [%+.3f, %+.3f]  p = %.3g  CRN x%.1f\n', ...
            terr{t}, pairNames{q}, r.diff, r.lo, r.hi, r.p, r.vrf);
    end
end
fclose(fid);
save(res_path('exp4_belief.mat'), 'p', 'P', 'CI', 'Y', 'YT', 'Nstar', 'names', 'labels', ...
     'D', 'LO', 'HI', 'PV', 'VRF', 'pairNames');

% ================= figures ================================================
col = [0.11 0.42 0.75; 0.85 0.45 0.10; 0.35 0.35 0.35; 0.13 0.60 0.33];
figure('Color', 'w', 'Position', [100 100 860 500]); hold on;
for s = 1:nS
    h = errorbar(1:p.nMax, P(s,:), CI(s,:), 'o-');
    set(h, 'Color', col(s,:), 'LineWidth', 1.6, 'MarkerSize', 5);
end
grid on; box on; xlim([0.5 p.nMax+0.5]); ylim([0 1]);
xlabel('Number of drones N'); ylabel('probability the target is found');
title(sprintf('Fleet size with cooperative belief-map agents (open map, %d reps)', p.reps));
legend(labels, 'Location', 'southeast');
save_fig('fig7_belief_fleet.png');

figure('Color', 'w', 'Position', [100 100 860 500]); hold on;
qc = [2 4];                                  % colours: orange, green
for q = 1:2
    h = errorbar(1:p.nMax, D(q,:), D(q,:) - LO(q,:), HI(q,:) - D(q,:), 'o-');
    set(h, 'Color', col(qc(q),:), 'LineWidth', 1.6);
end
plot([0.5 p.nMax+0.5], [0 0], 'k-');
grid on; box on; xlim([0.5 p.nMax+0.5]);
xlabel('Number of drones N'); ylabel('paired difference in P(found)');
title('Paired differences with 95% CI (same targets for both strategies)');
legend('Probability-based minus parallel', 'Belief agents minus probability-based', 'Location', 'northeast');
save_fig('fig8_paired_difference.png');
end
