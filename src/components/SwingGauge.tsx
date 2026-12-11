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
  const halfYards = Math.round(club.maxDistanceYards / 2);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 18,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        userSelect: 'none',
      }}
    >
      {/* Left Circular Golf Ball & Club Badge */}
      <div style={{ position: 'relative', width: 68, height: 68, flexShrink: 0 }}>
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 35%, #ffffff 0%, #cbd5e1 75%, #94a3b8 100%)',
            border: '3px solid #38bdf8',
            boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', opacity: 0.7 }} />
        </div>
        <div
          style={{
            position: 'absolute',
            top: -6,
            left: -8,
            background: '#0f172a',
            color: '#fff',
            border: '2px solid #fff',
            borderRadius: 999,
            padding: '2px 8px',
            fontSize: 12,
            fontWeight: 900,
          }}
        >
          {club.id}
        </div>
      </div>

      {/* Pangya Power Bar */}
      <div style={{ width: 440, maxWidth: '72vw' }}>
        <div
          onPointerDown={startCharge}
          onPointerUp={releaseCharge}
          onPointerLeave={releaseCharge}
          style={{
            position: 'relative',
            height: 24,
            background: 'linear-gradient(180deg, #e0f2fe 0%, #38bdf8 100%)',
            borderRadius: 6,
            overflow: 'hidden',
            cursor: 'pointer',
            border: '3px solid #ffffff',
            boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
          }}
        >
          {/* Tick marks */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent, transparent 22px, rgba(15,23,42,0.25) 22px, rgba(15,23,42,0.25) 24px)',
              pointerEvents: 'none',
            }}
          />

          {/* Pangya Pink Sweet Spot */}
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
              top: 0,
              bottom: 0,
              width: 6,
              background: '#0f172a',
              border: '1px solid #fff',
              transform: 'translateX(-50%)',
            }}
          />
        </div>

        {/* Yardage labels */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            color: '#fff',
            fontSize: 12,
            fontWeight: 800,
            textShadow: '0 1px 4px #000',
            marginTop: 3,
            paddingLeft: '14%',
          }}
        >
          <span>{phase === 'aiming' ? 'กด Space ค้างเพื่อตี' : phase === 'swing_power' ? 'ปล่อยเพื่อตี!' : 'กดให้ตรงสีชมพู!'}</span>
          <span>{halfYards}y</span>
          <span>{club.maxDistanceYards}y</span>
        </div>
      </div>
    </div>
  );
};
