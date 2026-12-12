function traj = target_path(P, startIdx, T)
% TARGET_PATH  Simulate one trajectory of the Markov chain P.
%
% Each step draws the next state by the discrete inverse-transform method of
% Lesson 3-1: build the cumulative distribution of row P(state,:) and pick the
% first state whose cumulative probability reaches a U(0,1) number.
%
% traj(t) is the person's cell during step t; traj(1) = startIdx.

Pt = P.';                 % columns of a sparse matrix are fast to read
traj = zeros(T, 1);
s = startIdx;
traj(1) = s;
for t = 2:T
    [nb, ~, pr] = find(Pt(:, s));
    s = nb(find(cumsum(pr) >= rand(), 1));
    if isempty(s), s = nb(end); end      % guards round-off when rand ~ 1
    traj(t) = s;
end
end
