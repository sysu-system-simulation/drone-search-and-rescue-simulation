function f = res_path(fname)
% RES_PATH  Full path of a file in ../results (created if missing).
here = fileparts(mfilename('fullpath'));
d = fullfile(here, '..', 'results');
if ~exist(d, 'dir'), mkdir(d); end
f = fullfile(d, fname);
end
