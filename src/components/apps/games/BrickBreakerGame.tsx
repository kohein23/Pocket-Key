import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Pause, Play, RotateCcw } from 'lucide-react';
import { VirtualKeyEvent } from '../../../types/phone';
import {
  playBonusChime,
  playBrickHit,
  playGameOverJingle,
  playLevelUpChime,
  playPaddleBounce,
} from '../../../utils/retroSound';

interface BrickBreakerGameProps {
  bestScore: number;
  soundEnabled: boolean;
  onReportScore: (score: number) => void;
  onExit: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
}

type GameState = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
}

interface Drop {
  x: number;
  y: number;
  kind: 'wide' | 'multi' | 'life';
}

const LOGICAL_W = 300;
const LOGICAL_H = 240;
const PADDLE_Y = LOGICAL_H - 18;
const PADDLE_H = 8;
const BALL_R = 4.2;

const ROW_COLORS = ['#fb7185', '#fb923c', '#fbbf24', '#a3e635', '#38bdf8'];

function buildLevelBricks(level: number): Brick[] {
  const cols = 8;
  const rows = 5;
  const padX = 10;
  const gap = 4;
  const brickW = (LOGICAL_W - padX * 2 - gap * (cols - 1)) / cols;
  const brickH = 12;
  const topY = 20;
  const pattern = (level - 1) % 4;
  const bricks: Brick[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let include = true;
      if (pattern === 1) {
        // Pyramid
        include = c >= r - 1 && c <= cols - r;
      } else if (pattern === 2) {
        // Checkerboard fortress
        include = (r + c) % 2 === 0 || r === 0;
      } else if (pattern === 3) {
        // Twin towers
        include = c !== 3 && c !== 4 ? true : r < 2;
      }
      if (!include) continue;

      const armored = r === 0 && (level >= 2 || c % 2 === 0);
      const hp = armored ? 2 : 1;
      bricks.push({
        x: padX + c * (brickW + gap),
        y: topY + r * (brickH + gap),
        w: brickW,
        h: brickH,
        hp,
        maxHp: hp,
        color: armored ? '#cbd5e1' : ROW_COLORS[r % ROW_COLORS.length],
      });
    }
  }
  return bricks;
}

export function BrickBreakerGame({
  bestScore,
  soundEnabled,
  onReportScore,
  onExit,
  onRegisterKeyHandler,
}: BrickBreakerGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paddleRef = useRef({ x: LOGICAL_W / 2, targetX: LOGICAL_W / 2, w: 62, wideTimer: 0 });
  const ballsRef = useRef<Ball[]>([{ x: LOGICAL_W / 2, y: PADDLE_Y - BALL_R - 1, vx: 2.1, vy: -2.8, stuck: true }]);
  const bricksRef = useRef<Brick[]>(buildLevelBricks(1));
  const dropsRef = useRef<Drop[]>([]);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const levelRef = useRef(1);
  const comboRef = useRef(0);
  const soundRef = useRef(soundEnabled);
  const draggingRef = useRef(false);

  soundRef.current = soundEnabled;

  const launchStuckBalls = useCallback(() => {
    const baseSpeed = 2.9 + Math.min(1.4, (levelRef.current - 1) * 0.25);
    for (const b of ballsRef.current) {
      if (b.stuck) {
        b.stuck = false;
        const angle = -Math.PI / 2 + (Math.random() * 0.6 - 0.3);
        b.vx = Math.cos(angle) * baseSpeed;
        b.vy = Math.sin(angle) * baseSpeed;
        playPaddleBounce(soundRef.current);
      }
    }
  }, []);

  const resetBallOnPaddle = useCallback(() => {
    const p = paddleRef.current;
    ballsRef.current = [{ x: p.x, y: PADDLE_Y - BALL_R - 1, vx: 2.0, vy: -2.9, stuck: true }];
    comboRef.current = 0;
  }, []);

  const resetAndStart = useCallback(() => {
    paddleRef.current = { x: LOGICAL_W / 2, targetX: LOGICAL_W / 2, w: 62, wideTimer: 0 };
    bricksRef.current = buildLevelBricks(1);
    dropsRef.current = [];
    scoreRef.current = 0;
    livesRef.current = 3;
    levelRef.current = 1;
    comboRef.current = 0;
    setScore(0);
    setLives(3);
    setLevel(1);
    resetBallOnPaddle();
    setGameState('PLAYING');
    // Auto-launch right away for immediate arcade flow
    window.setTimeout(() => launchStuckBalls(), 180);
  }, [launchStuckBalls, resetBallOnPaddle]);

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

    // Deep slate arcade background
    ctx.fillStyle = '#0e1118';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Bricks
    for (const br of bricksRef.current) {
      ctx.fillStyle = br.hp === 1 && br.maxHp === 2 ? '#94a3b8' : br.color;
      ctx.fillRect(br.x, br.y, br.w, br.h);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(br.x, br.y, br.w, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(br.x, br.y + br.h - 2, br.w, 2);
    }

    // Falling power-up capsules
    for (const d of dropsRef.current) {
      ctx.fillStyle = d.kind === 'wide' ? '#38bdf8' : d.kind === 'multi' ? '#fbbf24' : '#fb7185';
      ctx.fillRect(d.x - 11, d.y - 5, 22, 10);
      ctx.fillStyle = '#0b0e14';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.kind === 'wide' ? 'W+' : d.kind === 'multi' ? 'x3' : '+1', d.x, d.y + 0.5);
    }

    // Paddle
    const p = paddleRef.current;
    ctx.fillStyle = p.wideTimer > 0 ? '#38bdf8' : '#fbbf24';
    ctx.fillRect(p.x - p.w / 2, PADDLE_Y, p.w, PADDLE_H);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(p.x - p.w / 2 + 2, PADDLE_Y + 1, p.w - 4, 2);

    // Balls
    ctx.fillStyle = '#ffffff';
    for (const b of ballsRef.current) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }, []);

  // Main physics loop
  useEffect(() => {
    drawFrame();
    if (gameState !== 'PLAYING') return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(2.0, (now - lastTime) / 16.67);
      lastTime = now;

      const p = paddleRef.current;
      if (p.wideTimer > 0) {
        p.wideTimer = Math.max(0, p.wideTimer - dt);
        if (p.wideTimer === 0) p.w = 62;
      }

      p.x += (p.targetX - p.x) * Math.min(1, 0.34 * dt);
      const halfP = p.w / 2;
      p.x = Math.max(halfP + 4, Math.min(LOGICAL_W - halfP - 4, p.x));
      p.targetX = Math.max(halfP + 4, Math.min(LOGICAL_W - halfP - 4, p.targetX));

      // Update balls
      const survivingBalls: Ball[] = [];
      for (const b of ballsRef.current) {
        if (b.stuck) {
          b.x = p.x;
          b.y = PADDLE_Y - BALL_R - 1;
          survivingBalls.push(b);
          continue;
        }

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        // Walls
        if (b.x - BALL_R < 0) {
          b.x = BALL_R;
          b.vx = Math.abs(b.vx);
        } else if (b.x + BALL_R > LOGICAL_W) {
          b.x = LOGICAL_W - BALL_R;
          b.vx = -Math.abs(b.vx);
        }
        if (b.y - BALL_R < 0) {
          b.y = BALL_R;
          b.vy = Math.abs(b.vy);
        }

        // Paddle collision with classic spin angle control
        if (
          b.vy > 0 &&
          b.y + BALL_R >= PADDLE_Y &&
          b.y - BALL_R <= PADDLE_Y + PADDLE_H &&
          b.x >= p.x - halfP - BALL_R &&
          b.x <= p.x + halfP + BALL_R
        ) {
          const hitOffset = Math.max(-1, Math.min(1, (b.x - p.x) / halfP));
          const speed = Math.min(5.2, Math.hypot(b.vx, b.vy) * 1.015);
          const bounceAngle = -Math.PI / 2 + hitOffset * 1.05;
          b.vx = Math.cos(bounceAngle) * speed;
          b.vy = Math.sin(bounceAngle) * speed;
          b.y = PADDLE_Y - BALL_R - 0.5;
          comboRef.current = 0;
          playPaddleBounce(soundRef.current);
        }

        // Brick collisions
        for (let i = bricksRef.current.length - 1; i >= 0; i--) {
          const br = bricksRef.current[i];
          if (
            b.x + BALL_R > br.x &&
            b.x - BALL_R < br.x + br.w &&
            b.y + BALL_R > br.y &&
            b.y - BALL_R < br.y + br.h
          ) {
            const overlapLeft = b.x + BALL_R - br.x;
            const overlapRight = br.x + br.w - (b.x - BALL_R);
            const overlapTop = b.y + BALL_R - br.y;
            const overlapBottom = br.y + br.h - (b.y - BALL_R);
            const minX = Math.min(overlapLeft, overlapRight);
            const minY = Math.min(overlapTop, overlapBottom);
            if (minX < minY) b.vx = -b.vx;
            else b.vy = -b.vy;

            br.hp -= 1;
            comboRef.current += 1;
            playBrickHit(soundRef.current, comboRef.current);

            if (br.hp <= 0) {
              bricksRef.current.splice(i, 1);
              scoreRef.current += 15 + Math.min(35, comboRef.current * 5);
              setScore(scoreRef.current);
              onReportScore(scoreRef.current);

              if (Math.random() < 0.16) {
                const r = Math.random();
                dropsRef.current.push({
                  x: br.x + br.w / 2,
                  y: br.y + br.h / 2,
                  kind: r < 0.45 ? 'wide' : r < 0.85 ? 'multi' : 'life',
                });
              }
            }
            break;
          }
        }

        if (b.y - BALL_R <= LOGICAL_H + 6) {
          survivingBalls.push(b);
        }
      }

      ballsRef.current = survivingBalls;

      // Update falling drops
      dropsRef.current = dropsRef.current.filter((d) => {
        d.y += 1.65 * dt;
        if (
          d.y + 5 >= PADDLE_Y &&
          d.y - 5 <= PADDLE_Y + PADDLE_H &&
          d.x + 11 >= p.x - halfP &&
          d.x - 11 <= p.x + halfP
        ) {
          playBonusChime(soundRef.current);
          if (d.kind === 'wide') {
            p.w = 92;
            p.wideTimer = 460;
          } else if (d.kind === 'life') {
            livesRef.current = Math.min(5, livesRef.current + 1);
            setLives(livesRef.current);
          } else if (d.kind === 'multi' && ballsRef.current.length < 5) {
            const src = ballsRef.current[0];
            if (src) {
              ballsRef.current.push(
                { x: src.x, y: src.y, vx: -src.vx - 0.6, vy: -Math.abs(src.vy), stuck: false },
                { x: src.x, y: src.y, vx: src.vx + 0.6, vy: -Math.abs(src.vy), stuck: false }
              );
            }
          }
          return false;
        }
        return d.y < LOGICAL_H + 12;
      });

      // Level Cleared!
      if (bricksRef.current.length === 0) {
        levelRef.current += 1;
        setLevel(levelRef.current);
        scoreRef.current += 100;
        setScore(scoreRef.current);
        onReportScore(scoreRef.current);
        bricksRef.current = buildLevelBricks(levelRef.current);
        dropsRef.current = [];
        playLevelUpChime(soundRef.current);
        resetBallOnPaddle();
        window.setTimeout(() => launchStuckBalls(), 350);
      }

      // Lost all balls
      if (ballsRef.current.length === 0) {
        livesRef.current -= 1;
        setLives(livesRef.current);
        if (livesRef.current <= 0) {
          playGameOverJingle(soundRef.current);
          onReportScore(scoreRef.current);
          drawFrame();
          setGameState('GAME_OVER');
          return;
        }
        resetBallOnPaddle();
      }

      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [drawFrame, gameState, launchStuckBalls, onReportScore, resetBallOnPaddle]);

  // Wire iPod Click Wheel (both Left/Right AND circular scroll Up/Down!) + QWERTY
  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'select' || ev.type === 'enter' || ev.type === 'space') {
        if (gameState === 'TITLE' || gameState === 'GAME_OVER') {
          resetAndStart();
        } else if (gameState === 'PAUSED') {
          setGameState('PLAYING');
        } else if (ballsRef.current.some((b) => b.stuck)) {
          launchStuckBalls();
        } else {
          setGameState('PAUSED');
        }
        return;
      }

      if (gameState !== 'PLAYING') return;

      const p = paddleRef.current;
      const step = 28;
      // Classic iPod Click Wheel Brick physics: counter-clockwise (up) = left, clockwise (down) = right!
      if (ev.type === 'left' || ev.type === 'up') {
        p.targetX = Math.max(p.w / 2 + 4, p.targetX - step);
      } else if (ev.type === 'right' || ev.type === 'down') {
        p.targetX = Math.min(LOGICAL_W - p.w / 2 - 4, p.targetX + step);
      } else if (ev.type === 'char' && ev.value) {
        const ch = ev.value.toLowerCase();
        if (ch === 'a' || ch === '4') p.targetX = Math.max(p.w / 2 + 4, p.targetX - step);
        else if (ch === 'd' || ch === '6') p.targetX = Math.min(LOGICAL_W - p.w / 2 - 4, p.targetX + step);
        else if (ch === '5') launchStuckBalls();
      }
    });
  }, [gameState, launchStuckBalls, onRegisterKeyHandler, resetAndStart]);

  const movePaddleFromPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const halfP = paddleRef.current.w / 2;
    paddleRef.current.targetX = Math.max(halfP + 4, Math.min(LOGICAL_W - halfP - 4, relX));
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-0.5 pb-1 select-none">
      {/* Unobtrusive Top Game HUD */}
      <div className="flex items-center justify-between gap-1.5 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={onExit}
          aria-label="Back to Games"
          className="h-7 px-1.5 -ml-1 rounded-lg flex items-center gap-1 text-amber-300 hover:bg-white/10 text-xs font-medium cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Brick</span>
        </button>

        <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-white/80">
          <span className="flex items-center gap-0.5 text-rose-400" aria-label={`${lives} lives`}>
            <Heart className="w-3 h-3 fill-current" />
            <span>{lives}</span>
          </span>
          <span className="text-white/25">·</span>
          <span>
            <span className="text-white/40 mr-0.5">LV</span>
            {level}
          </span>
          <span className="text-white/25">·</span>
          <strong className="text-amber-300">{score}</strong>
        </div>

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

      {/* Active Arcade Canvas */}
      <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-amber-400/25 bg-[#0e1118]">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (gameState !== 'PLAYING') return;
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            movePaddleFromPointer(e);
            if (ballsRef.current.some((b) => b.stuck)) launchStuckBalls();
          }}
          onPointerMove={(e) => {
            if (draggingRef.current && gameState === 'PLAYING') {
              movePaddleFromPointer(e);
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
          <div className="absolute inset-0 bg-[#0b0d13]/84 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[17px] font-bold tracking-tight text-amber-300">Brick Breaker</div>
            <div className="text-[11px] text-white/55 mt-1">
              Spin Click Wheel · Left/Right · Drag
            </div>
            {bestScore > 0 && (
              <div className="font-mono-tabular text-[11px] text-amber-200/80 mt-1.5">
                High Score {bestScore}
              </div>
            )}
            <button
              type="button"
              onClick={resetAndStart}
              className="mt-3.5 h-8 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0c0e14] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Game</span>
            </button>
          </div>
        )}

        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#0b0d13]/80 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[15px] font-bold text-white">Paused</div>
            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="h-8 px-4 rounded-lg bg-amber-400 text-[#0c0e14] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
          <div className="absolute inset-0 bg-[#0b0d13]/88 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[15px] font-bold text-rose-300">Game Over</div>
            <div className="font-mono-tabular text-2xl font-bold text-amber-300 mt-1">{score}</div>
            <div className="font-mono-tabular text-[11px] text-white/50 mt-0.5">
              Level {level} · Best {Math.max(bestScore, score)}
            </div>
            <button
              type="button"
              onClick={resetAndStart}
              className="mt-3.5 h-8 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0c0e14] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
