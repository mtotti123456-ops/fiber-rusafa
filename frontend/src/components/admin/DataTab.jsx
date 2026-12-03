import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Search, ChevronRight, ChevronLeft } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { LAYERS, FIELD_LABELS, fmtCoord } from "@/lib/layers";
import { LayerPicker } from "@/components/admin/LayerPicker";
import { ItemDialog } from "@/components/admin/ItemDialog";
import { ProjectImport } from "@/components/admin/ProjectImport";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const LIMIT = 50;

export function DataTab({ onChanged }) {
  const [layer, setLayer] = useState("cabinets");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [res, setRes] = useState({ items: [], total: 0 });
  const [edit, setEdit] = useState({ open: false, item: null });
  const [del, setDel] = useState(null);
  const [zipOpen, setZipOpen] = useState(false);
  const cfg = LAYERS[layer];
  const cols = cfg.fields.filter((f) => !["lat", "lng", "notes"].includes(f)).slice(0, 5);

  const load = useCallback(() => {
    api.get(`/layers/${layer}`, { params: { q, page, limit: LIMIT } }).then((r) => setRes(r.data)).catch((e) => toast.error(errMsg(e)));
  }, [layer, q, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const doDelete = async () => {
    try {
      await api.delete(`/layers/${layer}/${encodeURIComponent(del.key)}`);
      toast.success("تم الحذف");
      load();
      onChanged?.();
    } catch (e) {
      toast.error(errMsg(e));
    }
    setDel(null);
  };

  const pages = Math.max(1, Math.ceil(res.total / LIMIT));

  return (
    <div className="space-y-4" data-testid="data-tab">
      <LayerPicker value={layer} onChange={(l) => { setLayer(l); setPage(1); setQ(""); }} testid="data-layer" />
      <div className="flex gap-2">
        <div className="flex-1 h-12 rounded-xl border border-slate-300 bg-white flex items-center gap-2 px-3">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="بحث بالمعرف او رقم الكابينة"
            className="flex-1 outline-none bg-transparent min-w-0" data-testid="data-search-input" />
        </div>
        <button onClick={() => (layer === "cabinets" ? setZipOpen(true) : setEdit({ open: true, item: null }))} data-testid="data-add-btn"
          className="h-12 px-4 rounded-xl bg-[#0369a1] text-white font-bold inline-flex items-center gap-1 shrink-0">
          <Plus className="w-5 h-5" /> اضافة
        </button>
      </div>
      <div className="text-sm text-slate-500" data-testid="data-total">العدد الكلي: {res.total.toLocaleString("en")}</div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm" data-testid="data-table">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              {cols.map((c) => <th key={c} className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{FIELD_LABELS[c]}</th>)}
              <th className="px-3 py-2.5 text-right font-semibold">الاحداثيات</th>
              <th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {res.items.map((it) => (
              <tr key={it.key} className="border-t border-slate-100" data-testid={`data-row-${it.key}`}>
                {cols.map((c) => <td key={c} className={`px-3 py-2 whitespace-nowrap ${c === cfg.id ? "mono-id" : ""}`}>{it[c]}</td>)}
                <td className="px-3 py-2 whitespace-nowrap text-xs text-slate-500" dir="ltr">{fmtCoord(it.lat)}, {fmtCoord(it.lng)}</td>
                <td className="px-2 py-1 whitespace-nowrap">
                  <button onClick={() => setEdit({ open: true, item: it })} className="w-10 h-10 rounded-lg hover:bg-sky-50 inline-flex items-center justify-center" data-testid={`data-edit-${it.key}`} aria-label="تعديل"><Pencil className="w-4 h-4 text-sky-700" /></button>
                  <button onClick={() => setDel(it)} className="w-10 h-10 rounded-lg hover:bg-red-50 inline-flex items-center justify-center" data-testid={`data-delete-${it.key}`} aria-label="حذف"><Trash2 className="w-4 h-4 text-red-600" /></button>
                </td>
              </tr>
            ))}
            {res.items.length === 0 && <tr><td colSpan={cols.length + 2} className="p-6 text-center text-slate-500">لا توجد بيانات</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-center gap-3">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="w-11 h-11 rounded-lg border bg-white disabled:opacity-40 inline-flex items-center justify-center" data-testid="data-prev-btn"><ChevronRight className="w-5 h-5" /></button>
        <span className="text-sm font-semibold tabular-nums" data-testid="data-page">{page} / {pages}</span>
        <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="w-11 h-11 rounded-lg border bg-white disabled:opacity-40 inline-flex items-center justify-center" data-testid="data-next-btn"><ChevronLeft className="w-5 h-5" /></button>
      </div>
      <ItemDialog open={edit.open} onOpenChange={(o) => setEdit({ ...edit, open: o })} layer={layer} item={edit.item} onSaved={() => { load(); onChanged?.(); }} />
      <Dialog open={zipOpen} onOpenChange={setZipOpen}>
        <DialogContent dir="rtl" className="max-w-lg" data-testid="add-cabinet-zip-dialog">
          <DialogHeader><DialogTitle className="text-right">اضافة كابينة</DialogTitle></DialogHeader>
          <ProjectImport label="ارفع ملف ZIP للمشروع" onChanged={() => { load(); onChanged?.(); }} />
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent dir="rtl" data-testid="delete-confirm-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">حذف {cfg.single} {del?.[cfg.id]}؟</AlertDialogTitle>
            <AlertDialogDescription className="text-right">سيتم الحذف نهائياً وتسجيل العملية في السجل.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel data-testid="delete-cancel-btn">الغاء</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-red-600 hover:bg-red-700" data-testid="delete-confirm-btn">حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
