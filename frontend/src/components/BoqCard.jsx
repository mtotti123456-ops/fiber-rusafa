import { ClipboardList } from "lucide-react";

export function BoqCard({ project, counts }) {
  if (!project) return null;
  const boq = project.boq;
  const sum = { ...(project.summary || {}), ...(counts || {}) };
  const cable = boq?.cable_length_m || sum.cable_length_m || 0;
  const stats = [
    ["cable-length", boq?.cable_length_m ? "طول الكابل (BOQ)" : "طول الكابل (من الخريطة)", `${Math.round(cable).toLocaleString("en")} m`],
    ["poles-qty", boq?.poles_qty ? "عدد الاعمدة (BOQ)" : "عدد الاعمدة", boq?.poles_qty || sum.poles || 0],
    ["fats-qty", "عدد FAT", sum.fats || 0],
    ["materials-qty", "بنود المواد", boq?.materials.length || 0],
  ];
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
      <div className="grid grid-cols-2 gap-2">
        {stats.map(([k, label, v]) => (
          <div key={k} className="rounded-lg bg-green-50 p-2" data-testid={`boq-${k}`}>
            <div className="text-[11px] text-green-800">{label}</div>
            <div className="font-bold text-green-900 tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      {boq ? (
        <>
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
        <p className="text-xs text-slate-500">ما لكينا ملف BOQ (Excel) داخل المشروع، الارقام فوق محسوبة من بيانات الخريطة.</p>
      )}
    </div>
  );
}
