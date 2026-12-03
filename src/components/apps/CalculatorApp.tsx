import { useCallback, useEffect, useState } from 'react';
import { Delete, History } from 'lucide-react';
import { VirtualKeyEvent } from '../../types/phone';

interface CalculatorAppProps {
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
}

interface CalcHistoryItem {
  expression: string;
  result: string;
}

/**
 * Safe recursive-descent arithmetic evaluator supporting +, -, *, /, %, and parentheses.
 */
function evaluateMathExpression(raw: string): number | null {
  const expr = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');

  if (!expr) return null;

  let pos = 0;

  function peek(): string {
    return expr[pos] ?? '';
  }

  function consume(): string {
    return expr[pos++] ?? '';
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '*') {
        left *= right;
      } else {
        if (right === 0) return NaN;
        left /= right;
      }
    }
    return left;
  }

  function parseFactor(): number {
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '-') {
      consume();
      return -parseFactor();
    }

    let val: number;
    if (peek() === '(') {
      consume();
      val = parseExpression();
      if (peek() === ')') consume();
    } else {
      const start = pos;
      let dotSeen = false;
      while (pos < expr.length) {
        const ch = expr[pos];
        if (ch >= '0' && ch <= '9') {
          pos++;
        } else if (ch === '.' && !dotSeen) {
          dotSeen = true;
          pos++;
        } else {
          break;
        }
      }
      if (start === pos) return NaN;
      val = Number(expr.slice(start, pos));
    }

    while (peek() === '%') {
      consume();
      val /= 100;
    }
    return val;
  }

  const result = parseExpression();
  if (pos !== expr.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return 'Error';
  const rounded = Math.round(n * 1e10) / 1e10;
  if (Math.abs(rounded) >= 1e11 || (Math.abs(rounded) > 0 && Math.abs(rounded) < 1e-7)) {
    return rounded.toExponential(4);
  }
  return String(rounded);
}

const OPERATORS = new Set(['+', '-', '*', '/', '×', '÷']);

export function CalculatorApp({ onRegisterKeyHandler }: CalculatorAppProps) {
  const [expression, setExpression] = useState('0');
  const [lastFormula, setLastFormula] = useState('');
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [history, setHistory] = useState<CalcHistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const livePreview = (() => {
    if (!expression || expression === '0' || expression === 'Error') return '';
    if (!/[+\-×÷*/%]/.test(expression)) return '';
    const val = evaluateMathExpression(expression);
    return val !== null ? formatNumber(val) : '';
  })();

  const appendToken = useCallback(
    (token: string) => {
      if (token === 'C' || token === 'AC') {
        setExpression('0');
        setLastFormula('');
        setJustEvaluated(false);
        return;
      }

      if (token === '=') {
        const val = evaluateMathExpression(expression);
        if (val === null) {
          setExpression('Error');
          setJustEvaluated(true);
          return;
        }
        const formatted = formatNumber(val);
        setLastFormula(`${expression} =`);
        setHistory((prev) => [{ expression, result: formatted }, ...prev].slice(0, 12));
        setExpression(formatted);
        setJustEvaluated(true);
        return;
      }

      if (token === '±') {
        setExpression((prev) => {
          if (prev === '0' || prev === 'Error') return '0';
          return prev.startsWith('-') ? prev.slice(1) : `-${prev}`;
        });
        return;
      }

      const displayToken = token === '*' ? '×' : token === '/' ? '÷' : token;
      const isOp = OPERATORS.has(displayToken);

      setExpression((prev) => {
        if (prev === 'Error') {
          return isOp ? '0' : displayToken;
        }
        if (justEvaluated) {
          setJustEvaluated(false);
          if (isOp || displayToken === '%') {
            return prev + displayToken;
          }
          setLastFormula('');
          return displayToken === '.' ? '0.' : displayToken;
        }

        if (prev === '0' && !isOp && displayToken !== '.' && displayToken !== '%') {
          return displayToken;
        }

        // Prevent duplicate consecutive operators
        const lastChar = prev[prev.length - 1];
        if (isOp && OPERATORS.has(lastChar)) {
          return prev.slice(0, -1) + displayToken;
        }

        return prev + displayToken;
      });
    },
    [expression, justEvaluated]
  );

  const handleBackspace = useCallback(() => {
    setExpression((prev) => {
      if (prev === 'Error' || prev.length <= 1) return '0';
      return prev.slice(0, -1);
    });
    setJustEvaluated(false);
  }, []);

  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'backspace') {
        handleBackspace();
        return;
      }
      if (ev.type === 'enter') {
        appendToken('=');
        return;
      }
      if (ev.type === 'char') {
        const candidate = ev.calcValue ?? ev.value ?? '';
        if (/^[0-9.+\-*/×÷()%C=]$/.test(candidate)) {
          appendToken(candidate);
        } else if (ev.value && /^[0-9.+\-*/()%cC=]$/.test(ev.value)) {
          appendToken(ev.value.toUpperCase());
        }
      }
    });
  }, [appendToken, handleBackspace, onRegisterKeyHandler]);

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1">
      {/* Top Display Panel */}
      <div className="flex flex-col justify-end px-2.5 py-2 rounded-2xl bg-[#0e1015] border border-white/8 mb-2 shrink-0 min-h-[84px]">
        <div className="flex items-center justify-between gap-2 min-h-[18px]">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            aria-label="Toggle calculation history"
            className={`p-1 rounded transition-colors cursor-pointer ${
              showHistory ? 'bg-amber-400/20 text-amber-300' : 'text-white/40 hover:text-white/75'
            }`}
          >
            <History className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono-tabular text-[11px] text-white/45 truncate">
            {lastFormula || (livePreview ? `= ${livePreview}` : '')}
          </span>
        </div>

        <div className="font-mono-tabular text-[28px] leading-tight font-semibold text-white text-right truncate mt-1">
          {expression}
        </div>
      </div>

      {/* History List OR Tactile Calculator Keypad */}
      {showHistory ? (
        <div className="flex-1 min-h-0 overflow-y-auto oled-scroll divide-y divide-white/8 px-1">
          {history.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-white/30">
              —
            </div>
          ) : (
            history.map((item, idx) => (
              <button
                key={`${item.expression}-${idx}`}
                type="button"
                onClick={() => {
                  setExpression(item.result);
                  setShowHistory(false);
                  setJustEvaluated(true);
                }}
                className="w-full py-2 text-right hover:bg-white/[0.04] rounded-lg px-2 transition-colors cursor-pointer"
              >
                <div className="font-mono-tabular text-[11px] text-white/45 truncate">
                  {item.expression}
                </div>
                <div className="font-mono-tabular text-base font-semibold text-amber-300">
                  = {item.result}
                </div>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-4 gap-1.5">
          {[
            { label: 'AC', value: 'AC', style: 'bg-[#262831] text-rose-300' },
            { label: '±', value: '±', style: 'bg-[#262831] text-white/85' },
            { label: '%', value: '%', style: 'bg-[#262831] text-white/85' },
            { label: '÷', value: '/', style: 'bg-[#2d2515] text-amber-300 border border-amber-400/20' },

            { label: '7', value: '7', style: 'bg-[#17181e] text-white' },
            { label: '8', value: '8', style: 'bg-[#17181e] text-white' },
            { label: '9', value: '9', style: 'bg-[#17181e] text-white' },
            { label: '×', value: '*', style: 'bg-[#2d2515] text-amber-300 border border-amber-400/20' },

            { label: '4', value: '4', style: 'bg-[#17181e] text-white' },
            { label: '5', value: '5', style: 'bg-[#17181e] text-white' },
            { label: '6', value: '6', style: 'bg-[#17181e] text-white' },
            { label: '−', value: '-', style: 'bg-[#2d2515] text-amber-300 border border-amber-400/20' },

            { label: '1', value: '1', style: 'bg-[#17181e] text-white' },
            { label: '2', value: '2', style: 'bg-[#17181e] text-white' },
            { label: '3', value: '3', style: 'bg-[#17181e] text-white' },
            { label: '+', value: '+', style: 'bg-[#2d2515] text-amber-300 border border-amber-400/20' },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => appendToken(btn.value)}
              className={`rounded-xl font-mono-tabular text-[16px] font-semibold flex items-center justify-center active:scale-95 transition-transform cursor-pointer ${btn.style}`}
            >
              {btn.label}
            </button>
          ))}

          {/* Bottom Row */}
          <button
            type="button"
            onClick={() => appendToken('0')}
            className="rounded-xl bg-[#17181e] text-white font-mono-tabular text-[16px] font-semibold flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => appendToken('.')}
            className="rounded-xl bg-[#17181e] text-white font-mono-tabular text-[18px] font-semibold flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            .
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete digit"
            className="rounded-xl bg-[#1f2128] text-white/80 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <Delete className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => appendToken('=')}
            className="rounded-xl bg-gradient-to-br from-[#fbbf24] to-[#f59e0b] text-[#0c0c0f] font-mono-tabular text-[19px] font-bold flex items-center justify-center shadow-[0_2px_12px_rgba(245,158,11,0.35)] active:scale-95 transition-transform cursor-pointer"
          >
            =
          </button>
        </div>
      )}
    </div>
  );
}
