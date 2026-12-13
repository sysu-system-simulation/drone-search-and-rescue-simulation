import { SeededStream } from '../sim/prng';
import type { Scenario } from '../sim/model';

/**
 * World coordinate scale:
 * The 40x40 grid spans x in [-20, +20], z in [-20, +20] (1 unit = 100 m cell).
 * Surrounding terrain extends to [-68, +68] with natural perimeter hills so the
 * outdoor landscape blends into horizon fog without floating rectangular borders.
 */
export const GRID_HALF = 20;
export const CELL_WORLD = 1.0;
export const WATER_LEVEL = 0.25;

/** Converts 0-based (row, col) to world (x, z) cell center. */
export function gridToWorld(row0: number, col0: number): { x: number; z: number } {
  return {
    x: col0 - GRID_HALF + 0.5,
    z: row0 - GRID_HALF + 0.5,
  };
}

/** Converts world (x, z) back to clamped 0-based (row0, col0). */
export function worldToGrid(x: number, z: number, gridSize = 40): { row: number; col: number } {
  const col = Math.max(0, Math.min(gridSize - 1, Math.floor(x + GRID_HALF)));
  const row = Math.max(0, Math.min(gridSize - 1, Math.floor(z + GRID_HALF)));
  return { row, col };
}

/**
 * Generates deterministic cosmetic terrain elevation for the 40x40 search area
 * using an isolated visual seed (7331) that never touches simulation RNG.
 */
export function buildSeededElevation(scenario: Scenario): Float32Array {
  const n = scenario.gridSize;
  const visStream = new SeededStream(7331);
  let field = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => visStream.nextGaussian()),
  );

  // Three box-filter smoothing passes for natural rolling ridges
  for (let p = 0; p < 3; p++) {
    const next = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let sum = 0;
        let cnt = 0;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
              sum += field[nr][nc];
              cnt++;
            }
          }
        }
        next[r][c] = sum / cnt;
      }
    }
    field = next;
  }

  let minV = Infinity;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (field[r][c] < minV) minV = field[r][c];
    }
  }

  const elev = new Float32Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cls = scenario.terrain[r][c];
      let h = (field[r][c] - minV) * 5.2 + 0.55;
      if (cls === 'water') {
        h = 0.05;
      } else if (cls === 'urban') {
        h = Math.min(h, 2.2) * 0.72 + 0.45;
      }
      elev[r * n + c] = h;
    }
  }

  // Level the 3x3 apron around base cell (20, 20) -> 0-based (19, 19)
  let baseSum = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      baseSum += elev[(19 + dr) * n + (19 + dc)];
    }
  }
  const baseAvg = baseSum / 9;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      elev[(19 + dr) * n + (19 + dc)] = baseAvg;
    }
  }

  return elev;
}

/**
 * Continuous height sampler across both the 40x40 search area and the outer
 * surrounding mountain skirt so every prop, tree, building, and helipad sits
 * flush on the terrain surface with zero floating or seams.
 */
export function sampleElevation(
  x: number,
  z: number,
  elevGrid: Float32Array,
  gridSize = 40,
): number {
  const fx = x + GRID_HALF - 0.5;
  const fz = z + GRID_HALF - 0.5;

  const c0 = Math.max(0, Math.min(gridSize - 1, Math.floor(fx)));
  const r0 = Math.max(0, Math.min(gridSize - 1, Math.floor(fz)));
  const c1 = Math.min(gridSize - 1, c0 + 1);
  const r1 = Math.min(gridSize - 1, r0 + 1);

  const tx = Math.max(0, Math.min(1, fx - c0));
  const tz = Math.max(0, Math.min(1, fz - r0));

  const h00 = elevGrid[r0 * gridSize + c0];
  const h10 = elevGrid[r0 * gridSize + c1];
  const h01 = elevGrid[r1 * gridSize + c0];
  const h11 = elevGrid[r1 * gridSize + c1];

  const hTop = h00 * (1 - tx) + h10 * tx;
  const hBot = h01 * (1 - tx) + h11 * tx;
  const innerH = hTop * (1 - tz) + hBot * tz;

  // Outside the 40x40 search bounds, blend smoothly into gentle outer ridges
  const distOutX = Math.max(0, Math.abs(x) - GRID_HALF);
  const distOutZ = Math.max(0, Math.abs(z) - GRID_HALF);
  const distOut = Math.hypot(distOutX, distOutZ);
  if (distOut <= 0.001) return innerH;

  const blend = Math.min(1, distOut / 12);
  const ridge =
    2.4 +
    Math.sin(x * 0.11 + 0.7) * Math.cos(z * 0.13) * 2.1 +
    Math.sin((x + z) * 0.07) * 1.6 +
    Math.min(7.5, distOut * 0.14);
  return innerH * (1 - blend) + Math.max(0.4, ridge) * blend;
}

/** Tallest display prop per terrain class, in world units above ground. */
const OBSTACLE_TOP: Record<string, number> = {
  forest: 2.35, // conifer crown (1.7) x max scale (1.17) x max stretch (1.17)
  urban: 4.5, // building body (<= 2.7) + rooftop penthouse (<= 1.8)
};
const MIN_CRUISE_AGL = 3.4;
const OBSTACLE_CLEARANCE = 0.8;

/**
 * Display-only cruise altitude grid: for every cell, the tallest terrain + prop
 * in its 3x3 neighbourhood plus clearance (never below the nominal 3.4 AGL).
 * Because each cell takes its neighbours' maxima, bilinear sampling between
 * cell centres never dips into a tree or building. Sample it with
 * `sampleElevation`. Has no effect on the simulation model.
 */
export function buildFlightFloor(scenario: Scenario, elevGrid: Float32Array): Float32Array {
  const n = scenario.gridSize;
  const floor = new Float32Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let top = elevGrid[r * n + c] + MIN_CRUISE_AGL;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const prop = OBSTACLE_TOP[scenario.terrain[rr][cc]] ?? 0;
          top = Math.max(top, elevGrid[rr * n + cc] + prop + OBSTACLE_CLEARANCE);
        }
      }
      floor[r * n + c] = top;
    }
  }
  return floor;
}
