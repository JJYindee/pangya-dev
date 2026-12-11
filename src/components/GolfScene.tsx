import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { type Club, type GamePhase, type Wind, YARDS_TO_METERS } from '../types/golf';
import { type BallState, stepBallPhysics } from '../physics/ballPhysics';
import { BALL_RADIUS, HOLE_POS } from '../physics/courseData';
import { Course } from './Course';
import { Golfer } from './Golfer';

interface GolfSceneProps {
  ballStateRef: React.MutableRefObject<BallState>;
  phase: GamePhase;
  aimYaw: number;
  selectedClub: Club;
  wind: Wind;
  topDownView: boolean;
  onBallStop: (inWater: boolean, inHole: boolean) => void;
}

export const GolfScene: React.FC<GolfSceneProps> = ({
  ballStateRef,
  phase,
  aimYaw,
  selectedClub,
  wind,
  topDownView,
  onBallStop,
}) => {
  const ballMeshRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const camTarget = useRef(new THREE.Vector3());
  const camPos = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    const state = ballStateRef.current;

    if (phase === 'flying' && state.isMoving) {
      stepBallPhysics(state, delta, wind);
      if (!state.isMoving) {
        onBallStop(state.inWater, state.inHole);
      }
    }

    if (ballMeshRef.current) {
      ballMeshRef.current.position.copy(state.pos);
    }

    // Camera logic
    if (topDownView) {
      camPos.current.set(0, 175, 45);
      camTarget.current.set(-5, 0, -5);
    } else if (phase === 'flying') {
      const dirX = Math.sin(aimYaw);
      const dirZ = Math.cos(aimYaw);
      camPos.current.set(
        state.pos.x - dirX * 14,
        Math.max(state.pos.y + 6, 6),
        state.pos.z - dirZ * 14
      );
      camTarget.current.copy(state.pos);
    } else {
      const dirX = Math.sin(aimYaw);
      const dirZ = Math.cos(aimYaw);
      camPos.current.set(
        state.pos.x - dirX * 12,
        state.pos.y + 5.5,
        state.pos.z - dirZ * 12
      );
      camTarget.current.set(
        state.pos.x + dirX * 18,
        state.pos.y + 1.2,
        state.pos.z + dirZ * 18
      );
    }

    camera.position.lerp(camPos.current, 0.08);
    camera.lookAt(camTarget.current);
  });

  const ballPos = ballStateRef.current.pos;
  const aimDist = selectedClub.maxDistanceYards * YARDS_TO_METERS;
  const aimEnd: [number, number, number] = [
    ballPos.x + Math.sin(aimYaw) * aimDist,
    0.25,
    ballPos.z + Math.cos(aimYaw) * aimDist,
  ];

  return (
    <>
      <color attach="background" args={['#fb923c']} />
      <fog attach="fog" args={['#fdba74', 120, 320]} />

      <ambientLight intensity={0.75} color="#ffedd5" />
      <directionalLight
        position={[80, 95, 60]}
        intensity={1.5}
        color="#fed7aa"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={120}
        shadow-camera-bottom={-120}
      />

      <Course />

      {/* Golfer Character */}
      {phase !== 'holed' && (
        <Golfer ballPos={ballPos} aimYaw={aimYaw} phase={phase} />
      )}

      {/* Golf Ball */}
      <mesh ref={ballMeshRef} position={ballPos.toArray()} castShadow>
        <sphereGeometry args={[BALL_RADIUS, 16, 16]} />
        <meshStandardMaterial color="#ffffff" roughness={0.25} />
      </mesh>

      {/* Aiming Line & Target Ring */}
      {phase === 'aiming' && (
        <>
          <Line
            points={[
              [ballPos.x, ballPos.y + 0.1, ballPos.z],
              aimEnd,
            ]}
            color="#ef4444"
            lineWidth={2}
            dashed
            dashSize={2}
            gapSize={1.2}
          />
          <mesh position={aimEnd} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.2, 1.7, 24]} />
            <meshBasicMaterial color="#ef4444" side={THREE.DoubleSide} />
          </mesh>
        </>
      )}

      {/* Pin indicator */}
      <mesh position={[HOLE_POS.x, 0.2, HOLE_POS.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.7, 0.95, 24]} />
        <meshBasicMaterial color="#ffffff" opacity={0.4} transparent />
      </mesh>
    </>
  );
};
