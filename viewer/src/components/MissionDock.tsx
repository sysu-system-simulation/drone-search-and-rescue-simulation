import { useEffect } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Gamepad2,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { SIM_CONFIG, type MapType, type MissionResult, type Scenario, type SearchStrategy } from '../sim/model';
import type { CameraMode, ManualTelemetry } from '../scene/Mission3DViewport';
import { CornerMap, type MapLayout } from './GridMap2D';

interface MissionDockProps {
  mapType: MapType;
  strategy: SearchStrategy;
  numDrones: number;
  sweepScale: number;
  targetCount: number;
  seed: number;
  cameraMode: CameraMode;
  followDroneIdx: number;
  showContours: boolean;
  revealTargets: boolean;
  mapLayout: MapLayout;
  /** width reserved on the right by the side-by-side map (CSS length) */
  paneRight: string;
  manualFlight: boolean;
  isPlaying: boolean;
  playbackSpeed: number;
  currentStep: number;
  collapsed: boolean;
  scenario: Scenario;
  mission: MissionResult;
  manualTelemetry: ManualTelemetry;
  onMapChange: (m: MapType) => void;
  onStrategyChange: (s: SearchStrategy) => void;
  onNumDronesChange: (n: number) => void;
  onSweepWidthChange: (w: number) => void;
  onSeedChange: (seed: number) => void;
  onTargetCountChange: (t: number) => void;
  onCameraModeChange: (c: CameraMode) => void;
  onFollowDroneChange: (idx: number) => void;
  onToggleContours: () => void;
  onToggleRevealTargets: () => void;
  onMapLayoutChange: (layout: MapLayout) => void;
  onToggleManualFlight: () => void;
  onTogglePlay: () => void;
  onResetMission: () => void;
  onSpeedChange: (spd: number) => void;
  onStepChange: (step: number) => void;
  onToggleCollapsed: () => void;
}

export function MissionDock(props: MissionDockProps) {
  const {
    mapType,
    strategy,
    numDrones,
    sweepScale,
    targetCount,
    cameraMode,
    followDroneIdx,
    showContours,
    revealTargets,
    mapLayout,
    paneRight,
    manualFlight,
    isPlaying,
    playbackSpeed,
    currentStep,
    collapsed,
    scenario,
    mission,
    manualTelemetry,
  } = props;

  // Keyboard shortcut H to collapse/expand bottom dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key.toLowerCase() === 'h' && !manualFlight) {
        props.onToggleCollapsed();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [manualFlight, props]);

  const elapsedMin = ((currentStep * 20) / 60).toFixed(1);
  const currentCoverage = ((mission.coverageByStep[currentStep] ?? 0) * 100).toFixed(1);
  const foundSoFar = mission.targets.filter(
    (t) => t.foundStep !== null && t.foundStep <= currentStep,
  ).length;

  return (
    <>
      {/* Minimal unobtrusive top-left telemetry readout (no backdrop-filter over WebGL) */}
      <div className="fixed top-16 left-4 z-20 pointer-events-auto rounded-lg border border-slate-700/80 bg-[#0c121d]/92 px-3.5 py-2.5 text-xs text-slate-200 shadow-lg max-w-[360px]">
        <div className="flex items-center justify-between gap-4">
          <span className="font-semibold text-slate-100">
            {manualFlight ? 'Manual Free-Flight Sandbox' : '3D Mission Replay'}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            Display only · 2D model
          </span>
        </div>

        {manualFlight ? (
          <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
            <div className="flex items-center justify-between gap-3 text-slate-300">
              <span>
                Cell ({manualTelemetry.row}, {manualTelemetry.col}) · {manualTelemetry.terrain}
              </span>
              <span>
                Alt {manualTelemetry.altitudeM} m · Hdg {manualTelemetry.headingDeg}°
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 text-slate-400">
              <span>Koopman p = {manualTelemetry.pDetectCell.toFixed(3)}</span>
              <span className={manualTelemetry.detected ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
                {manualTelemetry.detected ? 'Target Found' : `Passes: ${manualTelemetry.passesOnTarget}`}
              </span>
            </div>
            <p className="text-[11px] font-sans text-slate-300 pt-0.5 leading-snug">
              {manualTelemetry.lastRollMsg}
            </p>
            <p className="text-[10px] font-sans text-slate-400 pt-0.5">
              WASD / Arrows move · R/F altitude · Shift boost · Esc exit
            </p>
          </div>
        ) : (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-slate-300">
            <span>
              Step <strong className="text-white">{currentStep}</strong>/300 ({elapsedMin}m)
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Cov <strong className="text-sky-400">{currentCoverage}%</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className={foundSoFar > 0 ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
              Found {foundSoFar}/{mission.targets.length}
            </span>
            {targetCount > 1 && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-amber-400">Multi-target demo</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* 2D grid: mini corner panel (the side-by-side panel is rendered by App) */}
      {mapLayout === 'corner' && !manualFlight && (
        <CornerMap
          scenario={scenario}
          mission={mission}
          currentStep={currentStep}
          revealTargets={revealTargets}
          showContours={showContours}
          onLayoutChange={props.onMapLayoutChange}
        />
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero viewport occlusion) */}
      <div
        className="fixed bottom-4 z-20 transition-transform duration-200 ease-out"
        style={{
          // centred in the 3D pane (left of the side-by-side map, if open)
          left: `calc((100vw - ${paneRight}) / 2)`,
          width: `min(1020px, calc((100vw - ${paneRight}) * 0.94))`,
          transform: collapsed ? 'translate(-50%, calc(100% - 30px))' : 'translate(-50%, 0)',
        }}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={props.onToggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Show mission controls' : 'Hide mission controls'}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#0c121d]/95 px-3.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>{collapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-700/80 bg-[#0c121d]/95 px-4 py-3 shadow-2xl">
          {/* Row 1: Playback scrubber + Transport + Camera + Manual Flight */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={props.onTogglePlay}
                disabled={manualFlight}
                aria-label={isPlaying ? 'Pause mission playback' : 'Play mission playback'}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={props.onResetMission}
                aria-label="Reset mission playback to step 0"
                className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <select
                aria-label="Playback speed"
                value={playbackSpeed}
                onChange={(e) => props.onSpeedChange(Number(e.target.value))}
                disabled={manualFlight}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-mono text-slate-200 focus:border-sky-500 focus:outline-none"
              >
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
                <option value={8}>8×</option>
              </select>
            </div>

            {/* Timeline scrubber */}
            <div className="flex flex-1 items-center gap-2.5 min-w-[180px]">
              <input
                type="range"
                aria-label="Mission time step"
                min={0}
                max={300}
                value={currentStep}
                disabled={manualFlight}
                onChange={(e) => props.onStepChange(Number(e.target.value))}
                className="h-1.5 flex-1 accent-sky-500 cursor-pointer"
              />
              <span className="font-mono text-[11px] tabular-nums text-slate-300 w-16 text-right shrink-0">
                {currentStep}/300
              </span>
            </div>

            {/* Camera selector */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-0.5 border border-slate-800 shrink-0">
              {(['overview', 'chase', 'onboard'] as CameraMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => props.onCameraModeChange(mode)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    cameraMode === mode
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {cameraMode !== 'overview' && !manualFlight && (
              <select
                aria-label="Followed drone"
                value={followDroneIdx}
                onChange={(e) => props.onFollowDroneChange(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-mono text-slate-200"
              >
                {Array.from({ length: numDrones }, (_, i) => (
                  <option key={i} value={i}>
                    UAV #{i + 1}
                  </option>
                ))}
              </select>
            )}

            {/* Fly Manually sandbox button */}
            <button
              type="button"
              onClick={props.onToggleManualFlight}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                manualFlight
                  ? 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-500/70 hover:text-amber-300'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>{manualFlight ? 'Exit Manual (Esc)' : 'Fly Manually'}</span>
            </button>
          </div>

          {/* Row 2: Frozen Model Scenario Controls */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800/90 pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Map</span>
                <select
                  aria-label="Terrain map"
                  value={mapType}
                  onChange={(e) => props.onMapChange(e.target.value as MapType)}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                >
                  <option value="mixed">Mixed</option>
                  <option value="open">Open</option>
                  <option value="forest">Forest</option>
                  <option value="urban">Urban</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Strategy</span>
                <select
                  aria-label="Search strategy"
                  value={strategy}
                  onChange={(e) => props.onStrategyChange(e.target.value as SearchStrategy)}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                >
                  <option value="parallel">Parallel track</option>
                  <option value="prior">Probability-based</option>
                  <option value="random">Random walk</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Fleet N</span>
                <input
                  type="range"
                  aria-label="Fleet size N"
                  min={1}
                  max={SIM_CONFIG.nMax}
                  value={numDrones}
                  onChange={(e) => props.onNumDronesChange(Number(e.target.value))}
                  className="w-20 accent-sky-500 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-slate-100 w-5">{numDrones}</span>
              </label>

              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Sweep W</span>
                <select
                  aria-label="Sweep width scale"
                  value={sweepScale}
                  onChange={(e) => props.onSweepWidthChange(Number(e.target.value))}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100"
                >
                  <option value={1}>×1 (study)</option>
                  <option value={0.5}>×0.5</option>
                  <option value={2}>×2</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-400">
                <span>People</span>
                <select
                  aria-label="Number of people"
                  value={targetCount}
                  onChange={(e) => props.onTargetCountChange(Number(e.target.value))}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100"
                >
                  <option value={1}>1 (study)</option>
                  <option value={2}>2 (demo)</option>
                  <option value={3}>3 (demo)</option>
                  <option value={4}>4 (demo)</option>
                  <option value={5}>5 (demo)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Seed</span>
                <input
                  type="number"
                  aria-label="Random seed"
                  min={0}
                  max={4294967295}
                  step={1}
                  value={props.seed}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isInteger(v) && v >= 0 && v <= 4294967295) props.onSeedChange(v);
                  }}
                  className="w-24 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => props.onSeedChange(1 + Math.floor(Math.random() * (2 ** 31 - 1)))}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  New seed
                </button>
              </label>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={props.onToggleContours}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  showContours
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                Prior Contours
              </button>

              <button
                type="button"
                onClick={props.onToggleRevealTargets}
                className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  revealTargets
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{revealTargets ? 'Targets Shown' : 'Reveal Target'}</span>
              </button>

              <div
                role="group"
                aria-label="2D grid layout"
                title="2D grid layout (G cycles)"
                className="flex items-center rounded-md border border-slate-700 bg-slate-900 text-xs"
              >
                <MapIcon className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
                {(
                  [
                    ['hidden', 'Off'],
                    ['corner', 'Mini'],
                    ['split', 'Side by side'],
                  ] as Array<[MapLayout, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mapLayout === value}
                    onClick={() => props.onMapLayoutChange(value)}
                    className={`px-2 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer last:rounded-r-md ${
                      mapLayout === value ? 'bg-sky-500/15 text-sky-300' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
