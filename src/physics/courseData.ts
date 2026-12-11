import * as THREE from 'three';
import type { SurfaceType } from '../types/golf';

export const TEE_POS = new THREE.Vector3(52, 0.25, 52);
export const HOLE_POS = new THREE.Vector3(-48, 0.15, -48);
export const HOLE_RADIUS = 0.65; // Slightly forgiving for fun gameplay
export const BALL_RADIUS = 0.22;

// River control points (curving around left & top of the green, matching reference)
export const RIVER_POINTS = [
  new THREE.Vector3(38, 0, 108),
  new THREE.Vector3(10, 0, 82),
  new THREE.Vector3(-42, 0, 60),
  new THREE.Vector3(-82, 0, 22),
  new THREE.Vector3(-92, 0, -28),
  new THREE.Vector3(-68, 0, -76),
  new THREE.Vector3(-12, 0, -90),
  new THREE.Vector3(45, 0, -108),
];

export const RIVER_CURVE = new THREE.CatmullRomCurve3(RIVER_POINTS);
export const RIVER_SAMPLES = RIVER_CURVE.getPoints(120);
export const RIVER_HALF_WIDTH = 7.5;

// Bridge crosses the river around (-12, 0, -90)
export const BRIDGE_CENTER = new THREE.Vector3(-12, 0.4, -90);
export const BRIDGE_RADIUS = 6.5;

// Bunkers
export const BUNKERS = [
  // Bottom-right bunker between Tee and Green
  { x: -16, z: -22, rx: 11, rz: 6.5, rot: -0.75 },
  // Upper-left bunker behind/left of Green
  { x: -68, z: -60, rx: 9.5, rz: 5.5, rot: -0.6 },
];

// Green center & shape
export const GREEN_CENTER = new THREE.Vector2(-46, -46);

export function isInsideGreen(x: number, z: number): boolean {
  // Kidney-bean shape around GREEN_CENTER
  const dx = x - GREEN_CENTER.x;
  const dz = z - GREEN_CENTER.y;
  // Rotate -45 deg to align with tee->hole axis
  const cos = Math.cos(Math.PI / 4);
  const sin = Math.sin(Math.PI / 4);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  // Kidney curve offset
  const bend = lz - 0.015 * lx * lx + 2;
  const norm = (lx * lx) / (28 * 28) + (bend * bend) / (19 * 19);
  return norm <= 1.0;
}

export function isInsideBunker(x: number, z: number): boolean {
  for (const b of BUNKERS) {
    const dx = x - b.x;
    const dz = z - b.z;
    const cos = Math.cos(b.rot);
    const sin = Math.sin(b.rot);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if ((lx * lx) / (b.rx * b.rx) + (lz * lz) / (b.rz * b.rz) <= 1.0) {
      return true;
    }
  }
  return false;
}

export function isInsideTee(x: number, z: number): boolean {
  const dx = x - TEE_POS.x;
  const dz = z - TEE_POS.z;
  return dx * dx + dz * dz <= 10 * 10;
}

export function isOnBridge(x: number, z: number): boolean {
  const dx = x - BRIDGE_CENTER.x;
  const dz = z - BRIDGE_CENTER.z;
  return dx * dx + dz * dz <= BRIDGE_RADIUS * BRIDGE_RADIUS;
}

export function isInWater(x: number, z: number): boolean {
  if (isOnBridge(x, z)) return false;
  for (let i = 0; i < RIVER_SAMPLES.length; i++) {
    const p = RIVER_SAMPLES[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz <= RIVER_HALF_WIDTH * RIVER_HALF_WIDTH) {
      return true;
    }
  }
  return false;
}

export function getSurfaceAt(x: number, z: number): SurfaceType {
  if (isInWater(x, z)) return 'water';
  if (isOnBridge(x, z)) return 'path';
  if (isInsideGreen(x, z)) return 'green';
  if (isInsideBunker(x, z)) return 'bunker';
  if (isInsideTee(x, z)) return 'tee';

  // Fairway corridor between Tee and Green
  const distToLine = pointToSegmentDistance(x, z, TEE_POS.x, TEE_POS.z, HOLE_POS.x, HOLE_POS.z);
  if (distToLine < 26) return 'fairway';

  return 'rough';
}

export function getTerrainHeight(x: number, z: number): number {
  // Smooth rolling hills across the course
  const hill1 = Math.sin(x * 0.025) * Math.cos(z * 0.025) * 2.4;
  const hill2 = Math.sin((x + z) * 0.015) * 1.5;
  // Higher scenic hills around the outer perimeter
  const distFromCenter = Math.hypot(x, z);
  const rimHill = Math.max(0, (distFromCenter - 85) * 0.14);
  return hill1 + hill2 + rimHill;
}

export function getElevationAt(x: number, z: number): number {
  const base = getTerrainHeight(x, z);
  if (isOnBridge(x, z)) return Math.max(base, 0.45);
  if (isInWater(x, z)) return -0.8;
  if (isInsideBunker(x, z)) return base - 0.35;
  if (isInsideGreen(x, z)) {
    // Gentle slope on the green for putting interest
    return base + 0.15 + Math.sin(x * 0.08) * 0.08 + Math.cos(z * 0.08) * 0.06;
  }
  if (isInsideTee(x, z)) return base + 0.25;
  return base;
}

function pointToSegmentDistance(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = px - x1;
  const wz = pz - z1;
  const lenSq = vx * vx + vz * vz;
  let t = lenSq === 0 ? 0 : (wx * vx + wz * vz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * vx;
  const projZ = z1 + t * vz;
  return Math.hypot(px - projX, pz - projZ);
}
