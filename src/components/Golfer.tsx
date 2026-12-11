import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GamePhase } from '../types/golf';

interface GolferProps {
  ballPos: THREE.Vector3;
  aimYaw: number;
  phase: GamePhase;
}

export const Golfer: React.FC<GolferProps> = ({ ballPos, aimYaw, phase }) => {
  const armPivotRef = useRef<THREE.Group>(null);
  const swingAngleRef = useRef(0);

  useFrame((_, delta) => {
    if (!armPivotRef.current) return;

    let targetAngle = 0.25; // Ready stance
    if (phase === 'swing_power') {
      targetAngle = 1.65; // Backswing windup
    } else if (phase === 'swing_impact') {
      targetAngle = 1.4;
    } else if (phase === 'flying') {
      targetAngle = -1.55; // Follow-through
    }

    const speed = phase === 'flying' ? 14 : 6;
    swingAngleRef.current = THREE.MathUtils.lerp(
      swingAngleRef.current,
      targetAngle,
      Math.min(1, delta * speed)
    );
    armPivotRef.current.rotation.x = swingAngleRef.current;
  });

  // Stand slightly to the side of the ball relative to aimYaw
  const sideOffset = 1.15;
  const gx = ballPos.x - Math.cos(aimYaw) * sideOffset;
  const gz = ballPos.z + Math.sin(aimYaw) * sideOffset;
  const gy = ballPos.y - 0.22;

  return (
    <group position={[gx, gy, gz]} rotation={[0, aimYaw, 0]}>
      {/* Left & Right Legs */}
      <mesh position={[-0.22, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.14, 0.7, 4, 8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <mesh position={[0.22, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.14, 0.7, 4, 8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>

      {/* Torso (Polo Shirt) */}
      <mesh position={[0, 1.38, 0]} castShadow>
        <capsuleGeometry args={[0.32, 0.65, 6, 12]} />
        <meshStandardMaterial color="#ec4899" roughness={0.7} />
      </mesh>

      {/* Head */}
      <mesh position={[0, 2.15, 0]} castShadow>
        <sphereGeometry args={[0.28, 16, 16]} />
        <meshStandardMaterial color="#fed7aa" roughness={0.6} />
      </mesh>

      {/* Golf Cap */}
      <mesh position={[0, 2.32, 0]} castShadow>
        <sphereGeometry args={[0.29, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.3, 0.24]} rotation={[0.15, 0, 0]} castShadow>
        <boxGeometry args={[0.36, 0.05, 0.28]} />
        <meshStandardMaterial color="#ec4899" roughness={0.6} />
      </mesh>

      {/* Arms + Golf Club Pivot */}
      <group ref={armPivotRef} position={[0, 1.68, 0]}>
        {/* Shoulders */}
        <mesh position={[0.32, 0, 0]} castShadow>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshStandardMaterial color="#ec4899" roughness={0.7} />
        </mesh>
        <mesh position={[-0.32, 0, 0]} castShadow>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshStandardMaterial color="#ec4899" roughness={0.7} />
        </mesh>

        {/* Arms connected from shoulders */}
        <mesh position={[0.28, -0.32, 0.14]} rotation={[0.35, 0, -0.22]} castShadow>
          <capsuleGeometry args={[0.1, 0.58, 4, 8]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.6} />
        </mesh>
        <mesh position={[-0.24, -0.32, 0.16]} rotation={[0.35, 0, 0.3]} castShadow>
          <capsuleGeometry args={[0.1, 0.58, 4, 8]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.6} />
        </mesh>

        {/* Golf Club Shaft */}
        <mesh position={[0.04, -0.88, 0.34]} rotation={[0.25, 0, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.02, 1.35, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Golf Club Head */}
        <mesh position={[0.04, -1.52, 0.5]} rotation={[0.25, 0, 0]} castShadow>
          <boxGeometry args={[0.22, 0.12, 0.12]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
};
