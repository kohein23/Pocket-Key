import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { NoteItem, VirtualKeyEvent } from '../../types/phone';
import { appendTextWithMyanmar } from '../../utils/myanmar';

interface NoteAppProps {
  notes: NoteItem[];
  onCreateNote: () => NoteItem;
  onUpdateNote: (id: string, patch: Partial<Pick<NoteItem, 'title' | 'body'>>) => void;
  onDeleteNote: (id: string) => void;
  onSendToAi: (prompt: string) => void;
  onRegisterKeyHandler: (handler: (ev: VirtualKeyEvent) => void) => void;
  onRegisterBackHandler?: (handler: () => boolean) => void;
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function NoteApp({
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onSendToAi,
  onRegisterKeyHandler,
  onRegisterBackHandler,
}: NoteAppProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<'title' | 'body'>('body');
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  const selectedNote = notes.find((n) => n.id === selectedId) ?? null;

  const filteredNotes = searchQuery.trim()
    ? notes.filter((n) => {
        const q = searchQuery.trim().toLowerCase();
        return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
      })
    : notes;

  useEffect(() => {
    onRegisterBackHandler?.(() => {
      if (selectedId) {
        setSelectedId(null);
        return true;
      }
      return false;
    });
  }, [selectedId, onRegisterBackHandler]);

  useEffect(() => {
    onRegisterKeyHandler((ev: VirtualKeyEvent) => {
      if (!selectedNote) {
        // List view: physical keyboard filters notes live
        if (ev.type === 'char' && ev.value) {
          setSearchQuery((prev) => appendTextWithMyanmar(prev, ev.value!));
        } else if (ev.type === 'space') {
          setSearchQuery((prev) => prev + ' ');
        } else if (ev.type === 'backspace') {
          setSearchQuery((prev) => prev.slice(0, -1));
        } else if (ev.type === 'enter') {
          if (filteredNotes.length > 0 && searchQuery.trim()) {
            setSelectedId(filteredNotes[0].id);
            setFocusField('body');
          } else {
            const created = onCreateNote();
            setSelectedId(created.id);
            setFocusField('title');
          }
        }
        return;
      }

      // Editor view: direct physical keyboard input
      const currentVal = focusField === 'title' ? selectedNote.title : selectedNote.body;

      if (ev.type === 'char' && ev.value) {
        onUpdateNote(selectedNote.id, {
          [focusField]: appendTextWithMyanmar(currentVal, ev.value),
        });
      } else if (ev.type === 'space') {
        onUpdateNote(selectedNote.id, { [focusField]: currentVal + ' ' });
      } else if (ev.type === 'backspace') {
        if (currentVal.length > 0) {
          onUpdateNote(selectedNote.id, { [focusField]: currentVal.slice(0, -1) });
        } else if (focusField === 'body') {
          setFocusField('title');
        }
      } else if (ev.type === 'enter') {
        if (focusField === 'title') {
          setFocusField('body');
        } else {
          onUpdateNote(selectedNote.id, { body: currentVal + '\n' });
        }
      }

      if (focusField === 'body' && bodyScrollRef.current) {
        bodyScrollRef.current.scrollTop = bodyScrollRef.current.scrollHeight;
      }
    });
  }, [
    selectedNote,
    focusField,
    filteredNotes,
    searchQuery,
    onCreateNote,
    onUpdateNote,
    onRegisterKeyHandler,
  ]);

  const handleCopy = async () => {
    if (!selectedNote) return;
    const text = [selectedNote.title, selectedNote.body].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (selectedNote) {
    const words = countWords(`${selectedNote.title} ${selectedNote.body}`);

    return (
      <div className="flex-1 flex flex-col min-h-0 px-3.5 pt-1 pb-1">
        {/* Editor Toolbar */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="flex items-center gap-1 min-h-[34px] px-2 -ml-2 rounded-lg text-amber-300 hover:bg-white/10 active:scale-95 transition-all text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Notes</span>
          </button>

          <div className="flex items-center gap-1">
            <span className="text-[11px] text-white/45 font-mono-tabular mr-1">
              {words}w
            </span>
            <button
              type="button"
              onClick={() =>
                onSendToAi(
                  `Improve and summarize this note concisely:\n\nTitle: ${selectedNote.title || 'Untitled'}\n${selectedNote.body}`
                )
              }
              disabled={!selectedNote.body.trim() && !selectedNote.title.trim()}
              title="Ask AI about this note"
              className="min-w-[32px] min-h-[32px] px-2 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-35 text-sky-300 flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              title="Copy note"
              className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-white/10 text-white/75 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteNote(selectedNote.id);
                setSelectedId(null);
              }}
              title="Delete note"
              className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-rose-500/20 text-white/60 hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Title Zone */}
        <div
          role="textbox"
          aria-label="Note title"
          tabIndex={0}
          onClick={() => setFocusField('title')}
          className={`py-2.5 border-b border-white/8 shrink-0 cursor-text transition-colors ${
            focusField === 'title' ? 'bg-white/[0.03] -mx-1.5 px-1.5 rounded-lg' : ''
          }`}
        >
          <div className="text-[16px] font-semibold text-white leading-snug break-words">
            {selectedNote.title ? (
              <span>{selectedNote.title}</span>
            ) : (
              <span className="text-white/25">Title</span>
            )}
            {focusField === 'title' && (
              <span className="inline-block w-[2px] h-[16px] bg-amber-300 align-middle ml-0.5 oled-caret" />
            )}
          </div>
        </div>

        {/* Body Zone */}
        <div
          ref={bodyScrollRef}
          role="textbox"
          aria-label="Note body"
          tabIndex={0}
          onClick={() => setFocusField('body')}
          className="flex-1 min-h-0 overflow-y-auto oled-scroll py-2.5 cursor-text"
        >
          <div className="text-[13.5px] leading-relaxed text-white/88 whitespace-pre-wrap break-words">
            {selectedNote.body ? (
              <span>{selectedNote.body}</span>
            ) : (
              <span className="text-white/25">...</span>
            )}
            {focusField === 'body' && (
              <span className="inline-block w-[2px] h-[14px] bg-amber-300 align-middle ml-0.5 oled-caret" />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 px-3.5 pt-1 pb-1">
      {/* Header Row */}
      <div className="flex items-center justify-between pb-2 shrink-0">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[16px] font-semibold text-white tracking-tight">Notes</h2>
          <span className="text-[11px] font-mono-tabular text-white/45">{notes.length}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            const created = onCreateNote();
            setSelectedId(created.id);
            setFocusField('title');
          }}
          className="h-8 px-3 rounded-lg bg-amber-400 text-[#0c0c0f] font-semibold text-xs flex items-center gap-1 hover:bg-amber-300 active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>New</span>
        </button>
      </div>

      {/* Keyboard-Driven Search Strip */}
      <div className="flex items-center gap-2 h-9 px-2.5 rounded-xl bg-white/[0.06] border border-white/10 mb-2 shrink-0">
        <Search className="w-3.5 h-3.5 text-white/40 shrink-0" />
        <div className="flex-1 text-xs truncate">
          {searchQuery ? (
            <span className="text-white">{searchQuery}</span>
          ) : (
            <span className="text-white/30">Search</span>
          )}
          <span className="inline-block w-[1.5px] h-3 bg-amber-300 align-middle ml-0.5 oled-caret" />
        </div>
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="text-white/50 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Note List */}
      <div className="flex-1 min-h-0 overflow-y-auto oled-scroll divide-y divide-white/8">
        {filteredNotes.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <span className="text-xs text-white/30">—</span>
          </div>
        ) : (
          filteredNotes.map((note) => (
            <div
              key={note.id}
              className="group flex items-center justify-between gap-2 py-2.5 px-1 hover:bg-white/[0.04] rounded-lg transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedId(note.id);
                  setFocusField('body');
                }}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <div className="text-[13.5px] font-semibold text-white/95 truncate">
                  {note.title || 'Untitled'}
                </div>
                {note.body && (
                  <div className="text-[11.5px] text-white/45 truncate mt-0.5">
                    {note.body.replace(/\n/g, ' ')}
                  </div>
                )}
                <div className="text-[10px] text-white/30 mt-0.5 font-mono-tabular">
                  {formatShortDate(note.updatedAt)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onDeleteNote(note.id)}
                aria-label={`Delete ${note.title || 'note'}`}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-white/30 hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
