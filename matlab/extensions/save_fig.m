function save_fig(fname)
% SAVE_FIG  Style and export the current figure to ../figures/fname.
here   = fileparts(mfilename('fullpath'));
figDir = fullfile(here, '..', 'figures');
if ~exist(figDir, 'dir'), mkdir(figDir); end
try, style_figure(); catch, end          % style_figure uses MATLAB-only syntax
% Hide the interactive axes toolbar so exportgraphics does not warn that the
% image "displays axes toolbar" (cosmetic; the saved PNG is unaffected).
axs = findall(gcf, 'Type', 'axes');
for a = 1:numel(axs)
    try, axs(a).Toolbar.Visible = 'off'; catch, end
end
out = fullfile(figDir, fname);
if exist('exportgraphics', 'file') || exist('exportgraphics', 'builtin')
    exportgraphics(gcf, out, 'Resolution', 300);
else
    print(gcf, out, '-dpng', '-r200');    % Octave fallback
end
fprintf('Saved: figures/%s\n', fname);
end
