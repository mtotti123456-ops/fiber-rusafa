import { useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { LAYERS } from "@/lib/layers";
import { LayerPicker } from "@/components/admin/LayerPicker";
import { JobProgress, useJob } from "@/components/admin/JobProgress";

const RULES = {
  fats: "حذف تكرار fat_id، وحذف تكرار cab_id + fat_no (يبقى واحد)، ورفض lng خارج 44.2 - 44.6",
  handholes: "حذف تكرار hole_id، ورفض lng خارج 44.2 - 44.6",
};

export function ImportTab({ onChanged }) {
  const [layer, setLayer] = useState("cabinets");
  const [file, setFile] = useState(null);
  const [uploadPct, setUploadPct] = useState(null);
  const [jobId, setJobId] = useState(null);
  const job = useJob(jobId, (j) => { onChanged?.(); j.status === "done" ? toast.success("اكتمل الاستيراد") : toast.error("فشل الاستيراد"); });
  const busy = (uploadPct != null && !jobId) || job?.status === "running";

  const start = async () => {
    if (!file) return;
    setJobId(null);
    setUploadPct(0);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post(`/import/${layer}`, fd, {
        onUploadProgress: (e) => e.total && setUploadPct(Math.round((e.loaded / e.total) * 100)),
      });
      setJobId(data.job_id);
    } catch (e) {
      toast.error(errMsg(e));
      setUploadPct(null);
    }
  };

  return (
    <div className="space-y-4" data-testid="import-tab">
      <LayerPicker value={layer} onChange={setLayer} testid="import-layer" />
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-600 space-y-1">
        <p><b>الحقول:</b> <span dir="ltr" className="font-mono text-xs">{LAYERS[layer].fields.join(", ")}</span></p>
        <p><b>التحديث حسب:</b> {LAYERS[layer].id} · <b>الصيغ:</b> CSV, GeoJSON, Excel (xlsx)</p>
        <p><b>التنظيف التلقائي:</b> {RULES[layer] || `حذف تكرار ${LAYERS[layer].id}`}، وقبول lat بين 33.0 - 33.6 و lng بين 44.2 - 44.6 فقط</p>
      </div>
      <label className="flex flex-col items-center justify-center gap-2 h-32 rounded-2xl border-2 border-dashed border-slate-300 bg-white cursor-pointer hover:border-sky-600 transition-colors" data-testid="import-dropzone">
        <Upload className="w-7 h-7 text-slate-500" />
        <span className="text-sm font-semibold text-slate-700">{file ? file.name : "اختر ملف CSV او GeoJSON او Excel"}</span>
        <input type="file" accept=".csv,.geojson,.json,.xlsx" className="hidden" data-testid="import-file-input"
          onChange={(e) => { setFile(e.target.files?.[0] || null); setJobId(null); setUploadPct(null); }} />
      </label>
      <button onClick={start} disabled={!file || busy} data-testid="import-start-btn"
        className="w-full h-12 rounded-xl bg-[#0369a1] text-white font-bold disabled:opacity-50 active:scale-[0.99] transition-transform">
        استيراد/تحديث البيانات - {LAYERS[layer].label}
      </button>
      <JobProgress job={job} uploadPct={uploadPct} />
    </div>
  );
}
