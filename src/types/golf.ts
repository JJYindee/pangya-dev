export type SurfaceType = 'tee' | 'fairway' | 'rough' | 'bunker' | 'green' | 'water' | 'path';

export type GamePhase =
  | 'aiming'
  | 'swing_power'
  | 'swing_impact'
  | 'flying'
  | 'holed';

export interface Club {
  id: string;
  name: string;
  maxDistanceYards: number;
  loftDeg: number;
  pangyaZoneWidth: number; // 0..1 normalized width of Pangya sweet spot
  isPutter?: boolean;
}

export const CLUBS: Club[] = [
  { id: '1W', name: '1W', maxDistanceYards: 230, loftDeg: 11, pangyaZoneWidth: 0.055 },
  { id: '3W', name: '3W', maxDistanceYards: 205, loftDeg: 15, pangyaZoneWidth: 0.065 },
  { id: '5I', name: '5I', maxDistanceYards: 175, loftDeg: 25, pangyaZoneWidth: 0.08 },
  { id: '7I', name: '7I', maxDistanceYards: 155, loftDeg: 33, pangyaZoneWidth: 0.09 },
  { id: '9I', name: '9I', maxDistanceYards: 130, loftDeg: 41, pangyaZoneWidth: 0.10 },
  { id: 'PW', name: 'PW', maxDistanceYards: 110, loftDeg: 47, pangyaZoneWidth: 0.11 },
  { id: 'SW', name: 'SW', maxDistanceYards: 85, loftDeg: 55, pangyaZoneWidth: 0.12 },
  { id: 'PT', name: 'Putter', maxDistanceYards: 35, loftDeg: 2, pangyaZoneWidth: 0.14, isPutter: true },
];

export interface Wind {
  speed: number; // m/s (0 - 9)
  angleDeg: number; // 0 = +Z, 90 = +X, etc.
}

export interface ShotResult {
  isPangya: boolean;
  powerRatio: number; // 0..1
  impactOffset: number; // -1..1 (0 = perfect)
}

export const YARDS_TO_METERS = 0.9144;
export const METERS_TO_YARDS = 1 / YARDS_TO_METERS;
