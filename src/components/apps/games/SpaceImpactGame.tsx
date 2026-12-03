import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { VirtualKeyEvent } from '../../../types/phone';
import {
  playBonusChime,
  playExplosionBeep,
  playGameOverJingle,
  playLaserBeep,
  playLevelUpChime,
} from '../../../utils/retroSound';

interface SpaceImpactGameProps {
  bestScore: number;
  soundEnabled: boolean;
  onReportScore: (score: number) => void;
  onExit: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
}

type GameState = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  friendly: boolean;
  power?: boolean;
}

interface Enemy {
  id: number;
  kind: 'scout' | 'sine' | 'cruiser' | 'boss';
  x: number;
  y: number;
  baseY: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  vx: number;
  phase: number;
  fireCooldown: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'life' | 'rapid';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const LOGICAL_W = 320;
const LOGICAL_H = 220;

export function SpaceImpactGame({
  bestScore,
  soundEnabled,
  onReportScore,
  onExit,
  onRegisterKeyHandler,
}: SpaceImpactGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [wave, setWave] = useState(1);
  const [autoFire, setAutoFire] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shipRef = useRef({ x: 34, y: LOGICAL_H / 2, targetY: LOGICAL_H / 2, invuln: 0, rapidTimer: 0 });
  const bulletsRef = useRef<Bullet[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const pickupsRef = useRef<Pickup[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const starsRef = useRef(
    Array.from({ length: 28 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      speed: 0.4 + Math.random() * 1.1,
    }))
  );

  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const waveRef = useRef(1);
  const killsInWaveRef = useRef(0);
  const bossActiveRef = useRef(false);
  const spawnTimerRef = useRef(0);
  const fireTimerRef = useRef(0);
  const nextIdRef = useRef(1);
  const soundRef = useRef(soundEnabled);
  const autoFireRef = useRef(autoFire);
  const draggingRef = useRef(false);

  soundRef.current = soundEnabled;
  autoFireRef.current = autoFire;

  const spawnExplosion = (x: number, y: number, color: string, count = 10) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.4;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 16 + Math.floor(Math.random() * 12),
        color,
      });
    }
  };

  const firePlayerShot = useCallback((burst = false) => {
    const ship = shipRef.current;
    const rapid = ship.rapidTimer > 0 || burst;
    if (rapid) {
      bulletsRef.current.push(
        { x: ship.x + 14, y: ship.y - 4, vx: 6.2, vy: 0, friendly: true, power: true },
        { x: ship.x + 14, y: ship.y + 4, vx: 6.2, vy: 0, friendly: true, power: true }
      );
    } else {
      bulletsRef.current.push({
        x: ship.x + 14,
        y: ship.y,
        vx: 5.8,
        vy: 0,
        friendly: true,
      });
    }
    playLaserBeep(soundRef.current);
  }, []);

  const resetAndStart = useCallback(() => {
    shipRef.current = { x: 34, y: LOGICAL_H / 2, targetY: LOGICAL_H / 2, invuln: 30, rapidTimer: 0 };
    bulletsRef.current = [];
    enemiesRef.current = [];
    pickupsRef.current = [];
    particlesRef.current = [];
    scoreRef.current = 0;
    livesRef.current = 3;
    waveRef.current = 1;
    killsInWaveRef.current = 0;
    bossActiveRef.current = false;
    spawnTimerRef.current = 35;
    fireTimerRef.current = 0;
    setScore(0);
    setLives(3);
    setWave(1);
    setGameState('PLAYING');
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;

    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    ctx.save();
    ctx.scale((cw * dpr) / LOGICAL_W, (ch * dpr) / LOGICAL_H);

    // Deep retro monochrome-teal phosphor space backdrop
    ctx.fillStyle = '#091018';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Scrolling stars
    ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
    for (const s of starsRef.current) {
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.speed > 1 ? 2 : 1.2, 1.2);
    }

    // Pickups
    for (const p of pickupsRef.current) {
      ctx.fillStyle = p.kind === 'life' ? '#fb7185' : '#fbbf24';
      ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
      ctx.fillStyle = '#091018';
      ctx.fillRect(p.x - 1, p.y - 3, 2, 6);
      if (p.kind === 'life') {
        ctx.fillRect(p.x - 3, p.y - 1, 6, 2);
      }
    }

    // Player pixel starfighter
    const ship = shipRef.current;
    if (ship.invuln <= 0 || Math.floor(ship.invuln / 4) % 2 === 0) {
      const sx = Math.round(ship.x);
      const sy = Math.round(ship.y);
      // Thruster flame
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(sx - 14 - (Math.random() > 0.5 ? 3 : 0), sy - 2, 5, 4);
      // Hull
      ctx.fillStyle = ship.rapidTimer > 0 ? '#fde047' : '#38bdf8';
      ctx.fillRect(sx - 9, sy - 4, 16, 8);
      ctx.fillRect(sx + 7, sy - 2, 6, 4);
      // Wings
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(sx - 11, sy - 8, 8, 4);
      ctx.fillRect(sx - 11, sy + 4, 8, 4);
      // Cockpit
      ctx.fillStyle = '#091018';
      ctx.fillRect(sx + 1, sy - 2, 4, 4);
    }

    // Enemies
    for (const e of enemiesRef.current) {
      const ex = Math.round(e.x);
      const ey = Math.round(e.y);
      if (e.kind === 'boss') {
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(ex - e.w / 2, ey - e.h / 2, e.w, e.h);
        ctx.fillStyle = '#fda4af';
        ctx.fillRect(ex - e.w / 2 - 5, ey - 10, 7, 20);
        ctx.fillStyle = '#091018';
        ctx.fillRect(ex - 6, ey - 6, 12, 12);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(ex - 3, ey - 3, 6, 6);

        // Boss HP bar cleanly docked above boss
        const barW = 46;
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(ex - barW / 2, ey - e.h / 2 - 7, barW, 3);
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(ex - barW / 2, ey - e.h / 2 - 7, barW * (e.hp / e.maxHp), 3);
      } else if (e.kind === 'cruiser') {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(ex - 11, ey - 8, 22, 16);
        ctx.fillStyle = '#fed7aa';
        ctx.fillRect(ex - 14, ey - 4, 5, 8);
        ctx.fillStyle = '#091018';
        ctx.fillRect(ex - 4, ey - 3, 6, 6);
      } else if (e.kind === 'sine') {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(ex - 8, ey - 5, 16, 10);
        ctx.fillRect(ex - 4, ey - 8, 8, 16);
      } else {
        ctx.fillStyle = '#a3e635';
        ctx.fillRect(ex - 8, ey - 5, 14, 10);
        ctx.fillRect(ex - 11, ey - 2, 4, 4);
      }
    }

    // Lasers & Enemy Shots
    for (const b of bulletsRef.current) {
      if (b.friendly) {
        ctx.fillStyle = b.power ? '#fde047' : '#7dd3fc';
        ctx.fillRect(b.x - 4, b.y - 1.5, 9, 3);
      } else {
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(b.x - 3, b.y - 2, 6, 4);
      }
    }

    // Explosion pixels
    for (const pt of particlesRef.current) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, 2.5, 2.5);
    }

    ctx.restore();
  }, []);

  // Main requestAnimationFrame loop (respects E-ink throttle automatically!)
  useEffect(() => {
    drawFrame();
    if (gameState !== 'PLAYING') return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(2.2, (now - lastTime) / 16.67);
      lastTime = now;

      // Update stars
      for (const s of starsRef.current) {
        s.x -= s.speed * dt;
        if (s.x < 0) {
          s.x = LOGICAL_W;
          s.y = Math.random() * LOGICAL_H;
        }
      }

      const ship = shipRef.current;
      ship.y += (ship.targetY - ship.y) * Math.min(1, 0.28 * dt);
      ship.y = Math.max(16, Math.min(LOGICAL_H - 16, ship.y));
      ship.targetY = Math.max(16, Math.min(LOGICAL_H - 16, ship.targetY));
      if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);
      if (ship.rapidTimer > 0) ship.rapidTimer = Math.max(0, ship.rapidTimer - dt);

      // Auto-fire cadence
      if (autoFireRef.current) {
        fireTimerRef.current -= dt;
        if (fireTimerRef.current <= 0) {
          firePlayerShot(false);
          fireTimerRef.current = ship.rapidTimer > 0 ? 10 : 16;
        }
      }

      // Spawn enemies or wave boss
      spawnTimerRef.current -= dt;
      if (spawnTimerRef.current <= 0 && !bossActiveRef.current) {
        if (killsInWaveRef.current >= 10 + waveRef.current * 2) {
          bossActiveRef.current = true;
          const bossHp = 12 + waveRef.current * 5;
          enemiesRef.current.push({
            id: nextIdRef.current++,
            kind: 'boss',
            x: LOGICAL_W + 26,
            y: LOGICAL_H / 2,
            baseY: LOGICAL_H / 2,
            w: 30,
            h: 34,
            hp: bossHp,
            maxHp: bossHp,
            vx: -0.9,
            phase: 0,
            fireCooldown: 40,
          });
        } else {
          const r = Math.random();
          const w = waveRef.current;
          const kind: Enemy['kind'] = r < 0.45 ? 'scout' : r < 0.78 ? 'sine' : 'cruiser';
          const y = 24 + Math.random() * (LOGICAL_H - 48);
          enemiesRef.current.push({
            id: nextIdRef.current++,
            kind,
            x: LOGICAL_W + 18,
            y,
            baseY: y,
            w: kind === 'cruiser' ? 22 : 16,
            h: kind === 'cruiser' ? 16 : 12,
            hp: kind === 'cruiser' ? 3 : kind === 'sine' ? 2 : 1,
            maxHp: kind === 'cruiser' ? 3 : kind === 'sine' ? 2 : 1,
            vx: -(1.35 + Math.min(1.6, w * 0.16) + (kind === 'scout' ? 0.55 : 0)),
            phase: Math.random() * Math.PI * 2,
            fireCooldown: kind === 'cruiser' ? 58 : 95,
          });
          spawnTimerRef.current = Math.max(24, 56 - w * 4);
        }
      }

      // Update bullets
      bulletsRef.current = bulletsRef.current.filter((b) => {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        return b.x > -10 && b.x < LOGICAL_W + 12 && b.y > -10 && b.y < LOGICAL_H + 10;
      });

      // Update enemies
      const nextEnemies: Enemy[] = [];
      for (const e of enemiesRef.current) {
        if (e.kind === 'boss') {
          if (e.x > LOGICAL_W - 44) {
            e.x += e.vx * dt;
          } else {
            e.phase += 0.045 * dt;
            e.y = LOGICAL_H / 2 + Math.sin(e.phase) * (LOGICAL_H * 0.34);
          }
          e.fireCooldown -= dt;
          if (e.fireCooldown <= 0) {
            bulletsRef.current.push(
              { x: e.x - 16, y: e.y - 8, vx: -3.2, vy: -0.45, friendly: false },
              { x: e.x - 16, y: e.y + 8, vx: -3.2, vy: 0.45, friendly: false }
            );
            e.fireCooldown = Math.max(30, 52 - waveRef.current * 3);
          }
        } else {
          e.x += e.vx * dt;
          if (e.kind === 'sine') {
            e.phase += 0.09 * dt;
            e.y = Math.max(16, Math.min(LOGICAL_H - 16, e.baseY + Math.sin(e.phase) * 26));
          }
          if (e.kind === 'cruiser') {
            e.fireCooldown -= dt;
            if (e.fireCooldown <= 0 && e.x < LOGICAL_W - 20) {
              bulletsRef.current.push({ x: e.x - 12, y: e.y, vx: -3.0, vy: 0, friendly: false });
              e.fireCooldown = 75;
            }
          }
        }

        // Check friendly bullets hitting enemy
        let destroyed = false;
        for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
          const b = bulletsRef.current[i];
          if (!b.friendly) continue;
          if (Math.abs(b.x - e.x) < e.w / 2 + 5 && Math.abs(b.y - e.y) < e.h / 2 + 4) {
            bulletsRef.current.splice(i, 1);
            e.hp -= 1;
            if (e.hp <= 0) {
              destroyed = true;
              playExplosionBeep(soundRef.current);
              spawnExplosion(e.x, e.y, e.kind === 'boss' ? '#fb7185' : '#fde047', e.kind === 'boss' ? 22 : 10);
              const pts = e.kind === 'boss' ? 250 : e.kind === 'cruiser' ? 40 : e.kind === 'sine' ? 25 : 15;
              scoreRef.current += pts;
              setScore(scoreRef.current);
              onReportScore(scoreRef.current);

              if (e.kind === 'boss') {
                bossActiveRef.current = false;
                killsInWaveRef.current = 0;
                waveRef.current += 1;
                setWave(waveRef.current);
                playLevelUpChime(soundRef.current);
                pickupsRef.current.push({ x: e.x, y: e.y, kind: 'life' });
              } else {
                killsInWaveRef.current += 1;
                if (Math.random() < 0.14) {
                  pickupsRef.current.push({
                    x: e.x,
                    y: e.y,
                    kind: Math.random() < 0.35 ? 'life' : 'rapid',
                  });
                }
              }
              break;
            }
          }
        }

        if (destroyed) continue;

        // Check collision with player ship
        if (
          ship.invuln <= 0 &&
          Math.abs(e.x - ship.x) < e.w / 2 + 10 &&
          Math.abs(e.y - ship.y) < e.h / 2 + 7
        ) {
          ship.invuln = 65;
          livesRef.current -= 1;
          setLives(livesRef.current);
          playExplosionBeep(soundRef.current);
          spawnExplosion(ship.x, ship.y, '#38bdf8', 14);
          if (e.kind !== 'boss') {
            continue;
          }
        }

        if (e.x > -28) nextEnemies.push(e);
      }
      enemiesRef.current = nextEnemies;

      // Enemy bullets hitting player
      for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
        const b = bulletsRef.current[i];
        if (b.friendly) continue;
        if (ship.invuln <= 0 && Math.abs(b.x - ship.x) < 11 && Math.abs(b.y - ship.y) < 8) {
          bulletsRef.current.splice(i, 1);
          ship.invuln = 65;
          livesRef.current -= 1;
          setLives(livesRef.current);
          playExplosionBeep(soundRef.current);
          spawnExplosion(ship.x, ship.y, '#fb7185', 12);
        }
      }

      // Pickups
      pickupsRef.current = pickupsRef.current.filter((p) => {
        p.x -= 1.25 * dt;
        if (Math.abs(p.x - ship.x) < 15 && Math.abs(p.y - ship.y) < 14) {
          playBonusChime(soundRef.current);
          if (p.kind === 'life') {
            livesRef.current = Math.min(5, livesRef.current + 1);
            setLives(livesRef.current);
          } else {
            ship.rapidTimer = 360;
          }
          return false;
        }
        return p.x > -12;
      });

      // Particles
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        return pt.life > 0;
      });

      drawFrame();

      if (livesRef.current <= 0) {
        playGameOverJingle(soundRef.current);
        onReportScore(scoreRef.current);
        setGameState('GAME_OVER');
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [drawFrame, firePlayerShot, gameState, onReportScore]);

  // Wire Click Wheel + QWERTY controls
  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'select' || ev.type === 'enter' || ev.type === 'space') {
        if (gameState === 'TITLE' || gameState === 'GAME_OVER') {
          resetAndStart();
        } else if (gameState === 'PAUSED') {
          setGameState('PLAYING');
        } else {
          firePlayerShot(true);
        }
        return;
      }

      if (gameState !== 'PLAYING') return;

      const ship = shipRef.current;
      if (ev.type === 'up') {
        ship.targetY = Math.max(16, ship.targetY - 24);
      } else if (ev.type === 'down') {
        ship.targetY = Math.min(LOGICAL_H - 16, ship.targetY + 24);
      } else if (ev.type === 'left') {
        ship.x = Math.max(20, ship.x - 20);
      } else if (ev.type === 'right') {
        ship.x = Math.min(130, ship.x + 20);
      } else if (ev.type === 'char' && ev.value) {
        const ch = ev.value.toLowerCase();
        if (ch === 'w' || ch === '2') ship.targetY = Math.max(16, ship.targetY - 24);
        else if (ch === 's' || ch === '8') ship.targetY = Math.min(LOGICAL_H - 16, ship.targetY + 24);
        else if (ch === 'a' || ch === '4') ship.x = Math.max(20, ship.x - 20);
        else if (ch === 'd' || ch === '6') ship.x = Math.min(130, ship.x + 20);
        else if (ch === '5' || ch === 'f') firePlayerShot(true);
      }
    });
  }, [firePlayerShot, gameState, onRegisterKeyHandler, resetAndStart]);

  const moveShipFromPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.height) return;
    const relY = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    shipRef.current.targetY = Math.max(16, Math.min(LOGICAL_H - 16, relY));
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-0.5 pb-1 select-none">
      {/* Unobtrusive Top Game HUD */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={onExit}
          aria-label="Back to Games"
          className="h-7 px-1.5 -ml-1 rounded-lg flex items-center gap-1 text-sky-300 hover:bg-white/10 text-xs font-medium cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Space</span>
        </button>

        <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-white/80">
          <span className="flex items-center gap-0.5 text-rose-400" aria-label={`${lives} lives`}>
            <Heart className="w-3 h-3 fill-current" />
            <span>{lives}</span>
          </span>
          <span className="text-white/25">·</span>
          <span>
            <span className="text-white/40 mr-0.5">W</span>
            {wave}
          </span>
          <span className="text-white/25">·</span>
          <strong className="text-sky-300">{score}</strong>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAutoFire((v) => !v)}
            aria-label="Toggle auto-fire"
            title="Auto-fire"
            className={`h-7 px-1.5 rounded-lg text-[10px] font-mono-tabular font-bold flex items-center gap-0.5 cursor-pointer ${
              autoFire ? 'bg-amber-400/20 text-amber-300' : 'bg-white/[0.07] text-white/45'
            }`}
          >
            <Zap className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (gameState === 'PLAYING') setGameState('PAUSED');
              else if (gameState === 'PAUSED') setGameState('PLAYING');
              else resetAndStart();
            }}
            aria-label={gameState === 'PLAYING' ? 'Pause' : 'Play'}
            className="h-7 w-7 rounded-lg bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-white/85 cursor-pointer"
          >
            {gameState === 'PLAYING' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Active Arcade Canvas */}
      <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-sky-400/25 bg-[#091018]">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (gameState !== 'PLAYING') return;
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            moveShipFromPointer(e);
            if (!autoFire) firePlayerShot(false);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current && gameState === 'PLAYING') {
              moveShipFromPointer(e);
            }
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          className="w-full h-full block touch-none"
        />

        {gameState === 'TITLE' && (
          <div className="absolute inset-0 bg-[#070c14]/84 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[17px] font-bold tracking-tight text-sky-300">Space Impact</div>
            <div className="text-[11px] text-white/55 mt-1">
              Wheel Up/Down · OK Burst Fire
            </div>
            {bestScore > 0 && (
              <div className="font-mono-tabular text-[11px] text-amber-300/85 mt-1.5">
                High Score {bestScore}
              </div>
            )}
            <button
              type="button"
              onClick={resetAndStart}
              className="mt-3.5 h-8 px-5 rounded-lg bg-sky-400 hover:bg-sky-300 text-[#071018] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Game</span>
            </button>
          </div>
        )}

        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#070c14]/80 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[15px] font-bold text-white">Paused</div>
            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="h-8 px-4 rounded-lg bg-sky-400 text-[#071018] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={resetAndStart}
                className="h-8 px-3 rounded-lg bg-white/10 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-[#070c14]/88 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[15px] font-bold text-rose-300">Game Over</div>
            <div className="font-mono-tabular text-2xl font-bold text-sky-300 mt-1">{score}</div>
            <div className="font-mono-tabular text-[11px] text-white/50 mt-0.5">
              Wave {wave} · Best {Math.max(bestScore, score)}
            </div>
            <button
              type="button"
              onClick={resetAndStart}
              className="mt-3.5 h-8 px-5 rounded-lg bg-sky-400 hover:bg-sky-300 text-[#071018] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Play Again</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
