function search_app()
% SEARCH_APP  Select, animate and analyse drone search missions.

p = config();
kinds = {'Mixed', 'Open', 'Forest', 'Urban'};
strategyNames = {'Parallel track', 'Probability-based', 'Random walk'};
strategyIds = {'parallel', 'prior', 'random'};

paper = [0.94 0.95 0.92];
white = [1 1 0.99];
ink = [0.10 0.17 0.16];
muted = [0.32 0.38 0.35];
teal = [0.03 0.36 0.34];
attention = [0.57 0.19 0.13];
terrainColors = [0.91 0.89 0.77; 0.64 0.73 0.59; 0.73 0.73 0.72; 0.65 0.79 0.84];
searchedColor = [0.19 0.31 0.30];
contourColor = [0.50 0.18 0.30];
droneColor = [0.13 0.34 0.69];
baseColor = [0.99 0.75 0.23];
foundColor = [0.05 0.45 0.25];

priorContour = [];
playbackDelay = 0.03;
duration = p.tMax*p.dt/60;

fig = uifigure('Name', 'Drone Search & Rescue', 'Color', paper, ...
    'Position', [80 80 1240 760], 'Visible', 'off');
if isprop(fig, 'Theme')
    fig.Theme = 'light';
end
root = grid(fig, {42, 23, '1x'}, {226, '1x'}, paper, [20 16 20 16], 10, 14);
place(label(root, 'Drone Search & Rescue', 28, ink, 'bold'), 1, [1 2]);
place(label(root, 'Watch a simulated search or measure performance across repeated missions.', ...
    14, muted), 2, [1 2]);

setup = place(grid(root, {29, 20, 34, 20, 34, 20, 34, 42, 30, 0, '1x'}, ...
    {'1x', '1x'}, white, [14 14 14 14], 6, 8), 3, 1);
place(label(setup, 'Mission setup', 18, ink, 'bold'), 1, [1 2]);
place(label(setup, 'Terrain', 13, ink), 2, [1 2]);
terrain = place(uidropdown(setup, 'Items', kinds, 'FontSize', 14, ...
    'ValueChangedFcn', @preview), 3, [1 2]);
place(label(setup, 'Search strategy', 13, ink), 4, [1 2]);
strategy = place(uidropdown(setup, 'Items', strategyNames, 'FontSize', 14, ...
    'ValueChangedFcn', @preview), 5, [1 2]);
place(label(setup, sprintf('Drones (1–%d)', p.nMax), 13, ink), 6, 1);
place(label(setup, 'People (1–5)', 13, ink), 6, 2);
fleet = place(uieditfield(setup, 'text', 'Value', '5', 'FontSize', 14), 7, 1);
people = place(uieditfield(setup, 'text', 'Value', '1', 'FontSize', 14), 7, 2);
runButton = place(uibutton(setup, 'Text', 'Start mission', 'FontSize', 13, ...
    'FontWeight', 'bold', 'BackgroundColor', teal, 'FontColor', white, ...
    'ButtonPushedFcn', @run_mission), 8, 1);
flyButton = place(uibutton(setup, 'Text', 'Fly manually', 'FontSize', 13, ...
    'FontWeight', 'bold', 'ButtonPushedFcn', @fly_manual, ...
    'Tooltip', 'Free flight with the keyboard. Not part of the study.'), 8, 2);
advancedButton = place(uibutton(setup, 'Text', 'Show advanced settings', ...
    'FontSize', 13, 'ButtonPushedFcn', @toggle_advanced), 9, [1 2]);
advanced = place(grid(setup, {19, 30, 19, 30}, {'1x', 78}, white, ...
    [0 0 0 0], 5, 6), 10, [1 2]);
advanced.Visible = 'off';
place(label(advanced, 'Random seed', 13, ink), 1, [1 2]);
seed = place(uieditfield(advanced, 'text', 'Value', num2str(p.targetSeed), ...
    'FontSize', 13), 2, 1);
newSeed = place(uibutton(advanced, 'Text', 'New seed', 'ButtonPushedFcn', @fresh_seed), 2, 2);
place(label(advanced, 'Playback delay (s/step)', 13, ink), 3, [1 2]);
speed = place(uieditfield(advanced, 'text', 'Value', num2str(playbackDelay), ...
    'FontSize', 13, 'ValueChangedFcn', @change_speed, ...
    'Tooltip', 'Smaller values play faster. Change during playback.'), 4, [1 2]);
inputMessage = place(label(setup, '', 13, attention, 'normal', 'on'), 11, [1 2]);
inputMessage.VerticalAlignment = 'top';

tabs = place(uitabgroup(root), 3, 2);
missionTab = uitab(tabs, 'Title', 'Mission playback', 'BackgroundColor', paper);
view3dTab = uitab(tabs, 'Title', '3D view', 'BackgroundColor', paper);
analysisTab = uitab(tabs, 'Title', 'Statistical analysis', 'BackgroundColor', paper);
mission = grid(missionTab, {'1x'}, {'1x', 224}, paper, [10 10 10 10], 0, 10);
map = place(grid(mission, {29, 23, '1x', 34, 24, 24, 24}, ...
    {66, 62, '1x', 126}, white, [12 10 12 10], 4, 6), 1, 1);
mapTitle = place(label(map, '', 19, ink, 'bold'), 1, [1 4]);
mapStatus = place(label(map, '', 14, muted), 2, [1 4]);
ax = place(uiaxes(map, 'Color', white, 'XColor', muted, 'YColor', muted, ...
    'FontSize', 11, 'Box', 'on'), 3, [1 4]);
ax.Toolbar.Visible = 'off';
disableDefaultInteractivity(ax);
pauseButton = place(uibutton(map, 'Text', 'Pause', 'Enable', 'off', ...
    'ButtonPushedFcn', @toggle_pause), 4, 1);
stopButton = place(uibutton(map, 'Text', 'Stop', 'Enable', 'off', ...
    'ButtonPushedFcn', @stop_run), 4, 2);
clock = place(label(map, '', 15, ink, 'bold'), 4, 4);
clock.HorizontalAlignment = 'right';
priorToggle = place(uicheckbox(map, 'Text', 'Show likelihood contours', ...
    'Value', true, 'FontSize', 13, 'FontColor', ink, 'ValueChangedFcn', @toggle_prior, ...
    'Tooltip', 'Contours mark likely areas, rather than actual person locations.'), 5, [1 4]);
terrainKey = place(key_axes(map), 6, [1 4]);
for i = 1:4
    key_item(terrainKey, i, {'Open', 'Forest', 'Urban', 'Water'}, ...
        's', terrainColors(i, :), muted);
end
symbolKey = place(grid(map, {'1x'}, repmat({'1x'}, 1, 5), white, [0 0 0 0], 0, 4), 7, [1 4]);
symbolNames = {'Drone', 'Base', 'Not found', 'Found', 'Searched'};
symbolKinds = {'drone', 'base', 'missing', 'found', 'searched'};
symbolColors = [droneColor; baseColor; attention; foundColor; searchedColor];
for i = 1:numel(symbolNames)
    item = place(grid(symbolKey, {'1x'}, {22, '1x'}, white, [0 0 0 0], 0, 3), 1, i);
    iconCell = place(uipanel(item, 'BorderType', 'none', 'BackgroundColor', white), 1, 1);
    iconAxes = uiaxes(iconCell, 'Visible', 'off', 'XLim', [-1.35 1.35], ...
        'YLim', [-1.35 1.35], 'YDir', 'reverse', 'Units', 'normalized', ...
        'PositionConstraint', 'innerposition', 'InnerPosition', [0 0 1 1]);
    iconAxes.Toolbar.Visible = 'off';
    disableDefaultInteractivity(iconAxes);
    draw_symbol(iconAxes, symbolKinds{i}, symbolColors(i, :), ink, white);
    place(label(item, symbolNames{i}, 12, ink), 1, 2);
end

summary = place(grid(mission, {25, 35, 21, 31, 21, 31, 21, 31, 88, '1x'}, ...
    {'1x'}, white, [14 13 14 13], 3, 0), 1, 2);
place(label(summary, 'Mission outcome', 17, ink, 'bold'), 1, 1);
outcomeLabel = place(label(summary, 'No mission yet', 21, ink, 'bold'), 2, 1);
place(label(summary, 'People found', 13, muted), 3, 1);
foundLabel = place(label(summary, '—', 23, ink, 'bold'), 4, 1);
place(label(summary, 'Time to find everyone', 13, muted), 5, 1);
timeLabel = place(label(summary, '—', 23, ink, 'bold'), 6, 1);
place(label(summary, 'Map coverage', 13, muted), 7, 1);
coverageLabel = place(label(summary, '—', 23, ink, 'bold'), 8, 1);
missionSettings = place(label(summary, 'Start a mission to see its outcome here.', ...
    13, muted, 'normal', 'on'), 9, 1);

% 3D view: the same mission replayed in a cuboid world (display only)
s3 = [];
colors3 = struct('terrain', terrainColors, 'contour', contourColor, 'base', baseColor, ...
    'ink', ink, 'missing', attention, 'found', foundColor);
view3d = place(grid(grid(view3dTab, {'1x'}, {'1x'}, paper, [10 10 10 10], 0, 0), ...
    {29, 23, '1x', 34, 34}, {'1x', 92, 92, 92}, white, [12 10 12 10], 4, 6), 1, 1);
view3dTitle = place(label(view3d, '', 19, ink, 'bold'), 1, [1 4]);
hint3dText = ['Drag to rotate, scroll to zoom. Hills, trees, buildings, altitude and the ' ...
    'camera are for display only: the model detects only in the cell below a drone.'];
view3dHint = place(label(view3d, hint3dText, 13, muted), 2, [1 4]);
ax3 = place(uiaxes(view3d, 'Color', white), 3, [1 4]);
ax3.Toolbar.Visible = 'off';
clock3 = place(label(view3d, '', 15, ink, 'bold'), 4, 1);
place(uibutton(view3d, 'Text', 'Oblique', 'ButtonPushedFcn', @(~, ~) camera_view('oblique')), 4, 2);
place(uibutton(view3d, 'Text', 'Top down', 'ButtonPushedFcn', @(~, ~) camera_view('top')), 4, 3);
place(uibutton(view3d, 'Text', 'Low angle', 'ButtonPushedFcn', @(~, ~) camera_view('low')), 4, 4);
cameraRow = place(grid(view3d, {'1x'}, {56, 150, 46, 70, '1x'}, white, [0 0 0 0], 0, 8), 5, [1 4]);
place(label(cameraRow, 'Camera', 13, ink), 1, 1);
cameraMode = place(uidropdown(cameraRow, 'Items', {'Overview', 'Follow drone', 'Drone camera'}, ...
    'FontSize', 13, 'ValueChangedFcn', @(~, ~) camera_follow()), 1, 2);
place(label(cameraRow, 'Drone', 13, ink), 1, 3);
cameraDrone = place(uispinner(cameraRow, 'Limits', [1 p.nMax], 'Value', 1, ...
    'RoundFractionalValues', 'on', 'FontSize', 13, 'ValueChangedFcn', @(~, ~) camera_follow()), 1, 4);

analysis = grid(analysisTab, {34, 34, 36, 28, 44, 25, 34, 25, 34, 88, '1x'}, ...
    {105, 86, 134, 62, '1x'}, white, [24 18 24 18], 4, 8);
place(label(analysis, 'Statistical analysis', 24, ink, 'bold'), 1, [1 5]);
place(label(analysis, 'Repeat the mission with the selected settings to estimate search performance.', ...
    14, muted, 'normal', 'on'), 2, [1 5]);
place(label(analysis, 'Analysis runs', 14, ink), 3, 1);
runs = place(uieditfield(analysis, 'text', 'Value', num2str(p.reps), 'FontSize', 14), 3, 2);
analysisButton = place(uibutton(analysis, 'Text', 'Run analysis', 'FontSize', 14, ...
    'FontWeight', 'bold', 'BackgroundColor', teal, 'FontColor', white, ...
    'ButtonPushedFcn', @run_analysis), 3, 3);
analysisStop = place(uibutton(analysis, 'Text', 'Stop', 'Enable', 'off', ...
    'ButtonPushedFcn', @stop_run), 3, 4);
analysisStatus = place(label(analysis, 'Ready to run', 14, muted), 4, [1 5]);
successLabel = place(label(analysis, '—', 30, ink, 'bold'), 5, [1 5]);
place(label(analysis, 'Missions that found everyone', 14, muted), 6, [1 5]);
intervalLabel = place(label(analysis, '—', 20, ink, 'bold'), 7, [1 3]);
place(label(analysis, '95% confidence interval', 13, muted), 8, [1 3]);
meanFoundLabel = place(label(analysis, '—', 20, ink, 'bold'), 7, [4 5]);
place(label(analysis, 'Mean people found', 13, muted), 8, [4 5]);
meanCoverageLabel = place(label(analysis, '—', 20, ink, 'bold'), 9, [1 3]);
meanCoverageCaption = place(label(analysis, 'Mean map coverage', 13, muted), 10, [1 3]);
meanCoverageCaption.VerticalAlignment = 'top';
analysisSettings = place(label(analysis, '', 13, muted, 'normal', 'on'), 10, [4 5]);
analysisSettings.VerticalAlignment = 'top';

% free-flight sandbox state (keyboard control, outside the simulation rules)
fly = struct('timer', [], 'keys', {{}}, 'x', 0, 'y', 0, 'heading', pi/2, 'clear', 2.6, ...
    'dist', 0, 'cell', [0 0], 'visited', false(p.H, p.W), 'found', false, ...
    'target', [0 0], 'detP', [], 'rs', []);
fig.CloseRequestFcn = @close_app;

preview();
fig.Visible = 'on';

    function toggle_advanced(~, ~)
        expanded = strcmp(advanced.Visible, 'off');
        if expanded
            setup.RowHeight{10} = 113;
            advanced.Visible = 'on';
            advancedButton.Text = 'Hide advanced settings';
        else
            advanced.Visible = 'off';
            setup.RowHeight{10} = 0;
            advancedButton.Text = 'Show advanced settings';
        end
    end

    function preview(~, ~)
        sc = make_scenario(lower(terrain.Value), p.mapSeed, p);
        draw_map(sc);
        mapTitle.Text = sprintf('%s · %s', terrain.Value, strategy.Value);
        view3dTitle.Text = mapTitle.Text;
        mapStatus.Text = sprintf('Terrain preview · %d × %d cells · %g m per cell', ...
            p.H, p.W, p.cellSize);
        set_clock(0);
    end

    function shade = draw_map(sc)
        cla(ax);
        imagesc(ax, sc.terrain);
        colormap(ax, terrainColors);
        clim(ax, [0.5 4.5]);
        axis(ax, 'image');
        set(ax, 'YDir', 'reverse', 'XLim', [-0.2 p.W+1.2], 'YLim', [-0.2 p.H+1.2], ...
            'XTick', 5:5:p.W, 'YTick', 5:5:p.H, 'TickDir', 'out');
        hold(ax, 'on');
        shade = imagesc(ax, repmat(reshape(searchedColor, 1, 1, 3), p.H, p.W));
        shade.AlphaData = zeros(p.H, p.W);
        [~, priorContour] = contour(ax, sc.prior, 4, 'LineColor', contourColor, 'LineWidth', 1.2);
        toggle_prior();
        pad = draw_symbol(ax, 'base', baseColor, ink, white);
        position_symbol(pad, p.base(2), p.base(1), 1.0);
        s3 = scene3d('build', ax3, sc, p, colors3);
        scene3d('prior', s3, priorToggle.Value);
    end

    function toggle_prior(~, ~)
        if isgraphics(priorContour)
            if priorToggle.Value
                priorContour.Visible = 'on';
            else
                priorContour.Visible = 'off';
            end
        end
        if ~isempty(s3)
            scene3d('prior', s3, priorToggle.Value);
        end
    end

    function camera_view(name)
        cameraMode.Value = 'Overview';
        if ~isempty(s3)
            scene3d('view', s3, name);
        end
    end

    function camera_follow()
        if isempty(s3), return; end
        modes = {'overview', 'chase', 'onboard'};
        mode = modes{strcmp(cameraMode.Items, cameraMode.Value)};
        if ~isempty(s3.drones)
            cameraDrone.Value = min(cameraDrone.Value, numel(s3.drones));
        end
        scene3d('camera', s3, mode, cameraDrone.Value);
    end

    function a = key_axes(parent)
        a = uiaxes(parent, 'Visible', 'off', 'XLim', [0 5], 'YLim', [0 1]);
        a.InnerPosition = a.Position;
        a.PositionConstraint = 'outerposition';
        a.Toolbar.Visible = 'off';
        disableDefaultInteractivity(a);
        hold(a, 'on');
    end

    function key_item(a, index, names, marker, face, edge)
        x = (index-1)*5/numel(names) + 0.09;
        plot(a, x, 0.5, 'Marker', marker, 'LineStyle', 'none', 'MarkerSize', 8, ...
            'MarkerFaceColor', face, 'MarkerEdgeColor', edge, 'LineWidth', 1.3);
        text(a, x+0.15, 0.5, names{index}, 'FontSize', 11, 'Color', ink);
    end

    function set_clock(step)
        clock.Text = sprintf('%.1f / %g min', step*p.dt/60, duration);
        clock3.Text = clock.Text;
    end

    function change_speed(~, ~)
        value = str2double(speed.Value);
        if ~isfinite(value) || value < 0
            speed.Value = num2str(playbackDelay);
            inputMessage.Text = 'Speed unchanged. Enter a nonnegative playback delay.';
        else
            playbackDelay = value;
            inputMessage.Text = '';
        end
    end

    function fresh_seed(~, ~)
        rng('shuffle');
        seed.Value = sprintf('%.0f', randi(2^31 - 1));
    end

    function [sc, strat, n, nPeople, description] = settings()
        n = str2double(fleet.Value);
        nPeople = str2double(people.Value);
        seedValue = str2double(seed.Value);
        if ~isfinite(n) || n ~= fix(n) || n < 1 || n > p.nMax
            error('Enter a whole number of drones between 1 and %d.', p.nMax);
        end
        if ~isfinite(nPeople) || nPeople ~= fix(nPeople) || nPeople < 1 || nPeople > 5
            error('Enter a whole number of people between 1 and 5.');
        end
        if ~isfinite(seedValue) || seedValue ~= fix(seedValue) || seedValue < 0 || seedValue > 2^32 - 1
            error('Enter a whole-number seed between 0 and 4294967295.');
        end
        sc = make_scenario(lower(terrain.Value), p.mapSeed, p);
        strat = strategyIds{strcmp(strategyNames, strategy.Value)};
        rng(seedValue, 'twister');
        description = sprintf('%s · %s\nDrones: %d  /  People: %d\nSeed: %.0f', ...
            terrain.Value, strategy.Value, n, nPeople, seedValue);
    end

    function set_busy(mode)
        idle = strcmp(mode, 'idle');
        playing = strcmp(mode, 'playback');
        analysing = strcmp(mode, 'analysis');
        locked = {terrain, strategy, fleet, people, seed, newSeed, runs, runButton, analysisButton};
        for controlIndex = 1:numel(locked)
            control = locked{controlIndex};
            control.Enable = matlab.lang.OnOffSwitchState(idle);
        end
        flyButton.Enable = matlab.lang.OnOffSwitchState(idle || strcmp(mode, 'manual'));
        speed.Enable = matlab.lang.OnOffSwitchState(idle || playing);
        pauseButton.Enable = matlab.lang.OnOffSwitchState(playing);
        stopButton.Enable = matlab.lang.OnOffSwitchState(playing);
        analysisStop.Enable = matlab.lang.OnOffSwitchState(analysing);
        pauseButton.Text = 'Pause';
        setappdata(fig, 'stopRequested', false);
        setappdata(fig, 'paused', false);
    end

    function fly_manual(~, ~)
        % Free-flight sandbox: one drone flown with the keyboard over the same
        % terrain. It ignores the search strategies and is never part of any result.
        if ~isempty(fly.timer)
            stop_flying('Flight ended');
            return;
        end
        inputMessage.Text = '';
        seedValue = str2double(seed.Value);
        if ~isfinite(seedValue) || seedValue ~= fix(seedValue) || seedValue < 0 || seedValue > 2^32 - 1
            inputMessage.Text = 'Enter a whole-number seed between 0 and 4294967295.';
            return;
        end
        sc = make_scenario(lower(terrain.Value), p.mapSeed, p);
        fly.rs = RandStream('mt19937ar', 'Seed', seedValue);   % private: rng untouched
        idx = find(cumsum(sc.prior(:)) >= rand(fly.rs), 1);
        [tr, tc] = ind2sub([p.H p.W], idx);
        fly.target = [tr tc]; fly.detP = sc.detP;
        draw_map(sc);
        s3 = scene3d('fleet', s3, 1, fly.target);
        scene3d('person', s3, 1, 'hidden');
        fly.x = p.base(2) - 0.5; fly.y = p.H - p.base(1) + 0.5;
        fly.heading = pi/2; fly.clear = 2.6; fly.dist = 0; fly.keys = {};
        fly.cell = [0 0]; fly.visited = false(p.H, p.W); fly.found = false;
        tabs.SelectedTab = view3dTab;
        cameraMode.Value = 'Follow drone'; cameraDrone.Value = 1;
        camera_follow();
        view3dTitle.Text = sprintf('Free flight · %s · not part of the study', terrain.Value);
        view3dHint.Text = ['W/S or ↑/↓ fly forward/back · A/D or ←/→ turn · R/F climb/descend · ' ...
            'hold Shift for speed · Esc stops. Click the view if keys stop working.'];
        set_busy('manual');
        flyButton.Text = 'Stop flying';
        fig.WindowKeyPressFcn = @key_down;
        fig.WindowKeyReleaseFcn = @key_up;
        fly.timer = timer('ExecutionMode', 'fixedRate', 'Period', 0.04, ...
            'BusyMode', 'drop', 'TimerFcn', @(~, ~) manual_tick());
        start(fly.timer);
        focus(fig);
    end

    function manual_tick()
        try
            dt = 0.04;
            held = @(names) any(ismember(fly.keys, names));
            forward = held({'w', 'uparrow'}) - held({'s', 'downarrow'});
            turn = held({'a', 'leftarrow'}) - held({'d', 'rightarrow'});
            climb = held({'r', 'pageup'}) - held({'f', 'pagedown'});
            flySpeed = 3 + 3*held({'shift'});            % cells per second
            fly.heading = fly.heading + 1.8*turn*dt;
            dir = [cos(fly.heading) sin(fly.heading)];
            stepXY = forward*flySpeed*dt*dir;
            fly.x = min(max(fly.x + stepXY(1), 0.01), p.W - 0.01);
            fly.y = min(max(fly.y + stepXY(2), 0.01), p.H - 0.01);
            fly.clear = min(max(fly.clear + 2*climb*dt, 0.8), 6);
            fly.dist = fly.dist + norm(stepXY);
            cellNow = [min(max(p.H - floor(fly.y), 1), p.H), min(floor(fly.x) + 1, p.W)];
            if any(cellNow ~= fly.cell)
                fly.cell = cellNow;
                fly.visited(cellNow(1), cellNow(2)) = true;
                % same detection law as the model, rolled once per pass over the cell
                if ~fly.found && isequal(cellNow, fly.target) ...
                        && rand(fly.rs) < fly.detP(cellNow(1), cellNow(2))
                    fly.found = true;
                    scene3d('person', s3, 1, 'found');
                end
            end
            scene3d('place', s3, 1, fly.x, fly.y, fly.clear, dir);
            status = 'searching';
            if fly.found, status = 'person found'; end
            clock3.Text = sprintf('Free flight · %.1f min at model speed · %.1f%% of cells seen · %s', ...
                fly.dist*p.dt/60, 100*mean(fly.visited(:)), status);
            drawnow limitrate;
        catch err
            stop_flying(['Flight stopped: ' err.message]);
        end
    end

    function key_down(~, event)
        if strcmp(event.Key, 'escape')
            stop_flying('Flight ended');
        elseif ~any(strcmp(fly.keys, event.Key))
            fly.keys{end+1} = event.Key;
        end
    end

    function key_up(~, event)
        fly.keys(strcmp(fly.keys, event.Key)) = [];
    end

    function stop_flying(message)
        if ~isempty(fly.timer)
            stop(fly.timer); delete(fly.timer);
            fly.timer = [];
        end
        if ~isgraphics(fig), return; end
        fig.WindowKeyPressFcn = '';
        fig.WindowKeyReleaseFcn = '';
        fly.keys = {};
        view3dHint.Text = hint3dText;
        if ~fly.found, scene3d('person', s3, 1, 'missing'); end
        flyButton.Text = 'Fly manually';
        set_busy('idle');
        clock3.Text = sprintf('%s · %.1f min at model speed · %.1f%% of cells seen', ...
            message, fly.dist*p.dt/60, 100*mean(fly.visited(:)));
    end

    function close_app(~, ~)
        if ~isempty(fly.timer)
            stop(fly.timer); delete(fly.timer);
            fly.timer = [];
        end
        delete(fig);
    end

    function stop_run(source, ~)
        setappdata(fig, 'stopRequested', true);
        source.Enable = 'off';
        if source == analysisStop
            analysisStatus.Text = 'Stopping analysis…';
        else
            mapStatus.Text = 'Stopping playback…';
            pauseButton.Enable = 'off';
        end
    end

    function toggle_pause(~, ~)
        paused = ~getappdata(fig, 'paused');
        setappdata(fig, 'paused', paused);
        if paused
            pauseButton.Text = 'Resume';
            mapStatus.Text = 'Playback paused';
        else
            pauseButton.Text = 'Pause';
            mapStatus.Text = 'Search in progress';
        end
    end

    function run_mission(~, ~)
        if tabs.SelectedTab ~= view3dTab
            tabs.SelectedTab = missionTab;
        end
        inputMessage.Text = '';
        try
            delay = str2double(speed.Value);
            if ~isfinite(delay) || delay < 0
                error('Enter a nonnegative playback delay in seconds.');
            end
            [sc, strat, n, nPeople, description] = settings();
            playbackDelay = delay;
        catch err
            inputMessage.Text = err.message;
            return;
        end
        set_busy('playback');
        try
            mapTitle.Text = sprintf('%s · %s', terrain.Value, strategy.Value);
            view3dTitle.Text = mapTitle.Text;
            mapStatus.Text = 'Preparing simulation…';
            outcomeLabel.Text = 'In progress';
            missionSettings.Text = description;
            foundLabel.Text = sprintf('0 / %d', nPeople);
            timeLabel.Text = '—';
            coverageLabel.Text = '—';
            set_clock(0);
            shade = draw_map(sc);
            drawnow;
            if ~isgraphics(fig), return; end
            [res, trace] = simulate_once(sc, strat, n, p, [], nPeople);
            drones = gobjects(n, 1);
            for droneIndex = 1:n
                drones(droneIndex) = draw_symbol(ax, 'drone', droneColor, ink, white);
                drones(droneIndex).Visible = 'off';
            end
            undiscovered = gobjects(nPeople, 1);
            discovered = gobjects(nPeople, 1);
            for personIndex = 1:nPeople
                undiscovered(personIndex) = draw_symbol(ax, 'missing', attention, ink, white);
                discovered(personIndex) = draw_symbol(ax, 'found', foundColor, ink, white);
                target = trace.targets(personIndex, :);
                position_symbol(undiscovered(personIndex), target(2), target(1), 1.1);
                position_symbol(discovered(personIndex), target(2), target(1), 1.1);
                discovered(personIndex).Visible = 'off';
            end
            s3 = scene3d('fleet', s3, n, trace.targets);
            camera_follow();
            visited = false(p.H, p.W);
            for t = 1:p.tMax
                if ~isgraphics(fig), return; end
                while getappdata(fig, 'paused') && ~getappdata(fig, 'stopRequested')
                    pause(0.05);
                    if ~isgraphics(fig), return; end
                end
                if getappdata(fig, 'stopRequested'), break; end
                visited(sub2ind([p.H p.W], trace.rows(t, :), trace.cols(t, :))) = true;
                shade.AlphaData = 0.30 * double(visited);
                for droneIndex = 1:n
                    position_symbol(drones(droneIndex), trace.cols(t, droneIndex), ...
                        trace.rows(t, droneIndex), 1.0);
                end
                if t == 1, set(drones, 'Visible', 'on'); end
                foundNow = ~isnan(res.timesFound) & res.timesFound <= t;
                justFound = res.timesFound == t;
                set(undiscovered(justFound), 'Visible', 'off');
                set(discovered(justFound), 'Visible', 'on');
                scene3d('step', s3, trace, t, foundNow);
                foundLabel.Text = sprintf('%d / %d', nnz(foundNow), nPeople);
                coverageLabel.Text = sprintf('%.1f%%', 100*mean(visited(:)));
                set_clock(t);
                if all(foundNow)
                    outcomeLabel.Text = 'All found';
                    timeLabel.Text = sprintf('%.1f min', res.tFound*p.dt/60);
                    mapStatus.Text = 'All found · continuing to measure coverage';
                else
                    mapStatus.Text = 'Search in progress';
                end
                drawnow;
                if ~isgraphics(fig), return; end
                if playbackDelay > 0, pause(playbackDelay); end
            end
            if ~isgraphics(fig), return; end
            if getappdata(fig, 'stopRequested')
                outcomeLabel.Text = 'Stopped early';
                mapStatus.Text = 'Playback stopped · showing progress so far';
            else
                if ~res.found
                    outcomeLabel.Text = 'Not all found';
                    timeLabel.Text = 'Not reached';
                end
                coverageLabel.Text = sprintf('%.1f%%', 100*res.coverage);
                mapStatus.Text = 'Mission complete';
            end
            set_busy('idle');
        catch err
            if ~isgraphics(fig), return; end
            set_busy('idle');
            outcomeLabel.Text = 'Unable to finish';
            mapStatus.Text = 'Mission interrupted';
            inputMessage.Text = err.message;
        end
    end

    function run_analysis(~, ~)
        inputMessage.Text = '';
        try
            count = str2double(runs.Value);
            if ~isfinite(count) || count ~= fix(count) || count < 1 || count > 100000
                error('Enter a whole number of analysis runs between 1 and 100000.');
            end
            [sc, strat, n, nPeople, description] = settings();
        catch err
            inputMessage.Text = err.message;
            return;
        end
        set_busy('analysis');
        try
            successLabel.Text = '—';
            intervalLabel.Text = '—';
            meanFoundLabel.Text = '—';
            meanCoverageLabel.Text = '—';
            analysisSettings.Text = description;
            analysisStatus.Text = sprintf('Running · 0 / %d missions', count);
            drawnow;
            hits = 0; coverage = 0; peopleFound = 0; completed = 0;
            updateEvery = max(1, ceil(count/100));
            for k = 1:count
                if ~isgraphics(fig), return; end
                if getappdata(fig, 'stopRequested'), break; end
                res = simulate_once(sc, strat, n, p, [], nPeople);
                hits = hits + res.found;
                coverage = coverage + res.coverage;
                peopleFound = peopleFound + res.foundCount;
                completed = k;
                if mod(k, updateEvery) == 0 || k == count
                    analysisStatus.Text = sprintf('Running · %d / %d missions', k, count);
                    drawnow;
                end
            end
            if ~isgraphics(fig), return; end
            if completed < count
                analysisStatus.Text = sprintf('Stopped early · %d / %d missions', completed, count);
            else
                [prob, ~, lo, hi] = wilson_ci(hits, count);
                successLabel.Text = sprintf('%.1f%%  (%d / %d)', 100*prob, hits, count);
                intervalLabel.Text = sprintf('%.1f–%.1f%%', 100*lo, 100*hi);
                meanFoundLabel.Text = sprintf('%.1f / %d', peopleFound/count, nPeople);
                meanCoverageLabel.Text = sprintf('%.1f%%', 100*coverage/count);
                analysisStatus.Text = sprintf('Complete · %d missions', count);
            end
            set_busy('idle');
        catch err
            if ~isgraphics(fig), return; end
            set_busy('idle');
            analysisStatus.Text = 'Analysis interrupted';
            inputMessage.Text = err.message;
        end
    end
end

function symbol = draw_symbol(ax, kind, color, ink, white)
symbol = hgtransform('Parent', ax, 'Tag', kind, 'HitTest', 'off');
angles = linspace(0, 2*pi, 25).';
circleX = cos(angles);
circleY = sin(angles);
switch kind
    case 'drone'
        line('Parent', symbol, 'XData', [-0.68 0.68 NaN -0.68 0.68], ...
            'YData', [-0.63 0.63 NaN 0.63 -0.63], 'Color', color, 'LineWidth', 1.5);
        patch('Parent', symbol, 'XData', 0.27*circleX + [-0.68 0.68 -0.68 0.68], ...
            'YData', 0.27*circleY + [-0.63 -0.63 0.63 0.63], ...
            'FaceColor', white, 'EdgeColor', color, 'LineWidth', 1);
        patch('Parent', symbol, 'XData', [-0.24 0 0.24 0.24 0 -0.24], ...
            'YData', [-0.25 -0.43 -0.25 0.25 0.38 0.25], ...
            'FaceColor', color, 'EdgeColor', white, 'LineWidth', 0.75);
    case 'base'
        patch('Parent', symbol, 'XData', [-0.90 -0.63 0.63 0.90 0.90 0.63 -0.63 -0.90], ...
            'YData', [-0.63 -0.90 -0.90 -0.63 0.63 0.90 0.90 0.63], ...
            'FaceColor', color, 'EdgeColor', ink, 'LineWidth', 1);
        line('Parent', symbol, 'XData', [-0.34 -0.34 NaN 0.34 0.34 NaN -0.34 0.34], ...
            'YData', [-0.45 0.45 NaN -0.45 0.45 NaN 0 0], 'Color', ink, 'LineWidth', 1.4);
    case {'missing', 'found'}
        fill = white;
        edge = color;
        outlineWidth = 1;
        if strcmp(kind, 'found')
            fill = color;
            edge = white;
            outlineWidth = 0.5;
        end
        patch('Parent', symbol, 'XData', 0.23*circleX, 'YData', 0.23*circleY-0.71, ...
            'FaceColor', fill, 'EdgeColor', edge, 'LineWidth', outlineWidth);
        patch('Parent', symbol, ...
            'XData', [-0.25 0.25 0.64 0.49 0.25 0.28 0.07 0 -0.07 -0.28 -0.25 -0.49 -0.64], ...
            'YData', [-0.36 -0.36 0.08 0.25 0.02 0.89 0.89 0.41 0.89 0.89 0.02 0.25 0.08], ...
            'FaceColor', fill, 'EdgeColor', edge, 'LineWidth', outlineWidth);
        if strcmp(kind, 'found')
            patch('Parent', symbol, 'XData', 0.36*circleX+0.70, 'YData', 0.36*circleY-0.51, ...
                'FaceColor', color, 'EdgeColor', white, 'LineWidth', 0.75);
            line('Parent', symbol, 'XData', [0.51 0.66 0.88], ...
                'YData', [-0.51 -0.34 -0.67], 'Color', white, 'LineWidth', 1);
        end
    case 'searched'
        patch('Parent', symbol, 'XData', [-0.61 0.61 0.61 -0.61], ...
            'YData', [-0.61 -0.61 0.61 0.61], 'FaceColor', color, 'EdgeColor', 'none');
end
end

function position_symbol(symbol, column, row, scale)
transform = diag([scale scale 1 1]);
transform(1:2, 4) = [column; row];
symbol.Matrix = transform;
end

function g = grid(parent, rows, columns, color, padding, rowGap, columnGap)
g = uigridlayout(parent, 'RowHeight', rows, 'ColumnWidth', columns, ...
    'BackgroundColor', color, 'Padding', padding, ...
    'RowSpacing', rowGap, 'ColumnSpacing', columnGap);
end

function component = place(component, row, column)
component.Layout.Row = row;
component.Layout.Column = column;
end

function h = label(parent, caption, size, color, weight, wrap)
if nargin < 5, weight = 'normal'; end
if nargin < 6, wrap = 'off'; end
h = uilabel(parent, 'Text', caption, 'FontSize', size, 'FontColor', color, ...
    'FontWeight', weight, 'WordWrap', wrap);
end
