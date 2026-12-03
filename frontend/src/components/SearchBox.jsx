import { useEffect, useRef, useState } from "react";
import { Search, X, Loader2 } from "lucide-react";
import { api } from "@/lib/api";

export function SearchBox({ onSelect, initial = "" }) {
  const [q, setQ] = useState(initial);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    setQ(initial);
  }, [initial]);

  useEffect(() => {
    const term = q.trim();
    if (!term || !open) {
      setItems([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(() => {
      api.get("/cabinets/search", { params: { q: term } })
        .then((r) => setItems(r.data))
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q, open]);

  useEffect(() => {
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const choose = (c) => {
    setQ(c.cab_id);
    setOpen(false);
    onSelect(c.cab_id);
  };

  return (
    <div ref={boxRef} className="relative" data-testid="search-box">
      <div className="glass rounded-xl border border-slate-200 shadow-lg flex items-center h-12 px-3 gap-2">
        <Search className="w-5 h-5 text-slate-500 shrink-0" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Enter" && items[0]) choose(items[0]); }}
          placeholder="ابحث برقم الكابينة مثل FBG1900"
          className="flex-1 bg-transparent outline-none text-base min-w-0 placeholder:text-slate-400"
          data-testid="search-input"
          autoComplete="off"
          enterKeyHint="search"
        />
        {loading && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        {q && (
          <button onClick={() => { setQ(""); setItems([]); }} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center" data-testid="search-clear-btn" aria-label="مسح">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {open && q.trim() && !loading && (
        <ul className="absolute inset-x-0 top-14 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-72 overflow-y-auto z-10" data-testid="search-suggestions">
          {items.length === 0 && <li className="px-4 py-3 text-sm text-slate-500" data-testid="search-no-results">لا توجد نتائج</li>}
          {items.map((c) => (
            <li key={c.key}>
              <button onClick={() => choose(c)} data-testid={`suggestion-${c.key}`}
                className="w-full text-right px-4 py-3 flex items-center gap-3 hover:bg-sky-50 active:bg-sky-100 transition-colors">
                <span className="w-3 h-3 rounded-sm bg-[#dc2626] shrink-0" />
                <span className="mono-id text-slate-900">{c.cab_id}</span>
                <span className="text-sm text-slate-500 truncate">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
