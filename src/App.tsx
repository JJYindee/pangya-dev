import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CLUBS,
  type GamePhase,
  METERS_TO_YARDS,
  type ShotResult,
  type Wind,
} from './types/golf';
import { type BallState, computeLaunchVelocity } from './physics/ballPhysics';
import {
  BALL_RADIUS,
  HOLE_POS,
  TEE_POS,
  getElevationAt,
  getSurfaceAt,
} from './physics/courseData';
import { GolfScene } from './components/GolfScene';
import { SwingGauge } from './components/SwingGauge';

function getInitialAimYaw(from: THREE.Vector3, to: THREE.Vector3): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

function getScoreLabel(strokes: number): string {
  const diff = strokes - 3; // Par 3
  if (strokes === 1) return 'HOLE IN ONE!';
  if (diff === -2) return 'EAGLE!';
  if (diff === -1) return 'BIRDIE!';
  if (diff === 0) return 'PAR';
  if (diff === 1) return 'BOGEY';
  return `+${diff}`;
}

export function App() {
  const [phase, setPhase] = useState<GamePhase>('aiming');
  const [strokes, setStrokes] = useState(0);
  const [clubIndex, setClubIndex] = useState(2); // Default 5I (~175y) for 160y hole
  const [aimYaw, setAimYaw] = useState(() => getInitialAimYaw(TEE_POS, HOLE_POS));
  const [wind, setWind] = useState<Wind>(() => ({
    speed: Math.floor(Math.random() * 5) + 1,
    angleDeg: Math.floor(Math.random() * 360),
  }));
  const [topDownView, setTopDownView] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [pang, setPang] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);

  const lastSafePos = useRef(TEE_POS.clone());
  const ballStateRef = useRef<BallState>({
    pos: new THREE.Vector3(TEE_POS.x, TEE_POS.y + BALL_RADIUS, TEE_POS.z),
    vel: new THREE.Vector3(),
    isMoving: false,
    inWater: false,
    inHole: false,
  });

  const selectedClub = CLUBS[clubIndex];
  const currentSurface = getSurfaceAt(
    ballStateRef.current.pos.x,
    ballStateRef.current.pos.z
  );
  const distToHoleYards = Math.round(
    Math.hypot(
      ballStateRef.current.pos.x - HOLE_POS.x,
      ballStateRef.current.pos.z - HOLE_POS.z
    ) * METERS_TO_YARDS
  );

  // Smooth continuous aiming with Left/Right or A/D
  const keysPressed = useRef<Set<string>>(new Set());
  const isDragging = useRef(false);
  const lastPointerX = useRef(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setShowHelp((v) => !v);
        return;
      }
      if (phase !== 'aiming') return;
      if (e.code === 'KeyQ') {
        setClubIndex((i) => Math.max(0, i - 1));
      } else if (e.code === 'KeyE') {
        setClubIndex((i) => Math.min(CLUBS.length - 1, i + 1));
      } else {
        keysPressed.current.add(e.code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      keysPressed.current.clear();
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'aiming') return;
    let animId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const keys = keysPressed.current;
      let delta = 0;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) delta += 1.4 * dt;
      if (keys.has('ArrowRight') || keys.has('KeyD')) delta -= 1.4 * dt;
      if (delta !== 0) {
        setAimYaw((y) => y + delta);
      }
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [phase]);

  const showBanner = (text: string) => {
    setBanner(text);
    setTimeout(() => setBanner(null), 2200);
  };

  const handleCompleteSwing = useCallback(
    (result: ShotResult) => {
      const state = ballStateRef.current;
      lastSafePos.current.copy(state.pos);

      if (result.isPangya) {
        showBanner('PANGYA!!');
        setPang((p) => p + 30);
      }

      const vel = computeLaunchVelocity(
        selectedClub,
        aimYaw,
        result,
        currentSurface
      );
      state.vel.copy(vel);
      state.isMoving = true;
      state.inWater = false;
      state.inHole = false;

      setStrokes((s) => s + 1);
      setPhase('flying');
    },
    [selectedClub, aimYaw, currentSurface]
  );

  const handleBallStop = useCallback(
    (inWater: boolean, inHole: boolean) => {
      const state = ballStateRef.current;
      if (inHole) {
        setPhase('holed');
        return;
      }

      if (inWater) {
        showBanner('WATER HAZARD! +1 Penalty');
        setStrokes((s) => s + 1);
        state.pos.copy(lastSafePos.current);
        state.inWater = false;
      } else {
        // Snap Y to ground
        state.pos.y = getElevationAt(state.pos.x, state.pos.z) + BALL_RADIUS;
      }

      // Auto-select Putter if on Green
      const surf = getSurfaceAt(state.pos.x, state.pos.z);
      if (surf === 'green') {
        setClubIndex(CLUBS.length - 1);
      } else if (selectedClub.isPutter) {
        setClubIndex(5); // PW
      }

      setAimYaw(getInitialAimYaw(state.pos, HOLE_POS));
      setPhase('aiming');
    },
    [selectedClub.isPutter]
  );

  const resetHole = () => {
    ballStateRef.current = {
      pos: new THREE.Vector3(TEE_POS.x, TEE_POS.y + BALL_RADIUS, TEE_POS.z),
      vel: new THREE.Vector3(),
      isMoving: false,
      inWater: false,
      inHole: false,
    };
    lastSafePos.current.copy(ballStateRef.current.pos);
    setStrokes(0);
    setClubIndex(2);
    setAimYaw(getInitialAimYaw(TEE_POS, HOLE_POS));
    setWind({
      speed: Math.floor(Math.random() * 5) + 1,
      angleDeg: Math.floor(Math.random() * 360),
    });
    setPhase('aiming');
    setBanner(null);
  };

  return (
    <div
      style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden', fontFamily: 'sans-serif' }}
      onPointerDown={(e) => {
        if (phase === 'aiming' && e.target instanceof HTMLCanvasElement) {
          isDragging.current = true;
          lastPointerX.current = e.clientX;
        }
      }}
      onPointerMove={(e) => {
        if (isDragging.current && phase === 'aiming') {
          const dx = e.clientX - lastPointerX.current;
          lastPointerX.current = e.clientX;
          setAimYaw((y) => y - dx * 0.005);
        }
      }}
      onPointerUp={() => {
        isDragging.current = false;
      }}
    >
      <Canvas shadows camera={{ fov: 50, near: 0.5, far: 500 }}>
        <GolfScene
          ballStateRef={ballStateRef}
          phase={phase}
          aimYaw={aimYaw}
          selectedClub={selectedClub}
          wind={wind}
          topDownView={topDownView}
          onBallStop={handleBallStop}
        />
      </Canvas>

      {/* Top-Left HUD: Classic Pangya Player Card */}
      <div style={{ position: 'absolute', top: 14, left: 14, userSelect: 'none' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 6,
            textShadow: '0 2px 4px rgba(0,0,0,0.8)',
          }}
        >
          <span
            style={{
              background: '#84cc16',
              color: '#0f172a',
              fontWeight: 900,
              fontSize: 12,
              padding: '2px 8px',
              borderRadius: 999,
              border: '2px solid #fff',
            }}
          >
            Free Round
          </span>
          <span style={{ color: '#fff', fontWeight: 900, fontSize: 16 }}>
            Hole 1 / Par 3
          </span>
        </div>

        <div
          style={{
            background: 'rgba(255, 255, 255, 0.92)',
            color: '#0f172a',
            padding: '8px 12px',
            borderRadius: 10,
            border: '3px solid #334155',
            boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
            minWidth: 150,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
            <span>Shot</span>
            <span>{strokes}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800 }}>
            <span>ระยะธง</span>
            <span style={{ color: '#ea580c' }}>{distToHoleYards}y</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: '#475569' }}>
            <span>พื้นผิว</span>
            <span style={{ textTransform: 'uppercase' }}>{currentSurface}</span>
          </div>
        </div>
      </div>

      {/* Right-Side Pang Counter */}
      <div
        style={{
          position: 'absolute',
          top: '48%',
          right: 18,
          color: '#facc15',
          fontSize: 20,
          fontWeight: 900,
          textShadow: '0 2px 6px rgba(0,0,0,0.9)',
          userSelect: 'none',
        }}
      >
        Pang : <span style={{ color: '#fff' }}>{pang}</span>
      </div>

      {/* Top-Right HUD: Wind & Controls */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          right: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          alignItems: 'flex-end',
        }}
      >
        <div
          style={{
            background: 'rgba(15, 23, 42, 0.8)',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span style={{ fontSize: 13 }}>ลม {wind.speed} m/s</span>
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: '#38bdf8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `rotate(${wind.angleDeg}deg)`,
              fontWeight: 900,
              color: '#0f172a',
            }}
          >
            ↑
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => setShowHelp((v) => !v)}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              background: showHelp ? '#facc15' : 'rgba(15, 23, 42, 0.85)',
              color: showHelp ? '#0f172a' : '#fff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            วิธีเล่น (H)
          </button>
          <button
            onClick={() => setTopDownView((v) => !v)}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              background: topDownView ? '#38bdf8' : 'rgba(15, 23, 42, 0.85)',
              color: topDownView ? '#0f172a' : '#fff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {topDownView ? 'มุมมองปกติ' : 'ดูแผนที่มุมสูง'}
          </button>
          <button
            onClick={resetHole}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              background: 'rgba(239, 68, 68, 0.85)',
              color: '#fff',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            เริ่มหลุมใหม่
          </button>
        </div>
      </div>

      {/* Left-Bottom: Club Selector */}
      <div
        style={{
          position: 'absolute',
          bottom: 24,
          left: 16,
          background: 'rgba(15, 23, 42, 0.8)',
          color: '#fff',
          padding: '10px 14px',
          borderRadius: 12,
          border: '1px solid rgba(255,255,255,0.2)',
        }}
      >
        <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 6 }}>
          ไม้กอล์ฟ (Q / E) · เล็ง (← / →)
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 220 }}>
          {CLUBS.map((c, idx) => (
            <button
              key={c.id}
              onClick={() => phase === 'aiming' && setClubIndex(idx)}
              style={{
                padding: '4px 8px',
                borderRadius: 6,
                border: 'none',
                background: idx === clubIndex ? '#facc15' : '#334155',
                color: idx === clubIndex ? '#0f172a' : '#fff',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {c.id}
            </button>
          ))}
        </div>
      </div>

      {/* Center Banner (PANGYA! / WATER!) */}
      {banner && (
        <div
          style={{
            position: 'absolute',
            top: '28%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            fontSize: 48,
            fontWeight: 900,
            color: banner.includes('PANGYA') ? '#ec4899' : '#38bdf8',
            textShadow: '0 4px 20px rgba(0,0,0,0.6)',
            pointerEvents: 'none',
          }}
        >
          {banner}
        </div>
      )}

      {/* Bottom-Right Circular Wind Compass */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          right: 18,
          width: 72,
          height: 72,
          borderRadius: '50%',
          background: 'radial-gradient(circle, #334155 0%, #0f172a 100%)',
          border: '4px solid #ffffff',
          boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          userSelect: 'none',
        }}
      >
        <div
          style={{
            transform: `rotate(${wind.angleDeg}deg)`,
            fontSize: 30,
            fontWeight: 900,
            color: '#38bdf8',
            textShadow: '0 0 8px #38bdf8',
          }}
        >
          ↑
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: -4,
            right: -6,
            background: '#0f172a',
            color: '#fff',
            border: '2px solid #fff',
            borderRadius: 999,
            padding: '1px 7px',
            fontSize: 12,
            fontWeight: 900,
          }}
        >
          {wind.speed}m
        </div>
      </div>

      {/* Swing Gauge */}
      <SwingGauge
        phase={phase}
        club={selectedClub}
        onStartSwing={() => setPhase('swing_power')}
        onSetPower={() => setPhase('swing_impact')}
        onCompleteSwing={handleCompleteSwing}
      />

      {/* Help Modal (Press H) */}
      {showHelp && (
        <div
          onClick={() => setShowHelp(false)}
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0f172a',
              color: '#f8fafc',
              padding: '24px 32px',
              borderRadius: 18,
              maxWidth: 520,
              width: '90vw',
              border: '2px solid #38bdf8',
              boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
              lineHeight: 1.6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 22, color: '#facc15' }}>คู่มือการเล่น (กด H เพื่อปิด)</h2>
              <button
                onClick={() => setShowHelp(false)}
                style={{
                  background: '#334155',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ fontSize: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <b style={{ color: '#38bdf8' }}>1. การเล็งและเลือกไม้กอล์ฟ</b>
                <div>• กด <b>A / D</b> หรือ <b>← / →</b> ค้างไว้ (หรือคลิกลากเมาส์บนฉาก) เพื่อหมุนทิศทาง</div>
                <div>• กด <b>Q / E</b> หรือคลิกปุ่มมุมซ้ายล่างเพื่อเปลี่ยนไม้กอล์ฟ</div>
              </div>

              <div>
                <b style={{ color: '#ec4899' }}>2. วิธีตีลูก (Hold-to-Charge)</b>
                <div>• กด <b>Spacebar</b> (หรือปุ่ม/เกจ) <b>ค้างไว้</b> เพื่อชาร์จความแรง</div>
                <div>• <b>ปล่อยมือ</b> เมื่อได้ความแรงที่ต้องการ</div>
                <div>• <b>กดอีกครั้ง</b> ให้ตรงแถบสีชมพูเพื่อติด <b>PANGYA!</b> (ตีตรงเป๊ะ + แรงขึ้น 6%)</div>
              </div>

              <div>
                <b style={{ color: '#4ade80' }}>3. พื้นผิวสนามและอุปสรรค</b>
                <div>• <b>Fairway / Green:</b> พื้นเรียบ ลูกกลิ้งได้ดี (บนกรีนระบบจะสลับเป็น Putter ให้อัตโนมัติ)</div>
                <div>• <b>Rough:</b> หญ้าหนา ลดระยะตีเล็กน้อย</div>
                <div>• <b>Bunker (ทราย):</b> ลูกหนืดมาก แนะนำใช้ไม้ <b>SW</b> หรือ <b>PW</b></div>
                <div>• <b>Water (ลำธาร):</b> ตกน้ำโดน +1 Penalty และกลับไปตีจากจุดเดิม</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Holed Out Modal */}
      {phase === 'holed' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              background: '#0f172a',
              color: '#fff',
              padding: '32px 48px',
              borderRadius: 20,
              textAlign: 'center',
              border: '2px solid #facc15',
              boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
            }}
          >
            <div style={{ fontSize: 36, fontWeight: 900, color: '#facc15' }}>
              {getScoreLabel(strokes)}
            </div>
            <div style={{ fontSize: 18, marginTop: 8, color: '#cbd5e1' }}>
              จบหลุมด้วย {strokes} สโตรก
            </div>
            <button
              onClick={resetHole}
              style={{
                marginTop: 20,
                padding: '10px 28px',
                borderRadius: 999,
                border: 'none',
                background: '#ec4899',
                color: '#fff',
                fontSize: 16,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              เล่นใหม่อีกครั้ง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
