import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileSpreadsheet, CheckCircle2, XCircle, Loader2, AlertTriangle, MapPin } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import { useJob } from "@/components/admin/JobProgress";
import { ProjectImport } from "@/components/admin/ProjectImport";

const KIND_LABEL = { fats: "FAT", handholes: "حفر (Foc)" };

function CsvReport({ job }) {
  return (
    <div className="space-y-2" data-testid="csv-report">
      {(job.csv_report || []).map((r) => (
        <div key={r.file} className="rounded-xl bg-slate-50 p-3 text-sm space-y-1" data-testid={`csv-report-${r.kind}`}>
          <div className="font-semibold text-slate-900" dir="auto">{r.file} <span className="text-slate-500">({KIND_LABEL[r.kind]})</span></div>
          <div className="text-slate-600 tabular-nums">
            سطور {r.rows} · محفوظ {r.kept} · مكرر {r.duplicates} · احداثيات مرفوضة {r.invalid_coords} · اخطاء {r.errors}
          </div>
        </div>
      ))}
      {job.cabinets?.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="csv-cabinets">
          {job.cabinets.slice(0, 40).map((c) => (
            <Link key={c} to={`/?cab=${encodeURIComponent(c)}`} data-testid={`csv-cab-link-${c}`}
              className="h-9 px-3 rounded-full bg-white border border-slate-200 text-sm font-semibold inline-flex items-center gap-1.5 hover:border-slate-400">
              <MapPin className="w-4 h-4" />{c}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function CsvImport({ onChanged }) {
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const [uploadPct, setUploadPct] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [names, setNames] = useState("");
  const job = useJob(jobId, (j) => {
    onChanged?.();
    if (j.status !== "done") return toast.error(j.message);
    const w = j.warnings || [];
    if (w.length) toast.warning(`${j.message} — ملاحظات: ${w.join(" | ")}`, { duration: 10000 });
    else toast.success(j.message);
    if (j.cabinet) navigate(`/?cab=${encodeURIComponent(j.cabinet)}`);
    return undefined;
  });
  const busy = uploadPct != null || job?.status === "running";

  const start = async (files) => {
    if (!files?.length) return;
    setNames(files.map((f) => f.name).join("، "));
    setJobId(null);
    setUploadPct(0);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    try {
      const { data } = await api.post("/project/import-csv", fd, { onUploadProgress: (e) => e.total && setUploadPct(Math.round((e.loaded / e.total) * 100)) });
      setJobId(data.job_id);
    } catch (e) {
      toast.error(errMsg(e));
    }
    setUploadPct(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const done = ["done", "failed"].includes(job?.status);
  const pct = uploadPct != null ? Math.round(uploadPct * 0.1) : done ? 100 : job?.total ? Math.round((job.processed / job.total) * 100) : 0;
  const text = uploadPct != null ? `جاري رفع الملفات... ${uploadPct}%` : job?.message || (job?.phase === "writing" ? `حفظ ${job.processed} / ${job.total}` : "");

  return (
    <div className="space-y-4" data-testid="csv-import">
      <input ref={inputRef} type="file" accept=".csv" multiple className="hidden" data-testid="csv-file-input" onChange={(e) => start(Array.from(e.target.files || []))} />
      <button onClick={() => inputRef.current?.click()} disabled={busy} data-testid="csv-import-btn"
        className="w-full h-20 rounded-2xl bg-[#16a34a] text-white text-xl font-bold inline-flex items-center justify-center gap-3 shadow-lg disabled:opacity-60 active:scale-[0.99] transition-transform">
        {busy ? <Loader2 className="w-7 h-7 animate-spin" /> : <FileSpreadsheet className="w-7 h-7" />} استيراد CSV
      </button>
      <p className="text-sm text-slate-500 text-center">اختر Foc.csv (الحفر) و/او fats.csv (صناديق FAT). البرنامج يقرأ lat و lng و cab_id ويعرضها على الخريطة.</p>
      {(uploadPct != null || job) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 rise-in" data-testid="csv-progress">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            {job?.status === "done" ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : job?.status === "failed" ? <XCircle className="w-5 h-5 text-red-600" /> : <Loader2 className="w-5 h-5 animate-spin text-sky-700" />}
            <span className="truncate" dir="auto">{names}</span>
            <span className="ms-auto tabular-nums" data-testid="csv-progress-pct">{pct}%</span>
          </div>
          <Progress value={pct} className={`h-3 ${job?.status === "failed" ? "[&>div]:bg-red-600" : ""}`} />
          <p className={`text-sm ${job?.status === "failed" ? "text-red-700 font-semibold" : "text-slate-600"}`} data-testid="csv-progress-label">{text}</p>
          {(job?.warnings || []).map((w, i) => (
            <p key={i} className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2 flex items-center gap-1.5" data-testid={`csv-warning-${i}`}>
              <AlertTriangle className="w-4 h-4 shrink-0" /> {w}
            </p>
          ))}
          {job?.status === "done" && <CsvReport job={job} />}
        </div>
      )}
    </div>
  );
}

export function ProjectImportTab({ onChanged }) {
  return (
    <div className="grid gap-6 md:grid-cols-2" data-testid="project-import-tab">
      <ProjectImport onChanged={onChanged} label="استيراد ZIP" />
      <CsvImport onChanged={onChanged} />
    </div>
  );
}
