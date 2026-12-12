function out = check_ode(nUav, reps, kind)
% CHECK_ODE  Simulation vs a differential-equation model (Lesson 5).
%
% Koopman's random-search law is a first-order ODE, the same form as the
% "infected fraction" equations of the epidemic models:
%
%       dP/dt = lambda * (1 - P),   lambda = N * p_det / A
%
% P(t) is the probability the person has been found by step t, N drones,
% A = H*W cells, p_det the one-pass detection probability.  Because p_det
% depends on terrain, the model is a system of four ODEs, one per terrain
% class k, mixed by the prior mass pi_k of that class:
%
%       dP_k/dt = (N * p_k / A) * (1 - P_k),    P(t) = sum_k pi_k P_k(t)
%
% Solved with ode45 and compared with the simulated cumulative detection
% curve of
%   'uniform'  -- every drone at a uniformly random cell each step: exactly
%                 Koopman's assumption, so the curves MUST agree
%                 (verification of simulation vs mathematical model);
%   'random'   -- the random-walk baseline: same effort, but each drone
%                 re-searches the neighbourhood it just left, so it should
%                 fall BELOW the ODE;
%   'parallel' -- systematic sweep, should lie ABOVE the ODE (Koopman: a
%                 planned search beats random search).
%
% Pass rule: the whole uniform-search curve lies inside the simultaneous 95%
% DKW band around the ODE solution (dotted lines in the figure).
%
% Output: figures/fig10_ode_check.png, results/exp7_ode_check.csv

p = ext_config();
if nargin < 1 || isempty(nUav), nUav = 10;      end
if nargin < 2 || isempty(reps), reps = 1000;    end   % uniform search is cheap; 1000 runs -> band +/-0.043
if nargin < 3 || isempty(kind), kind = 'mixed'; end
sc = make_scenario(kind, p.mapSeed, p);
A = p.H * p.W;  T = p.tMax;

% ---- ODE ------------------------------------------------------------------
pk  = 1 - exp(-p.sweepW * p.terrainMult);          % one-pass p per class
pik = zeros(1, 4);
for k = 1:4, pik(k) = sum(sc.prior(sc.terrain == k)); end
lam = nUav * pk / A;
[tt, Y] = ode45(@(t, y) lam(:) .* (1 - y), [0 T], zeros(4, 1));
Pode = interp1(tt, Y * pik(:), 1:T);
Pexact = 1 - ((1 - pk(:)/A) .^ (nUav * (1:T)))' * pik(:);   % discrete-time solution
Pexact = Pexact';

% ---- simulation -----------------------------------------------------------
rng(p.targetSeed, 'twister');
cdf = cumsum(sc.prior(:));
tg = arrayfun(@(x) find(cdf >= x, 1), rand(reps, 1));
strats = {'uniform', 'random', 'parallel'};
labels = {'Uniform random search (sim)', 'Random walk (sim)', 'Parallel track (sim)'};
F = zeros(numel(strats), T);  HW = F;
for s = 1:numel(strats)
    rng(p.targetSeed + 10 + s, 'twister');
    tf = inf(reps, 1);
    for k = 1:reps
        r = simulate_ext(sc, strats{s}, nUav, p, tg(k));
        if r.found, tf(k) = r.tFound; end
    end
    for t = 1:T
        [F(s,t), HW(s,t)] = wilson_ci(sum(tf <= t), reps);
    end
end

% A detection curve is a whole CDF, and neighbouring points are strongly
% correlated: if the estimate is a little high at minute 40 it is also high at
% minute 41.  A pointwise 95% band is therefore the wrong yardstick for the whole
% curve.  The right one is a simultaneous band for an empirical CDF, the
% Dvoretzky-Kiefer-Wolfowitz (DKW) inequality:
%     P( max_t |F_n(t) - F(t)| > eps ) <= 2 exp(-2 n eps^2)
% so with 95% confidence the whole simulated curve lies within
%     eps = sqrt( ln(2/0.05) / (2n) )   of the true curve.
eps95  = sqrt(log(2/0.05) / (2*reps));
dev    = max(abs(F(1,:) - Pode));
inside = mean(abs(F(1,:) - Pode) <= HW(1,:));
fprintf('ODE check (%s map, N = %d, %d reps)\n', kind, nUav, reps);
fprintf('  ode45 vs discrete exact solution: max diff %.2e\n', max(abs(Pode - Pexact)));
fprintf('  uniform search vs ODE: max |diff| over the whole curve = %.3f\n', dev);
fprintf('  simultaneous 95%% band (DKW) for %d reps: +/- %.3f\n', reps, eps95);
fprintf('  (for reference: inside the pointwise band at %.0f%% of steps)\n', 100*inside);
fprintf('  at t = %d: ODE %.3f | uniform %.3f | random walk %.3f | parallel %.3f\n', ...
        T, Pode(end), F(1,end), F(2,end), F(3,end));
pass = dev <= eps95;
if pass
    fprintf('[PASS] simulation agrees with the ODE where the ODE assumptions hold\n');
else
    fprintf('[FAIL] uniform search differs from the ODE by more than sampling noise\n');
end

fid = fopen(res_path('exp7_ode_check.csv'), 'w');
fprintf(fid, 'step,ode,uniform,uniform_ci,random,random_ci,parallel,parallel_ci\n');
fprintf(fid, '%d,%.5f,%.5f,%.5f,%.5f,%.5f,%.5f,%.5f\n', [1:T; Pode; F(1,:); HW(1,:); F(2,:); HW(2,:); F(3,:); HW(3,:)]);
fclose(fid);

figure('Color', 'w', 'Position', [100 100 860 500]); hold on;
col = [0.13 0.60 0.33; 0.35 0.35 0.35; 0.11 0.42 0.75];
minutes = (1:T) * p.dt / 60;
for s = 1:numel(strats)
    fill([minutes fliplr(minutes)], [F(s,:)-HW(s,:) fliplr(F(s,:)+HW(s,:))], col(s,:), ...
         'FaceAlpha', 0.15, 'EdgeColor', 'none');
end
hs = zeros(1, 4);
for s = 1:numel(strats)
    hs(s) = plot(minutes, F(s,:), '-', 'Color', col(s,:), 'LineWidth', 1.6);
end
hs(4) = plot(minutes, Pode, 'k--', 'LineWidth', 2);
plot(minutes, Pode + eps95, 'k:', minutes, Pode - eps95, 'k:');
grid on; box on; ylim([0 1]);
xlabel('mission time (minutes)'); ylabel('probability the person has been found');
title(sprintf('Simulation vs ODE  dP/dt = \\lambda(1-P)   (%s map, N = %d)', kind, nUav));
legend(hs, [labels, {'ODE (ode45), Koopman random search'}], 'Location', 'northwest');
save_fig('fig10_ode_check.png');

out.dev = dev;  out.eps95 = eps95;  out.pass = pass;  out.inside = inside;  out.F = F;  out.Pode = Pode;
end
