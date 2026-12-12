function r = paired_test(a, b, z)
% PAIRED_TEST  Compare two strategies run on the SAME replications.
%
% a, b : 0/1 outcome of each replication (found / not found), where
%        replication k of a and of b used the same target (common random
%        numbers).  Because the samples are paired, the right comparison is
%        on the per-replication difference d_k = a_k - b_k, not on whether
%        two separate confidence intervals overlap.
%
% Returns
%   r.diff     : P(a) - P(b)
%   r.lo, r.hi : 95% CI of the paired difference (normal approximation)
%   r.p        : exact McNemar p-value (two-sided).  Only discordant pairs
%                (a found, b not; or b found, a not) carry information.
%   r.n10, r.n01 : discordant counts
%   r.vrf      : variance-reduction factor of common random numbers,
%                Var(unpaired difference) / Var(paired difference).
%                vrf = 3 means CRN bought the precision of 3x more runs.
%
% The McNemar p-value uses the binomial CDF through betainc, so no
% Statistics Toolbox is needed.

if nargin < 3 || isempty(z), z = 1.96; end
a = logical(a(:));  b = logical(b(:));
n = numel(a);
n10 = sum(a & ~b);   n01 = sum(~a & b);
pa = mean(a);  pb = mean(b);
r.diff = pa - pb;
varPaired = (n10 + n01 - (n10 - n01)^2 / n) / n^2;
se = sqrt(max(varPaired, 0));
r.lo = r.diff - z*se;   r.hi = r.diff + z*se;
m = n10 + n01;  k = min(n10, n01);
if m == 0
    r.p = 1;
elseif k >= m
    r.p = 1;
else
    r.p = min(1, 2 * betainc(0.5, m - k, k + 1));   % 2 * P(Bin(m,0.5) <= k)
end
varUnpaired = (pa*(1-pa) + pb*(1-pb)) / n;
r.vrf = varUnpaired / max(varPaired, eps);
r.n10 = n10;  r.n01 = n01;  r.se = se;
end
