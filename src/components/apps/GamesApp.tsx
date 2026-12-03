import { useCallback, useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { VirtualKeyEvent } from '../../types/phone';
import { SnakeGame } from './games/SnakeGame';
import { SpaceImpactGame } from './games/SpaceImpactGame';
import { BrickBreakerGame } from './games/BrickBreakerGame';

interface GamesAppProps {
  soundEnabled: boolean;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
  onRegisterBackHandler?: (handler: () => boolean) => void;
}

type GameId = 'snake' | 'space' | 'brick';

interface HighScores {
  snake: number;
  space: number;
  brick: number;
}

const HIGH_SCORES_KEY = 'pocketkey_games_highscores_v1';

function loadHighScores(): HighScores {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORES_KEY);
    if (!raw) return { snake: 0, space: 0, brick: 0 };
    const parsed = JSON.parse(raw) as Partial<HighScores>;
    return {
      snake: typeof parsed.snake === 'number' ? parsed.snake : 0,
      space: typeof parsed.space === 'number' ? parsed.space : 0,
      brick: typeof parsed.brick === 'number' ? parsed.brick : 0,
    };
  } catch {
    return { snake: 0, space: 0, brick: 0 };
  }
}

interface GameEntry {
  id: GameId;
  title: string;
  subtitle: string;
  accentText: string;
  accentBorder: string;
  bgTint: string;
}

const GAMES: GameEntry[] = [
  {
    id: 'snake',
    title: 'Snake Xenzia',
    subtitle: 'Nokia Classic · Grid Arcade',
    accentText: 'text-lime-300',
    accentBorder: 'border-lime-400/45',
    bgTint: 'bg-[#101c13]',
  },
  {
    id: 'space',
    title: 'Space Impact',
    subtitle: '3310 Shooter · Boss Waves',
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-400/45',
    bgTint: 'bg-[#0c1622]',
  },
  {
    id: 'brick',
    title: 'Brick Breaker',
    subtitle: 'Click Wheel · Paddle Arcade',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-400/45',
    bgTint: 'bg-[#1b160d]',
  },
];

function PixelCartridgeArt({ id }: { id: GameId }) {
  if (id === 'snake') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="8" fill="#0d1710" />
        <rect x="6" y="22" width="5" height="5" rx="1" fill="#84cc16" />
        <rect x="12" y="22" width="5" height="5" rx="1" fill="#a3e635" />
        <rect x="12" y="16" width="5" height="5" rx="1" fill="#a3e635" />
        <rect x="18" y="16" width="5" height="5" rx="1" fill="#a3e635" />
        <rect x="18" y="10" width="5" height="5" rx="1" fill="#d9f99d" />
        <rect x="21" y="11" width="1.4" height="1.4" fill="#0d1710" />
        <rect x="26" y="10" width="4.5" height="4.5" rx="1" fill="#fbbf24" />
      </svg>
    );
  }
  if (id === 'space') {
    return (
      <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="8" fill="#09121c" />
        <rect x="5" y="16" width="3" height="4" fill="#f59e0b" />
        <rect x="8" y="15" width="9" height="6" fill="#38bdf8" />
        <rect x="17" y="16.5" width="3.5" height="3" fill="#e0f2fe" />
        <rect x="7" y="12" width="5" height="3" fill="#e0f2fe" />
        <rect x="7" y="21" width="5" height="3" fill="#e0f2fe" />
        <rect x="23" y="17" width="4" height="2" fill="#fde047" />
        <rect x="27" y="11" width="4" height="4" fill="#fb7185" />
        <rect x="26" y="21" width="5" height="4" fill="#a3e635" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0" aria-hidden="true">
      <rect x="0" y="0" width="36" height="36" rx="8" fill="#15120d" />
      <rect x="5" y="7" width="8" height="4" rx="1" fill="#fb7185" />
      <rect x="14" y="7" width="8" height="4" rx="1" fill="#fb923c" />
      <rect x="23" y="7" width="8" height="4" rx="1" fill="#fbbf24" />
      <rect x="5" y="12.5" width="8" height="4" rx="1" fill="#a3e635" />
      <rect x="23" y="12.5" width="8" height="4" rx="1" fill="#38bdf8" />
      <circle cx="19" cy="21" r="2.3" fill="#ffffff" />
      <rect x="10" y="27" width="16" height="3.5" rx="1.5" fill="#fbbf24" />
    </svg>
  );
}

export function GamesApp({
  soundEnabled,
  onRegisterKeyHandler,
  onRegisterBackHandler,
}: GamesAppProps) {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [highScores, setHighScores] = useState<HighScores>(() => loadHighScores());

  const handleReportScore = useCallback((game: GameId, score: number) => {
    setHighScores((prev) => {
      if (score <= prev[game]) return prev;
      const next = { ...prev, [game]: score };
      try {
        window.localStorage.setItem(HIGH_SCORES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Hardware Back exits active game to the Games Hub first
  useEffect(() => {
    onRegisterBackHandler?.(() => {
      if (activeGame !== null) {
        setActiveGame(null);
        return true;
      }
      return false;
    });
  }, [activeGame, onRegisterBackHandler]);

  // Menu Click Wheel & QWERTY navigation when on the Games Hub
  useEffect(() => {
    if (activeGame !== null) return;
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'up' || ev.type === 'left') {
        setSelectedIdx((i) => (i - 1 + GAMES.length) % GAMES.length);
      } else if (ev.type === 'down' || ev.type === 'right') {
        setSelectedIdx((i) => (i + 1) % GAMES.length);
      } else if (ev.type === 'select' || ev.type === 'enter' || ev.type === 'space') {
        setActiveGame(GAMES[selectedIdx].id);
      } else if (ev.type === 'char' && ev.value) {
        if (ev.value === '1') setActiveGame('snake');
        else if (ev.value === '2') setActiveGame('space');
        else if (ev.value === '3') setActiveGame('brick');
      }
    });
  }, [activeGame, onRegisterKeyHandler, selectedIdx]);

  if (activeGame === 'snake') {
    return (
      <SnakeGame
        bestScore={highScores.snake}
        soundEnabled={soundEnabled}
        onReportScore={(s) => handleReportScore('snake', s)}
        onExit={() => setActiveGame(null)}
        onRegisterKeyHandler={onRegisterKeyHandler}
      />
    );
  }

  if (activeGame === 'space') {
    return (
      <SpaceImpactGame
        bestScore={highScores.space}
        soundEnabled={soundEnabled}
        onReportScore={(s) => handleReportScore('space', s)}
        onExit={() => setActiveGame(null)}
        onRegisterKeyHandler={onRegisterKeyHandler}
      />
    );
  }

  if (activeGame === 'brick') {
    return (
      <BrickBreakerGame
        bestScore={highScores.brick}
        soundEnabled={soundEnabled}
        onReportScore={(s) => handleReportScore('brick', s)}
        onExit={() => setActiveGame(null)}
        onRegisterKeyHandler={onRegisterKeyHandler}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1 select-none">
      {/* Clean Top Header */}
      <div className="flex items-baseline justify-between pb-2.5 shrink-0">
        <h2 className="text-[15px] font-semibold text-white tracking-tight">Games</h2>
        <span className="font-mono-tabular text-[11px] text-white/40">3 Classics</span>
      </div>

      {/* Classic 3-Game Cartridge Selector */}
      <div className="flex-1 min-h-0 overflow-y-auto oled-scroll flex flex-col justify-center gap-2.5 pb-1">
        {GAMES.map((game, idx) => {
          const selected = idx === selectedIdx;
          const hi = highScores[game.id];

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => {
                setSelectedIdx(idx);
                setActiveGame(game.id);
              }}
              className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                selected
                  ? `${game.bgTint} ${game.accentBorder}`
                  : 'bg-[#12141b] border-white/8 hover:border-white/20'
              }`}
            >
              <PixelCartridgeArt id={game.id} />

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[13.5px] font-semibold truncate ${selected ? game.accentText : 'text-white'}`}>
                    {game.title}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-white/50 shrink-0">
                    {hi > 0 ? `HI ${hi}` : `0${idx + 1}`}
                  </span>
                </div>
                <div className="text-[11px] text-white/45 truncate mt-0.5">
                  {game.subtitle}
                </div>
              </div>

              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-transform ${
                  selected ? `${game.accentText} translate-x-0.5` : 'text-white/25'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
