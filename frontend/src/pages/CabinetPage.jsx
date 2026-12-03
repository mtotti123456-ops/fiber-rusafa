import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2, MapPinned, ArrowRight } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { LAYERS, ELEMENT_LAYERS, FIELD_LABELS, elementColor, fmtCoord } from "@/lib/layers";
import { AppHeader } from "@/components/AppHeader";
import { NavButtons } from "@/components/NavButtons";
import { BoqCard } from "@/components/BoqCard";
import { CabinetMiniMap } from "@/components/CabinetMiniMap";

const fmtLen = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

function CountsBar({ counts }) {
  const items = [
    ["poles", "الاعمدة", counts.poles],
    ["fats", "صناديق FAT", counts.fats],
    ["handholes", "الحفر", counts.handholes],
    ["cable", "طول الكابل", fmtLen(counts.cable_length_m)],
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="cabinet-counts">
      {items.map(([k, label, v]) => (
        <div key={k} className="rounded-xl bg-white border border-slate-200 p-3" data-testid={`count-${k}`}>
          <div className="text-xs text-slate-500">{label}</div>
          <div className="text-2xl font-bold text-neon tabular-nums" dir="ltr" style={{ textAlign: "right" }}>{v}</div>
        </div>
      ))}
    </div>
  );
}

function PolesTable({ items }) {
  const sorted = [...items].sort((a, b) => (parseInt(a.pole_no, 10) || 0) - (parseInt(b.pole_no, 10) || 0));
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3" data-testid="details-section-poles">
      <h2 className="font-bold text-slate-800 flex items-center gap-2">
        <span className="w-3 h-3 rounded-full" style={{ background: LAYERS.poles.color }} />{LAYERS.poles.label}
        <span className="text-slate-400 font-semibold">({items.length})</span>
      </h2>
      {items.length === 0 ? <p className="text-sm text-slate-500">لا توجد اعمدة</p> : (
        <div className="overflow-x-auto max-h-[480px] overflow-y-auto rounded-xl border border-slate-100">
          <table className="w-full text-sm" data-testid="poles-table">
            <thead className="bg-slate-100 text-slate-600 sticky top-0">
              <tr>{["رقم العمود", "المنطقة", "الحالة", "lat", "lng"].map((h) => <th key={h} className="px-3 py-2 text-right font-semibold whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.key} className="border-t border-slate-100" data-testid={`pole-row-${p.key}`}>
                  <td className="px-3 py-2 mono-id">{p.pole_no || p.pole_id}</td>
                  <td className="px-3 py-2">{p.province || "-"}</td>
                  <td className="px-3 py-2">{p.status || "-"}</td>
                  <td className="px-3 py-2 tabular-nums" dir="ltr">{fmtCoord(p.lat)}</td>
                  <td className="px-3 py-2 tabular-nums" dir="ltr">{fmtCoord(p.lng)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CabinetInfo({ cab }) {
  const fields = LAYERS.cabinets.fields.filter((f) => !["lat", "lng"].includes(f));
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4" data-testid="cabinet-info">
      <div className="flex items-center gap-3">
        <span className="w-12 h-12 rounded-xl bg-[#dc2626] text-white flex items-center justify-center font-bold text-xs">CAB</span>
        <div>
          <h1 className="mono-id text-2xl text-slate-900 text-right">{cab.cab_id}</h1>
          <p className="text-sm text-slate-500">{cab.name}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {fields.map((f) => (
          <div key={f} className="rounded-lg bg-slate-50 p-2.5">
            <dt className="text-xs text-slate-500">{FIELD_LABELS[f]}</dt>
            <dd className="font-semibold text-slate-900 break-all">{cab[f] || "-"}</dd>
          </div>
        ))}
        <div className="rounded-lg bg-slate-50 p-2.5">
          <dt className="text-xs text-slate-500">الاحداثيات</dt>
          <dd className="mono-id text-slate-900 text-sm text-right">{fmtCoord(cab.lat)}, {fmtCoord(cab.lng)}</dd>
        </div>
      </dl>
      <NavButtons lat={cab.lat} lng={cab.lng} testid="details-cabinet" />
    </div>
  );
}

function LayerTable({ layer, items }) {
  const cfg = LAYERS[layer];
  const cols = cfg.fields.filter((f) => !["lat", "lng", "cab_id", cfg.id].includes(f));
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3" data-testid={`details-section-${layer}`}>
      <h2 className="font-bold text-slate-800 flex items-center gap-2">
        <span className="w-3 h-3 rounded-full" style={{ background: cfg.color }} />{cfg.label}
        <span className="text-slate-400 font-semibold">({items.length})</span>
      </h2>
      {items.length === 0 && <p className="text-sm text-slate-500">لا توجد عناصر</p>}
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.key} className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-2" data-testid={`details-row-${layer}-${it.key}`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: elementColor(layer, it) }} />
              <span className="mono-id text-slate-900">{it[cfg.id]}</span>
              {cols.map((c) => it[c] ? <span key={c} className="text-slate-600"><span className="text-slate-400">{FIELD_LABELS[c]}:</span> {it[c]}</span> : null)}
            </div>
            <NavButtons lat={it.lat} lng={it.lng} compact testid={`details-${layer}-${it.key}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CabinetPage() {
  const { cabId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`/cabinets/${encodeURIComponent(cabId)}/full`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [cabId]);

  return (
    <div className="min-h-[100dvh] bg-slate-50" data-testid="cabinet-page">
      <AppHeader />
      <main className="max-w-4xl mx-auto p-3 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Link to="/" className="h-10 px-3 rounded-lg bg-white border border-slate-200 inline-flex items-center gap-1 text-sm font-semibold" data-testid="back-to-map-link">
            <ArrowRight className="w-4 h-4" /> رجوع
          </Link>
          {data && (
            <Link to={`/?cab=${encodeURIComponent(data.cabinet.cab_id)}`} data-testid="show-on-map-link"
              className="h-10 px-3 rounded-lg bg-[#0369a1] text-white inline-flex items-center gap-1 text-sm font-semibold">
              <MapPinned className="w-4 h-4" /> عرض على الخريطة
            </Link>
          )}
        </div>
        {error && <div className="p-4 rounded-xl bg-red-50 text-red-800 font-semibold" data-testid="cabinet-error">{error}</div>}
        {!data && !error && <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-700" />}
        {data && (
          <>
            <CabinetInfo cab={data.cabinet} />
            <CountsBar counts={data.counts} />
            <CabinetMiniMap data={data} />
            <BoqCard project={data.project} counts={data.counts} />
            <PolesTable items={data.poles} />
            {ELEMENT_LAYERS.filter((l) => l !== "poles").map((l) => <LayerTable key={l} layer={l} items={data[l]} />)}
          </>
        )}
      </main>
    </div>
  );
}
