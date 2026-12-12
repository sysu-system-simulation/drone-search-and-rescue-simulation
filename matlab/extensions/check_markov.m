function out = check_markov(kind, M, pMove)
% CHECK_MARKOV  Validate the moving-person Markov chain against theory.
%
% Lesson 3-2 gives the exact state probabilities of a Markov chain:
%       a(n) = a(0) * P^n       (basic equation a(n+1) = a(n) P)
% Here a(0) is the search prior (the person's position at the start) and P
% is the transition matrix from target_chain.  The simulation instead draws
% M independent trajectories with target_path (Lesson 3-1 inverse
% transform) and counts where they are.
%
% If the simulation is right, the simulated histogram at step n differs from
% the exact a(n) only by sampling noise.  The check compares the total
% variation distance TV = 0.5 * sum |a_sim - a_exact| with the TV that pure
% sampling noise produces (M draws straight from a(n), 20 repeats).
%
% Output: figures/fig6_markov_check.png, results/exp6_markov_check.csv

if nargin < 1 || isempty(kind),  kind  = 'mixed'; end
if nargin < 2 || isempty(M),     M     = 20000;   end
p = ext_config();
if nargin < 3 || isempty(pMove), pMove = 0.10;    end   % faster than baseline: a harder test

sc = make_scenario(kind, p.mapSeed, p);
P  = target_chain(sc, p, pMove);
n  = p.H * p.W;
T  = p.tMax;
checkpts = [1 50 100 200 300];

% ---- exact: a(n) = a(0) P^n --------------------------------------------
a = sc.prior(:)';
exact = zeros(numel(checkpts), n);
for t = 1:T
    if t > 1, a = a * P; end
    k = find(checkpts == t);
    if ~isempty(k), exact(k,:) = a; end
end

% ---- simulated: M trajectories ------------------------------------------
rng(p.walkSeed, 'twister');
cdf = cumsum(sc.prior(:));
pos = zeros(M, numel(checkpts));
for m = 1:M
    s = find(cdf >= rand(), 1);
    tr = target_path(P, s, T);
    pos(m,:) = tr(checkpts)';
end

TV = zeros(numel(checkpts), 1);  TVnoise = TV;  TVnoiseHi = TV;
rng(p.walkSeed + 1, 'twister');
for k = 1:numel(checkpts)
    simH = accumarray(pos(:,k), 1, [n 1])' / M;
    TV(k) = 0.5 * sum(abs(simH - exact(k,:)));
    c2 = cumsum(exact(k,:));
    tvs = zeros(20,1);
    for rep = 1:20
        c2(end) = 1;
        idx = interp1([0 c2], 0:n, rand(M,1), 'next');   % inverse transform
        tvs(rep) = 0.5 * sum(abs(accumarray(idx, 1, [n 1])'/M - exact(k,:)));
    end
    TVnoise(k)   = mean(tvs);
    TVnoiseHi(k) = max(tvs);
end
spread = 0.5 * sum(abs(exact(end,:) - exact(1,:)));   % how far a(n) moved

% ---- power check on 4 x 4-cell blocks -------------------------------------
% At single-cell level 20,000 walkers over 1,600 cells leave a lot of sampling
% noise (TV about 0.10), so a wrong chain could hide inside it.  Summing into
% 4 x 4-cell blocks (100 blocks) cuts the noise several-fold.  At that level
% the check must also be able to FAIL: the simulated walkers at step 300 are
% compared with the WRONG answer a(0) (a person who never moved), and that
% comparison has to fall outside the noise band.
bs = 4;
blk = @(v) reshape(sum(sum(reshape(reshape(v, p.H, p.W), bs, p.H/bs, bs, p.W/bs), 1), 3), [], 1)';
simEndH = accumarray(pos(:,end), 1, [n 1])' / M;
tvBlk      = 0.5 * sum(abs(blk(simEndH) - blk(exact(end,:))));
tvBlkWrong = 0.5 * sum(abs(blk(simEndH) - blk(exact(1,:))));
rng(p.walkSeed + 2, 'twister');
c2 = cumsum(exact(end,:));  c2(end) = 1;
tvs = zeros(20, 1);
for rep = 1:20
    idx = interp1([0 c2], 0:n, rand(M,1), 'next');
    tvs(rep) = 0.5 * sum(abs(blk(accumarray(idx, 1, [n 1])'/M) - blk(exact(end,:))));
end
blkNoiseHi = max(tvs);

fprintf('Markov-chain check (%s map, pMove = %.2f, %d trajectories)\n', kind, pMove, M);
fprintf('Cell level (1,600 cells):\n');
fprintf('%6s %12s %14s %14s\n', 'step', 'TV sim', 'TV noise mean', 'TV noise max');
for k = 1:numel(checkpts)
    fprintf('%6d %12.4f %14.4f %14.4f\n', checkpts(k), TV(k), TVnoise(k), TVnoiseHi(k));
end
fprintf('Block level (100 blocks of 4 x 4 cells), step %d:\n', T);
fprintf('  simulated vs exact a(n)         TV = %.4f   (noise max %.4f)\n', tvBlk, blkNoiseHi);
fprintf('  simulated vs a(0), no movement  TV = %.4f   (must be larger: shows the check can fail)\n', tvBlkWrong);
pass  = all(TV <= 1.1 * TVnoiseHi) && tvBlk <= 1.1 * blkNoiseHi;
power = tvBlkWrong > 1.1 * blkNoiseHi;
if pass, fprintf('[PASS] simulated chain matches a(0)P^n within sampling noise\n');
else,    fprintf('[FAIL] simulated chain differs from a(0)P^n\n'); end
if power, fprintf('[PASS] the check rejects the wrong (static) model, so it has power\n');
else,     fprintf('[NOTE] a static person would also pass at this pMove; raise pMove or M\n'); end

tbl = [checkpts' TV TVnoise TVnoiseHi];
fid = fopen(res_path('exp6_markov_check.csv'), 'w');
fprintf(fid, 'step,tv_sim,tv_noise_mean,tv_noise_max\n');
fprintf(fid, '%d,%.6f,%.6f,%.6f\n', tbl');
fclose(fid);

% ---- figure --------------------------------------------------------------
figure('Color', 'w', 'Position', [100 100 1500 380]);
simEnd = accumarray(pos(:,end), 1, [n 1]) / M;
exEnd  = reshape(exact(end,:), p.H, p.W);
cl = [0 max(exEnd(:))];
subplot(1,4,1); imagesc(reshape(exact(1,:), p.H, p.W)); axis image; colorbar;
title('a(0): search prior');
subplot(1,4,2); imagesc(exEnd, cl); axis image; colorbar;
title(sprintf('exact a(%d) = a(0) P^{%d}', T-1, T-1));
subplot(1,4,3); imagesc(reshape(simEnd, p.H, p.W), cl); axis image; colorbar;
title(sprintf('simulated, %d walkers', M));
subplot(1,4,4); hold on; box on; grid on;
plot(1:p.W, sum(reshape(exact(1,:), p.H, p.W), 1), ':', 'Color', [0.5 0.5 0.5], 'LineWidth', 1.5);
plot(1:p.W, sum(exEnd, 1), '-', 'Color', [0.11 0.42 0.75], 'LineWidth', 2);
plot(1:p.W, sum(reshape(simEnd, p.H, p.W), 1), 'o', 'Color', [0.85 0.45 0.10]);
xlabel('column'); ylabel('probability');
legend('a(0)', 'exact a(n)', 'simulated', 'Location', 'best');
title('column marginals');
save_fig('fig6_markov_check.png');

out.TV = TV;  out.TVnoise = TVnoise;  out.pass = pass;  out.power = power;  out.spread = spread;
out.tvBlock = tvBlk;  out.tvBlockWrong = tvBlkWrong;  out.blockNoiseMax = blkNoiseHi;
end
