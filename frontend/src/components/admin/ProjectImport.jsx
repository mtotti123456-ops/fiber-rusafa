import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderUp, CheckCircle2, XCircle, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import { useJob } from "@/components/admin/JobProgress";

export function ProjectImport({ onChanged, label = "استيراد مشروع" }) {
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const [uploadPct, setUploadPct] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [fileName, setFileName] = useState("");
  const job = useJob(jobId, (j) => {
    onChanged?.();
    if (j.status === "done") {
      const w = j.warnings || [];
      if (w.length) toast.warning(`${j.message} — ملاحظات: ${w.join(" | ")}`, { duration: 10000 });
      else toast.success(j.message);
      if (j.cabinet) navigate(`/cabinet/${encodeURIComponent(j.cabinet)}`);
    } else {
      toast.error(j.message);
    }
  });
  const busy = uploadPct != null || job?.status === "running";

  const start = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setJobId(null);
    setUploadPct(0);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post("/project/import", fd, { onUploadProgress: (e) => e.total && setUploadPct(Math.round((e.loaded / e.total) * 100)) });
      setJobId(data.job_id);
    } catch (e) {
      toast.error(errMsg(e));
    }
    setUploadPct(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const uploading = uploadPct != null;
  const pct = uploading ? Math.round(uploadPct * 0.05) : ["done", "failed"].includes(job?.status) ? 100 : job?.pct ?? 0;
  const progressText = uploading ? `جاري رفع الملف... ${uploadPct}%` : job?.message || "";
  const warnings = job?.warnings || [];

  return (
    <div className="space-y-4" data-testid="project-import">
      <input ref={inputRef} type="file" accept=".zip,.gpkg" className="hidden" data-testid="project-file-input" onChange={(e) => start(e.target.files?.[0])} />
      <button onClick={() => inputRef.current?.click()} disabled={busy} data-testid="project-import-btn"
        className="w-full h-20 rounded-2xl bg-[#0369a1] text-white text-xl font-bold inline-flex items-center justify-center gap-3 shadow-lg disabled:opacity-60 active:scale-[0.99] transition-transform">
        {busy ? <Loader2 className="w-7 h-7 animate-spin" /> : <FolderUp className="w-7 h-7" />} {label}
      </button>
      <p className="text-sm text-slate-500 text-center">اختر ملف ZIP للمشروع (مثل FBG2059.zip) والبرنامج يضيف الكابينة وكل اعمدتها والـ FAT والحفر والكابلات والـ BOQ وحده.</p>
      {(uploading || job) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 rise-in" data-testid="project-progress">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            {job?.status === "done" ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : job?.status === "failed" ? <XCircle className="w-5 h-5 text-red-600" /> : <Loader2 className="w-5 h-5 animate-spin text-sky-700" />}
            <span className="truncate" dir="auto">{fileName}</span>
            <span className="ms-auto tabular-nums" data-testid="project-progress-pct">{pct}%</span>
          </div>
          <Progress value={pct} className={`h-3 ${job?.status === "failed" ? "[&>div]:bg-red-600" : ""}`} data-testid="project-progress-bar" />
          <p className={`text-sm ${job?.status === "failed" ? "text-red-700 font-semibold" : "text-slate-600"}`} data-testid="project-progress-label">{progressText}</p>
          {warnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2 flex items-center gap-1.5" data-testid={`project-warning-${i}`}>
              <AlertTriangle className="w-4 h-4 shrink-0" /> {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
