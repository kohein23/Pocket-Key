import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw } from 'lucide-react';
import { VirtualKeyEvent } from '../../../types/phone';
import {
  playBonusChime,
  playEatBeep,
  playGameOverJingle,
} from '../../../utils/retroSound';

interface SnakeGameProps {
  bestScore: number;
  soundEnabled: boolean;
  onReportScore: (score: number) => void;
  onExit: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
}

type GameState = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type Dir = 'up' | 'down' | 'left' | 'right';
interface Point {
  x: number;
  y: number;
}

const COLS = 20;
const ROWS = 16;

function oppositeDir(a: Dir, b: Dir): boolean {
  return (
    (a === 'up' && b === 'down') ||
    (a === 'down' && b === 'up') ||
    (a === 'left' && b === 'right') ||
    (a === 'right' && b === 'left')
  );
}

function randomFreeCell(occupied: Point[], extra?: Point | null): Point {
  const taken = new Set(occupied.map((p) => `${p.x},${p.y}`));
  if (extra) taken.add(`${extra.x},${extra.y}`);
  const free: Point[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!taken.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  if (free.length === 0) return { x: 0, y: 0 };
  return free[Math.floor(Math.random() * free.length)];
}

export function SnakeGame({
  bestScore,
  soundEnabled,
  onReportScore,
  onExit,
  onRegisterKeyHandler,
}: SnakeGameProps) {
  const [gameState, setGameState] = useState<GameState>('TITLE');
  const [score, setScore] = useState(0);
  const [wrapWalls, setWrapWalls] = useState(true);
  const [bonusRatio, setBonusRatio] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakeRef = useRef<Point[]>([
    { x: 9, y: 8 },
    { x: 8, y: 8 },
    { x: 7, y: 8 },
    { x: 6, y: 8 },
  ]);
  const dirRef = useRef<Dir>('right');
  const dirQueueRef = useRef<Dir[]>([]);
  const foodRef = useRef<Point>({ x: 14, y: 8 });
  const bonusRef = useRef<{ pos: Point; ticksLeft: number; maxTicks: number } | null>(null);
  const eatenCountRef = useRef(0);
  const scoreRef = useRef(0);
  const soundRef = useRef(soundEnabled);
  const wrapRef = useRef(wrapWalls);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  soundRef.current = soundEnabled;
  wrapRef.current = wrapWalls;

  const draw = useCallback(() => {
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
    ctx.scale(dpr, dpr);

    // Classic Nokia-inspired dark olive phosphor matrix canvas
    ctx.fillStyle = '#0d1510';
    ctx.fillRect(0, 0, cw, ch);

    const cellW = cw / COLS;
    const cellH = ch / ROWS;
    const pad = Math.max(1, Math.min(cellW, cellH) * 0.12);

    // Subtle LCD dot-matrix cells
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.055)';
    ctx.lineWidth = 0.75;
    for (let x = 1; x < COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cellW, 0);
      ctx.lineTo(x * cellW, ch);
      ctx.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * cellH);
      ctx.lineTo(cw, y * cellH);
      ctx.stroke();
    }

    // Solid perimeter frame indicator if classic walls mode is active
    if (!wrapRef.current) {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, cw - 2, ch - 2);
    }

    // Normal food (classic cross-pixel apple)
    const f = foodRef.current;
    const fx = f.x * cellW;
    const fy = f.y * cellH;
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(fx + pad * 1.4, fy + pad * 1.4, cellW - pad * 2.8, cellH - pad * 2.8);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(fx + cellW * 0.34, fy + cellH * 0.34, cellW * 0.32, cellH * 0.32);

    // Bonus timed fruit (blinking diamond)
    const bonus = bonusRef.current;
    if (bonus) {
      const bx = bonus.pos.x * cellW + cellW / 2;
      const by = bonus.pos.y * cellH + cellH / 2;
      const pulse = 0.72 + Math.sin(Date.now() / 80) * 0.18;
      const r = Math.min(cellW, cellH) * 0.42 * pulse;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(bx, by - r);
      ctx.lineTo(bx + r, by);
      ctx.lineTo(bx, by + r);
      ctx.lineTo(bx - r, by);
      ctx.closePath();
      ctx.fill();
    }

    // Snake segments (crisp phosphor pixel blocks with eyes on head)
    const snake = snakeRef.current;
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const sx = seg.x * cellW;
      const sy = seg.y * cellH;
      const isHead = i === 0;
      const isTail = i === snake.length - 1;

      ctx.fillStyle = isHead ? '#d9f99d' : i % 2 === 0 ? '#a3e635' : '#84cc16';
      const inset = isTail ? pad * 1.7 : isHead ? pad * 0.6 : pad;
      ctx.fillRect(sx + inset, sy + inset, cellW - inset * 2, cellH - inset * 2);

      if (isHead) {
        ctx.fillStyle = '#0d1510';
        const eye = Math.max(1.8, Math.min(cellW, cellH) * 0.17);
        const dir = dirRef.current;
        if (dir === 'right' || dir === 'left') {
          const ex = dir === 'right' ? sx + cellW * 0.66 : sx + cellW * 0.2;
          ctx.fillRect(ex, sy + cellH * 0.24, eye, eye);
          ctx.fillRect(ex, sy + cellH * 0.62, eye, eye);
        } else {
          const ey = dir === 'down' ? sy + cellH * 0.66 : sy + cellH * 0.2;
          ctx.fillRect(sx + cellW * 0.24, ey, eye, eye);
          ctx.fillRect(sx + cellW * 0.62, ey, eye, eye);
        }
      }
    }

    ctx.restore();
  }, []);

  const resetAndStart = useCallback(() => {
    const startSnake: Point[] = [
      { x: 9, y: 8 },
      { x: 8, y: 8 },
      { x: 7, y: 8 },
      { x: 6, y: 8 },
    ];
    snakeRef.current = startSnake;
    dirRef.current = 'right';
    dirQueueRef.current = [];
    foodRef.current = randomFreeCell(startSnake);
    bonusRef.current = null;
    eatenCountRef.current = 0;
    scoreRef.current = 0;
    setScore(0);
    setBonusRatio(0);
    setGameState('PLAYING');
  }, []);

  const queueDirection = useCallback((next: Dir) => {
    const queue = dirQueueRef.current;
    const lastPlanned = queue.length > 0 ? queue[queue.length - 1] : dirRef.current;
    if (next === lastPlanned || oppositeDir(lastPlanned, next)) return;
    if (queue.length < 2) {
      queue.push(next);
    } else {
      queue[1] = next;
    }
  }, []);

  // Main fixed-step Snake tick loop
  useEffect(() => {
    draw();
    if (gameState !== 'PLAYING') return;

    let timerId: number | null = null;
    let alive = true;

    const step = () => {
      if (!alive) return;

      if (dirQueueRef.current.length > 0) {
        const nextDir = dirQueueRef.current.shift()!;
        if (!oppositeDir(dirRef.current, nextDir)) {
          dirRef.current = nextDir;
        }
      }

      const snake = snakeRef.current;
      const head = snake[0];
      const dir = dirRef.current;
      let nx = head.x + (dir === 'right' ? 1 : dir === 'left' ? -1 : 0);
      let ny = head.y + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0);

      if (wrapRef.current) {
        nx = (nx + COLS) % COLS;
        ny = (ny + ROWS) % ROWS;
      } else if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
        playGameOverJingle(soundRef.current);
        onReportScore(scoreRef.current);
        setGameState('GAME_OVER');
        draw();
        return;
      }

      const eatingNormal = nx === foodRef.current.x && ny === foodRef.current.y;
      const eatingBonus =
        bonusRef.current !== null &&
        nx === bonusRef.current.pos.x &&
        ny === bonusRef.current.pos.y;

      // Tail moves forward unless we are growing
      const checkBody = eatingNormal || eatingBonus ? snake : snake.slice(0, -1);
      if (checkBody.some((seg) => seg.x === nx && seg.y === ny)) {
        playGameOverJingle(soundRef.current);
        onReportScore(scoreRef.current);
        setGameState('GAME_OVER');
        draw();
        return;
      }

      const nextSnake = [{ x: nx, y: ny }, ...snake];
      if (!eatingNormal && !eatingBonus) {
        nextSnake.pop();
      }
      snakeRef.current = nextSnake;

      if (eatingNormal) {
        playEatBeep(soundRef.current);
        scoreRef.current += 10;
        eatenCountRef.current += 1;
        setScore(scoreRef.current);
        onReportScore(scoreRef.current);
        foodRef.current = randomFreeCell(nextSnake, bonusRef.current?.pos);

        if (eatenCountRef.current % 5 === 0 && !bonusRef.current) {
          bonusRef.current = {
            pos: randomFreeCell(nextSnake, foodRef.current),
            ticksLeft: 42,
            maxTicks: 42,
          };
          setBonusRatio(1);
        }
      }

      if (eatingBonus && bonusRef.current) {
        playBonusChime(soundRef.current);
        const bonusPts = 30 + Math.round((bonusRef.current.ticksLeft / bonusRef.current.maxTicks) * 20);
        scoreRef.current += bonusPts;
        setScore(scoreRef.current);
        onReportScore(scoreRef.current);
        bonusRef.current = null;
        setBonusRatio(0);
      } else if (bonusRef.current) {
        bonusRef.current.ticksLeft -= 1;
        if (bonusRef.current.ticksLeft <= 0) {
          bonusRef.current = null;
          setBonusRatio(0);
        } else {
          setBonusRatio(bonusRef.current.ticksLeft / bonusRef.current.maxTicks);
        }
      }

      draw();

      // Speed smoothly ramps up from 145ms to 74ms as score grows
      const speedMs = Math.max(74, 145 - Math.floor(scoreRef.current / 30) * 6);
      timerId = window.setTimeout(step, speedMs);
    };

    const initialSpeed = Math.max(74, 145 - Math.floor(scoreRef.current / 30) * 6);
    timerId = window.setTimeout(step, initialSpeed);

    return () => {
      alive = false;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [draw, gameState, onReportScore]);

  // Redraw when resizing or toggling walls on title screen
  useEffect(() => {
    draw();
  }, [draw, wrapWalls]);

  // Wire Click Wheel + QWERTY (WASD / 2-4-6-8 / OK / Space)
  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'select' || ev.type === 'enter' || ev.type === 'space') {
        if (gameState === 'TITLE' || gameState === 'GAME_OVER') {
          resetAndStart();
        } else if (gameState === 'PLAYING') {
          setGameState('PAUSED');
        } else if (gameState === 'PAUSED') {
          setGameState('PLAYING');
        }
        return;
      }

      let mapped: Dir | null = null;
      if (ev.type === 'up' || ev.type === 'down' || ev.type === 'left' || ev.type === 'right') {
        mapped = ev.type;
      } else if (ev.type === 'char' && ev.value) {
        const ch = ev.value.toLowerCase();
        if (ch === 'w' || ch === '2') mapped = 'up';
        else if (ch === 's' || ch === '8') mapped = 'down';
        else if (ch === 'a' || ch === '4') mapped = 'left';
        else if (ch === 'd' || ch === '6') mapped = 'right';
        else if (ch === '5') {
          if (gameState === 'PLAYING') setGameState('PAUSED');
          else if (gameState === 'PAUSED') setGameState('PLAYING');
          else resetAndStart();
        }
      }

      if (mapped && gameState === 'PLAYING') {
        queueDirection(mapped);
      }
    });
  }, [gameState, onRegisterKeyHandler, queueDirection, resetAndStart]);

  const handleCanvasPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCanvasPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || gameState !== 'PLAYING') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      queueDirection(dx > 0 ? 'right' : 'left');
    } else {
      queueDirection(dy > 0 ? 'down' : 'up');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-0.5 pb-1 select-none">
      {/* Unobtrusive Top Game HUD */}
      <div className="flex items-center justify-between gap-2 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={onExit}
          aria-label="Back to Games"
          className="h-7 px-1.5 -ml-1 rounded-lg flex items-center gap-1 text-lime-300 hover:bg-white/10 text-xs font-medium cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Snake</span>
        </button>

        <div className="flex items-center gap-2.5 font-mono-tabular text-[11px] text-white/80">
          <span>
            <span className="text-white/40 mr-1">SCR</span>
            <strong className="text-lime-300">{score}</strong>
          </span>
          <span className="text-white/25">/</span>
          <span>
            <span className="text-white/40 mr-1">HI</span>
            <strong className="text-amber-300">{Math.max(bestScore, score)}</strong>
          </span>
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

      {/* Bonus Fruit Countdown Thin Strip */}
      <div className="h-[3px] w-full rounded-full bg-white/[0.06] mb-1.5 overflow-hidden shrink-0">
        <div
          className="h-full bg-rose-400 transition-[width] duration-75"
          style={{ width: `${Math.round(bonusRatio * 100)}%` }}
        />
      </div>

      {/* Active Arcade Canvas Container */}
      <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-lime-400/25 bg-[#0d1510]">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerUp={handleCanvasPointerUp}
          className="w-full h-full block touch-none"
        />

        {gameState === 'TITLE' && (
          <div className="absolute inset-0 bg-[#090f0b]/82 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[17px] font-bold tracking-tight text-lime-300">Snake Xenzia</div>
            <div className="text-[11px] text-white/55 mt-1">
              Click Wheel · Swipe · WASD
            </div>

            <div className="flex items-center gap-1 p-1 mt-3 rounded-lg bg-white/[0.07]">
              <button
                type="button"
                onClick={() => setWrapWalls(true)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  wrapWalls ? 'bg-lime-400 text-[#0b120d]' : 'text-white/60 hover:text-white'
                }`}
              >
                Wrap
              </button>
              <button
                type="button"
                onClick={() => setWrapWalls(false)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  !wrapWalls ? 'bg-lime-400 text-[#0b120d]' : 'text-white/60 hover:text-white'
                }`}
              >
                Walls
              </button>
            </div>

            <button
              type="button"
              onClick={resetAndStart}
              className="mt-3.5 h-8 px-5 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#0a110c] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Game</span>
            </button>
          </div>
        )}

        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#090f0b]/78 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[15px] font-bold text-white">Paused</div>
            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="h-8 px-4 rounded-lg bg-lime-400 text-[#0a110c] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
          <div className="absolute inset-0 bg-[#090f0b]/86 flex flex-col items-center justify-center p-4 text-center">
            <div className="text-[15px] font-bold text-rose-300">Game Over</div>
            <div className="font-mono-tabular text-2xl font-bold text-lime-300 mt-1">{score}</div>
            <div className="font-mono-tabular text-[11px] text-white/50 mt-0.5">
              Best {Math.max(bestScore, score)}
            </div>
            <button
              type="button"
              onClick={resetAndStart}
              className="mt-3.5 h-8 px-5 rounded-lg bg-lime-400 hover:bg-lime-300 text-[#0a110c] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
