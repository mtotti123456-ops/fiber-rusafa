import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { LAYERS } from "@/lib/layers";

const ACTIONS = {
  create: ["اضافة", "bg-green-50 text-green-800"],
  update: ["تعديل", "bg-sky-50 text-sky-800"],
  delete: ["حذف", "bg-red-50 text-red-800"],
  import: ["استيراد", "bg-indigo-50 text-indigo-800"],
  restore: ["استرجاع", "bg-amber-50 text-amber-800"],
  backup: ["نسخ احتياطي", "bg-slate-100 text-slate-700"],
  change_pin: ["تغيير الرمز", "bg-purple-50 text-purple-800"],
  login: ["دخول", "bg-slate-100 text-slate-700"],
  login_locked: ["قفل الدخول", "bg-red-100 text-red-900"],
  logout: ["خروج", "bg-slate-100 text-slate-700"],
};

export function LogsTab() {
  const [page, setPage] = useState(1);
  const [res, setRes] = useState({ items: [], total: 0 });

  useEffect(() => {
    api.get("/logs", { params: { page, limit: 50 } }).then((r) => setRes(r.data)).catch(() => {});
  }, [page]);

  const pages = Math.max(1, Math.ceil(res.total / 50));

  return (
    <div className="space-y-3" data-testid="logs-tab">
      <ul className="space-y-2">
        {res.items.map((l) => {
          const [label, tone] = ACTIONS[l.action] || [l.action, "bg-slate-100"];
          return (
            <li key={l.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm space-y-1" data-testid={`log-${l.id}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${tone}`}>{label}</span>
                {l.layer && <span className="text-slate-600">{LAYERS[l.layer]?.label}</span>}
                {l.item_id && <span className="mono-id">{l.item_id}</span>}
                <span className="ms-auto text-xs text-slate-500" dir="ltr">{new Date(l.at).toLocaleString("en-GB")}</span>
              </div>
              {l.details && <p className="text-slate-600 break-all text-xs" dir={l.action === "delete" ? "ltr" : "auto"}>{l.details}</p>}
            </li>
          );
        })}
        {res.items.length === 0 && <li className="text-center text-slate-500 p-6">لا توجد سجلات</li>}
      </ul>
      <div className="flex items-center justify-center gap-3">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="w-11 h-11 rounded-lg border bg-white disabled:opacity-40 inline-flex items-center justify-center" data-testid="logs-prev-btn"><ChevronRight className="w-5 h-5" /></button>
        <span className="text-sm font-semibold tabular-nums">{page} / {pages}</span>
        <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="w-11 h-11 rounded-lg border bg-white disabled:opacity-40 inline-flex items-center justify-center" data-testid="logs-next-btn"><ChevronLeft className="w-5 h-5" /></button>
      </div>
    </div>
  );
}
