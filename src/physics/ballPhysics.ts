import * as THREE from 'three';
import { type Club, type ShotResult, type Wind, YARDS_TO_METERS } from '../types/golf';
import {
  BALL_RADIUS,
  HOLE_POS,
  HOLE_RADIUS,
  getElevationAt,
  getSurfaceAt,
} from './courseData';

export interface BallState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  isMoving: boolean;
  inWater: boolean;
  inHole: boolean;
}

const GRAVITY = 14.5; // Tuned for crisp arcade golf arc

export function computeLaunchVelocity(
  club: Club,
  aimYawRad: number,
  shot: ShotResult,
  currentSurface: string
): THREE.Vector3 {
  const targetMeters = club.maxDistanceYards * YARDS_TO_METERS * shot.powerRatio;
  const pangyaBonus = shot.isPangya ? 1.06 : 1.0;

  // Bunker penalty for non-wedges
  let surfaceMultiplier = 1.0;
  if (currentSurface === 'bunker' && !club.isPutter) {
    surfaceMultiplier = club.id === 'SW' || club.id === 'PW' ? 0.85 : 0.6;
  } else if (currentSurface === 'rough' && !club.isPutter) {
    surfaceMultiplier = 0.88;
  }

  const effectiveMeters = targetMeters * pangyaBonus * surfaceMultiplier;

  // Impact miss causes hook/slice deviation
  const deviationRad = shot.isPangya ? 0 : shot.impactOffset * 0.22;
  const finalYaw = aimYawRad + deviationRad;

  const dirX = Math.sin(finalYaw);
  const dirZ = Math.cos(finalYaw);

  if (club.isPutter) {
    // Putter rolls along the ground
    const speed = Math.sqrt(2 * 3.8 * effectiveMeters);
    return new THREE.Vector3(dirX * speed, 0, dirZ * speed);
  }

  const loftRad = THREE.MathUtils.degToRad(club.loftDeg);
  // Range formula: R = v^2 * sin(2*theta) / g  (adjusted for drag & bounce)
  const sin2Theta = Math.max(0.25, Math.sin(2 * loftRad));
  const speed = Math.sqrt((effectiveMeters * 0.84 * GRAVITY) / sin2Theta);

  const vh = speed * Math.cos(loftRad);
  const vy = speed * Math.sin(loftRad);

  return new THREE.Vector3(dirX * vh, vy, dirZ * vh);
}

export function stepBallPhysics(
  state: BallState,
  dt: number,
  wind: Wind
): void {
  if (!state.isMoving || state.inHole || state.inWater) return;

  const subSteps = 4;
  const subDt = Math.min(dt, 0.05) / subSteps;

  const windRad = THREE.MathUtils.degToRad(wind.angleDeg);
  const windX = Math.sin(windRad) * wind.speed;
  const windZ = Math.cos(windRad) * wind.speed;

  for (let i = 0; i < subSteps; i++) {
    const groundY = getElevationAt(state.pos.x, state.pos.z) + BALL_RADIUS;
    const isAirborne = state.pos.y > groundY + 0.02;

    if (isAirborne) {
      // Gravity
      state.vel.y -= GRAVITY * subDt;

      // Air drag + Wind
      const drag = 0.14;
      state.vel.x += (windX * 0.35 - state.vel.x * drag) * subDt;
      state.vel.z += (windZ * 0.35 - state.vel.z * drag) * subDt;
    }

    // Integrate position
    state.pos.addScaledVector(state.vel, subDt);

    // Check ground collision
    const newGroundY = getElevationAt(state.pos.x, state.pos.z) + BALL_RADIUS;
    if (state.pos.y <= newGroundY) {
      state.pos.y = newGroundY;
      const surface = getSurfaceAt(state.pos.x, state.pos.z);

      if (surface === 'water') {
        state.inWater = true;
        state.isMoving = false;
        state.vel.set(0, 0, 0);
        return;
      }

      // Bounce
      if (state.vel.y < -1.2) {
        const restitution =
          surface === 'bunker' ? 0.08 :
          surface === 'rough' ? 0.25 :
          surface === 'green' ? 0.38 : 0.45;
        state.vel.y = -state.vel.y * restitution;
        state.vel.x *= surface === 'bunker' ? 0.4 : 0.82;
        state.vel.z *= surface === 'bunker' ? 0.4 : 0.82;
      } else {
        state.vel.y = 0;
      }

      // Rolling friction
      const friction =
        surface === 'bunker' ? 14.0 :
        surface === 'rough' ? 7.5 :
        surface === 'green' ? 2.4 : 3.6;

      const horizSpeed = Math.hypot(state.vel.x, state.vel.z);
      if (horizSpeed > 0.001) {
        const drop = friction * subDt;
        const newSpeed = Math.max(0, horizSpeed - drop);
        const ratio = newSpeed / horizSpeed;
        state.vel.x *= ratio;
        state.vel.z *= ratio;
      }

      // Check hole capture
      const distToHole = Math.hypot(
        state.pos.x - HOLE_POS.x,
        state.pos.z - HOLE_POS.z
      );
      if (distToHole < HOLE_RADIUS && horizSpeed < 9.5) {
        state.inHole = true;
        state.isMoving = false;
        state.pos.set(HOLE_POS.x, HOLE_POS.y - 0.1, HOLE_POS.z);
        state.vel.set(0, 0, 0);
        return;
      }

      // Stop threshold
      if (horizSpeed < 0.12 && Math.abs(state.vel.y) < 0.1) {
        state.vel.set(0, 0, 0);
        state.isMoving = false;
        return;
      }
    }
  }
}
