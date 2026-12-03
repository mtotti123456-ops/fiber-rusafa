import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { LAYERS, FIELD_LABELS } from "@/lib/layers";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ItemDialog({ open, onOpenChange, layer, item, onSaved }) {
  const cfg = LAYERS[layer];
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setForm(Object.fromEntries(cfg.fields.map((f) => [f, item?.[f] ?? ""])));
  }, [open, item, cfg]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (item) await api.put(`/layers/${layer}/${encodeURIComponent(item.key)}`, form);
      else await api.post(`/layers/${layer}`, form);
      toast.success(item ? "تم حفظ التعديل" : "تمت الاضافة");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" data-testid="item-dialog">
        <DialogHeader><DialogTitle className="text-right">{item ? "تعديل" : "اضافة"} {cfg.single}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {cfg.fields.map((f) => (
            <label key={f} className={`space-y-1 ${f === "notes" || f === "name" ? "sm:col-span-2" : ""}`}>
              <span className="text-xs font-semibold text-slate-600">{FIELD_LABELS[f]} <span className="text-slate-400 font-mono">({f})</span>{(f === cfg.id || f === "lat" || f === "lng") && " *"}</span>
              <input value={form[f] ?? ""} onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                required={f === cfg.id || f === "lat" || f === "lng"} inputMode={f === "lat" || f === "lng" ? "decimal" : undefined}
                className="w-full h-11 rounded-lg border border-slate-300 px-3 outline-none focus:border-sky-600" data-testid={`item-field-${f}`} />
            </label>
          ))}
          <button type="submit" disabled={busy} data-testid="item-save-btn"
            className="sm:col-span-2 h-12 rounded-xl bg-[#0369a1] text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} حفظ
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
