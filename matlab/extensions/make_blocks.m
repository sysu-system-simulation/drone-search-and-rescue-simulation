function B = make_blocks(H, W, b)
% MAKE_BLOCKS  The b x b search blocks used by the belief-map strategy.
%   B.paths{k} : lawn-mower path over block k (same sweep as rank_blocks)
%   B.start(k,:) : first cell of that path
%   B.member   : (H*W) x K sparse 0/1 matrix, cell -> block
% With it, the belief mass of every block is one product: B.member' * belief.

K = 0;  B.paths = {};  B.start = [];
rows = [];  cols = [];
for r0 = 1:b:H
    for c0 = 1:b:W
        r1 = min(r0 + b - 1, H);  c1 = min(c0 + b - 1, W);
        K = K + 1;
        B.paths{K}   = boustrophedon(r0, r1, c0, c1);
        B.start(K,:) = [r0 c0];
        [rr, cc] = ndgrid(r0:r1, c0:c1);
        idx = sub2ind([H W], rr(:), cc(:));
        rows = [rows; idx];             %#ok<AGROW>
        cols = [cols; K*ones(numel(idx),1)]; %#ok<AGROW>
    end
end
B.member = sparse(rows, cols, 1, H*W, K);
B.K = K;
end
