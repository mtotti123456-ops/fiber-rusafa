import { useState } from "react";
import { Upload, Loader2, Layers } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import { JobProgress, useJob } from "@/components/admin/JobProgress";
import { GpkgReport } from "@/components/admin/GpkgReport";

const KINDS = [
  ["skip", "تجاهل"],
  ["poles", "اعمدة"],
  ["fats", "صناديق FAT"],
  ["handholes", "حفر يدوية (Foc)"],
  ["cables", "كابلات"],
  ["cabinets", "كابينات"],
];

function LayerRow({ layer, value, onChange }) {
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3 flex flex-wrap items-center gap-2" data-testid={`gpkg-layer-${layer.name}`}>
      <Layers className="w-4 h-4 text-slate-500" />
      <span className="font-bold text-slate-900" dir="ltr">{layer.name}</span>
      <span className="text-xs text-slate-500" dir="ltr">{layer.geometry_type} · {layer.count.toLocaleString("en")} · {layer.crs || "no CRS"}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={`gpkg-kind-${layer.name}`}
        className="ms-auto h-11 rounded-lg border border-slate-300 px-2 bg-white font-semibold text-sm">
        {KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
    </li>
  );
}

export function ImportTab({ onChanged }) {
  const [file, setFile] = useState(null);
  const [uploadPct, setUploadPct] = useState(null);
  const [upload, setUpload] = useState(null);
  const [mapping, setMapping] = useState({});
  const [jobId, setJobId] = useState(null);
  const job = useJob(jobId, (j) => { onChanged?.(); j.status === "done" ? toast.success("اكتمل الاستيراد") : toast.error("فشل الاستيراد"); });
  const running = job?.status === "running";

  const sendFile = async () => {
    setUpload(null);
    setJobId(null);
    setUploadPct(0);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post("/gpkg/upload", fd, { onUploadProgress: (e) => e.total && setUploadPct(Math.round((e.loaded / e.total) * 100)) });
      setUpload(data);
      setMapping(Object.fromEntries(data.layers.map((l) => [l.name, l.guess])));
    } catch (e) {
      toast.error(errMsg(e));
    }
    setUploadPct(null);
  };

  const startImport = async () => {
    try {
      const { data } = await api.post("/gpkg/import", { upload_id: upload.upload_id, mapping });
      setJobId(data.job_id);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-4" data-testid="import-tab">
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-600 space-y-1">
        <p><b>ملف واحد فقط:</b> GeoPackage من QGIS بصيغة <span dir="ltr">.gpkg</span> (مثل Layers.gpkg) يحتوي كل الطبقات.</p>
        <p><b>التحويل:</b> الاحداثيات تتحول تلقائياً الى WGS84 (EPSG:4326) حتى لو كانت UTM.</p>
        <p><b>الكابينة:</b> من حقل cabinet / FDT / FBG / name، او من بداية اسم العنصر مثل FBG1900-P12، والا تصير UNKNOWN.</p>
        <p><b>التنظيف التلقائي:</b> حذف التكرار (FAT حسب المعرف و cab_id + fat_no، الحفر حسب hole_id)، ورفض الاحداثيات خارج الرصافة.</p>
      </div>
      <label className="flex flex-col items-center justify-center gap-2 h-32 rounded-2xl border-2 border-dashed border-slate-300 bg-white cursor-pointer hover:border-sky-600 transition-colors" data-testid="import-dropzone">
        <Upload className="w-7 h-7 text-slate-500" />
        <span className="text-sm font-semibold text-slate-700" dir="auto">{file ? file.name : "اختر ملف .gpkg"}</span>
        <input type="file" accept=".gpkg" className="hidden" data-testid="import-file-input"
          onChange={(e) => { setFile(e.target.files?.[0] || null); setUpload(null); setJobId(null); }} />
      </label>
      <button onClick={sendFile} disabled={!file || uploadPct != null || running} data-testid="gpkg-upload-btn"
        className="w-full h-12 rounded-xl bg-slate-900 text-white font-bold disabled:opacity-50 inline-flex items-center justify-center gap-2">
        {uploadPct != null && <Loader2 className="w-4 h-4 animate-spin" />} رفع الملف وقراءة الطبقات
      </button>
      {uploadPct != null && <div className="space-y-1"><Progress value={uploadPct} className="h-3" /><p className="text-xs text-slate-500">رفع الملف {uploadPct}%</p></div>}
      {upload && (
        <section className="space-y-3" data-testid="gpkg-layers">
          <h3 className="font-bold text-slate-800">طبقات الملف ({upload.layers.length}) - اختر نوع كل طبقة</h3>
          <ul className="space-y-2">
            {upload.layers.map((l) => <LayerRow key={l.name} layer={l} value={mapping[l.name]} onChange={(v) => setMapping({ ...mapping, [l.name]: v })} />)}
          </ul>
          <button onClick={startImport} disabled={running || !Object.values(mapping).some((k) => k !== "skip")} data-testid="import-start-btn"
            className="w-full h-12 rounded-xl bg-[#0369a1] text-white font-bold disabled:opacity-50">
            استيراد/تحديث البيانات
          </button>
        </section>
      )}
      <JobProgress job={job} />
      {job?.status === "done" && job.report && <GpkgReport job={job} />}
    </div>
  );
}
