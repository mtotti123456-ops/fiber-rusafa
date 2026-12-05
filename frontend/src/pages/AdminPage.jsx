import { useEffect, useState } from "react";
import { Upload, Database, Download, AlertTriangle, Archive, ScrollText, KeyRound } from "lucide-react";
import { api } from "@/lib/api";
import { LAYERS } from "@/lib/layers";
import { AppHeader } from "@/components/AppHeader";
import { ProjectImportTab } from "@/components/admin/CsvImport";
import { DataTab } from "@/components/admin/DataTab";
import { ExportTab } from "@/components/admin/ExportTab";
import { OrphansTab } from "@/components/admin/OrphansTab";
import { BackupTab } from "@/components/admin/BackupTab";
import { LogsTab } from "@/components/admin/LogsTab";
import { PinTab } from "@/components/admin/PinTab";

const TABS = [
  { id: "import", label: "استيراد مشروع", icon: Upload, el: ProjectImportTab },
  { id: "data", label: "البيانات", icon: Database, el: DataTab },
  { id: "export", label: "تصدير", icon: Download, el: ExportTab },
  { id: "orphans", label: "العناصر اليتيمة", icon: AlertTriangle, el: OrphansTab },
  { id: "backup", label: "النسخ الاحتياطي", icon: Archive, el: BackupTab },
  { id: "logs", label: "السجل", icon: ScrollText, el: LogsTab },
  { id: "pin", label: "تغيير الرمز", icon: KeyRound, el: PinTab },
];

function Stats() {
  const [s, setS] = useState(null);
  useEffect(() => {
    api.get("/stats").then((r) => setS(r.data)).catch(() => {});
  }, []);
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" data-testid="admin-stats">
      {[...Object.entries(LAYERS), ["cables", { label: "الكابلات", color: "#16a34a" }]].map(([k, cfg]) => (
        <div key={k} className="rounded-xl bg-white border border-slate-200 p-3" data-testid={`stat-${k}`}>
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: cfg.color }} />{cfg.label}</div>
          <div className="text-2xl font-bold tabular-nums">{s ? (s[k] ?? 0).toLocaleString("en") : "-"}</div>
        </div>
      ))}
    </div>
  );
}

export default function AdminPage() {
  const [tab, setTab] = useState("import");
  const [ver, setVer] = useState(0);
  const Active = TABS.find((t) => t.id === tab).el;
  return (
    <div className="min-h-[100dvh] bg-slate-50" data-testid="admin-page">
      <AppHeader />
      <main className="max-w-5xl mx-auto p-3 sm:p-6 space-y-4">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">لوحة الادارة</h1>
        <Stats key={`${tab}-${ver}`} />
        <nav className="flex gap-2 overflow-x-auto no-scrollbar pb-1" data-testid="admin-tabs">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)} data-testid={`admin-tab-${id}`}
              className={`h-11 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 border transition-colors ${
                tab === id ? "bg-[#0369a1] text-white border-[#0369a1]" : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
              }`}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </nav>
        <Active onChanged={() => setVer((v) => v + 1)} />
      </main>
    </div>
  );
}
