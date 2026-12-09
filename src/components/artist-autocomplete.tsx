import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useArtistSearch } from "@/hooks/use-artist-search";
import type { ArtistSuggestion } from "@/lib/setlistfm.functions";

// Artist name input with Spotify suggestions (photo + genre) as you type.
// The list is portalled to <body> and placed under the input, because
// tickets clip their contents (the notches are a CSS mask).
export function ArtistAutocomplete({
  value,
  onChange,
  onPick,
  onBlur,
  inputClassName,
  placeholder = "e.g. Fred again..",
  required = true,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (a: ArtistSuggestion) => void;
  onBlur?: () => void;
  inputClassName: string;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const search = useArtistSearch();
  const [suggestions, setSuggestions] = useState<ArtistSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [rect, setRect] = useState<{ left: number; top: number; width: number } | null>(null);
  const debounceRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      const seq = ++seqRef.current;
      try {
        const res = await search(q);
        if (seq === seqRef.current) {
          setSuggestions(res);
          setHighlight(-1);
        }
      } catch {
        // ignore
      }
    }, 350);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [value, search]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !listRef.current?.contains(t)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function pick(a: ArtistSuggestion) {
    onPick(a);
    setOpen(false);
    setSuggestions([]);
  }

  const showList = open && suggestions.length > 0;

  useLayoutEffect(() => {
    if (!showList) return;
    const place = () => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (r) setRect({ left: r.left, top: r.bottom + 4, width: r.width });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [showList]);

  return (
    <div ref={wrapRef} className="relative">
      <input
        required={required}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, suggestions.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          } else if (e.key === "Enter" && highlight >= 0) {
            e.preventDefault();
            pick(suggestions[highlight]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={inputClassName}
        placeholder={placeholder}
        autoComplete="off"
      />
      {showList &&
        rect &&
        createPortal(
          <ul
            ref={listRef}
            style={{ position: "fixed", left: rect.left, top: rect.top, width: rect.width }}
            className="z-[60] max-h-72 overflow-auto rounded-xl border border-hairline bg-card shadow-xl"
          >
            {suggestions.map((s, i) => (
              <li key={`${s.name}-${s.id ?? i}`}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(s);
                  }}
                  onMouseEnter={() => setHighlight(i)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${
                    i === highlight ? "bg-surface-2" : "hover:bg-surface"
                  }`}
                >
                  {s.image ? (
                    <img
                      src={s.image}
                      alt=""
                      className="h-7 w-7 flex-shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="h-7 w-7 flex-shrink-0 rounded-full bg-surface-2" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{s.name}</span>
                    {s.genre && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {s.genre}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}
