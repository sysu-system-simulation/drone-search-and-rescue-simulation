import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { MissionResult, Scenario } from '../sim/model';
import { SeededStream } from '../sim/prng';
import {
  GRID_HALF,
  WATER_LEVEL,
  buildFlightFloor,
  buildSeededElevation,
  gridToWorld,
  sampleElevation,
  worldToGrid,
} from './terrainMath';
import {
  type QuadrotorHandle,
  buildInstancedForest,
  buildInstancedUrban,
  createBaseHelipadGroup,
  createContactShadowTexture,
  createQuadrotorGroup,
  createTargetMarkerGroup,
  createTerrainMicroTexture,
} from './proceduralModels';

export type CameraMode = 'overview' | 'chase' | 'onboard';

export interface ManualTelemetry {
  row: number;
  col: number;
  altitudeM: number;
  headingDeg: number;
  terrain: string;
  pDetectCell: number;
  passesOnTarget: number;
  detected: boolean;
  lastRollMsg: string;
}

interface Mission3DViewportProps {
  scenario: Scenario;
  mission: MissionResult;
  currentStep: number;
  isPlaying: boolean;
  playbackSpeed: number;
  cameraMode: CameraMode;
  followDroneIdx: number;
  showContours: boolean;
  revealTargets: boolean;
  manualFlight: boolean;
  onStepAdvance: (nextStep: number) => void;
  onManualTelemetry: (t: ManualTelemetry) => void;
  onExitManualFlight: () => void;
  /** CSS length reserved on the right (side-by-side 2D map); the canvas resizes to fit. */
  insetRight?: string;
}

export const DRONE_PALETTE = [
  0x38bdf8,
  0xf59e0b,
  0x34d399,
  0xf472b6,
  0xa78bfa,
  0xfb7185,
  0x22d3ee,
  0xfacc15,
  0x4ade80,
  0xf97316,
];

// Pre-allocated scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
// Overview home pose; the camera flies back here when leaving chase / onboard.
const OVERVIEW_POS = new THREE.Vector3(24, 19.5, 25);
const OVERVIEW_TARGET = new THREE.Vector3(0, 1.5, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Builds the extended terrain mesh (inner 40x40 grid + surrounding outer hills)
 * with biome vertex colors and Koopman likelihood contour bands.
 */
function buildTerrainMesh(
  scenario: Scenario,
  elevGrid: Float32Array,
  bumpTex: THREE.CanvasTexture,
  showContours: boolean,
): THREE.Group {
  const terrainGroup = new THREE.Group();
  const totalSpan = 136; // [-68, +68]
  const segs = 136;
  const geo = new THREE.PlaneGeometry(totalSpan, totalSpan, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();
  const n = scenario.gridSize;

  let maxPrior = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (scenario.prior[r][c] > maxPrior) maxPrior = scenario.prior[r][c];
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleElevation(x, z, elevGrid, n);
    pos.setY(i, y);

    const inBounds = Math.abs(x) <= GRID_HALF && Math.abs(z) <= GRID_HALF;
    if (inBounds) {
      const { row, col } = worldToGrid(x, z, n);
      const cls = scenario.terrain[row][col];
      if (cls === 'open') {
        cTmp.setRGB(0.28, 0.38, 0.21);
      } else if (cls === 'forest') {
        cTmp.setRGB(0.11, 0.21, 0.12);
      } else if (cls === 'urban') {
        cTmp.setRGB(0.24, 0.27, 0.31);
      } else {
        cTmp.setRGB(0.07, 0.20, 0.34);
      }

      // Subtle elevation shading
      cTmp.offsetHSL(0, 0, (y - 1.5) * 0.012);

      // Likelihood contour elevation tint inside search grid
      if (showContours && maxPrior > 0) {
        const normP = scenario.prior[row][col] / maxPrior;
        if (normP > 0.22) {
          const band = Math.abs((normP * 5) % 1 - 0.5);
          if (band < 0.085) {
            cTmp.lerp(new THREE.Color(0xf59e0b), 0.78);
          } else {
            cTmp.lerp(new THREE.Color(0xb45309), normP * 0.3);
          }
        }
      }
    } else {
      // Natural outer alpine hills fading gently into horizon fog
      const slopeShade = Math.min(0.08, y * 0.01);
      cTmp.setRGB(0.19 + slopeShade, 0.27 + slopeShade * 0.9, 0.18 + slopeShade * 0.6);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    bumpMap: bumpTex,
    bumpScale: 0.08,
  });

  const mesh = new THREE.Mesh(geo, terrainMat);
  mesh.receiveShadow = true;
  terrainGroup.add(mesh);

  // Subtle search area perimeter boundary marker line (40x40 = 4 km x 4 km)
  const borderPts: THREE.Vector3[] = [];
  const stepN = 40;
  for (let i = 0; i <= stepN; i++) {
    const t = -GRID_HALF + (i / stepN) * (GRID_HALF * 2);
    borderPts.push(new THREE.Vector3(t, sampleElevation(t, -GRID_HALF, elevGrid, n) + 0.14, -GRID_HALF));
  }
  for (let i = 1; i <= stepN; i++) {
    const t = -GRID_HALF + (i / stepN) * (GRID_HALF * 2);
    borderPts.push(new THREE.Vector3(GRID_HALF, sampleElevation(GRID_HALF, t, elevGrid, n) + 0.14, t));
  }
  for (let i = 1; i <= stepN; i++) {
    const t = GRID_HALF - (i / stepN) * (GRID_HALF * 2);
    borderPts.push(new THREE.Vector3(t, sampleElevation(t, GRID_HALF, elevGrid, n) + 0.14, GRID_HALF));
  }
  for (let i = 1; i <= stepN; i++) {
    const t = GRID_HALF - (i / stepN) * (GRID_HALF * 2);
    borderPts.push(new THREE.Vector3(-GRID_HALF, sampleElevation(-GRID_HALF, t, elevGrid, n) + 0.14, t));
  }
  const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
  const borderMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
  });
  terrainGroup.add(new THREE.Line(borderGeo, borderMat));

  // Reflective water plane across lake cells (offset cleanly above depression floor)
  let hasWater = false;
  for (let r = 0; r < n && !hasWater; r++) {
    for (let c = 0; c < n; c++) {
      if (scenario.terrain[r][c] === 'water') {
        hasWater = true;
        break;
      }
    }
  }
  if (hasWater) {
    const waterGeo = new THREE.PlaneGeometry(GRID_HALF * 2, GRID_HALF * 2, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x165a82,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = WATER_LEVEL;
    waterMesh.receiveShadow = true;
    terrainGroup.add(waterMesh);
  }

  return terrainGroup;
}

function disposeGroup(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export function Mission3DViewport(props: Mission3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Mutable scene runtime state preserved across React prop updates
  const runtimeRef = useRef<{
    scene: THREE.Scene | null;
    camera: THREE.PerspectiveCamera | null;
    controls: OrbitControls | null;
    worldRoot: THREE.Group | null;
    elevGrid: Float32Array;
    flightFloor: Float32Array;
    drones: QuadrotorHandle[];
    trails: THREE.Line[];
    targetGroups: THREE.Group[];
    manualDrone: QuadrotorHandle | null;
    manualTrail: THREE.Line | null;
    manualTrailPts: number[];
    manualPos: THREE.Vector3;
    manualYaw: number;
    cameraWasFollowing: boolean;
    manualLastCellKey: string;
    manualPasses: number;
    manualDetected: boolean;
    manualRollMsg: string;
    manualDetRng: SeededStream;
    keys: Record<string, boolean>;
    simFloatStep: number;
    isSoftwareGl: boolean;
    maxAniso: number;
    bumpTex: THREE.CanvasTexture | null;
    shadowTex: THREE.CanvasTexture | null;
    rebuildWorld: (() => void) | null;
  }>({
    scene: null,
    camera: null,
    controls: null,
    worldRoot: null,
    elevGrid: new Float32Array(1600),
    flightFloor: new Float32Array(1600),
    drones: [],
    trails: [],
    targetGroups: [],
    manualDrone: null,
    manualTrail: null,
    manualTrailPts: [],
    manualPos: new THREE.Vector3(0, 6.2, 0),
    manualYaw: 0,
    cameraWasFollowing: false,
    manualLastCellKey: '19,19',
    manualPasses: 0,
    manualDetected: false,
    manualRollMsg: 'Hovering over Base (20, 20)',
    manualDetRng: new SeededStream(8801),
    keys: {},
    simFloatStep: 0,
    isSoftwareGl: false,
    maxAniso: 1,
    bumpTex: null,
    shadowTex: null,
    rebuildWorld: null,
  });

  // Sync external slider scrub into continuous step accumulator
  useEffect(() => {
    const rt = runtimeRef.current;
    if (Math.abs(rt.simFloatStep - props.currentStep) > 0.9) {
      rt.simFloatStep = props.currentStep;
    }
  }, [props.currentStep]);

  // Rebuild world geometry whenever scenario, mission, or contours change
  useEffect(() => {
    runtimeRef.current.rebuildWorld?.();
  }, [props.scenario, props.mission, props.showContours]);

  // Reset manual flight state cleanly on entering manual mode
  useEffect(() => {
    const rt = runtimeRef.current;
    if (props.manualFlight) {
      const baseW = gridToWorld(19, 19);
      const gy = sampleElevation(baseW.x, baseW.z, rt.elevGrid);
      rt.manualPos.set(baseW.x, gy + 4.8, baseW.z);
      rt.manualYaw = 0;
      rt.manualTrailPts = [baseW.x, gy + 4.8, baseW.z];
      rt.manualLastCellKey = '19,19';
      rt.manualPasses = 0;
      rt.manualDetected = false;
      rt.manualRollMsg = 'Manual takeoff from Base (20, 20). Fly over hotspot contours.';
      rt.manualDetRng = new SeededStream(8801);
    }
  }, [props.manualFlight, props.scenario]);

  // Mount WebGLRenderer & Scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const rt = runtimeRef.current;
    const isSoftwareGl = detectSoftwareWebGL();
    rt.isSoftwareGl = isSoftwareGl;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    rt.maxAniso = maxAniso;

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x7699be);
    scene.background = skyColor;
    // Linear fog starts past the 40x40 grid so foreground terrain & trees stay crisp
    scene.fog = new THREE.Fog(0x7699be, 56, 138);
    rt.scene = scene;

    // Mandatory studio environment map via RoomEnvironment on all devices
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.34;
    pmrem.dispose();

    // Warm/cool 3-point outdoor lighting rig
    const hemi = new THREE.HemisphereLight(0xbcd8f5, 0x263522, 0.55);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe9c4, 1.65);
    sun.position.set(28, 36, 22);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x7db3ed, 0.38);
    rim.position.set(-28, 18, -26);
    scene.add(rim);

    // Camera + OrbitControls
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.15, 220);
    camera.position.copy(OVERVIEW_POS);
    rt.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(OVERVIEW_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 5;
    controls.maxDistance = 76;
    controls.update();
    rt.controls = controls;

    // Shared procedural textures
    rt.bumpTex = createTerrainMicroTexture(maxAniso);
    rt.shadowTex = createContactShadowTexture();

    const worldRoot = new THREE.Group();
    scene.add(worldRoot);
    rt.worldRoot = worldRoot;

    // Function to rebuild scenario terrain, props, drones, trails & targets
    const rebuildWorld = () => {
      while (worldRoot.children.length > 0) {
        const child = worldRoot.children[0];
        worldRoot.remove(child);
        disposeGroup(child);
      }

      const { scenario, mission, showContours } = propsRef.current;
      const elevGrid = buildSeededElevation(scenario);
      rt.elevGrid = elevGrid;
      const flightFloor = buildFlightFloor(scenario, elevGrid);
      rt.flightFloor = flightFloor;

      const terrainGroup = buildTerrainMesh(
        scenario,
        elevGrid,
        rt.bumpTex!,
        showContours,
      );
      worldRoot.add(terrainGroup);

      const forestGroup = buildInstancedForest(scenario, elevGrid, !isSoftwareGl);
      worldRoot.add(forestGroup);

      const urbanGroup = buildInstancedUrban(scenario, elevGrid, maxAniso, !isSoftwareGl);
      worldRoot.add(urbanGroup);

      const helipad = createBaseHelipadGroup(elevGrid, maxAniso, rt.shadowTex!);
      worldRoot.add(helipad);

      // Build rescue targets
      const targetGroups: THREE.Group[] = [];
      for (const t of mission.targets) {
        const tg = createTargetMarkerGroup(t.row, t.col, elevGrid);
        tg.visible = propsRef.current.revealTargets;
        worldRoot.add(tg);
        targetGroups.push(tg);
      }
      rt.targetGroups = targetGroups;

      // Build composite quadrotors + colored ribbon trails
      const drones: QuadrotorHandle[] = [];
      const trails: THREE.Line[] = [];
      for (let i = 0; i < mission.numDrones; i++) {
        const accent = DRONE_PALETTE[i % DRONE_PALETTE.length];
        const handle = createQuadrotorGroup(accent);
        const start = mission.traces[i][0];
        const sw = gridToWorld(start.row, start.col);
        const sy = sampleElevation(sw.x, sw.z, flightFloor) + (i % 4) * 0.35;
        handle.group.position.set(sw.x, sy, sw.z);
        worldRoot.add(handle.group);
        drones.push(handle);

        // Pre-allocate full 301-point buffer for zero-alloc trail drawRange updates
        const positions = new Float32Array((mission.steps + 1) * 3);
        const trace = mission.traces[i];
        for (let s = 0; s <= mission.steps; s++) {
          const p = gridToWorld(trace[s].row, trace[s].col);
          const py = sampleElevation(p.x, p.z, flightFloor) + (i % 4) * 0.35;
          positions[s * 3] = p.x;
          positions[s * 3 + 1] = py;
          positions[s * 3 + 2] = p.z;
        }
        const trailGeo = new THREE.BufferGeometry();
        trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeo.setDrawRange(0, 1);
        const trailMat = new THREE.LineBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.78,
        });
        const trail = new THREE.Line(trailGeo, trailMat);
        trail.frustumCulled = false;
        worldRoot.add(trail);
        trails.push(trail);
      }
      rt.drones = drones;
      rt.trails = trails;

      // Build manual sandbox UAV
      const manualDrone = createQuadrotorGroup(0xf97316);
      manualDrone.group.scale.setScalar(1.25);
      manualDrone.group.visible = propsRef.current.manualFlight;
      worldRoot.add(manualDrone.group);
      rt.manualDrone = manualDrone;

      const maxManualPts = 1200;
      const mTrailGeo = new THREE.BufferGeometry();
      mTrailGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(maxManualPts * 3), 3),
      );
      mTrailGeo.setDrawRange(0, 0);
      const mTrail = new THREE.Line(
        mTrailGeo,
        new THREE.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }),
      );
      mTrail.frustumCulled = false;
      mTrail.visible = propsRef.current.manualFlight;
      worldRoot.add(mTrail);
      rt.manualTrail = mTrail;
    };

    rt.rebuildWorld = rebuildWorld;
    rebuildWorld();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Window keyboard listeners for Fly Manually mode
    const onKeyDown = (e: KeyboardEvent) => {
      if (!propsRef.current.manualFlight) return;
      if (e.code === 'Escape') {
        propsRef.current.onExitManualFlight();
        return;
      }
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(
          e.code,
        )
      ) {
        rt.keys[e.code] = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      rt.keys[e.code] = false;
    };
    const onBlur = () => {
      rt.keys = {};
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    // WebGL context loss resilience
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Resize observer
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Frame loop with software-WebGL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let lastHudPush = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      const p = propsRef.current;
      const { mission, scenario } = p;

      // Advance mission playback smoothly
      if (p.isPlaying && !p.manualFlight) {
        const stepsPerSec = 5.5 * p.playbackSpeed;
        rt.simFloatStep = Math.min(mission.steps, rt.simFloatStep + dt * stepsPerSec);
        const intStep = Math.floor(rt.simFloatStep);
        if (now - lastHudPush > 95 || intStep === mission.steps) {
          lastHudPush = now;
          p.onStepAdvance(intStep);
        }
      } else if (!p.manualFlight) {
        rt.simFloatStep = p.currentStep;
      }

      const sFloor = Math.max(0, Math.min(mission.steps, Math.floor(rt.simFloatStep)));
      const sNext = Math.min(mission.steps, sFloor + 1);
      const frac = rt.simFloatStep - sFloor;

      // Update fleet drones & trails
      for (let dIdx = 0; dIdx < rt.drones.length; dIdx++) {
        const handle = rt.drones[dIdx];
        const trace = mission.traces[dIdx];
        if (!trace) continue;

        const a = gridToWorld(trace[sFloor].row, trace[sFloor].col);
        const b = gridToWorld(trace[sNext].row, trace[sNext].col);
        const wx = a.x + (b.x - a.x) * frac;
        const wz = a.z + (b.z - a.z) * frac;
        const cruiseOffset = (dIdx % 4) * 0.35;
        const wy = sampleElevation(wx, wz, rt.flightFloor) + cruiseOffset;

        handle.group.position.set(wx, wy, wz);
        handle.group.visible = !p.manualFlight;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) > 1e-4 || Math.abs(dz) > 1e-4) {
          const targetYaw = Math.atan2(-dz, dx);
          handle.group.rotation.y = targetYaw;
        }

        // Spin rotors
        for (let r = 0; r < handle.rotors.length; r++) {
          handle.rotors[r].rotation.y += dt * (r % 2 === 0 ? 28 : -28);
        }

        const trail = rt.trails[dIdx];
        if (trail) {
          trail.visible = !p.manualFlight;
          trail.geometry.setDrawRange(0, sFloor + 1);
        }
      }

      // Target marker visibility
      for (let k = 0; k < rt.targetGroups.length; k++) {
        const tgt = mission.targets[k];
        const tg = rt.targetGroups[k];
        if (!tgt || !tg) continue;
        const foundInPlayback =
          !p.manualFlight && tgt.foundStep !== null && sFloor >= tgt.foundStep;
        const foundInManual = p.manualFlight && k === 0 && rt.manualDetected;
        tg.visible = p.revealTargets || foundInPlayback || foundInManual;
        if (tg.visible) {
          tg.children[3].rotation.y += dt * 1.8;
        }
      }

      // Manual free-flight physics & Koopman per-pass detection roll
      if (rt.manualDrone && rt.manualTrail) {
        rt.manualDrone.group.visible = p.manualFlight;
        rt.manualTrail.visible = p.manualFlight;

        if (p.manualFlight) {
          const boost = rt.keys['ShiftLeft'] || rt.keys['ShiftRight'] ? 2.1 : 1.0;
          const turnRate = 1.9;
          const speed = 5.4 * boost;

          if (rt.keys['KeyA'] || rt.keys['ArrowLeft']) rt.manualYaw += turnRate * dt;
          if (rt.keys['KeyD'] || rt.keys['ArrowRight']) rt.manualYaw -= turnRate * dt;

          let fwd = 0;
          if (rt.keys['KeyW'] || rt.keys['ArrowUp']) fwd += 1;
          if (rt.keys['KeyS'] || rt.keys['ArrowDown']) fwd -= 1;

          const vx = Math.cos(rt.manualYaw) * fwd * speed * dt;
          const vz = -Math.sin(rt.manualYaw) * fwd * speed * dt;

          rt.manualPos.x = Math.max(-GRID_HALF + 0.4, Math.min(GRID_HALF - 0.4, rt.manualPos.x + vx));
          rt.manualPos.z = Math.max(-GRID_HALF + 0.4, Math.min(GRID_HALF - 0.4, rt.manualPos.z + vz));

          const groundY = sampleElevation(rt.manualPos.x, rt.manualPos.z, rt.elevGrid);
          if (rt.keys['KeyR']) rt.manualPos.y += 4.2 * dt;
          if (rt.keys['KeyF']) rt.manualPos.y -= 4.2 * dt;
          rt.manualPos.y = Math.max(groundY + 1.2, Math.min(groundY + 16, rt.manualPos.y));

          rt.manualDrone.group.position.copy(rt.manualPos);
          rt.manualDrone.group.rotation.y = rt.manualYaw;
          for (let r = 0; r < rt.manualDrone.rotors.length; r++) {
            rt.manualDrone.rotors[r].rotation.y += dt * (r % 2 === 0 ? 32 : -32);
          }

          // Append trail vertex when moved >= 0.25 units
          const pts = rt.manualTrailPts;
          const lastX = pts[pts.length - 3] ?? 999;
          const lastY = pts[pts.length - 2] ?? 999;
          const lastZ = pts[pts.length - 1] ?? 999;
          if (
            Math.hypot(rt.manualPos.x - lastX, rt.manualPos.y - lastY, rt.manualPos.z - lastZ) >=
              0.25 &&
            pts.length < 1200 * 3
          ) {
            pts.push(rt.manualPos.x, rt.manualPos.y, rt.manualPos.z);
            const attr = rt.manualTrail.geometry.getAttribute('position') as THREE.BufferAttribute;
            const idx = pts.length / 3 - 1;
            attr.setXYZ(idx, rt.manualPos.x, rt.manualPos.y, rt.manualPos.z);
            attr.needsUpdate = true;
            rt.manualTrail.geometry.setDrawRange(0, idx + 1);
          }

          // Cell entry check & Koopman per-pass detection roll
          const cell = worldToGrid(rt.manualPos.x, rt.manualPos.z, scenario.gridSize);
          const cellKey = `${cell.row},${cell.col}`;
          const primaryTarget = mission.targets[0];
          if (cellKey !== rt.manualLastCellKey) {
            rt.manualLastCellKey = cellKey;
            if (primaryTarget && cell.row === primaryTarget.row && cell.col === primaryTarget.col) {
              rt.manualPasses++;
              const pCell = scenario.pDetect[cell.row][cell.col];
              const roll = rt.manualDetRng.next();
              if (!rt.manualDetected && roll < pCell) {
                rt.manualDetected = true;
                rt.manualRollMsg = `DETECTED at (${cell.row + 1}, ${cell.col + 1})! Roll ${roll.toFixed(3)} < p=${pCell.toFixed(3)}`;
              } else if (!rt.manualDetected) {
                rt.manualRollMsg = `Pass #${rt.manualPasses} missed (roll ${roll.toFixed(3)} >= p=${pCell.toFixed(3)}) — re-sweep cell!`;
              }
            }
          }

          if (now - lastHudPush > 110) {
            lastHudPush = now;
            p.onManualTelemetry({
              row: cell.row + 1,
              col: cell.col + 1,
              altitudeM: Math.round((rt.manualPos.y - groundY) * 10),
              headingDeg: Math.round((((-rt.manualYaw * 180) / Math.PI) % 360 + 360) % 360),
              terrain: scenario.terrain[cell.row][cell.col],
              pDetectCell: scenario.pDetect[cell.row][cell.col],
              passesOnTarget: rt.manualPasses,
              detected: rt.manualDetected,
              lastRollMsg: rt.manualRollMsg,
            });
          }
        }
      }

      // Camera Choreography (overview / chase / onboard)
      const camAlpha = isSoftwareGl ? 0.45 : 1 - Math.exp(-6.5 * dt);
      const inOverview = p.cameraMode === 'overview';
      if (inOverview && rt.cameraWasFollowing) {
        // Returning from chase / onboard / manual flight: glide back to the overview pose,
        // then hand the camera back to the orbit controls.
        controls.enabled = false;
        camera.position.lerp(OVERVIEW_POS, camAlpha);
        controls.target.lerp(OVERVIEW_TARGET, camAlpha);
        camera.lookAt(controls.target);
        if (camera.position.distanceTo(OVERVIEW_POS) < 0.05 && controls.target.distanceTo(OVERVIEW_TARGET) < 0.05) {
          camera.position.copy(OVERVIEW_POS);
          controls.target.copy(OVERVIEW_TARGET);
          rt.cameraWasFollowing = false;
          controls.enabled = true;
          controls.update();
        }
      } else if (inOverview) {
        controls.enabled = true;
        controls.update();
      } else {
        rt.cameraWasFollowing = true;
        controls.enabled = false;
        let focusPos: THREE.Vector3;
        let focusYaw: number;

        if (p.manualFlight) {
          focusPos = rt.manualPos;
          focusYaw = rt.manualYaw;
        } else {
          const idx = Math.max(0, Math.min(rt.drones.length - 1, p.followDroneIdx));
          const dr = rt.drones[idx];
          focusPos = dr ? dr.group.position : _v1.set(0, 5, 0);
          focusYaw = dr ? dr.group.rotation.y : 0;
        }

        const fx = Math.cos(focusYaw);
        const fz = -Math.sin(focusYaw);

        if (p.cameraMode === 'chase') {
          _camGoal.set(focusPos.x - fx * 6.2, focusPos.y + 3.4, focusPos.z - fz * 6.2);
          _lookGoal.set(focusPos.x + fx * 2.2, focusPos.y - 0.5, focusPos.z + fz * 2.2);
        } else {
          // Onboard forward-down gimbal view
          _camGoal.set(focusPos.x + fx * 0.35, focusPos.y - 0.25, focusPos.z + fz * 0.35);
          _lookGoal.set(focusPos.x + fx * 5.8, Math.max(0, focusPos.y - 4.8), focusPos.z + fz * 5.8);
        }

        camera.position.lerp(_camGoal, camAlpha);
        _v3.copy(controls.target).lerp(_lookGoal, camAlpha);
        controls.target.copy(_v3);
        camera.lookAt(_v3);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposeGroup(worldRoot);
      rt.bumpTex?.dispose();
      rt.shadowTex?.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="threejs-viewport"
      className="fixed inset-y-0 left-0 overflow-hidden bg-[#090d14]"
      style={{ right: props.insetRight ?? '0px' }}
    />
  );
}
