import * as THREE from 'three';
import { SeededStream } from '../sim/prng';
import type { Scenario } from '../sim/model';
import { gridToWorld, sampleElevation } from './terrainMath';

export interface QuadrotorHandle {
  group: THREE.Group;
  rotors: THREE.Mesh[];
  beacon: THREE.Mesh;
}

/**
 * Generates procedural tileable grayscale micro-relief bump/roughness texture
 * for terrain and ground surfaces (zero external file dependencies).
 */
export function createTerrainMicroTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rng = new SeededStream(5151);

  for (let i = 0; i < size * size; i++) {
    const base = 116 + Math.floor((rng.next() - 0.5) * 44);
    const idx = i * 4;
    img.data[idx] = base;
    img.data[idx + 1] = base;
    img.data[idx + 2] = base;
    img.data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Subtle organic contour grain lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + ((y % 32) - 16) * 0.2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = maxAnisotropy;
  // Data map stays in linear space (NoColorSpace)
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/**
 * Generates procedural architectural building facade albedo + window grid texture.
 */
export function createBuildingFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#adb5c0';
  ctx.fillRect(0, 0, w, h);

  // Horizontal concrete slab bands
  ctx.fillStyle = '#949eab';
  for (let y = 0; y < h; y += 32) {
    ctx.fillRect(0, y, w, 6);
  }

  // Glazed window bays
  for (let y = 9; y < h; y += 32) {
    for (let x = 8; x < w - 8; x += 24) {
      ctx.fillStyle = '#33465d';
      ctx.fillRect(x, y, 16, 17);
      ctx.fillStyle = '#536d8a';
      ctx.fillRect(x + 2, y + 2, 5, 13);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates procedural helipad concrete texture with yellow SAR H ring.
 */
export function createHelipadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#39414d';
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete panel lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, size - 24, size - 24);

  // Safety amber outer circle
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp white H marking
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(88, 72, 18, 112);
  ctx.fillRect(150, 72, 18, 112);
  ctx.fillRect(88, 118, 80, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft radial contact shadow texture for grounding structures and actors.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    6,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite 10-part procedural Quadrotor UAV (THREE.Group).
 * Primary silhouette (beveled hull + top canopy), secondary details (4 carbon
 * booms + 4 brushless motors + 4 spinning rotor discs + battery), and accent
 * details (optical gimbal pod + forward LED orientation nose).
 */
export function createQuadrotorGroup(accentColor: number): QuadrotorHandle {
  const group = new THREE.Group();

  // 1. Primary beveled carbon chassis hull (ExtrudeGeometry)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.22, -0.14);
  hullShape.lineTo(0.24, -0.12);
  hullShape.lineTo(0.32, 0);
  hullShape.lineTo(0.24, 0.12);
  hullShape.lineTo(-0.22, 0.14);
  hullShape.lineTo(-0.28, 0);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1f2633,
    roughness: 0.72,
    metalness: 0.18,
  });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = 0.04;
  group.add(hullMesh);

  // 2. Painted high-visibility top canopy (glossy contrast >= 0.4 roughness delta)
  const canopyGeo = new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  canopyGeo.scale(1.45, 0.55, 0.85);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.24,
    metalness: 0.42,
  });
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0.02, 0.05, 0);
  group.add(canopyMesh);

  // 3. Rear LiPo battery module
  const battGeo = new THREE.BoxGeometry(0.18, 0.09, 0.14);
  const battMat = new THREE.MeshStandardMaterial({
    color: 0x323b4c,
    roughness: 0.8,
    metalness: 0.1,
  });
  const battMesh = new THREE.Mesh(battGeo, battMat);
  battMesh.position.set(-0.18, 0.02, 0);
  group.add(battMesh);

  // 4. Under-belly optical gimbal housing & tinted lens (cosmetic display detail)
  const gimbalBodyGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.09, 10);
  const gimbalBodyMat = new THREE.MeshStandardMaterial({
    color: 0x2a313d,
    roughness: 0.45,
    metalness: 0.65,
  });
  const gimbalBody = new THREE.Mesh(gimbalBodyGeo, gimbalBodyMat);
  gimbalBody.position.set(0.14, -0.07, 0);
  group.add(gimbalBody);

  const lensGeo = new THREE.SphereGeometry(0.04, 10, 8);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x0b1726,
    roughness: 0.08,
    metalness: 0.9,
  });
  const lens = new THREE.Mesh(lensGeo, lensMat);
  lens.position.set(0.18, -0.08, 0);
  group.add(lens);

  // 5. Landing skids (left & right struts)
  const skidGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6);
  skidGeo.rotateZ(Math.PI / 2);
  const skidMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.5,
    metalness: 0.6,
  });
  for (const side of [-0.14, 0.14]) {
    const skid = new THREE.Mesh(skidGeo, skidMat);
    skid.position.set(0, -0.11, side);
    group.add(skid);
  }

  // 6-9. Four angled carbon booms, metallic motor bells, and spinning rotor discs
  const armGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.56, 8);
  armGeo.rotateZ(Math.PI / 2);
  const armMat = new THREE.MeshStandardMaterial({
    color: 0x2c3442,
    roughness: 0.62,
    metalness: 0.35,
  });

  const motorGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.075, 12);
  const motorMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2d0,
    roughness: 0.25,
    metalness: 0.88,
  });

  const rotorGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.008, 16);
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.2,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });

  // Crossblade bar inside each rotor disc so spin is clearly visible
  const bladeGeo = new THREE.BoxGeometry(0.46, 0.012, 0.04);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.3,
  });

  const rotors: THREE.Mesh[] = [];
  const angles = [
    Math.PI * 0.25,
    -Math.PI * 0.25,
    Math.PI * 0.75,
    -Math.PI * 0.75,
  ];
  const armDist = 0.42;

  for (const ang of angles) {
    const dx = Math.cos(ang) * armDist;
    const dz = Math.sin(ang) * armDist;

    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.set(dx * 0.5, 0.02, dz * 0.5);
    arm.rotation.y = -ang;
    group.add(arm);

    const motor = new THREE.Mesh(motorGeo, motorMat);
    motor.position.set(dx, 0.05, dz);
    group.add(motor);

    const rotorDisc = new THREE.Mesh(rotorGeo, rotorMat);
    rotorDisc.position.set(dx, 0.1, dz);
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    rotorDisc.add(blade);
    group.add(rotorDisc);
    rotors.push(rotorDisc);
  }

  // 10. Forward orientation LED beacon (+X nose)
  const beaconGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
  });
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0.32, 0.03, 0);
  group.add(beacon);

  return { group, rotors, beacon };
}

/**
 * Composite 7-part Base Helipad & SAR Command Station at grid centre (20, 20).
 * Bottom-center pivot grounded flush on sampleElevation.
 */
export function createBaseHelipadGroup(
  elevGrid: Float32Array,
  maxAnisotropy: number,
  contactShadowTex: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  const { x, z } = gridToWorld(19, 19);
  const groundY = sampleElevation(x, z, elevGrid);
  group.position.set(x, groundY, z);

  // Soft contact shadow under apron
  const shadowPlane = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 24),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  group.add(shadowPlane);

  // 1. Concrete octagonal helipad plinth
  const padTex = createHelipadTexture(maxAnisotropy);
  const padGeo = new THREE.CylinderGeometry(1.15, 1.28, 0.16, 12);
  const padSideMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.88,
    metalness: 0.05,
  });
  const padTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: padTex,
    roughness: 0.76,
    metalness: 0.06,
  });
  const padMesh = new THREE.Mesh(padGeo, [padSideMat, padTopMat, padSideMat]);
  padMesh.position.y = 0.08;
  padMesh.receiveShadow = true;
  group.add(padMesh);

  // 2. Modular SAR command shelter next to pad
  const shelterMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ed,
    roughness: 0.72,
    metalness: 0.15,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x263244,
    roughness: 0.45,
    metalness: 0.55,
  });
  const shelter = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.48, 0.62), shelterMat);
  shelter.position.set(-1.35, 0.24, -0.75);
  shelter.castShadow = true;
  shelter.receiveShadow = true;
  group.add(shelter);

  // 3. Overhanging roof cap + AC unit
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 0.74), roofMat);
  roof.position.set(-1.35, 0.52, -0.75);
  roof.castShadow = true;
  group.add(roof);

  // 4. Communications telemetry mast (tapered pole + parabolic dish + red obstruction light)
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.82,
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.065, 2.35, 10), mastMat);
  mast.position.set(-1.55, 1.18, -1.15);
  mast.castShadow = true;
  group.add(mast);

  // LatheGeometry dish antenna
  const dishPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.12, 0.02),
    new THREE.Vector2(0.22, 0.08),
    new THREE.Vector2(0.26, 0.14),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 14);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.3,
    metalness: 0.4,
    side: THREE.DoubleSide,
  });
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.position.set(-1.55, 1.85, -1.02);
  dish.rotation.x = Math.PI * 0.42;
  group.add(dish);

  const mastBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  mastBeacon.position.set(-1.55, 2.38, -1.15);
  group.add(mastBeacon);

  // 5-7. Perimeter amber pad corner lights (4 bollards)
  const bollardGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.24, 8);
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.3,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const b = new THREE.Mesh(bollardGeo, bollardMat);
    b.position.set(Math.cos(a) * 1.18, 0.16, Math.sin(a) * 1.18);
    group.add(b);
  }

  return group;
}

/**
 * Composite 4-part Rescue Target Marker (high-vis shelter, person silhouette,
 * rescue beacon pole, and ground ring). Grounded flush at target cell.
 */
export function createTargetMarkerGroup(
  row0: number,
  col0: number,
  elevGrid: Float32Array,
): THREE.Group {
  const group = new THREE.Group();
  const { x, z } = gridToWorld(row0, col0);
  const y = sampleElevation(x, z, elevGrid);
  group.position.set(x, y, z);

  // 1. High-vis rescue beacon ring on ground (disjoint Y offset >= 0.04)
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.48, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  // 2. Orange survival bivouac tent (triangular prism / cone)
  const tent = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.34, 4),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.68,
      metalness: 0.05,
    }),
  );
  tent.position.set(-0.12, 0.17, 0);
  tent.rotation.y = Math.PI / 4;
  group.add(tent);

  // 3. Vertical rescue locator beam (thin translucent marker for aerial readability)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 4.2, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.72,
      roughness: 0.25,
    }),
  );
  beam.position.set(0.14, 2.1, 0);
  group.add(beam);

  // 4. Top diamond marker
  const topMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.3,
    }),
  );
  topMarker.position.set(0.14, 4.35, 0);
  group.add(topMarker);

  return group;
}

/**
 * Builds instanced multi-part conifers (trunks + 2-tier foliage crowns) across
 * all `forest` cells with ±15% scale variation and per-instance color tinting.
 */
export function buildInstancedForest(
  scenario: Scenario,
  elevGrid: Float32Array,
  castShadow: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const rng = new SeededStream(7332);

  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number }> = [];
  const n = scenario.gridSize;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (scenario.terrain[r][c] !== 'forest') continue;
      const center = gridToWorld(r, c);
      // 2 conifers per forest cell (caps cleanly under ~3200 instances on pure forest map)
      const perCell = scenario.mapType === 'forest' ? 1 : 2;
      for (let k = 0; k < perCell; k++) {
        const ox = center.x + (rng.next() - 0.5) * 0.68;
        const oz = center.z + (rng.next() - 0.5) * 0.68;
        const oy = sampleElevation(ox, oz, elevGrid, n);
        const s = 0.85 + rng.next() * 0.32; // ±15% natural variation
        const rot = rng.next() * Math.PI * 2;
        const tint = rng.next();
        treeTransforms.push({ x: ox, y: oy, z: oz, s, rot, tint });
      }
    }
  }

  const count = treeTransforms.length;
  if (count === 0) return group;

  // Trunk geometry pivoted at bottom-center (y in [0, 0.55])
  const trunkGeo = new THREE.CylinderGeometry(0.045, 0.075, 0.55, 6);
  trunkGeo.translate(0, 0.275, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e26,
    roughness: 0.9,
    metalness: 0.02,
  });

  // Lower conifer crown
  const lowerGeo = new THREE.ConeGeometry(0.32, 0.92, 7);
  lowerGeo.translate(0, 0.78, 0);
  // Upper conifer crown
  const upperGeo = new THREE.ConeGeometry(0.22, 0.75, 7);
  upperGeo.translate(0, 1.32, 0);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const lowers = new THREE.InstancedMesh(lowerGeo, foliageMat, count);
  const uppers = new THREE.InstancedMesh(upperGeo, foliageMat, count);

  trunks.castShadow = castShadow;
  lowers.castShadow = castShadow;
  lowers.receiveShadow = true;
  uppers.castShadow = castShadow;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const t = treeTransforms[i];
    dummy.position.set(t.x, t.y - 0.04, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.s, t.s * (0.95 + t.tint * 0.22), t.s);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    lowers.setMatrixAt(i, dummy.matrix);
    uppers.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.35 + (t.tint - 0.5) * 0.04, 0.44, 0.14 + t.tint * 0.06);
    lowers.setColorAt(i, color);
    color.offsetHSL(0.01, 0.02, 0.03);
    uppers.setColorAt(i, color);
  }

  trunks.instanceMatrix.needsUpdate = true;
  lowers.instanceMatrix.needsUpdate = true;
  uppers.instanceMatrix.needsUpdate = true;
  if (lowers.instanceColor) lowers.instanceColor.needsUpdate = true;
  if (uppers.instanceColor) uppers.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  lowers.computeBoundingSphere();
  uppers.computeBoundingSphere();

  group.add(trunks, lowers, uppers);
  return group;
}

/**
 * Builds instanced multi-part urban buildings (textured main structure + rooftop
 * parapet/HVAC penthouse) across all `urban` cells, grounded flush on terrain.
 */
export function buildInstancedUrban(
  scenario: Scenario,
  elevGrid: Float32Array,
  maxAnisotropy: number,
  castShadow: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const rng = new SeededStream(7333);

  const items: Array<{ x: number; y: number; z: number; w: number; d: number; h: number; tint: number }> = [];
  const n = scenario.gridSize;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (scenario.terrain[r][c] !== 'urban') continue;
      const center = gridToWorld(r, c);
      const y = sampleElevation(center.x, center.z, elevGrid, n);
      const w = 0.52 + rng.next() * 0.26;
      const d = 0.52 + rng.next() * 0.26;
      const h = 0.75 + rng.next() * 1.95;
      const tint = rng.next();
      items.push({ x: center.x, y, z: center.z, w, d, h, tint });
    }
  }

  const count = items.length;
  if (count === 0) return group;

  const facadeTex = createBuildingFacadeTexture(maxAnisotropy);
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  bodyGeo.translate(0, 0.5, 0);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: facadeTex,
    roughness: 0.68,
    metalness: 0.16,
  });

  const roofGeo = new THREE.BoxGeometry(1.04, 0.1, 1.04);
  roofGeo.translate(0, 0.05, 0);
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x3f4a5a,
    roughness: 0.42,
    metalness: 0.45,
  });

  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
  const roofs = new THREE.InstancedMesh(roofGeo, roofMat, count);
  bodies.castShadow = castShadow;
  bodies.receiveShadow = true;
  roofs.castShadow = castShadow;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const b = items[i];
    dummy.position.set(b.x, b.y - 0.08, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    bodies.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.59, 0.08, 0.78 + (b.tint - 0.5) * 0.18);
    bodies.setColorAt(i, color);

    dummy.position.set(b.x, b.y - 0.08 + b.h, b.z);
    dummy.scale.set(b.w * 0.65, 1.0 + b.tint * 0.8, b.d * 0.65);
    dummy.updateMatrix();
    roofs.setMatrixAt(i, dummy.matrix);
  }

  bodies.instanceMatrix.needsUpdate = true;
  roofs.instanceMatrix.needsUpdate = true;
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  bodies.computeBoundingSphere();
  roofs.computeBoundingSphere();

  group.add(bodies, roofs);
  return group;
}
