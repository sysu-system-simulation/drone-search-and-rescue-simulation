function [res, trace] = simulate_ext(sc, strat, nUav, p, tgt, chain)
% SIMULATE_EXT  One mission, extended version of simulate_once.
%
% Same model as simulate_once (same movement, same per-visit detection
% trial, same random-number use), plus:
%
%   * a MOVING target: tgt may be a T x 1 trajectory (cell index per step,
%     from target_path).  A scalar tgt is a static target, exactly as before.
%   * strategy 'belief' (Lesson 6, agent-based simulation, blackboard model):
%     the drones are agents that share one belief map on a blackboard.
%       perceive : each visit that does NOT detect the person is evidence;
%                  Bayes: belief(c) <- belief(c) * (1 - detP(c)), renormalise.
%       predict  : if the person may move, belief <- belief * P each step
%                  (the Markov-chain basic equation a(n+1) = a(n) P).
%       decide   : a drone that finished its block bids for the block with the
%                  highest belief mass per step of effort,
%                     score = mass / (travel steps + sweep steps),
%                  among blocks no other drone currently holds (a simple
%                  contract-net allocation; one block per drone).
%       act      : lawn-mower sweep of that block.
%   * strategy 'uniform': Koopman's idealised random search, each drone is at
%     a uniformly random cell every step.  Used only to verify the ODE model
%     (check_ode.m); it is not a flyable strategy.
%
%   chain : sparse transition matrix from target_chain (needed by 'belief'
%           when the target moves; omit or [] for a static target).
%
% res.found, res.tFound (NaN if not found), res.coverage.
% trace (optional second output, used by search_app for playback):
%   trace.rows, trace.cols : tMax x nUav drone positions
%   trace.target           : tMax x 1 cell index of the person at each step
%   trace.belief           : (H*W) x tMax shared belief after each step
%                            ('belief' strategy only, otherwise empty)

H = p.H;  W = p.W;  nCell = H*W;
if nargin < 6, chain = []; end
traj = tgt(:);
T = numel(traj);                    % 1 = static
moving = T > 1;

isParallel = strcmp(strat, 'parallel');
isPrior    = strcmp(strat, 'prior');
isRandom   = strcmp(strat, 'random');
isBelief   = strcmp(strat, 'belief');
isUniform  = strcmp(strat, 'uniform');

posR = p.base(1) * ones(1, nUav);
posC = p.base(2) * ones(1, nUav);
visited = false(H, W);

if isParallel
    edges = round(linspace(0, H, nUav + 1));
    plans = cell(1, nUav);
    for i = 1:nUav
        r0 = edges(i) + 1;  r1 = max(edges(i+1), r0);
        plans{i} = boustrophedon(r0, r1, 1, W);
    end
    slot = 1:nUav;  ptr = ones(1, nUav);
elseif isPrior
    plans = rank_blocks(sc.prior, p.blockSize);
    nextBlock = 1;  slot = zeros(1, nUav);  ptr = ones(1, nUav);
elseif isBelief
    blk   = make_blocks(H, W, p.blockSize);
    plans = blk.paths;
    sweepLen = cellfun(@(x) size(x, 1), plans);
    belief = sc.prior(:);
    slot = zeros(1, nUav);  ptr = ones(1, nUav);
    if moving && isempty(chain)
        error('simulate_ext: the belief strategy needs the chain for a moving target');
    end
elseif ~(isRandom || isUniform)
    error('simulate_ext: unknown strategy "%s"', strat);
end

found = false;  tFound = NaN;
wantTrace = nargout > 1;
if wantTrace
    trace.rows = zeros(p.tMax, nUav);
    trace.cols = zeros(p.tMax, nUav);
    trace.target = traj(min((1:p.tMax)', T));
    if isBelief, trace.belief = zeros(nCell, p.tMax, 'single'); else, trace.belief = []; end
end

for t = 1:p.tMax
    tc = traj(min(t, T));
    [trr, tcc] = ind2sub([H W], tc);

    if isBelief && moving && t > 1
        belief = (belief' * chain)';               % predict: a(n+1) = a(n) P
    end
    missCells = zeros(1, nUav);

    for i = 1:nUav
        if isRandom
            posR(i) = min(max(posR(i) + randi([-1 1]), 1), H);
            posC(i) = min(max(posC(i) + randi([-1 1]), 1), W);
        elseif isUniform
            posR(i) = randi(H);  posC(i) = randi(W);
        else
            if isPrior && (slot(i) == 0 || ptr(i) > size(plans{slot(i)}, 1))
                slot(i) = nextBlock;
                nextBlock = nextBlock + 1;
                if nextBlock > numel(plans), nextBlock = 1; end
                ptr(i) = 1;
            end
            if isBelief && (slot(i) == 0 || ptr(i) > sweepLen(slot(i)))
                mass  = full(blk.member' * belief)';
                trav  = max(abs(blk.start(:,1)' - posR(i)), abs(blk.start(:,2)' - posC(i)));
                score = mass ./ (trav + sweepLen);
                held  = slot(slot > 0 & (1:nUav) ~= i);
                score(held) = -Inf;
                [~, slot(i)] = max(score);
                ptr(i) = 1;
            end
            if isParallel && ptr(i) > size(plans{i}, 1)
                ptr(i) = 1;
            end
            path = plans{slot(i)};
            gr = path(ptr(i), 1);  gc = path(ptr(i), 2);
            posR(i) = posR(i) + sign(gr - posR(i));
            posC(i) = posC(i) + sign(gc - posC(i));
            if posR(i) == gr && posC(i) == gc
                ptr(i) = ptr(i) + 1;
            end
        end

        visited(posR(i), posC(i)) = true;
        if ~found && posR(i) == trr && posC(i) == tcc && rand() < sc.detP(tc)
            found = true;  tFound = t;
        end
        missCells(i) = sub2ind([H W], posR(i), posC(i));
        if wantTrace
            trace.rows(t, i) = posR(i);
            trace.cols(t, i) = posC(i);
        end
    end

    if isBelief && ~found                           % perceive: Bayes update
        for i = 1:nUav
            c = missCells(i);
            belief(c) = belief(c) * (1 - sc.detP(c));
        end
        belief = belief / sum(belief);
    end
    if wantTrace && isBelief
        trace.belief(:, t) = belief;
    end
end

res.found = found;
res.tFound = tFound;
res.coverage = mean(visited(:));
end
