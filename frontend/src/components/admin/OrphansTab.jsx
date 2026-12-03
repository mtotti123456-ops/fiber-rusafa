import { useEffect, useState } from "react";
import { RefreshCw, Loader2 } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { LAYERS, ELEMENT_LAYERS } from "@/lib/layers";

export function OrphansTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setData(null);
    api.get("/orphans").then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4" data-testid="orphans-tab">
      <div className="flex items-center gap-2">
        <p className="text-sm text-slate-600 flex-1">عناصر مربوطة برقم كابينة غير موجود في طبقة الكابينات.</p>
        <button onClick={load} className="h-11 px-4 rounded-xl border bg-white inline-flex items-center gap-1 font-semibold text-sm" data-testid="orphans-refresh-btn">
          <RefreshCw className="w-4 h-4" /> تحديث
        </button>
      </div>
      {error && <p className="text-red-700">{error}</p>}
      {!data && !error && <Loader2 className="w-7 h-7 animate-spin mx-auto text-sky-700" />}
      {data && ELEMENT_LAYERS.map((l) => (
        <section key={l} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2" data-testid={`orphans-${l}`}>
          <h3 className="font-bold flex items-center gap-2">
            <span className="w-3 h-3 rounded-full" style={{ background: LAYERS[l].color }} />{LAYERS[l].label}
            <span className={`text-sm px-2 rounded-full ${data[l].count ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-800"}`} data-testid={`orphans-${l}-count`}>{data[l].count}</span>
          </h3>
          {data[l].items.length > 0 && (
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500"><tr><th className="text-right py-1">المعرف</th><th className="text-right py-1">رقم الكابينة المفقودة</th></tr></thead>
                <tbody>
                  {data[l].items.map((it) => (
                    <tr key={it.key} className="border-t border-slate-100">
                      <td className="py-1.5 mono-id text-right">{it[LAYERS[l].id]}</td>
                      <td className="py-1.5 text-amber-800 font-semibold">{it.cab_id || "(فارغ)"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data[l].count > data[l].items.length && <p className="text-xs text-slate-500">يتم عرض اول {data[l].items.length} عنصر فقط</p>}
        </section>
      ))}
    </div>
  );
}
