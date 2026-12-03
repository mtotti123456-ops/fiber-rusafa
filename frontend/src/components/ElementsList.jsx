import { Link } from "react-router-dom";
import { Crosshair, FileText } from "lucide-react";
import { LAYERS, ELEMENT_LAYERS, isActive } from "@/lib/layers";
import { NavButtons } from "@/components/NavButtons";
import { LayerGlyph } from "@/components/LayerGlyph";
import { BoqCard } from "@/components/BoqCard";

const num = (v) => {
  const m = String(v || "").match(/\d+/g);
  return m ? parseInt(m[m.length - 1], 10) : Number.MAX_SAFE_INTEGER;
};

function CountChips({ data }) {
  const fats = data.fats;
  const active = fats.filter((f) => isActive(f.status)).length;
  return (
    <div className="grid grid-cols-3 gap-2" data-testid="element-counts">
      {ELEMENT_LAYERS.map((l) => (
        <div key={l} className="rounded-xl border border-slate-200 bg-white p-2.5" data-testid={`count-${l}`}>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <LayerGlyph layer={l} />{LAYERS[l].label}
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{data[l].length}</div>
          {l === "fats" && <div className="text-[11px] text-slate-500">فعال {active} · غير فعال {fats.length - active}</div>}
        </div>
      ))}
    </div>
  );
}

function ElementRow({ layer, item, onFocus }) {
  const cfg = LAYERS[layer];
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5" data-testid={`element-row-${layer}-${item.key}`}>
      <div className="flex items-center gap-2">
        <LayerGlyph layer={layer} item={item} />
        <span className="mono-id text-slate-900">{item[cfg.no] || item[cfg.id]}</span>
        <span className="text-xs text-slate-500 truncate">{item[cfg.id]}</span>
        {layer === "fats" && (
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${isActive(item.status) ? "bg-green-50 text-green-800" : "bg-slate-100 text-slate-600"}`}>
            {item.status || "-"}
          </span>
        )}
        <button onClick={() => onFocus(layer, item)} data-testid={`focus-${layer}-${item.key}`}
          className="ms-auto h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
          <Crosshair className="w-4 h-4" /> عرض
        </button>
      </div>
      <NavButtons lat={item.lat} lng={item.lng} compact testid={`row-${layer}-${item.key}`} />
    </li>
  );
}

export function ElementsList({ data, elements, onFocus }) {
  const cab = data.cabinet;
  return (
    <div className="p-3 space-y-3 rise-in" data-testid="elements-list">
      <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-10 h-10 rounded-xl bg-[#dc2626] text-white flex items-center justify-center text-xs font-bold">CAB</span>
          <div className="min-w-0">
            <div className="mono-id text-lg text-slate-900 text-right" data-testid="selected-cabinet-id">{cab.cab_id}</div>
            <div className="text-sm text-slate-500 truncate">{cab.name}</div>
          </div>
          <Link to={`/cabinet/${encodeURIComponent(cab.cab_id)}`} data-testid="cabinet-details-link"
            className="ms-auto h-10 px-3 rounded-lg bg-sky-50 text-sky-800 text-sm font-semibold inline-flex items-center gap-1">
            <FileText className="w-4 h-4" /> التفاصيل
          </Link>
        </div>
        <NavButtons lat={cab.lat} lng={cab.lng} testid="list-cabinet" />
      </div>
      <CountChips data={data} />
      <BoqCard project={data.project} />
      {ELEMENT_LAYERS.map((l) => {
        const items = elements.filter((e) => e.layer === l).sort((a, b) => num(a.item[LAYERS[l].no]) - num(b.item[LAYERS[l].no]));
        if (!items.length) return null;
        return (
          <section key={l} data-testid={`list-section-${l}`}>
            <h3 className="text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
              <LayerGlyph layer={l} />
              {LAYERS[l].label} <span className="text-slate-400">({items.length})</span>
            </h3>
            <ul className="space-y-2">
              {items.map(({ item }) => <ElementRow key={item.key} layer={l} item={item} onFocus={onFocus} />)}
            </ul>
          </section>
        );
      })}
      {elements.length === 0 && <p className="text-sm text-slate-500 text-center py-6" data-testid="no-elements">لا توجد عناصر ظاهرة حسب الفلاتر الحالية</p>}
    </div>
  );
}
