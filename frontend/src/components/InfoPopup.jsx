import { LAYERS, FIELD_LABELS, fmtCoord } from "@/lib/layers";
import { NavButtons } from "@/components/NavButtons";

export function InfoPopup({ layer, item }) {
  const cfg = LAYERS[layer];
  const rows = cfg.fields.filter((f) => !["lat", "lng"].includes(f) && item[f] !== "" && item[f] != null);
  return (
    <div data-testid={`popup-${layer}-${item.key}`} className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="w-3 h-3 rounded-full" style={{ background: cfg.color }} />
        <span className="font-bold text-slate-900">{cfg.single}</span>
        <span className="mono-id text-slate-900">{item[cfg.no] || item[cfg.id]}</span>
      </div>
      <table className="w-full text-xs">
        <tbody>
          {rows.map((f) => (
            <tr key={f} className="border-b border-slate-100">
              <td className="py-1 text-slate-500 whitespace-nowrap ps-0 pe-2">{FIELD_LABELS[f]}</td>
              <td className="py-1 font-semibold text-slate-800 break-all">{item[f]}</td>
            </tr>
          ))}
          <tr>
            <td className="py-1 text-slate-500">الاحداثيات</td>
            <td className="py-1 mono-id text-slate-700 text-right">{fmtCoord(item.lat)}, {fmtCoord(item.lng)}</td>
          </tr>
        </tbody>
      </table>
      <NavButtons lat={item.lat} lng={item.lng} compact testid={`popup-${layer}-${item.key}`} />
    </div>
  );
}
