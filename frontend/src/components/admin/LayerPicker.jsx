import { LAYERS } from "@/lib/layers";

export function LayerPicker({ value, onChange, testid = "layer-picker" }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid={testid}>
      {Object.entries(LAYERS).map(([k, cfg]) => (
        <button key={k} type="button" onClick={() => onChange(k)} data-testid={`${testid}-${k}`}
          className={`h-12 rounded-xl border-2 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors ${
            value === k ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
          }`}>
          <span className="w-3 h-3 rounded-full" style={{ background: cfg.color }} />{cfg.label}
        </button>
      ))}
    </div>
  );
}
