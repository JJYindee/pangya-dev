import React, { useMemo } from 'react';
import * as THREE from 'three';
import {
  BRIDGE_CENTER,
  GREEN_CENTER,
  HOLE_POS,
  HOLE_RADIUS,
  RIVER_CURVE,
  RIVER_HALF_WIDTH,
  TEE_POS,
  getSurfaceAt,
  getTerrainHeight,
} from '../physics/courseData';

function createStripedGreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const stripes = 16;
  const stripeW = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#7ed957' : '#6ec947';
    ctx.fillRect(i * stripeW, 0, stripeW, canvas.height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 8, 192, y + 8, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

const Tree: React.FC<{ pos: [number, number, number]; color?: string; scale?: number }> = ({
  pos,
  color = '#3d9942',
  scale = 1,
}) => (
  <group position={pos} scale={scale}>
    <mesh position={[0, 2.2, 0]} castShadow>
      <cylinderGeometry args={[0.45, 0.7, 4.4, 8]} />
      <meshStandardMaterial color="#6b4423" roughness={0.9} />
    </mesh>
    <mesh position={[0, 5.5, 0]} castShadow>
      <dodecahedronGeometry args={[3.2, 1]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
    <mesh position={[1.4, 4.5, 0.8]} castShadow>
      <dodecahedronGeometry args={[2.1, 1]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  </group>
);

const Pavilion: React.FC<{ pos: [number, number, number]; rotY?: number }> = ({
  pos,
  rotY = 0,
}) => (
  <group position={pos} rotation={[0, rotY, 0]}>
    {/* Base */}
    <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
      <boxGeometry args={[6, 3, 6]} />
      <meshStandardMaterial color="#e7e5e4" roughness={0.8} />
    </mesh>
    {/* Roof */}
    <mesh position={[0, 4.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
      <coneGeometry args={[5.2, 2.8, 4]} />
      <meshStandardMaterial color="#334155" roughness={0.7} />
    </mesh>
  </group>
);

export const Course: React.FC = () => {
  const greenTex = useMemo(() => createStripedGreenTexture(), []);
  const waterTex = useMemo(() => createWaterTexture(), []);

  // Smooth hilly terrain geometry with vertex colors
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(360, 360, 160, 160);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const color = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const surf = getSurfaceAt(x, z);
      let y = getTerrainHeight(x, z);
      if (surf === 'bunker') y -= 0.25;
      pos.setY(i, y);

      if (surf === 'bunker') color.set('#e6cf8b');
      else if (surf === 'tee') color.set('#86efac');
      else if (surf === 'fairway') color.set('#5ec254');
      else color.set('#4ca64c');

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);

  const teeY = getTerrainHeight(TEE_POS.x, TEE_POS.z);
  const greenY = getTerrainHeight(GREEN_CENTER.x, GREEN_CENTER.y);
  const holeY = getTerrainHeight(HOLE_POS.x, HOLE_POS.z);

  // River ribbon geometry
  const riverGeo = useMemo(() => {
    const points = RIVER_CURVE.getPoints(100);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const tangent = RIVER_CURVE.getTangent(i / (points.length - 1)).normalize();
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);

      const left = p.clone().addScaledVector(normal, RIVER_HALF_WIDTH);
      const right = p.clone().addScaledVector(normal, -RIVER_HALF_WIDTH);

      positions.push(left.x, -0.15, left.z);
      positions.push(right.x, -0.15, right.z);

      const v = i / (points.length - 1);
      uvs.push(0, v);
      uvs.push(1, v);

      if (i < points.length - 1) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const trees: Array<{ pos: [number, number, number]; color?: string; scale?: number }> = [
    // Pink cherry blossoms & autumn trees matching Pangya sunset
    { pos: [-82, 0, 42], color: '#f9a8d4', scale: 1.3 },
    { pos: [-10, 0, 95], color: '#f9a8d4', scale: 1.4 },
    { pos: [88, 0, -25], color: '#f9a8d4', scale: 1.5 },
    { pos: [92, 0, -48], color: '#facc15', scale: 1.3 },
    { pos: [-45, 0, -108], color: '#f87171', scale: 1.2 },
    // Green & Autumn trees
    { pos: [-65, 0, -95], color: '#facc15', scale: 1.2 },
    { pos: [-98, 0, -5], color: '#3d9942', scale: 1.3 },
    { pos: [75, 0, -75], color: '#f87171', scale: 1.2 },
    { pos: [82, 0, -60], color: '#4ade80', scale: 1.0 },
    { pos: [-60, 0, 88], color: '#facc15', scale: 1.2 },
    { pos: [-40, 0, 92], color: '#3d9942', scale: 1.1 },
    { pos: [-20, 0, 90], color: '#f87171', scale: 1.0 },
    { pos: [90, 0, 20], color: '#3d9942', scale: 1.2 },
    { pos: [88, 0, 45], color: '#facc15', scale: 1.1 },
  ];

  return (
    <group>
      {/* Base Smooth Hilly Terrain (Rough, Fairway, Tee, Bunkers) */}
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </mesh>

      {/* Green (Striped) */}
      <mesh
        rotation={[-Math.PI / 2, 0, -Math.PI / 4]}
        position={[GREEN_CENTER.x, greenY + 0.06, GREEN_CENTER.y]}
        scale={[1.45, 1.0, 1]}
        receiveShadow
      >
        <circleGeometry args={[20, 48]} />
        <meshStandardMaterial map={greenTex} roughness={0.8} />
      </mesh>

      {/* Tee Markers */}
      <mesh position={[TEE_POS.x - 2.5, teeY + 0.3, TEE_POS.z + 2.5]} castShadow>
        <sphereGeometry args={[0.35, 12, 12]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>
      <mesh position={[TEE_POS.x + 2.5, teeY + 0.3, TEE_POS.z - 2.5]} castShadow>
        <sphereGeometry args={[0.35, 12, 12]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>

      {/* Winding River */}
      <mesh geometry={riverGeo} receiveShadow>
        <meshStandardMaterial map={waterTex} roughness={0.2} metalness={0.1} />
      </mesh>

      {/* Bridge */}
      <group position={[BRIDGE_CENTER.x, 0.35, BRIDGE_CENTER.z]} rotation={[0, 0.4, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[8, 0.5, 17]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.85} />
        </mesh>
        <mesh position={[-3.7, 0.7, 0]} castShadow>
          <boxGeometry args={[0.4, 0.9, 17]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
        <mesh position={[3.7, 0.7, 0]} castShadow>
          <boxGeometry args={[0.4, 0.9, 17]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      </group>

      {/* Hole Cup */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[HOLE_POS.x, holeY + 0.16, HOLE_POS.z]}>
        <circleGeometry args={[HOLE_RADIUS, 24]} />
        <meshBasicMaterial color="#111827" />
      </mesh>

      {/* Flagstick */}
      <group position={[HOLE_POS.x, holeY + 0.15, HOLE_POS.z]}>
        <mesh position={[0, 3.2, 0]} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 6.4, 8]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[1.1, 5.7, 0]} castShadow>
          <boxGeometry args={[2.2, 1.3, 0.08]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      </group>

      {/* Pavilions */}
      <Pavilion pos={[72, getTerrainHeight(72, -68), -68]} rotY={-0.6} />
      <Pavilion pos={[-55, getTerrainHeight(-55, 78), 78]} rotY={0.4} />

      {/* Trees */}
      {trees.map((t, i) => (
        <Tree
          key={i}
          pos={[t.pos[0], getTerrainHeight(t.pos[0], t.pos[2]), t.pos[2]]}
          color={t.color}
          scale={t.scale}
        />
      ))}
    </group>
  );
};
