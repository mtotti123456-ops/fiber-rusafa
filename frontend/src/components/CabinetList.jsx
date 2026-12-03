import { useEffect, useState } from "react";
import { Loader2, ChevronLeft } from "lucide-react";
import { api } from "@/lib/api";
import { LayerGlyph } from "@/components/LayerGlyph";

const LIMIT = 50;

export function CabinetList({ onSelect }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      api.get("/cabinets/list", { params: { q, page, limit: LIMIT } })
        .then((r) => { setTotal(r.data.total); setItems((old) => (page === 1 ? r.data.items : [...old, ...r.data.items])); })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q, page]);

  return (
    <div className="p-3 space-y-3" data-testid="cabinet-list">
      <div className="flex items-center gap-2">
        <h2 className="font-bold text-slate-900">قائمة الكبائن</h2>
        <span className="text-sm text-slate-500" data-testid="cabinet-list-total">({total.toLocaleString("en")})</span>
        {loading && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
      </div>
      <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="فلترة القائمة: FBG1900 او 1900"
        className="w-full h-11 rounded-xl border border-slate-300 px-3 outline-none focus:border-sky-600 bg-white" data-testid="cabinet-list-filter" />
      <ul className="space-y-1.5">
        {items.map((c) => (
          <li key={c.key}>
            <button onClick={() => onSelect(c.cab_id)} data-testid={`cabinet-list-item-${c.key}`}
              className="w-full text-right rounded-xl bg-white border border-slate-200 px-3 py-2.5 flex items-center gap-2 hover:border-sky-500 active:bg-sky-50 transition-colors">
              <LayerGlyph layer="cabinets" />
              <span className="mono-id text-slate-900">{c.cab_id}</span>
              <span className="text-xs text-slate-500 truncate">{c.name !== c.cab_id ? c.name : ""}</span>
              <span className="ms-auto flex items-center gap-2 text-xs text-slate-600 shrink-0 tabular-nums">
                <span className="inline-flex items-center gap-1"><LayerGlyph layer="poles" size={10} />{c.poles_count ?? 0}</span>
                <span className="inline-flex items-center gap-1"><LayerGlyph layer="fats" size={10} />{c.fats_count ?? 0}</span>
                <span className="inline-flex items-center gap-1"><LayerGlyph layer="handholes" size={10} />{c.handholes_count ?? 0}</span>
                <ChevronLeft className="w-4 h-4 text-slate-400" />
              </span>
            </button>
          </li>
        ))}
        {!loading && items.length === 0 && <li className="text-center text-sm text-slate-500 py-6">لا توجد كبائن</li>}
      </ul>
      {items.length < total && (
        <button onClick={() => setPage(page + 1)} disabled={loading} data-testid="cabinet-list-more-btn"
          className="w-full h-11 rounded-xl border border-slate-300 bg-white font-semibold text-sm disabled:opacity-50">
          عرض المزيد
        </button>
      )}
    </div>
  );
}
