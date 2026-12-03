import { ClipboardList } from "lucide-react";

export function BoqCard({ project }) {
  if (!project) return null;
  const boq = project.boq;
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2" data-testid="boq-card">
      <div className="flex items-center gap-2">
        <ClipboardList className="w-5 h-5 text-sky-700" />
        <h3 className="font-bold text-slate-900 text-sm">تفاصيل المشروع</h3>
        <span className="ms-auto text-[11px] text-slate-400" dir="ltr">{project.imported_at?.slice(0, 10)}</span>
      </div>
      <p className="text-xs text-slate-500 break-all" dir="auto" data-testid="boq-zip-name">{project.zip_name}</p>
      {project.warnings?.map((w, i) => (
        <p key={i} className="text-xs text-amber-800 bg-amber-50 rounded-lg px-2 py-1.5" data-testid={`boq-warning-${i}`}>{w}</p>
      ))}
      {boq ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-green-50 p-2" data-testid="boq-cable-length">
              <div className="text-[11px] text-green-800">طول الكابل (BOQ)</div>
              <div className="font-bold text-green-900 tabular-nums">{boq.cable_length_m.toLocaleString("en")} m</div>
            </div>
            <div className="rounded-lg bg-green-50 p-2" data-testid="boq-poles-qty">
              <div className="text-[11px] text-green-800">عدد الاعمدة (BOQ)</div>
              <div className="font-bold text-green-900 tabular-nums">{boq.poles_qty}</div>
            </div>
          </div>
          {boq.materials.length > 0 && (
            <details className="text-xs" data-testid="boq-materials">
              <summary className="cursor-pointer font-semibold text-slate-700">المواد ({boq.materials.length})</summary>
              <table className="w-full mt-2">
                <tbody>
                  {boq.materials.map((m, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="py-1 pe-2 text-slate-700" dir="auto">{m.item}</td>
                      <td className="py-1 text-slate-500 whitespace-nowrap">{m.unit}</td>
                      <td className="py-1 font-semibold tabular-nums text-left">{m.qty.toLocaleString("en")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </>
      ) : (
        <p className="text-xs text-slate-500">ما لكينا ملف BOQ داخل المشروع.</p>
      )}
    </div>
  );
}
