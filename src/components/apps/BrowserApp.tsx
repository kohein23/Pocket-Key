import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  Check,
  ExternalLink,
  Globe,
  Home,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { BrowserPage, VirtualKeyEvent } from '../../types/phone';
import { appendTextWithMyanmar } from '../../utils/myanmar';
import { fetchClientReaderFallback, fetchWebPageHtml } from '../../utils/browserHtml';

interface BrowserAppProps {
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
  onRegisterBackHandler?: (handler: () => boolean) => void;
  onSaveToNote: (title: string, body: string) => void;
}

interface HistoryEntry {
  id: string;
  url: string;
  displayInput: string;
  title: string;
}

const SPEED_DIALS = [
  {
    label: 'Wikipedia',
    url: 'https://en.m.wikipedia.org/wiki/Main_Page',
    subtitle: 'en.m.wikipedia.org',
    color: 'from-sky-500/25 to-blue-600/20',
  },
  {
    label: 'မြန်မာ ဝီကီ',
    url: 'https://my.m.wikipedia.org/wiki/%E1%80%97%E1%80%9F%E1%80%AD%E1%80%AF%E1%80%85%E1%80%AC%E1%80%99%E1%80%BB%E1%80%80%E1%80%BA%E1%80%94%E1%80%BE%E1%80%AC',
    subtitle: 'my.m.wikipedia.org',
    color: 'from-amber-500/25 to-orange-600/20',
  },
  {
    label: 'BBC မြန်မာ',
    url: 'https://www.bbc.com/burmese',
    subtitle: 'bbc.com/burmese',
    color: 'from-rose-500/25 to-pink-600/20',
  },
  {
    label: 'DuckDuckGo',
    url: 'https://html.duckduckgo.com/html/',
    subtitle: 'Live Web Search',
    color: 'from-emerald-500/25 to-teal-600/20',
  },
  {
    label: 'Hacker News',
    url: 'https://news.ycombinator.com/',
    subtitle: 'news.ycombinator.com',
    color: 'from-orange-500/25 to-amber-600/20',
  },
  {
    label: 'Weather',
    url: 'https://wttr.in/Yangon?m',
    subtitle: 'Yangon Live Weather',
    color: 'from-indigo-500/25 to-violet-600/20',
  },
];

function isLikelyUrl(raw: string): boolean {
  if (/^https?:\/\//i.test(raw)) return true;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(raw) && !raw.includes(' ');
}

function buildDestination(rawInput: string): { url: string; displayInput: string } {
  const trimmed = rawInput.trim();
  if (isLikelyUrl(trimmed)) {
    const url = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return { url, displayInput: url };
  }
  const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(trimmed)}`;
  return { url: searchUrl, displayInput: trimmed };
}

function renderFormattedLines(content: string) {
  const paragraphs = content.split(/\n+/).filter((line) => line.trim().length > 0);
  return paragraphs.map((line, i) => {
    const trimmed = line.trim();
    const isBullet = /^[-*•]\s+/.test(trimmed);
    const cleanText = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
    const isHeading = /^#{1,3}\s+/.test(trimmed);

    if (isHeading) {
      return (
        <h4 key={i} className="text-[13px] font-semibold text-white mt-3 mb-1">
          {trimmed.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '')}
        </h4>
      );
    }

    const segments = cleanText.split(/(\*\*[^*]+\*\*)/g);
    const rendered = segments.map((seg, j) => {
      if (seg.startsWith('**') && seg.endsWith('**')) {
        return (
          <strong key={j} className="font-semibold text-white">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      return <span key={j}>{seg}</span>;
    });

    if (isBullet) {
      return (
        <div key={i} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-white/85 my-1">
          <span className="text-pink-400 mt-0.5 shrink-0">•</span>
          <p className="flex-1 break-words">{rendered}</p>
        </div>
      );
    }

    return (
      <p key={i} className="text-[12.5px] leading-relaxed text-white/85 my-1.5 break-words">
        {rendered}
      </p>
    );
  });
}

export function BrowserApp({
  onRegisterKeyHandler,
  onRegisterBackHandler,
  onSaveToNote,
}: BrowserAppProps) {
  const [addressInput, setAddressInput] = useState('');
  const [addressFocused, setAddressFocused] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [viewMode, setViewMode] = useState<'web' | 'reader'>('web');
  const [webLoading, setWebLoading] = useState(false);
  const [webHtml, setWebHtml] = useState<string | null>(null);
  const [webError, setWebError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Reader mode (AI summary or client Reader fallback) persisted for offline reading
  const [readerCache, setReaderCache] = useState<Record<string, BrowserPage>>(() => {
    try {
      const raw = window.localStorage.getItem('pocketkey_reader_cache_v1');
      return raw ? (JSON.parse(raw) as Record<string, BrowserPage>) : {};
    } catch {
      return {};
    }
  });
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem('pocketkey_reader_cache_v1', JSON.stringify(readerCache));
    } catch {
      // Ignore storage quota errors
    }
  }, [readerCache]);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const currentEntry = historyIndex >= 0 ? history[historyIndex] ?? null : null;
  const currentReaderPage = currentEntry ? readerCache[currentEntry.url] ?? null : null;

  const pushUrl = useCallback(
    (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;
      const { url, displayInput } = buildDestination(trimmed);
      const entry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url,
        displayInput,
        title: displayInput.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48),
      };

      setAddressInput(displayInput);
      setAddressFocused(false);
      setWebError(null);
      setReaderError(null);
      setHistory((prev) => {
        const next = [...prev.slice(0, historyIndex + 1), entry];
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex]
  );

  const fetchReaderForEntry = useCallback(async (entry: HistoryEntry) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setReaderError('Offline');
      return;
    }
    setReaderLoading(true);
    setReaderError(null);
    const isSearch = entry.url.startsWith('https://html.duckduckgo.com/html/?q=');
    const query = isSearch ? entry.displayInput : entry.url;

    try {
      // Attempt 1: Server Gemini Search / URL Reader API (if Express backend is running)
      let loaded = false;
      try {
        const res = await fetch('/api/browser/search', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            mode: isSearch ? 'search' : 'url',
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as {
            title?: string;
            content?: string;
            sources?: Array<{ title: string; uri: string }>;
            isUrl?: boolean;
            error?: string;
          };
          if (!data.error && data.content) {
            const page: BrowserPage = {
              id: entry.id,
              query,
              title: data.title || entry.title,
              content: data.content,
              sources: Array.isArray(data.sources) ? data.sources : [],
              isUrl: Boolean(data.isUrl),
              timestamp: Date.now(),
            };
            setReaderCache((prev) => ({ ...prev, [entry.url]: page }));
            loaded = true;
          }
        }
      } catch {
        // Fall through to static-host client Reader
      }

      // Attempt 2: Client-side Reader fallback (works on static hosts & all mobile phones!)
      if (!loaded) {
        const fallback = await fetchClientReaderFallback(query, isSearch);
        const page: BrowserPage = {
          id: entry.id,
          query,
          title: fallback.title,
          content: fallback.content,
          sources: fallback.sources,
          isUrl: fallback.isUrl,
          timestamp: Date.now(),
        };
        setReaderCache((prev) => ({ ...prev, [entry.url]: page }));
      }
    } catch (err) {
      setReaderError(err instanceof Error ? err.message : 'Unable to load reader.');
    } finally {
      setReaderLoading(false);
    }
  }, []);

  // Load live Web HTML using hybrid server-proxy + static-host CORS fallback into sandboxed srcDoc
  useEffect(() => {
    if (!currentEntry || viewMode !== 'web') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setWebLoading(false);
      return;
    }

    const controller = new AbortController();
    setWebLoading(true);
    setWebError(null);
    setWebHtml(null);

    void fetchWebPageHtml(currentEntry.url, controller.signal)
      .then(({ html }) => {
        if (controller.signal.aborted) return;
        setWebHtml(html);
        setWebLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setWebLoading(false);
        setWebError(err instanceof Error ? err.message : 'Unable to load page.');
        // Automatically switch to Reader mode as seamless fallback so user still gets content!
        setViewMode('reader');
      });

    return () => controller.abort();
  }, [currentEntry, viewMode, reloadNonce]);

  // Switch to Reader automatically fetches if not cached yet
  useEffect(() => {
    if (viewMode === 'reader' && currentEntry && !readerCache[currentEntry.url] && !readerLoading) {
      void fetchReaderForEntry(currentEntry);
    }
  }, [viewMode, currentEntry, readerCache, readerLoading, fetchReaderForEntry]);

  // Listen to link clicks & page titles from our sandboxed web iframe
  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) {
        return;
      }
      const payload = ev.data as { type?: string; url?: string; title?: string } | null;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'pocketkey-nav' && typeof payload.url === 'string') {
        if (/^https?:\/\//i.test(payload.url)) {
          setViewMode('web');
          pushUrl(payload.url);
        }
      } else if (payload.type === 'pocketkey-loaded') {
        setWebLoading(false);
        if (typeof payload.title === 'string' && payload.title.trim()) {
          setHistory((prev) =>
            prev.map((item, idx) =>
              idx === historyIndex ? { ...item, title: payload.title!.trim().slice(0, 60) } : item
            )
          );
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [historyIndex, pushUrl]);

  const canBack = historyIndex > 0;
  const canForward = historyIndex >= 0 && historyIndex < history.length - 1;

  const handleBack = useCallback(() => {
    if (canBack) {
      const nextIdx = historyIndex - 1;
      setHistoryIndex(nextIdx);
      setAddressInput(history[nextIdx].displayInput);
      return true;
    }
    if (currentEntry) {
      setHistoryIndex(-1);
      setAddressInput('');
      setAddressFocused(true);
      setWebHtml(null);
      setWebLoading(false);
      return true;
    }
    return false;
  }, [canBack, currentEntry, history, historyIndex]);

  useEffect(() => {
    onRegisterBackHandler?.(() => handleBack());
  }, [handleBack, onRegisterBackHandler]);

  const handleForward = useCallback(() => {
    if (canForward) {
      const nextIdx = historyIndex + 1;
      setHistoryIndex(nextIdx);
      setAddressInput(history[nextIdx].displayInput);
    }
  }, [canForward, history, historyIndex]);

  // Connect permanent physical keyboard (EN & MM) + Click Wheel to Browser
  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'left') {
        handleBack();
      } else if (ev.type === 'right') {
        handleForward();
      } else if (ev.type === 'char' && ev.value) {
        setAddressFocused(true);
        setAddressInput((prev) => appendTextWithMyanmar(prev, ev.value!));
      } else if (ev.type === 'space') {
        setAddressFocused(true);
        setAddressInput((prev) => prev + ' ');
      } else if (ev.type === 'backspace') {
        setAddressFocused(true);
        setAddressInput((prev) => prev.slice(0, -1));
      } else if (ev.type === 'enter' || ev.type === 'select') {
        if (addressInput.trim()) {
          setViewMode('web');
          pushUrl(addressInput);
        }
      }
    });
  }, [addressInput, handleBack, handleForward, pushUrl, onRegisterKeyHandler]);

  const handleHome = () => {
    setHistoryIndex(-1);
    setAddressInput('');
    setAddressFocused(true);
    setWebHtml(null);
    setWebLoading(false);
  };

  const handleReload = () => {
    if (addressFocused && addressInput.trim() && addressInput.trim() !== currentEntry?.displayInput) {
      setViewMode('web');
      pushUrl(addressInput);
      return;
    }
    if (!currentEntry) return;
    if (viewMode === 'web') {
      setReloadNonce((n) => n + 1);
    } else {
      void fetchReaderForEntry(currentEntry);
    }
  };

  const handleSaveCurrent = () => {
    if (!currentEntry) return;
    if (currentReaderPage) {
      const sourcesText =
        currentReaderPage.sources.length > 0
          ? `\n\nSources:\n${currentReaderPage.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`
          : '';
      onSaveToNote(currentReaderPage.title, `${currentReaderPage.content}${sourcesText}`);
    } else {
      onSaveToNote(currentEntry.title, `Bookmarked page:\n${currentEntry.url}`);
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-0.5 pb-1">
      {/* Row 1: Navigation + Address/Search Bar */}
      <div className="flex items-center gap-1 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void handleBack()}
          disabled={!canBack && !currentEntry}
          aria-label="Back"
          className="min-w-[28px] min-h-[30px] rounded-lg flex items-center justify-center text-white/75 hover:bg-white/10 disabled:opacity-25 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleForward}
          disabled={!canForward}
          aria-label="Forward"
          className="min-w-[28px] min-h-[30px] rounded-lg flex items-center justify-center text-white/75 hover:bg-white/10 disabled:opacity-25 cursor-pointer"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        {/* URL / Search Bar driven by permanent keyboard */}
        <div
          role="textbox"
          aria-label="Search web or enter URL"
          tabIndex={0}
          onClick={() => setAddressFocused(true)}
          className={`flex-1 min-w-0 h-8 px-2.5 rounded-full bg-white/[0.08] border flex items-center gap-1.5 cursor-text transition-colors ${
            addressFocused ? 'border-pink-400/70 bg-white/[0.12]' : 'border-white/12'
          }`}
        >
          <Search className="w-3 h-3 text-white/45 shrink-0" />
          <div className="flex-1 min-w-0 text-[11.5px] truncate">
            {addressInput ? (
              <span className="text-white">{addressInput}</span>
            ) : (
              <span className="text-white/35">URL / Search</span>
            )}
            {addressFocused && (
              <span className="inline-block w-[1.5px] h-3 bg-pink-400 align-middle ml-0.5 oled-caret" />
            )}
          </div>
          {addressInput && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setAddressInput('');
                setAddressFocused(true);
              }}
              aria-label="Clear address"
              className="text-white/45 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleReload}
          disabled={!addressInput && !currentEntry}
          aria-label="Go or reload"
          className="min-w-[28px] min-h-[30px] rounded-lg flex items-center justify-center text-pink-300 hover:bg-white/10 disabled:opacity-30 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${webLoading || readerLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Row 2: Active Page Toolbar (Web / Reader / Home / Save / External) */}
      {currentEntry && (
        <div className="flex items-center justify-between gap-1.5 pb-1.5 px-0.5 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleHome}
              title="Speed Dial"
              aria-label="Browser Home"
              className="h-6 px-1.5 rounded-md bg-white/[0.06] hover:bg-white/12 text-white/75 flex items-center justify-center cursor-pointer"
            >
              <Home className="w-3 h-3" />
            </button>
            <div className="flex items-center p-0.5 rounded-md bg-white/[0.06]">
              <button
                type="button"
                onClick={() => setViewMode('web')}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'web' ? 'bg-pink-500 text-white' : 'text-white/55 hover:text-white'
                }`}
              >
                <Globe className="w-2.5 h-2.5" />
                <span>Web</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('reader')}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  viewMode === 'reader' ? 'bg-pink-500 text-white' : 'text-white/55 hover:text-white'
                }`}
              >
                <BookOpen className="w-2.5 h-2.5" />
                <span>Reader</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleSaveCurrent}
              aria-label="Save to Note"
              className="h-6 px-1.5 rounded-md bg-white/[0.06] hover:bg-white/12 text-amber-300 flex items-center justify-center cursor-pointer"
            >
              {savedNotice ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <BookmarkPlus className="w-3 h-3" />
              )}
            </button>
            <a
              href={currentEntry.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in Chrome"
              aria-label="Open page in Chrome"
              className="h-6 px-1.5 rounded-md bg-white/[0.06] hover:bg-white/12 text-white/70 hover:text-white flex items-center justify-center"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* Main Browser Viewport */}
      <div className="relative flex-1 min-h-0 rounded-2xl bg-[#0c0d12] border border-white/8 overflow-hidden flex flex-col">
        {!currentEntry ? (
          /* Minimal Speed Dial Grid */
          <div className="flex-1 overflow-y-auto oled-scroll p-3 flex flex-col justify-between gap-3">
            <div className="grid grid-cols-2 gap-2">
              {SPEED_DIALS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setViewMode('web');
                    pushUrl(item.url);
                  }}
                  className={`h-14 px-3 rounded-xl bg-gradient-to-br ${item.color} border border-white/10 flex items-center justify-center text-center hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer`}
                >
                  <span className="text-xs font-semibold text-white truncate">{item.label}</span>
                </button>
              ))}
            </div>

            {history.length > 0 && (
              <div className="pt-2 border-t border-white/8 space-y-1">
                {history
                  .slice(-3)
                  .reverse()
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setViewMode('web');
                        pushUrl(item.url);
                      }}
                      className="w-full text-left text-[11px] text-white/65 hover:text-white truncate py-0.5 cursor-pointer"
                    >
                      {item.title}
                    </button>
                  ))}
              </div>
            )}
          </div>
        ) : viewMode === 'web' ? (
          /* Real Live Mobile Web Frame (Sandboxed srcDoc, works on hosted & static builds) */
          typeof navigator !== 'undefined' && !navigator.onLine ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 text-white">
              <Globe className="w-7 h-7 text-amber-400/80 mb-2" />
              <span className="text-xs font-semibold text-white/80">Offline</span>
              {currentReaderPage && (
                <button
                  type="button"
                  onClick={() => setViewMode('reader')}
                  className="mt-3 px-3.5 py-1.5 rounded-lg bg-amber-400 text-[#0c0c0f] text-xs font-semibold cursor-pointer"
                >
                  Reader
                </button>
              )}
            </div>
          ) : (
            <div className="relative flex-1 min-h-0 flex flex-col bg-white">
              {webLoading && (
                <div className="absolute inset-0 z-10 bg-[#0c0d12] flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="w-5 h-5 text-pink-400 animate-spin" />
                </div>
              )}
              {webError && !webHtml ? (
                <div className="flex-1 bg-[#0c0d12] flex flex-col items-center justify-center gap-2.5 px-4 text-center">
                  <span className="text-xs text-rose-300">{webError}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="h-8 px-3 rounded-lg bg-white/10 text-xs font-medium text-white cursor-pointer"
                    >
                      Retry
                    </button>
                    <a
                      href={currentEntry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-3 rounded-lg bg-pink-500 text-xs font-semibold text-white flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open</span>
                    </a>
                  </div>
                </div>
              ) : (
                webHtml && (
                  <iframe
                    ref={iframeRef}
                    key={`${currentEntry.id}-${reloadNonce}`}
                    title={currentEntry.title}
                    srcDoc={webHtml}
                    sandbox="allow-scripts allow-forms allow-popups"
                    referrerPolicy="no-referrer"
                    onLoad={() => setWebLoading(false)}
                    className="w-full flex-1 border-0 bg-white"
                  />
                )
              )}
            </div>
          )
        ) : (
          /* Clean Dark OLED Reader Mode */
          <div className="flex-1 min-h-0 overflow-y-auto oled-scroll p-3">
            {readerLoading ? (
              <div className="space-y-2.5 py-2">
                <div className="flex items-center gap-2 text-xs text-pink-300 font-medium">
                  <BookOpen className="w-3.5 h-3.5 animate-pulse" />
                  <span>Loading...</span>
                </div>
                <div className="h-4 w-3/4 rounded bg-white/10 animate-pulse" />
                <div className="h-3 w-full rounded bg-white/[0.06] animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-white/[0.06] animate-pulse" />
              </div>
            ) : readerError ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6 gap-2.5">
                <p className="text-xs font-semibold text-rose-300">{readerError}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void fetchReaderForEntry(currentEntry)}
                    className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                  >
                    Retry
                  </button>
                  <a
                    href={currentEntry.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-lg bg-pink-500 text-xs font-semibold text-white flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open</span>
                  </a>
                </div>
              </div>
            ) : currentReaderPage ? (
              <article className="space-y-1.5">
                <h3 className="text-[14.5px] font-semibold text-white leading-snug">
                  {currentReaderPage.title}
                </h3>
                <div>{renderFormattedLines(currentReaderPage.content)}</div>

                {currentReaderPage.sources.length > 0 && (
                  <div className="pt-3 mt-3 border-t border-white/10">
                    <div className="space-y-1.5">
                      {currentReaderPage.sources.map((src) => (
                        <button
                          key={src.uri}
                          type="button"
                          onClick={() => {
                            setViewMode('web');
                            pushUrl(src.uri);
                          }}
                          className="w-full text-left py-1.5 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          <div className="text-[11.5px] font-medium text-sky-300 truncate">
                            {src.title}
                          </div>
                          <div className="text-[10px] text-white/40 font-mono-tabular truncate">
                            {src.uri.replace(/^https?:\/\/(www\.)?/, '')}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
