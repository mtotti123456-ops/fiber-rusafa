import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { API, api, errMsg } from "@/lib/api";
import { JobProgress, useJob } from "@/components/admin/JobProgress";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function BackupTab({ onChanged }) {
  const [file, setFile] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [uploadPct, setUploadPct] = useState(null);
  const [jobId, setJobId] = useState(null);
  const job = useJob(jobId, (j) => { onChanged?.(); j.status === "done" ? toast.success("تم الاسترجاع") : toast.error("فشل الاسترجاع"); });

  const restore = async () => {
    setConfirm(false);
    setJobId(null);
    setUploadPct(0);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post("/restore", fd, { onUploadProgress: (e) => e.total && setUploadPct(Math.round((e.loaded / e.total) * 100)) });
      setJobId(data.job_id);
    } catch (e) {
      toast.error(errMsg(e));
      setUploadPct(null);
    }
  };

  return (
    <div className="space-y-4" data-testid="backup-tab">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="font-bold">تحميل نسخة احتياطية</h3>
        <p className="text-sm text-slate-600">ملف JSON يحتوي كل الطبقات الاربعة.</p>
        <a href={`${API}/backup`} download data-testid="backup-download-btn"
          className="h-12 rounded-xl bg-slate-900 text-white font-bold inline-flex items-center justify-center gap-2 w-full">
          <Download className="w-5 h-5" /> تحميل نسخة احتياطية Backup
        </a>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="font-bold">استرجاع نسخة احتياطية</h3>
        <p className="text-sm text-red-700">تنبيه: الاسترجاع يستبدل كل البيانات الحالية ببيانات الملف.</p>
        <input type="file" accept=".json" onChange={(e) => setFile(e.target.files?.[0] || null)} data-testid="restore-file-input"
          className="block w-full text-sm file:me-3 file:h-11 file:px-4 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold" />
        <button disabled={!file || job?.status === "running"} onClick={() => setConfirm(true)} data-testid="restore-start-btn"
          className="h-12 rounded-xl bg-red-600 text-white font-bold inline-flex items-center justify-center gap-2 w-full disabled:opacity-50">
          <Upload className="w-5 h-5" /> استرجاع نسخة احتياطية Restore
        </button>
        <JobProgress job={job} uploadPct={uploadPct} />
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent dir="rtl" data-testid="restore-confirm-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">تأكيد الاسترجاع</AlertDialogTitle>
            <AlertDialogDescription className="text-right">سيتم حذف كل البيانات الحالية واستبدالها بمحتوى الملف {file?.name}. ننصح بتحميل نسخة احتياطية اولاً.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel data-testid="restore-cancel-btn">الغاء</AlertDialogCancel>
            <AlertDialogAction onClick={restore} className="bg-red-600 hover:bg-red-700" data-testid="restore-confirm-btn">استرجاع</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
