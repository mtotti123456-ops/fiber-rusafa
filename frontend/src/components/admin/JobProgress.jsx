import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { Progress } from "@/components/ui/progress";

export function useJob(jobId, onFinish) {
  const [job, setJob] = useState(null);
  useEffect(() => {
    if (!jobId) {
      setJob(null);
      return;
    }
    let stop = false;
    const tick = async () => {
      try {
        const { data } = await api.get(`/jobs/${jobId}`);
        if (stop) return;
        setJob(data);
        if (data.status === "running") setTimeout(tick, 700);
        else onFinish?.(data);
      } catch {
        if (!stop) setTimeout(tick, 1500);
      }
    };
    tick();
    return () => { stop = true; };
  }, [jobId]); // eslint-disable-line react-hooks/exhaustive-deps
  return job;
}

const Stat = ({ label, value, tone, id }) => (
  <div className={`rounded-xl p-3 ${tone}`} data-testid={`job-stat-${id}`}>
    <div className="text-xs font-semibold opacity-80">{label}</div>
    <div className="text-2xl font-bold tabular-nums">{value ?? 0}</div>
  </div>
);

export function JobProgress({ job, uploadPct }) {
  if (!job && uploadPct == null) return null;
  const writing = job && job.total ? Math.round((job.processed / job.total) * 100) : 0;
  const pct = !job ? uploadPct : job.status === "done" ? 100 : ["parsing", "reading"].includes(job.phase) ? 0 : writing;
  const label = !job ? `رفع الملف ${uploadPct}%` : job.status === "done" ? "اكتمل" : job.status === "failed" ? "فشل" : job.phase === "parsing" ? "قراءة وتنظيف الملف..." : job.phase === "reading" ? job.message : job.phase === "extracting" ? `فك الضغط ${writing}%` : `حفظ الدفعات ${job.processed} / ${job.total} (${writing}%)`;
  return (
    <div className="space-y-3 rise-in" data-testid="job-progress">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        {job?.status === "done" ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : job?.status === "failed" ? <XCircle className="w-5 h-5 text-red-600" /> : <Loader2 className="w-5 h-5 animate-spin text-sky-700" />}
        <span data-testid="job-status-label">{label}</span>
      </div>
      <Progress value={pct} className="h-3" data-testid="job-progress-bar" />
      {job?.status === "failed" && <p className="text-sm text-red-700 bg-red-50 p-3 rounded-lg" data-testid="job-error">{job.message}</p>}
      {job && job.status !== "running" && job.kind === "import" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" data-testid="import-summary">
          <Stat id="rows" label="سطور الملف" value={job.rows} tone="bg-slate-100 text-slate-800" />
          <Stat id="added" label="اضيف" value={job.added} tone="bg-green-50 text-green-800" />
          <Stat id="updated" label="تحدث" value={job.updated} tone="bg-sky-50 text-sky-800" />
          <Stat id="errors" label="اخطاء" value={job.errors} tone="bg-red-50 text-red-800" />
          <Stat id="invalid" label="احداثيات مرفوضة" value={job.invalid_coords} tone="bg-amber-50 text-amber-800" />
          <Stat id="duplicates" label="مكرر محذوف" value={job.duplicates} tone="bg-orange-50 text-orange-800" />
        </div>
      )}
      {job && job.status === "done" && job.kind === "restore" && (
        <p className="text-sm font-semibold text-green-800 bg-green-50 p-3 rounded-lg" data-testid="restore-summary">تم استرجاع {job.added} سجل</p>
      )}
      {job?.samples?.length > 0 && job.status !== "running" && (
        <details className="text-sm bg-slate-50 rounded-lg p-3" data-testid="import-error-samples">
          <summary className="font-semibold cursor-pointer">امثلة على السطور المرفوضة ({job.samples.length})</summary>
          <ul className="mt-2 space-y-1 max-h-48 overflow-y-auto">
            {job.samples.map((s, i) => <li key={i}>سطر {s.row}: {s.error}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
