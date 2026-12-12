function plot_terrain4()
% PLOT_TERRAIN4  Figure 11: the four strategies on the four terrains.
%
% Same layout as fig2, with the belief-map agents added.  Reads the
% replication outcomes saved by run_experiment4 (results/exp4_belief.mat),
% so nothing is re-simulated.  A star above a green bar marks a significant
% paired difference between the agents and the probability-based strategy
% (McNemar, Holm-corrected over the four terrains, family-wise 5%).
%
% Output: figures/fig11_terrain_four.png

S = load(res_path('exp4_belief.mat'), 'YT', 'Nstar', 'labels');
YT = S.YT;  labels = S.labels;
[nT, nS, reps] = size(YT);
terrainNames = {'Open', 'Forest', 'Urban', 'Mixed'};

P = mean(YT, 3);  LO = zeros(nT, nS);  HI = LO;
for t = 1:nT
    for s = 1:nS
        [~, ~, LO(t,s), HI(t,s)] = wilson_ci(sum(YT(t,s,:)), reps);
    end
end

% paired test agents (4) vs probability-based (2), Holm over the terrains
pv = zeros(1, nT);  dd = pv;
for t = 1:nT
    r = paired_test(squeeze(YT(t,4,:)), squeeze(YT(t,2,:)));
    pv(t) = r.p;  dd(t) = r.diff;
end
[ps, order] = sort(pv);
holm = false(1, nT);
for k = 1:nT
    if ps(k) <= 0.05 / (nT - k + 1), holm(order(k)) = true; else, break; end
end

figure('Color', 'w', 'Position', [100 100 960 500]);
hb = bar(1:nT, P, 'grouped');  hold on;
col = [0.11 0.42 0.75; 0.85 0.45 0.10; 0.35 0.35 0.35; 0.13 0.60 0.33];
for s = 1:nS
    set(hb(s), 'FaceColor', col(s,:));
    try
        x = hb(s).XEndPoints;                       % MATLAB R2019b+: exact bar centres
    catch
        x = (1:nT) + (s - (nS+1)/2) * 0.8 / nS;     % fallback (Octave)
    end
    he = errorbar(x, P(:,s)', P(:,s)' - LO(:,s)', HI(:,s)' - P(:,s)', 'k.');
    set(he, 'LineWidth', 1);
    if s == 4
        for t = find(holm)
            text(x(t), HI(t,s) + 0.03, '*', 'HorizontalAlignment', 'center', 'FontSize', 16);
        end
    end
end
set(gca, 'XTick', 1:nT, 'XTickLabel', terrainNames);
grid on;  box on;  ylim([0 1.05]);
ylabel('probability the target is found');
title(sprintf('Four strategies across terrains (each at its own N*, %d reps)', reps));
legend(labels, 'Location', 'northeastoutside');
save_fig('fig11_terrain_four.png');

fprintf('Agents minus probability-based, paired:\n');
for t = 1:nT
    fprintf('  %-7s %+.3f   McNemar p = %.4f   significant after Holm: %d\n', ...
        terrainNames{t}, dd(t), pv(t), holm(t));
end
end
