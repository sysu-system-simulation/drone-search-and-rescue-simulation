function P = target_chain(sc, p, pMove)
% TARGET_CHAIN  One-step transition matrix of the missing person's position.
%
% State space: the H*W grid cells (linear index).  The chain is
%   * time-homogeneous: P does not change during the mission;
%   * memoryless: the next cell depends only on the current cell
%     ("no after-effect", Lesson 3-2).
%
%   P(i,i) = 1 - pMove                       (stay)
%   P(i,j) = pMove * a(j) / sum_{k in N(i)} a(k)   for j an 8-neighbour of i
%
% a(j) is the terrain attractiveness of cell j (p.moveAttract), so a walker
% drifts into cover and almost never into water.  Every row sums to 1.
%
% The matrix is sparse (at most 9 non-zeros per row), so the state
% probability vector can be propagated exactly with a(n+1) = a(n) * P.

if nargin < 3 || isempty(pMove), pMove = p.pMove; end
H = p.H;  W = p.W;  n = H*W;
attract = p.moveAttract(sc.terrain);

I = zeros(9*n, 1);  J = I;  V = I;  k = 0;
for c = 1:W
    for r = 1:H
        i = sub2ind([H W], r, c);
        nb = [];  wt = [];
        for dr = -1:1
            for dc = -1:1
                if dr == 0 && dc == 0, continue; end
                rr = r + dr;  cc = c + dc;
                if rr < 1 || rr > H || cc < 1 || cc > W, continue; end
                j = sub2ind([H W], rr, cc);
                nb(end+1) = j;          %#ok<AGROW>
                wt(end+1) = attract(j); %#ok<AGROW>
            end
        end
        wt = pMove * wt / sum(wt);
        m = numel(nb) + 1;
        I(k+1:k+m) = i;
        J(k+1:k+m) = [i nb];
        V(k+1:k+m) = [1 - pMove, wt];
        k = k + m;
    end
end
P = sparse(I(1:k), J(1:k), V(1:k), n, n);
end
