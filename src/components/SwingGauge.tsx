import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Club, GamePhase, ShotResult } from '../types/golf';

interface SwingGaugeProps {
  phase: GamePhase;
  club: Club;
  onStartSwing: () => void;
  onSetPower: () => void;
  onCompleteSwing: (result: ShotResult) => void;
}

const IMPACT_CENTER = 0.14; // 14% from left is the Pangya sweet spot

export const SwingGauge: React.FC<SwingGaugeProps> = ({
  phase,
  club,
  onStartSwing,
  onSetPower,
  onCompleteSwing,
}) => {
  const [cursor, setCursor] = useState(IMPACT_CENTER);
  const [powerMarker, setPowerMarker] = useState<number | null>(null);

  const cursorRef = useRef(IMPACT_CENTER);
  const dirRef = useRef(1);
  const powerRef = useRef(0);
  const isHoldingRef = useRef(false);

  useEffect(() => {
    if (phase === 'aiming') {
      cursorRef.current = IMPACT_CENTER;
      dirRef.current = 1;
      isHoldingRef.current = false;
      setCursor(IMPACT_CENTER);
      setPowerMarker(null);
      return;
    }

    if (phase !== 'swing_power' && phase !== 'swing_impact') return;

    let animId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const speed = phase === 'swing_power' ? 0.95 : 1.15;
      cursorRef.current += dirRef.current * speed * dt;

      if (phase === 'swing_power') {
        if (cursorRef.current >= 1.0) {
          cursorRef.current = 1.0;
          dirRef.current = -1;
        } else if (cursorRef.current <= IMPACT_CENTER) {
          cursorRef.current = IMPACT_CENTER;
          dirRef.current = 1;
        }
      } else if (phase === 'swing_impact') {
        if (cursorRef.current <= 0.0) {
          onCompleteSwing({
            isPangya: false,
            powerRatio: powerRef.current,
            impactOffset: -1,
          });
          return;
        }
      }

      setCursor(cursorRef.current);
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [phase, onCompleteSwing]);

  const startCharge = useCallback(() => {
    if (phase === 'aiming') {
      isHoldingRef.current = true;
      onStartSwing();
    } else if (phase === 'swing_impact') {
      const diff = cursorRef.current - IMPACT_CENTER;
      const halfZone = club.pangyaZoneWidth / 2;
      const isPangya = Math.abs(diff) <= halfZone;
      const impactOffset = Math.max(-1, Math.min(1, diff / 0.14));
      onCompleteSwing({
        isPangya,
        powerRatio: powerRef.current,
        impactOffset,
      });
    }
  }, [phase, club.pangyaZoneWidth, onStartSwing, onCompleteSwing]);

  const releaseCharge = useCallback(() => {
    if (phase === 'swing_power' && isHoldingRef.current) {
      isHoldingRef.current = false;
      const p = Math.max(0.1, (cursorRef.current - IMPACT_CENTER) / (1 - IMPACT_CENTER));
      powerRef.current = p;
      setPowerMarker(cursorRef.current);
      dirRef.current = -1;
      onSetPower();
    }
  }, [phase, onSetPower]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startCharge();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        releaseCharge();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [startCharge, releaseCharge]);

  const zoneLeftPct = (IMPACT_CENTER - club.pangyaZoneWidth / 2) * 100;
  const zoneWidthPct = club.pangyaZoneWidth * 100;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        width: 460,
        maxWidth: '92vw',
        background: 'rgba(15, 23, 42, 0.85)',
        borderRadius: 16,
        padding: '12px 18px',
        border: '2px solid rgba(255,255,255,0.2)',
        color: '#fff',
        userSelect: 'none',
        boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
        <span>
          {phase === 'aiming' && 'กด Spacebar หรือปุ่มค้างไว้เพื่อชาร์จพลัง'}
          {phase === 'swing_power' && 'ปล่อยมือเมื่อได้ความแรงที่ต้องการ!'}
          {phase === 'swing_impact' && 'กดอีกครั้งให้ตรงแถบสีชมพู (PANGYA!)'}
          {phase === 'flying' && 'ลูกกำลังลอย...'}
          {phase === 'holed' && 'ลงหลุมแล้ว!'}
        </span>
        <span style={{ color: '#38bdf8', fontWeight: 700 }}>
          {club.name} ({club.maxDistanceYards}y)
        </span>
      </div>

      {/* Gauge Bar */}
      <div
        onPointerDown={startCharge}
        onPointerUp={releaseCharge}
        onPointerLeave={releaseCharge}
        style={{
          position: 'relative',
          height: 26,
          background: 'linear-gradient(90deg, #ef4444 0%, #3b82f6 20%, #22c55e 60%, #eab308 100%)',
          borderRadius: 13,
          overflow: 'hidden',
          cursor: 'pointer',
          border: '2px solid #e2e8f0',
        }}
      >
        {/* Pangya Sweet Spot */}
        <div
          style={{
            position: 'absolute',
            left: `${zoneLeftPct}%`,
            width: `${zoneWidthPct}%`,
            top: 0,
            bottom: 0,
            background: '#ec4899',
            boxShadow: '0 0 10px #ec4899',
          }}
        />

        {/* Power Marker */}
        {powerMarker !== null && (
          <div
            style={{
              position: 'absolute',
              left: `${powerMarker * 100}%`,
              top: 0,
              bottom: 0,
              width: 4,
              background: '#facc15',
              transform: 'translateX(-50%)',
            }}
          />
        )}

        {/* Moving Cursor */}
        <div
          style={{
            position: 'absolute',
            left: `${cursor * 100}%`,
            top: -2,
            bottom: -2,
            width: 6,
            background: '#ffffff',
            borderRadius: 3,
            transform: 'translateX(-50%)',
            boxShadow: '0 0 8px #fff',
          }}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
        <button
          onPointerDown={startCharge}
          onPointerUp={releaseCharge}
          onPointerLeave={releaseCharge}
          disabled={phase === 'flying' || phase === 'holed'}
          style={{
            padding: '6px 24px',
            borderRadius: 999,
            border: 'none',
            background: phase === 'flying' || phase === 'holed' ? '#475569' : '#ec4899',
            color: '#fff',
            fontWeight: 700,
            cursor: phase === 'flying' || phase === 'holed' ? 'not-allowed' : 'pointer',
          }}
        >
          {phase === 'aiming'
            ? 'กดค้างเพื่อชาร์จ (Space)'
            : phase === 'swing_power'
            ? 'ปล่อยเพื่อตี!'
            : 'IMPACT!'}
        </button>
      </div>
    </div>
  );
};
