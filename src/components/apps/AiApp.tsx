import { useCallback, useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Check, Copy, RotateCcw, Send, Sparkles } from 'lucide-react';
import { ChatMessage, VirtualKeyEvent } from '../../types/phone';
import { appendTextWithMyanmar } from '../../utils/myanmar';

interface AiAppProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
  onSaveToNote: (title: string, body: string) => void;
}

function renderAiMessage(text: string) {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="h-1.5" />;

    const isBullet = /^[-*•]\s+/.test(trimmed);
    const body = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : line;

    const parts = body.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={pIdx}
            className="font-mono-tabular text-[11px] px-1 py-0.5 rounded bg-white/10 text-cyan-200"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={pIdx}>{part}</span>;
    });

    if (isBullet) {
      return (
        <div key={idx} className="flex items-start gap-1.5 my-0.5">
          <span className="text-sky-400 shrink-0">•</span>
          <span className="flex-1 break-words">{parts}</span>
        </div>
      );
    }

    return (
      <p key={idx} className="my-0.5 break-words">
        {parts}
      </p>
    );
  });
}

export function AiApp({
  messages,
  setMessages,
  pendingPrompt,
  onConsumePendingPrompt,
  onRegisterKeyHandler,
  onSaveToNote,
}: AiAppProps) {
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streaming]);

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const cleaned = textToSend.trim();
      if (!cleaned || streaming) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: cleaned,
        timestamp: Date.now(),
      };

      const aiMsgId = `m-${Date.now() + 1}`;
      const placeholderAi: ChatMessage = {
        id: aiMsgId,
        role: 'model',
        text: '',
        timestamp: Date.now(),
      };

      const historyPayload = [...messagesRef.current, userMsg]
        .filter((m) => !m.error)
        .map((m) => ({ role: m.role, text: m.text }));

      setDraft('');
      setStreaming(true);
      setMessages((prev) => [...prev, userMsg, placeholderAi]);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? {
                  ...m,
                  text: 'Offline',
                  error: true,
                }
              : m
          )
        );
        setStreaming(false);
        return;
      }

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: historyPayload }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Request failed (${res.status})`);
        }

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error('Streaming not supported in this browser.');
        }

        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const payload = JSON.parse(jsonStr) as {
                text?: string;
                done?: boolean;
                error?: string;
              };
              if (payload.error) {
                throw new Error(payload.error);
              }
              if (payload.text) {
                setMessages((prev) =>
                  prev.map((m) => (m.id === aiMsgId ? { ...m, text: m.text + payload.text } : m))
                );
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
                throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reach AI assistant.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId ? { ...m, text: message, error: true } : m
          )
        );
      } finally {
        setStreaming(false);
      }
    },
    [streaming, setMessages]
  );

  // Trigger handoff prompt from Note app if present
  useEffect(() => {
    if (pendingPrompt && !streaming) {
      const prompt = pendingPrompt;
      onConsumePendingPrompt();
      void sendMessage(prompt);
    }
  }, [pendingPrompt, streaming, onConsumePendingPrompt, sendMessage]);

  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (ev.type === 'char' && ev.value) {
        setDraft((prev) => appendTextWithMyanmar(prev, ev.value!));
      } else if (ev.type === 'space') {
        setDraft((prev) => prev + ' ');
      } else if (ev.type === 'backspace') {
        setDraft((prev) => prev.slice(0, -1));
      } else if (ev.type === 'enter') {
        void sendMessage(draft);
      }
    });
  }, [draft, sendMessage, onRegisterKeyHandler]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3 pt-0.5 pb-1">
      {/* Top Bar */}
      <div className="flex items-center justify-between pb-1.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-[#22d3ee] via-[#6366f1] to-[#d946ef] flex items-center justify-center">
            <Sparkles className="w-3 h-3 text-white" />
          </div>
          <span className="text-[13px] font-semibold text-white">AI</span>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            disabled={streaming}
            aria-label="Clear chat"
            className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Chat Thread */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto oled-scroll py-2.5 space-y-3"
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#22d3ee] via-[#6366f1] to-[#d946ef] p-[3px] shadow-[0_0_28px_rgba(99,102,241,0.45)]">
              <div className="w-full h-full rounded-full bg-[#07080c] flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-sky-300" />
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3 py-2 text-[12.5px] leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-[#2563eb] to-[#1d4ed8] text-white rounded-br-sm'
                    : msg.error
                    ? 'bg-rose-500/15 border border-rose-500/30 text-rose-200 rounded-bl-sm'
                    : 'bg-[#151720] border border-white/10 text-white/90 rounded-bl-sm'
                }`}
              >
                {msg.text ? (
                  msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  ) : (
                    renderAiMessage(msg.text)
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 text-white/50 text-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:120ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 animate-bounce [animation-delay:240ms]" />
                  </span>
                )}
              </div>

              {msg.role === 'model' && msg.text && !msg.error && !streaming && (
                <div className="flex items-center gap-2 mt-1 pl-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.text)}
                    aria-label="Copy response"
                    className="p-1 text-white/40 hover:text-white transition-colors cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const title = `AI — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
                      onSaveToNote(title, msg.text);
                      setSavedId(msg.id);
                      window.setTimeout(() => setSavedId(null), 1500);
                    }}
                    aria-label="Save to Note"
                    className="p-1 text-white/40 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    {savedId === msg.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Live Composer Bar */}
      <div className="flex items-center gap-1.5 pt-1.5 shrink-0">
        <div className="flex-1 min-w-0 min-h-[36px] max-h-[60px] overflow-y-auto px-3 py-2 rounded-xl bg-white/[0.07] border border-white/12 text-[12px] leading-snug">
          {draft ? (
            <span className="text-white break-words">{draft}</span>
          ) : (
            <span className="text-white/30">Ask...</span>
          )}
          <span className="inline-block w-[1.5px] h-3.5 bg-sky-400 align-middle ml-0.5 oled-caret" />
        </div>

        <button
          type="button"
          onClick={() => void sendMessage(draft)}
          disabled={!draft.trim() || streaming}
          aria-label="Send message"
          className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563eb] to-[#38bdf8] text-white flex items-center justify-center shrink-0 disabled:opacity-35 active:scale-95 transition-all cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
