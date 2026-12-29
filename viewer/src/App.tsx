import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SIM_CONFIG,
  type MapType,
  type SearchStrategy,
  makeScenario,
  runMission,
} from './sim/model';
import {
  type CameraMode,
  type ManualTelemetry,
  Mission3DViewport,
} from './scene/Mission3DViewport';
import { MissionDock } from './components/MissionDock';
import { SplitMap, type MapLayout } from './components/GridMap2D';
import { StatisticsView } from './components/StatisticsView';

type ActiveTab = 'mission3d' | 'statistics';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'mission3d', label: '3D Mission' },
  { id: 'statistics', label: 'Statistics' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('mission3d');

  // Mission setup, defaults as in matlab/search_app.m
  const [mapType, setMapType] = useState<MapType>('mixed');
  const [strategy, setStrategy] = useState<SearchStrategy>('parallel');
  const [numDrones, setNumDrones] = useState<number>(5);
  const [sweepScale, setSweepScale] = useState<number>(1);
  const [targetCount, setTargetCount] = useState<number>(1);
  const [seed, setSeed] = useState<number>(SIM_CONFIG.targetSeed);

  // Playback & 3D Display Controls (start at step 36 so active trails & drones are immediately visible)
  const [currentStep, setCurrentStep] = useState<number>(36);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(2);
  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [followDroneIdx, setFollowDroneIdx] = useState<number>(0);
  const [showContours, setShowContours] = useState<boolean>(true);
  const [revealTargets, setRevealTargets] = useState<boolean>(false);
  const [mapLayout, setMapLayout] = useState<MapLayout>('corner');
  const [mapWidthPct, setMapWidthPct] = useState<number>(0.42);
  const [manualFlight, setManualFlight] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const [manualTelemetry, setManualTelemetry] = useState<ManualTelemetry>({
    row: SIM_CONFIG.base[0],
    col: SIM_CONFIG.base[1],
    altitudeM: 48,
    headingDeg: 0,
    terrain: 'open',
    pDetectCell: 0.632,
    passesOnTarget: 0,
    detected: false,
    lastRollMsg: 'Hovering over Base (20, 20)',
  });

  const scenario = useMemo(
    () => makeScenario(mapType, SIM_CONFIG.mapSeed, SIM_CONFIG, sweepScale),
    [mapType, sweepScale],
  );

  // rng(seed, 'twister'); [res, trace] = simulate_once(sc, strat, n, p, [], nPeople)
  const mission = useMemo(
    () => runMission(scenario, strategy, numDrones, seed, targetCount),
    [scenario, strategy, numDrones, seed, targetCount],
  );

  const handleStepAdvance = useCallback(
    (nextStep: number) => {
      setCurrentStep(nextStep);
      if (nextStep >= mission.steps) {
        setIsPlaying(false);
      }
    },
    [mission.steps],
  );

  const handleResetMission = () => {
    setIsPlaying(false);
    setCurrentStep(0);
  };

  const handleTogglePlay = () => {
    if (currentStep >= mission.steps) {
      setCurrentStep(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const handleToggleManualFlight = () => {
    setManualFlight((prev) => {
      const entering = !prev;
      if (entering) {
        setIsPlaying(false);
        setCameraMode('chase');
      } else {
        setCameraMode('overview');
      }
      return entering;
    });
  };

  const handleExitManualFlight = useCallback(() => {
    setManualFlight(false);
    setCameraMode('overview');
  }, []);

  // Side-by-side 2D map: the 3D pane gives up this width on the right.
  const splitOpen = mapLayout === 'split' && !manualFlight;
  const paneRight = splitOpen ? `${(mapWidthPct * 100).toFixed(2)}vw` : '0px';

  // G cycles the 2D grid: mini -> side by side -> off
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key.toLowerCase() !== 'g' || manualFlight || activeTab !== 'mission3d') return;
      setMapLayout((m) => (m === 'corner' ? 'split' : m === 'split' ? 'hidden' : 'corner'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [manualFlight, activeTab]);

  return (
    <div
      className="min-h-screen w-full bg-[#090d14] text-slate-100"
      data-active-tab={activeTab}
      data-mission-step={currentStep}
      data-manual-flight={manualFlight ? 'true' : 'false'}
    >
      {/* Top navigation bar */}
      <header className="fixed top-0 left-0 right-0 z-30 flex h-13 items-center justify-between gap-8 border-b border-slate-800/90 bg-[#0b1019] px-5">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('mission3d')}
          className="text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          SE5207 UAV SAR
        </button>

        {/* Zone 2: navigation */}
        <nav aria-label="Primary workspace navigation" className="flex items-center gap-5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-400" />
                )}
              </button>
            );
          })}
        </nav>

        <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
          Display only · model = matlab/simulate_once.m
        </span>
      </header>

      {/* Main Active Workspace */}
      <main className="w-full min-h-screen">
        {activeTab === 'mission3d' && (
          <>
            <Mission3DViewport
              scenario={scenario}
              mission={mission}
              currentStep={currentStep}
              isPlaying={isPlaying}
              playbackSpeed={playbackSpeed}
              cameraMode={cameraMode}
              followDroneIdx={Math.min(followDroneIdx, numDrones - 1)}
              showContours={showContours}
              revealTargets={revealTargets}
              manualFlight={manualFlight}
              onStepAdvance={handleStepAdvance}
              onManualTelemetry={setManualTelemetry}
              onExitManualFlight={handleExitManualFlight}
              insetRight={paneRight}
            />
            {splitOpen && (
              <SplitMap
                scenario={scenario}
                mission={mission}
                currentStep={currentStep}
                revealTargets={revealTargets}
                showContours={showContours}
                onLayoutChange={setMapLayout}
                widthPct={mapWidthPct}
                onWidthChange={setMapWidthPct}
              />
            )}
            <MissionDock
              mapType={mapType}
              strategy={strategy}
              numDrones={numDrones}
              sweepScale={sweepScale}
              targetCount={targetCount}
              seed={seed}
              cameraMode={cameraMode}
              followDroneIdx={Math.min(followDroneIdx, numDrones - 1)}
              showContours={showContours}
              revealTargets={revealTargets}
              mapLayout={mapLayout}
              paneRight={paneRight}
              manualFlight={manualFlight}
              isPlaying={isPlaying}
              playbackSpeed={playbackSpeed}
              currentStep={currentStep}
              collapsed={dockCollapsed}
              scenario={scenario}
              mission={mission}
              manualTelemetry={manualTelemetry}
              onMapChange={(m) => {
                setMapType(m);
                setCurrentStep(0);
                setIsPlaying(false);
              }}
              onStrategyChange={(s) => {
                setStrategy(s);
                setCurrentStep(0);
                setIsPlaying(false);
              }}
              onNumDronesChange={(n) => {
                setNumDrones(n);
                setFollowDroneIdx((idx) => Math.min(idx, n - 1));
                setCurrentStep(0);
                setIsPlaying(false);
              }}
              onSeedChange={(v) => {
                setSeed(v);
                setCurrentStep(0);
                setIsPlaying(false);
              }}
              onSweepWidthChange={(w) => {
                setSweepScale(w);
                setCurrentStep(0);
                setIsPlaying(false);
              }}
              onTargetCountChange={(t) => {
                setTargetCount(t);
                setCurrentStep(0);
                setIsPlaying(false);
              }}
              onCameraModeChange={setCameraMode}
              onFollowDroneChange={setFollowDroneIdx}
              onToggleContours={() => setShowContours((v) => !v)}
              onToggleRevealTargets={() => setRevealTargets((v) => !v)}
              onMapLayoutChange={setMapLayout}
              onToggleManualFlight={handleToggleManualFlight}
              onTogglePlay={handleTogglePlay}
              onResetMission={handleResetMission}
              onSpeedChange={setPlaybackSpeed}
              onStepChange={(s) => {
                setIsPlaying(false);
                setCurrentStep(s);
              }}
              onToggleCollapsed={() => setDockCollapsed((v) => !v)}
            />
          </>
        )}

        {activeTab === 'statistics' && <StatisticsView />}

      </main>
    </div>
  );
}
