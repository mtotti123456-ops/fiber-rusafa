import { useState } from "react";
import { toast } from "sonner";
import { CloudDownload, Loader2 } from "lucide-react";
import { tileUrls, downloadTiles } from "@/lib/offline";

export function OfflineSaveButton({ points, template }) {
  const [prog, setProg] = useState(null);

  const save = async () => {
    if (!("caches" in window)) return toast.error("المتصفح لا يدعم الحفظ بدون انترنت");
    const urls = tileUrls(template, points);
    setProg(0);
    const { total, failed } = await downloadTiles(urls, (d, t) => setProg(Math.round((d / t) * 100)));
    setProg(null);
    if (failed) toast.warning(`تم حفظ ${total - failed} من ${total} قطعة خريطة`);
    else toast.success(`تم حفظ خريطة المنطقة (${total} قطعة) للعمل بدون انترنت`);
  };

  return (
    <button onClick={save} disabled={prog != null} data-testid="offline-save-btn" title="حفظ خريطة المنطقة"
      className="h-12 px-3 rounded-full glass border border-slate-200 shadow-lg inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 active:scale-95 transition-transform disabled:opacity-80">
      {prog != null ? <Loader2 className="w-5 h-5 animate-spin text-sky-700" /> : <CloudDownload className="w-5 h-5 text-sky-700" />}
      <span data-testid="offline-save-label">{prog != null ? `${prog}%` : "حفظ المنطقة"}</span>
    </button>
  );
}
