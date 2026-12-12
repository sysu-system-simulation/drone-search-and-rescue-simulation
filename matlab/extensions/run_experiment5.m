function run_experiment5(reps, kind)
% RUN_EXPERIMENT5  How robust is each strategy to a MOVING missing person?
%
% The person follows the Markov chain of target_chain.m (Lesson 3-2).  The
% movement probability per 20 s step, pMove, is the least certain input, so
% it is swept over p.pMoveList (0 = the original static model).
%
% Common random numbers: for every pMove the start cells and the whole
% trajectories are drawn ONCE (own random stream) and shared by all four
% strategies, so a difference between strategies is never caused by
% different walkers.
%
% Fleet size is fixed at p.nFixed = 10 drones, the middle of the fleet-size
% range where strategies still differ (fig1).
%
% Outputs: results/exp5_moving_target.csv, results/exp5_paired.csv,
%          figures/fig9_moving_target.png

p = ext_config();
if nargin >= 1 && ~isempty(reps), p.reps = reps; end
if nargin < 2 || isempty(kind), kind = 'mixed'; end
names  = {'parallel', 'prior', 'random', 'belief'};
labels = {'Parallel track', 'Probability-based', 'Random walk', 'Belief-map agents'};
nS = numel(names);  pm = p.pMoveList;  nM = numel(pm);
sc = make_scenario(kind, p.mapSeed, p);
cdf = cumsum(sc.prior(:));

Y = false(nM, nS, p.reps);
fprintf('Experiment 5: moving target (%s map, N = %d, %d reps)\n', kind, p.nFixed, p.reps);
fprintf('%7s', 'pMove'); fprintf('%20s', labels{:}); fprintf('\n');
for m = 1:nM
    chain = target_chain(sc, p, pm(m));
    rng(p.targetSeed, 'twister');
    starts = arrayfun(@(x) find(cdf >= x, 1), rand(p.reps, 1));
    rng(p.walkSeed, 'twister');
    trajs = zeros(p.tMax, p.reps);
    for k = 1:p.reps
        trajs(:, k) = target_path(chain, starts(k), p.tMax);
    end
    if pm(m) == 0, trajs = trajs(1, :); end        % static: one row is enough
    fprintf('%7.2f', pm(m));
    for s = 1:nS
        rng(p.targetSeed + s, 'twister');          % detection / random-walk stream
        for k = 1:p.reps
            r = simulate_ext(sc, names{s}, p.nFixed, p, trajs(:, k), chain);
            Y(m, s, k) = r.found;
        end
        fprintf('%20.3f', mean(Y(m, s, :)));
    end
    fprintf('\n');
end

P = mean(Y, 3);  CI = zeros(nM, nS);
for m = 1:nM, for s = 1:nS, [~, CI(m,s)] = wilson_ci(sum(Y(m,s,:)), p.reps); end, end

fid = fopen(res_path('exp5_moving_target.csv'), 'w');
fprintf(fid, 'pMove,parallel,parallel_ci,prior,prior_ci,random,random_ci,belief,belief_ci\n');
for m = 1:nM
    fprintf(fid, '%.2f', pm(m)); fprintf(fid, ',%.4f,%.4f', [P(m,:); CI(m,:)]); fprintf(fid, '\n');
end
fclose(fid);

pairs = [4 2; 4 1; 2 1];
pairNames = {'belief_minus_prior', 'belief_minus_parallel', 'prior_minus_parallel'};
fid = fopen(res_path('exp5_paired.csv'), 'w');
fprintf(fid, 'pMove,comparison,diff,ci_lo,ci_hi,mcnemar_p,crn_variance_reduction\n');
fprintf('\nPaired comparisons:\n');
for m = 1:nM
    for q = 1:3
        r = paired_test(squeeze(Y(m, pairs(q,1), :)), squeeze(Y(m, pairs(q,2), :)));
        fprintf(fid, '%.2f,%s,%.4f,%.4f,%.4f,%.4g,%.2f\n', pm(m), pairNames{q}, r.diff, r.lo, r.hi, r.p, r.vrf);
        fprintf('  pMove %.2f %-22s %+.3f [%+.3f, %+.3f] p = %.3g\n', pm(m), pairNames{q}, r.diff, r.lo, r.hi, r.p);
    end
end
fclose(fid);
save(res_path('exp5_moving_target.mat'), 'p', 'P', 'CI', 'Y', 'names', 'labels', 'kind');

col = [0.11 0.42 0.75; 0.85 0.45 0.10; 0.35 0.35 0.35; 0.13 0.60 0.33];
figure('Color', 'w', 'Position', [100 100 860 500]); hold on;
for s = 1:nS
    h = errorbar(pm, P(:,s)', CI(:,s)', 'o-');
    set(h, 'Color', col(s,:), 'LineWidth', 1.6, 'MarkerSize', 5);
end
grid on; box on; ylim([0 1]); xlim([-0.01 max(pm)+0.01]);
xlabel('probability the person moves in one 20 s step (pMove)');
ylabel('probability the person is found');
title(sprintf('Moving missing person (Markov chain), %s map, N = %d', kind, p.nFixed));
legend(labels, 'Location', 'southwest');
save_fig('fig9_moving_target.png');
end
