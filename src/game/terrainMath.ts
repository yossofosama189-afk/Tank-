/**
 * Pure deterministic terrain mathematics for Tank Warriors 3D.
 * Shared between 3D mesh generation, vehicle suspension grounding, and unit tests.
 */

export const WORLD_HALF_SIZE = 160; // 320m x 320m total terrain extent
export const PLAYABLE_RADIUS = 132; // Natural cliff perimeter boundary

/**
 * Returns the X center of the main North-South training road for a given Z coordinate.
 */
export function getMainRoadCenterX(z: number): number {
  return Math.sin(z * 0.025) * 18 + Math.cos(z * 0.012) * 8;
}

/**
 * Returns the Z center of the East-West crossroad for a given X coordinate.
 */
export function getCrossRoadCenterZ(x: number): number {
  return Math.cos(x * 0.022) * 14 - 8;
}

/**
 * Returns how close (0..1) a world coordinate (x, z) is to a paved/graded military road.
 * 1.0 = center of road, 0.0 = off-road terrain.
 */
export function getRoadFactor(x: number, z: number): number {
  const mainRoadX = getMainRoadCenterX(z);
  const distMain = Math.abs(x - mainRoadX);

  const crossRoadZ = getCrossRoadCenterZ(x);
  const distCross = Math.abs(z - crossRoadZ);

  // Circular ring road around the central training compound (radius ~56m)
  const r = Math.hypot(x, z);
  const distRing = Math.abs(r - 56);

  const minRoadDist = Math.min(distMain, distCross, distRing);
  const roadHalfWidth = 4.6;
  const shoulderWidth = 4.2;

  if (minRoadDist <= roadHalfWidth) return 1.0;
  if (minRoadDist >= roadHalfWidth + shoulderWidth) return 0.0;
  const t = (minRoadDist - roadHalfWidth) / shoulderWidth;
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Computes the exact ground elevation Y at world coordinates (x, z).
 */
export function getTerrainHeight(x: number, z: number): number {
  // Multi-octave rolling hills and dunes
  const lowFreq =
    Math.sin(x * 0.024) * Math.cos(z * 0.024) * 3.8 +
    Math.sin((x + z) * 0.015) * 2.4;

  const midFreq =
    Math.sin(x * 0.065 + 1.1) * Math.cos(z * 0.058 - 0.7) * 1.35 +
    Math.cos(x * 0.09 - z * 0.07) * 0.65;

  // Flatten central military staging base near (0, 42) so spawn is level and clear
  const spawnDist = Math.hypot(x - 0, z - 42);
  const spawnFlatten = Math.min(1, Math.max(0, (spawnDist - 12) / 18));

  // Outer perimeter mountain ridge beyond radius 108m (natural outdoor barrier)
  const distFromCenter = Math.hypot(x, z);
  let mountainRim = 0;
  if (distFromCenter > 105) {
    const rimT = Math.min(1, (distFromCenter - 105) / 48);
    const craggy =
      0.7 +
      0.3 * Math.sin(Math.atan2(z, x) * 11) +
      0.2 * Math.cos(distFromCenter * 0.18);
    mountainRim = rimT * rimT * 24 * craggy;
  }

  // Distinct northern ridge hills around z < -45
  let northHills = 0;
  if (z < -40) {
    const nt = Math.min(1, (-40 - z) / 60);
    northHills =
      nt *
      (3.5 +
        Math.sin(x * 0.05) * 2.5 +
        Math.cos(x * 0.11 + z * 0.09) * 1.4);
  }

  const rawHeight = (lowFreq + midFreq) * spawnFlatten + northHills + mountainRim;

  // Smoothly grade the terrain along roads so driving on roads feels smooth and realistic
  const roadFactor = getRoadFactor(x, z);
  const roadBaseHeight = lowFreq * 0.45 * spawnFlatten;

  return rawHeight * (1 - roadFactor * 0.72) + roadBaseHeight * (roadFactor * 0.72);
}

/**
 * Computes the unit surface normal vector (nx, ny, nz) at (x, z) using finite differences.
 */
export function getTerrainNormal(
  x: number,
  z: number
): { nx: number; ny: number; nz: number } {
  const eps = 0.6;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const dx = (hL - hR) / (2 * eps);
  const dz = (hD - hU) / (2 * eps);
  const len = Math.hypot(dx, 1, dz);
  return {
    nx: dx / len,
    ny: 1 / len,
    nz: dz / len,
  };
}

/**
 * Classifies surface biome at (x, z) for vertex coloring and dust effects.
 */
export function getSurfaceBiome(
  x: number,
  z: number
): 'road' | 'grass' | 'sand' | 'rock' {
  const rf = getRoadFactor(x, z);
  if (rf > 0.55) return 'road';
  const h = getTerrainHeight(x, z);
  if (h > 6.5) return 'rock';
  // Eastern sector is sandy desert dunes, western/central valley has oasis grass patches
  const moisture = Math.sin(x * 0.03 - 0.8) + Math.cos(z * 0.035);
  if (moisture > 0.25 && h < 3.5) return 'grass';
  return 'sand';
}
