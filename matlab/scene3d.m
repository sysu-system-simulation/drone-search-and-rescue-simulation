function s = scene3d(action, varargin)
% SCENE3D  Realistic-looking 3D replay layer for search_app (display only).
%   s = scene3d('build',  ax, sc, p, colors)     hills, trees, buildings, lakes
%   s = scene3d('fleet',  s, n, targets)         add n drones and the people
%       scene3d('step',   s, trace, t, foundNow)  move drones to step t of a mission
%       scene3d('place',  s, k, x, y, clear, dir) put drone k at (x, y), clear above ground
%       scene3d('person', s, j, state)            'hidden', 'missing' or 'found'
%       scene3d('view',   s, name)                overview preset: oblique, top, low
%       scene3d('camera', s, mode, k)             'overview', 'chase' or 'onboard' on drone k
%       scene3d('prior',  s, show)                show or hide likelihood contours
%   z = scene3d('ground', s, x, y)                terrain height under (x, y)
%
% Everything drawn here is cosmetic. The model has no elevation, altitude or
% camera: terrain only scales the sweep width, and a drone detects the person
% only in the cell it is over. The scene uses its own random stream so it never
% changes the global stream that simulate_once draws from.

switch action
    case 'build',  s = build(varargin{:});
    case 'fleet',  s = fleet(varargin{:});
    case 'step',   step(varargin{:}); s = [];
    case 'place',  place(varargin{:}); s = [];
    case 'person', person(varargin{:}); s = [];
    case 'view',   set_view(varargin{:}); s = [];
    case 'camera', set_camera(varargin{:}); s = [];
    case 'prior',  show_prior(varargin{:}); s = [];
    case 'ground', s = ground(varargin{:});
    otherwise, error('scene3d: unknown action "%s".', action);
end
end

% ---------------------------------------------------------------- terrain --
function s = build(ax, sc, p, colors)
cla(ax, 'reset');
ax.Toolbar.Visible = 'off';
hold(ax, 'on');
H = p.H; W = p.W;
rs = RandStream('mt19937ar', 'Seed', p.mapSeed + 50);   % private: leaves rng untouched
s = struct('ax', ax, 'H', H, 'W', W, 'clear', 2.8, 'sky', gobjects(1), 'far', gobjects(1), 'colors', colors, ...
    'drones', gobjects(0), 'trails', gobjects(0), 'missing', gobjects(0), 'found', gobjects(0));

% ---- elevation: fractal hills, graded city, lake basins (vertical scale exaggerated)
[gx, gy] = meshgrid(0:0.25:W, 0:0.25:H);
gz = 1.0*fnoise(rs, size(gx), 4) + 0.5*fnoise(rs, size(gx), 8) ...
   + 0.25*fnoise(rs, size(gx), 16) + 0.12*fnoise(rs, size(gx), 32);
gz = 2.6*(gz - min(gz(:)))/(max(gz(:)) - min(gz(:)));
code = cell_code(sc.terrain, gx, gy, H, W);
urban = blur(double(code == 3), 9);
if any(code(:) == 3)
    gz = gz.*(1 - 0.85*urban) + 0.85*urban*mean(gz(code == 3));
end
wet = blur(double(code == 4), 7);
s.level = NaN; s.lakeBox = [];
if any(code(:) == 4)
    s.level = mean(gz(code == 4)) - 0.15;
    gz = gz - wet.*max(gz - (s.level - 0.3), 0);           % carve the basin
    [r, c] = find(wet > 0);
    s.lakeBox = [min(gx(1, c)) max(gx(1, c)) min(gy(r, 1)) max(gy(r, 1))];
end
edge = min(1, min(min(gx, W - gx), min(gy, H - gy))/3);  % land eases down to the horizon plane
z0 = min(gz(:));
gz = z0 + (gz - z0).*edge.^0.7;
s.gx = gx; s.gy = gy; s.gz = gz;

% ---- ground texture, painted procedurally (25 px per cell, rows = +y)
res = 25; nx = W*res; ny = H*res;
[px, py] = meshgrid(((1:nx) - 0.5)/res, ((1:ny) - 0.5)/res);
fine = fnoise(rs, [ny nx], 120); mid = fnoise(rs, [ny nx], 30); big = fnoise(rs, [ny nx], 6);
jx = px + 0.35*(fnoise(rs, [ny nx], 20) - 0.5); jy = py + 0.35*(fnoise(rs, [ny nx], 20) - 0.5);
cls = cell_code(sc.terrain, jx, jy, H, W);                 % ragged natural edges
cityCls = cell_code(sc.terrain, px, py, H, W) == 3;        % straight city blocks
cls(cityCls) = 3; cls(~cityCls & cls == 3) = 1;
t = 0.5*fine + 0.3*mid + 0.2*big;
tex = mixc([0.40 0.52 0.22], [0.60 0.66 0.32], t);                            % grass
dirt = min(max((big - 0.68)/0.08, 0), 1).*min(max((mid - 0.5)/0.08, 0), 1);
tex = paint(tex, dirt, mixc([0.50 0.43 0.28], [0.62 0.54 0.37], fine));
tex = paint(tex, cls == 2, mixc([0.16 0.24 0.10], [0.30 0.33 0.16], t));     % forest floor
lot = mod(px, 1) > 0.10 & mod(px, 1) < 0.90 & mod(py, 1) > 0.10 & mod(py, 1) < 0.90;
tex = paint(tex, cls == 3, mixc([0.27 0.27 0.28], [0.34 0.34 0.35], fine));  % asphalt
tex = paint(tex, cls == 3 & lot, mixc([0.52 0.51 0.48], [0.62 0.61 0.58], fine)); % lots
dash = cls == 3 & ~lot & abs(mod(px + 0.5, 1) - 0.5) < 0.012 & mod(py*4, 1) < 0.5;
tex = paint(tex, dash, repmat(reshape([0.85 0.80 0.55], 1, 1, 3), [ny nx]));                % lane marks
wpx = blur(double(cls == 4), 9);
tex = paint(tex, wpx > 0.04 & wpx <= 0.55, mixc([0.70 0.64 0.46], [0.82 0.76 0.58], fine)); % sand
tex = paint(tex, wpx > 0.55, mixc([0.30 0.30 0.22], [0.38 0.36 0.27], fine));               % lake bed
surface(ax, gx, gy, gz, min(max(tex, 0), 1), 'EdgeColor', 'none', 'FaceColor', 'texturemap', ...
    'FaceLighting', 'gouraud', 'AmbientStrength', 0.5, 'DiffuseStrength', 0.75, ...
    'SpecularStrength', 0.04, 'HitTest', 'off');

% ---- water: one rippled, glossy sheet over the lake area
if ~isnan(s.level)
    b = s.lakeBox;
    [wx, wy] = meshgrid(linspace(b(1), b(2), 60), linspace(b(3), b(4), 60));
    wz = s.level + 0.012*sin(5*wx + 3*wy) + 0.008*cos(7*wy - 2*wx);
    wa = 0.9*(interp2(gx, gy, wet, wx, wy) > 0.3);
    surface(ax, wx, wy, wz, 'FaceColor', [0.16 0.38 0.52], 'EdgeColor', 'none', ...
        'AlphaData', wa, 'AlphaDataMapping', 'none', 'FaceAlpha', 'interp', 'FaceLighting', 'gouraud', 'AmbientStrength', 0.45, ...
        'DiffuseStrength', 0.5, 'SpecularStrength', 0.9, 'SpecularExponent', 40, ...
        'SpecularColorReflectance', 0.2, 'HitTest', 'off');
end

% ---- vegetation: layered conifers in forest, a few broadleaf trees in the open
[V, F, C] = deal(zeros(0, 3));
[ri, ci] = find(sc.terrain == 2);
for q = 1:numel(ri)
    for k = 1:2
        x = ci(q) - 1 + 0.12 + 0.76*rand(rs); y = H - ri(q) + 0.12 + 0.76*rand(rs);
        [V, F, C] = conifer(V, F, C, x, y, ground(s, x, y), 0.8 + 0.5*rand(rs), rs);
    end
end
[ri, ci] = find(sc.terrain == 1);
pick = rand(rs, numel(ri), 1) < 0.05;
for q = find(pick)'
    x = ci(q) - 1 + 0.2 + 0.6*rand(rs); y = H - ri(q) + 0.2 + 0.6*rand(rs);
    [V, F, C] = broadleaf(V, F, C, x, y, ground(s, x, y), 0.8 + 0.4*rand(rs), rs);
end
if ~isempty(F)
    patch(ax, 'Vertices', V, 'Faces', F, 'FaceVertexCData', C, 'FaceColor', 'flat', ...
        'EdgeColor', 'none', 'FaceLighting', 'flat', 'AmbientStrength', 0.45, ...
        'DiffuseStrength', 0.75, 'SpecularStrength', 0, 'HitTest', 'off');
end

% ---- city: buildings with windows, taller towards the centre of the urban area
[ri, ci] = find(sc.terrain == 3);
if ~isempty(ri)
    cx = mean(ci); cy = mean(ri);
    walls = [0.74 0.72 0.68; 0.80 0.74 0.62; 0.62 0.38 0.30; 0.55 0.60 0.66; 0.86 0.85 0.82];
    [BV, BF, BC, WV, WF, WC] = deal(zeros(0, 3), zeros(0, 4), zeros(0, 3), ...
        zeros(0, 3), zeros(0, 4), zeros(0, 3));
    for q = 1:numel(ri)
        d2 = (ri(q) - cy)^2 + (ci(q) - cx)^2;
        h = 0.35 + 2.4*exp(-d2/(2*5^2))*(0.4 + 0.6*rand(rs)) + 0.35*rand(rs);
        m = 0.14 + 0.06*rand(rs);
        x0 = ci(q) - 1 + m; x1 = ci(q) - m; y0 = H - ri(q) + m; y1 = H - ri(q) + 1 - m;
        z0 = ground(s, (x0 + x1)/2, (y0 + y1)/2) - 0.05;
        wc = walls(randi(rs, size(walls, 1)), :) .* (0.92 + 0.12*rand(rs));
        [BV, BF, BC] = add_box(BV, BF, BC, [x0 x1 y0 y1 z0 z0 + h], wc, [0.30 0.30 0.31]);
        [WV, WF, WC] = windows(WV, WF, WC, [x0 x1 y0 y1 z0 z0 + h], rs);
    end
    patch(ax, 'Vertices', BV, 'Faces', BF, 'FaceVertexCData', min(BC, 1), 'FaceColor', 'flat', ...
        'EdgeColor', 'none', 'FaceLighting', 'flat', 'AmbientStrength', 0.5, ...
        'DiffuseStrength', 0.7, 'SpecularStrength', 0.05, 'HitTest', 'off');
    patch(ax, 'Vertices', WV, 'Faces', WF, 'FaceVertexCData', WC, 'FaceColor', 'flat', ...
        'EdgeColor', 'none', 'FaceLighting', 'flat', 'AmbientStrength', 0.6, ...
        'DiffuseStrength', 0.4, 'SpecularStrength', 0.6, 'HitTest', 'off');
end

% ---- likelihood contours draped on the ground
cm = contourc((1:W) - 0.5, (1:H) - 0.5, flipud(sc.prior), 4);
lx = []; ly = []; i = 1;
while i < size(cm, 2)
    n = cm(2, i);
    lx = [lx, cm(1, i+1:i+n), NaN]; ly = [ly, cm(2, i+1:i+n), NaN]; %#ok<AGROW>
    i = i + n + 1;
end
s.contour = plot3(ax, lx, ly, ground(s, lx, ly) + 0.06, '-', 'Color', colors.contour, ...
    'LineWidth', 1.4, 'HitTest', 'off');

% ---- helipad at the base
b = xy(s, p.base(1), p.base(2)); s.base = b;
bz = ground(s, b(1), b(2)) + 0.04;
th = linspace(0, 2*pi, 32);
patch(ax, b(1) + 0.6*cos(th), b(2) + 0.6*sin(th), bz*ones(size(th)), [0.32 0.33 0.35], ...
    'EdgeColor', colors.base, 'LineWidth', 2, 'FaceLighting', 'none', 'HitTest', 'off');
text(ax, b(1), b(2), bz + 0.05, 'H', 'FontWeight', 'bold', 'FontSize', 12, ...
    'HorizontalAlignment', 'center', 'Color', colors.base, 'HitTest', 'off');

% ---- sky dome and distant land, shown only in the drone cameras
[sx, sy, sz] = sphere(40);
sz = max(sz, -0.05);
c0 = [W H]/2; R = 70;
grad = max(sz, 0);
skyC = cat(3, 0.86 - 0.50*grad, 0.91 - 0.34*grad, 0.96 - 0.10*grad);
s.sky = surface(ax, c0(1) + R*sx, c0(2) + R*sy, R*0.6*sz, skyC, 'EdgeColor', 'none', ...
    'FaceColor', 'interp', 'FaceLighting', 'none', 'Visible', 'off', 'HitTest', 'off');
s.far = patch(ax, c0(1) + R*[-1 1 1 -1], c0(2) + R*[-1 -1 1 1], (min(gz(:)) - 0.01)*[1 1 1 1], ...
    [0.48 0.58 0.27], 'EdgeColor', 'none', 'FaceLighting', 'none', 'Visible', 'off', 'HitTest', 'off');

light(ax, 'Style', 'infinite', 'Position', [-0.55 -0.8 0.9], 'Color', [1 0.97 0.9]);
axis(ax, 'equal');
set(ax, 'XColor', 'none', 'YColor', 'none', 'ZColor', 'none', 'Color', 'none', ...
    'XGrid', 'off', 'YGrid', 'off', 'ZGrid', 'off', 'Clipping', 'off');
ax.XLim = [-1 W+1]; ax.YLim = [-1 H+1]; ax.ZLim = [-0.5 9];
camproj(ax, 'perspective');
setappdata(ax, 'scene3dCam', struct('mode', 'overview', 'k', 1, 'pos', [], 'tgt', [], 'preset', 'oblique'));
set_view(s, 'oblique');
end

function n = fnoise(rs, sz, cells)
% smooth value noise in [0, 1] on an sz grid, with about `cells` features across
k = max(2, round(cells)) + 1;
g = rand(rs, k, k);
[xq, yq] = meshgrid(linspace(1, k, sz(2)), linspace(1, k, sz(1)));
n = interp2(g, xq, yq, 'cubic');
n = (n - min(n(:)))/(max(n(:)) - min(n(:)) + eps);
end

function b = blur(m, w)
k = ones(w)/w^2;
b = conv2(m, k, 'same');
end

function c = mixc(a, b, t)
c = cat(3, a(1) + (b(1) - a(1))*t, a(2) + (b(2) - a(2))*t, a(3) + (b(3) - a(3))*t);
end

function tex = paint(tex, w, src)
% blend src over tex with weight w in [0, 1] (a logical mask is a hard edge)
w = repmat(double(w), [1 1 3]);
tex = tex.*(1 - w) + src.*w;
end

function [V, F, C] = conifer(V, F, C, x, y, z0, scale, rs)
seg = 6; a = (0:seg-1)'*2*pi/seg + rand(rs)*pi;
n0 = size(V, 1);
tr = 0.035*scale; th = 0.16*scale;                    % trunk
ring0 = [x + tr*cos(a), y + tr*sin(a), z0*ones(seg, 1)];
ring1 = [x + tr*cos(a), y + tr*sin(a), (z0 + th)*ones(seg, 1)];
V = [V; ring0; ring1];
j = (1:seg)'; jn = [2:seg 1]';
F = [F; n0 + [j jn seg + jn]; n0 + [j seg + jn seg + j]];
C = [C; repmat([0.35 0.24 0.15], 2*seg, 1)];
green = [0.10 0.27 0.12] .* (0.8 + 0.45*rand(rs));
base = z0 + 0.10*scale; r = 0.30*scale;
for layer = 1:3                                       % three stacked cones
    h = (0.50 - 0.08*layer)*scale;
    n0 = size(V, 1);
    V = [V; x + r*cos(a), y + r*sin(a), base*ones(seg, 1); x, y, base + h]; %#ok<AGROW>
    F = [F; n0 + [j jn (seg + 1)*ones(seg, 1)]]; %#ok<AGROW>
    C = [C; repmat(green*(0.9 + 0.1*layer), seg, 1)]; %#ok<AGROW>
    base = base + 0.55*h; r = 0.72*r;
end
end

function [V, F, C] = broadleaf(V, F, C, x, y, z0, scale, rs)
[V, F, C] = conifer_trunk(V, F, C, x, y, z0, 0.04*scale, 0.35*scale);
[sx, sy, sz] = sphere(7);
fv = surf2patch(sx, sy, sz, 'triangles');
r = 0.32*scale;
n0 = size(V, 1);
V = [V; x + r*fv.vertices(:, 1), y + r*fv.vertices(:, 2), z0 + 0.45*scale + 0.8*r*fv.vertices(:, 3)];
F = [F; n0 + fv.faces];
C = [C; repmat([0.25 0.42 0.15] .* (0.85 + 0.3*rand(rs)), size(fv.faces, 1), 1)];
end

function [V, F, C] = conifer_trunk(V, F, C, x, y, z0, tr, th)
seg = 6; a = (0:seg-1)'*2*pi/seg;
n0 = size(V, 1);
V = [V; x + tr*cos(a), y + tr*sin(a), z0*ones(seg, 1); x + tr*cos(a), y + tr*sin(a), (z0 + th)*ones(seg, 1)];
j = (1:seg)'; jn = [2:seg 1]';
F = [F; n0 + [j jn seg + jn]; n0 + [j seg + jn seg + j]];
C = [C; repmat([0.35 0.24 0.15], 2*seg, 1)];
end

function [V, F, C] = add_box(V, F, C, b, wall, roof)
n0 = size(V, 1);
V = [V; b(1) b(3) b(5); b(2) b(3) b(5); b(2) b(4) b(5); b(1) b(4) b(5); ...
        b(1) b(3) b(6); b(2) b(3) b(6); b(2) b(4) b(6); b(1) b(4) b(6)];
F = [F; n0 + [1 2 6 5; 2 3 7 6; 3 4 8 7; 4 1 5 8; 5 6 7 8]];
C = [C; repmat(wall, 4, 1); roof];
end

function [V, F, C] = windows(V, F, C, b, rs)
% rows of window panes on all four walls, set just off the wall
fl = 0.15; ww = 0.09; wh = 0.07; off = 0.004;
floors = floor((b(6) - b(5) - 0.08)/fl);
glass = [0.20 0.27 0.36]; lit = [0.62 0.70 0.78];
faces = {[b(1) b(2) b(3) b(3)], [0 -1]; [b(2) b(2) b(3) b(4)], [1 0]; ...
         [b(1) b(2) b(4) b(4)], [0 1]; [b(1) b(1) b(3) b(4)], [-1 0]};
for f = 1:4
    e = faces{f, 1}; nrm = faces{f, 2};
    along = [e(2) - e(1), e(4) - e(3)]; L = norm(along); u = along/L;
    nw = max(1, floor((L - 0.06)/(ww + 0.07)));
    gap = (L - nw*ww)/(nw + 1);
    for fi = 1:floors
        z = b(5) + 0.08 + (fi - 1)*fl;
        for wi = 1:nw
            s0 = gap + (wi - 1)*(ww + gap);
            p0 = [e(1), e(3)] + u*s0 + nrm*off; p1 = p0 + u*ww;
            n0 = size(V, 1);
            V = [V; p0 z; p1 z; p1 z + wh; p0 z + wh]; %#ok<AGROW>
            F = [F; n0 + (1:4)]; %#ok<AGROW>
            if rand(rs) < 0.25, C = [C; lit]; else, C = [C; glass]; end %#ok<AGROW>
        end
    end
end
end

function code = cell_code(terrain, gx, gy, H, W)
col = min(max(floor(gx) + 1, 1), W);
row = min(max(H - floor(gy), 1), H);
code = terrain(sub2ind([H W], row, col));
end

function z = ground(s, x, y)
z = interp2(s.gx, s.gy, s.gz, min(max(x, 0), s.W), min(max(y, 0), s.H));
end

% ----------------------------------------------------------------- drones --
function s = fleet(s, n, targets)
ax = s.ax;
delete([s.drones; s.trails; s.missing; s.found]);
s.drones = gobjects(n, 1); s.trails = gobjects(n, 1);
arm = 0.6; t = linspace(0, 2*pi, 15);
rx = 0.28*cos(t); ry = 0.28*sin(t);
z0 = ground(s, s.base(1), s.base(2)) + s.clear;
for k = 1:n
    c = hsv2rgb([(k-1)/max(n, 1) 0.75 0.85]);
    if n == 1, c = [0.95 0.45 0.10]; end
    g = hgtransform(ax, 'HitTest', 'off');
    line(g, [-arm arm NaN -arm arm], [-arm arm NaN arm -arm], [0 0 NaN 0 0], ...
        'Color', s.colors.ink, 'LineWidth', 2.5);
    for corner = [-1 1; 1 1; 1 -1; -1 -1]'
        patch(g, 'XData', rx + corner(1)*arm, 'YData', ry + corner(2)*arm, ...
            'ZData', zeros(size(rx)), 'FaceColor', c, 'EdgeColor', 'none', ...
            'FaceAlpha', 0.85, 'FaceLighting', 'none');
    end
    patch(g, 'XData', [0.75 0.35 0.35], 'YData', [0 0.18 -0.18], 'ZData', [0 0 0], ...
        'FaceColor', c, 'EdgeColor', s.colors.ink, 'FaceLighting', 'none');
    g.UserData = struct('pos', [s.base z0], 'heading', [0 1]);
    g.Matrix = pose(g.UserData);
    s.drones(k) = g;
    s.trails(k) = plot3(ax, s.base(1), s.base(2), z0, '-', 'Color', [c 0.8], ...
        'LineWidth', 1.1, 'HitTest', 'off');
end
m = size(targets, 1);
s.missing = gobjects(m, 1); s.found = gobjects(m, 1);
for j = 1:m
    q = xy(s, targets(j, 1), targets(j, 2)); z = ground(s, q(1), q(2));
    s.missing(j) = plot3(ax, [q(1) q(1)], [q(2) q(2)], z + [0 1.0], '-o', ...
        'MarkerIndices', 2, 'MarkerSize', 10, 'LineWidth', 2, 'Color', s.colors.missing, ...
        'MarkerFaceColor', [1 1 1], 'HitTest', 'off');
    s.found(j) = plot3(ax, [q(1) q(1)], [q(2) q(2)], z + [0 1.0], '-o', ...
        'MarkerIndices', 2, 'MarkerSize', 10, 'LineWidth', 2, 'Color', s.colors.found, ...
        'MarkerFaceColor', s.colors.found, 'Visible', 'off', 'HitTest', 'off');
end
cam = getappdata(ax, 'scene3dCam');
cam.k = min(cam.k, n); cam.pos = []; cam.tgt = [];
setappdata(ax, 'scene3dCam', cam);
apply_camera(s, true);
end

function step(s, trace, t, foundNow)
for k = 1:numel(s.drones)
    q = xy(s, trace.rows(t, k), trace.cols(t, k));
    u = s.drones(k).UserData; d = q - u.pos(1:2); h = u.heading;
    if any(d)
        h = 0.5*h + 0.5*d/norm(d);              % smooth turns at the end of each track
        if any(h), h = h/norm(h); else, h = u.heading; end
    end
    move(s, k, q, s.clear, h);
end
set(s.missing(foundNow), 'Visible', 'off');
set(s.found(foundNow), 'Visible', 'on');
apply_camera(s, false);
end

function place(s, k, x, y, clearance, dir)
move(s, k, [x y], clearance, dir);
apply_camera(s, false);
end

function move(s, k, q, clearance, dir)
g = s.drones(k); u = g.UserData;
u.pos = [q ground(s, q(1), q(2)) + clearance];
u.heading = dir;
g.UserData = u; g.Matrix = pose(u);
tr = s.trails(k);
tr.XData(end+1) = u.pos(1); tr.YData(end+1) = u.pos(2); tr.ZData(end+1) = u.pos(3);
end

function person(s, j, state)
s.missing(j).Visible = matlab.lang.OnOffSwitchState(strcmp(state, 'missing'));
s.found(j).Visible = matlab.lang.OnOffSwitchState(strcmp(state, 'found'));
end

% ----------------------------------------------------------------- camera --
function set_view(s, name)
cam = getappdata(s.ax, 'scene3dCam');
cam.mode = 'overview'; cam.preset = name;
setappdata(s.ax, 'scene3dCam', cam);
apply_camera(s, true);
end

function set_camera(s, mode, k)
cam = getappdata(s.ax, 'scene3dCam');
cam.mode = mode;
if nargin > 2 && ~isempty(k), cam.k = k; end
cam.pos = []; cam.tgt = [];
setappdata(s.ax, 'scene3dCam', cam);
apply_camera(s, true);
end

function apply_camera(s, jump)
ax = s.ax;
cam = getappdata(ax, 'scene3dCam');
n = numel(s.drones);
if strcmp(cam.mode, 'overview') || n == 0
    if ~jump, return; end                       % leave the user's own rotation alone
    if n > 0, set(s.drones, 'Visible', 'on'); end
    ax.Color = 'none';                          % no sky box around the map
    set([s.sky s.far], 'Visible', 'off');
    set(ax, 'CameraPositionMode', 'auto', 'CameraTargetMode', 'auto', ...
        'CameraViewAngleMode', 'auto', 'CameraUpVectorMode', 'auto');
    switch cam.preset
        case 'top', view(ax, 0, 90);
        case 'low', view(ax, -40, 18);
        otherwise,  view(ax, -32, 38);
    end
    ax.Interactions = [rotateInteraction zoomInteraction];
    return;
end
k = min(max(cam.k, 1), n);
set(s.drones, 'Visible', 'on');
u = s.drones(k).UserData;
dir = [u.heading 0];
if strcmp(cam.mode, 'onboard')
    pos = u.pos + [0 0 -0.15];
    tgt = pos + 5*dir + [0 0 -2.2];             % looking forward and about 24° down
    va = 64;
    s.drones(k).Visible = 'off';                % the camera is on this drone
else
    pos = u.pos - 4.5*dir + [0 0 2.4];          % chase: behind and above
    tgt = u.pos + 2*dir + [0 0 -0.8];
    va = 48;
end
if ~jump && ~isempty(cam.pos)
    pos = 0.55*cam.pos + 0.45*pos;              % ease the camera between updates
    tgt = 0.55*cam.tgt + 0.45*tgt;
end
cam.pos = pos; cam.tgt = tgt;
setappdata(ax, 'scene3dCam', cam);
ax.Interactions = [];
set([s.sky s.far], 'Visible', 'on');            % sky dome behind the drone cameras
set(ax, 'CameraPosition', pos, 'CameraTarget', tgt, 'CameraUpVector', [0 0 1], ...
    'CameraViewAngle', va);
end

function show_prior(s, show)
if isfield(s, 'contour') && isgraphics(s.contour)
    s.contour.Visible = matlab.lang.OnOffSwitchState(show);
end
end

function M = pose(u)
M = makehgtform('translate', u.pos, 'zrotate', atan2(u.heading(2), u.heading(1)));
end

function q = xy(s, row, col)
q = [col - 0.5, s.H - row + 0.5];
end
