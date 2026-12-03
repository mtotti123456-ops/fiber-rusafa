const KIND_LABEL = { poles: "اعمدة", fats: "FAT", handholes: "حفر", cables: "كابلات", cabinets: "كابينات" };

const Box = ({ label, value, tone, id }) => (
  <div className={`rounded-xl p-3 ${tone}`} data-testid={`gpkg-stat-${id}`}>
    <div className="text-xs font-semibold opacity-80">{label}</div>
    <div className="text-2xl font-bold tabular-nums">{(value ?? 0).toLocaleString("en")}</div>
  </div>
);

export function GpkgReport({ job }) {
  const r = job.report;
  return (
    <div className="space-y-4 rise-in" data-testid="gpkg-report">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Box id="cabinets" label="اجمالي الكبائن" value={r.cabinets_total} tone="bg-red-50 text-red-800" />
        <Box id="added" label="اضيف" value={job.added} tone="bg-green-50 text-green-800" />
        <Box id="updated" label="تحدث" value={job.updated} tone="bg-sky-50 text-sky-800" />
        <Box id="unknown" label="UNKNOWN بدون كابينة" value={r.unknown_total} tone="bg-amber-50 text-amber-800" />
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm space-y-1" data-testid="gpkg-dropped">
        <p className="font-bold">السطور المحذوفة: {(r.dropped.errors + r.dropped.invalid_coords + r.dropped.duplicates).toLocaleString("en")}</p>
        <p>مكرر: {r.dropped.duplicates} · احداثيات خارج الرصافة / غير صالحة: {r.dropped.invalid_coords} · بدون معرف: {r.dropped.errors}</p>
        {r.auto_created > 0 && <p className="text-slate-500">انشئت {r.auto_created} كابينة تلقائياً (موقعها = مركز عناصرها) لانها غير موجودة بالملف.</p>}
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm" data-testid="gpkg-layers-report">
          <thead className="bg-slate-100 text-slate-600">
            <tr>{["الطبقة", "النوع", "السطور", "المحفوظ", "مكرر", "احداثيات", "بدون معرف", "UNKNOWN"].map((h) => <th key={h} className="px-3 py-2 text-right whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody>
            {job.layers_report.map((l) => (
              <tr key={l.layer} className="border-t border-slate-100">
                <td className="px-3 py-2 font-semibold" dir="ltr">{l.layer}</td>
                <td className="px-3 py-2">{KIND_LABEL[l.kind]}</td>
                <td className="px-3 py-2 tabular-nums">{l.rows}</td>
                <td className="px-3 py-2 tabular-nums text-green-700">{l.kept}</td>
                <td className="px-3 py-2 tabular-nums">{l.duplicates}</td>
                <td className="px-3 py-2 tabular-nums">{l.invalid_coords}</td>
                <td className="px-3 py-2 tabular-nums">{l.errors}</td>
                <td className="px-3 py-2 tabular-nums text-amber-700">{l.unknown}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white">
        <h4 className="font-bold p-3 border-b border-slate-100">العناصر لكل كابينة ({r.per_cabinet.length})</h4>
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm" data-testid="gpkg-per-cabinet">
            <thead className="bg-slate-50 text-slate-600 sticky top-0">
              <tr>{["الكابينة", "اعمدة", "FAT", "حفر", "كابلات"].map((h) => <th key={h} className="px-3 py-2 text-right">{h}</th>)}</tr>
            </thead>
            <tbody>
              {r.per_cabinet.map((c) => (
                <tr key={c.cabinet_id} className="border-t border-slate-100" data-testid={`gpkg-cab-${c.cabinet_id}`}>
                  <td className="px-3 py-1.5 mono-id text-right">{c.cabinet_id}</td>
                  <td className="px-3 py-1.5 tabular-nums">{c.poles}</td>
                  <td className="px-3 py-1.5 tabular-nums">{c.fats}</td>
                  <td className="px-3 py-1.5 tabular-nums">{c.handholes}</td>
                  <td className="px-3 py-1.5 tabular-nums">{c.cables}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-slate-500">السجلات UNKNOWN تظهر بتبويب "العناصر اليتيمة" للمراجعة والتعديل.</p>
    </div>
  );
}
