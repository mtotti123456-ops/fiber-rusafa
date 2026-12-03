import { Download } from "lucide-react";
import { API } from "@/lib/api";
import { LAYERS } from "@/lib/layers";

export function ExportTab() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="export-tab">
      {Object.entries(LAYERS).map(([k, cfg]) => (
        <div key={k} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-slate-800">
            <span className="w-3 h-3 rounded-full" style={{ background: cfg.color }} />{cfg.label}
          </div>
          <div className="flex gap-2">
            {["csv", "geojson"].map((fmt) => (
              <a key={fmt} href={`${API}/export/${k}?format=${fmt}`} download data-testid={`export-${k}-${fmt}`}
                className="flex-1 h-12 rounded-xl bg-slate-900 text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-700 transition-colors">
                <Download className="w-4 h-4" /> {fmt.toUpperCase()}
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
