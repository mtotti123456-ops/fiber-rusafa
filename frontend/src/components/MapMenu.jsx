import { Link } from "react-router-dom";
import { KeyRound, Settings, FileText } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MapControls } from "@/components/MapControls";
import { OfflineSaveButton } from "@/components/OfflineSaveButton";
import { LayerGlyph } from "@/components/LayerGlyph";

const LEGEND = [
  ["cabinets", "كابينة"],
  ["poles", "عمود"],
  ["fats", "صندوق FAT"],
  ["handholes", "حفرة يدوية"],
];

export function MapMenu({ open, onOpenChange, isAdmin, controls, savePoints, template, cabinet }) {
  const item = "h-12 w-full rounded-xl px-4 inline-flex items-center gap-2 font-semibold text-sm transition-colors";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" dir="rtl" className="w-[310px] sm:max-w-sm overflow-y-auto p-5 space-y-5" data-testid="map-menu">
        <SheetHeader><SheetTitle className="text-right">كابينات الرصافة</SheetTitle></SheetHeader>
        {isAdmin ? (
          <Link to="/admin" className={`${item} bg-[#0369a1] text-white`} data-testid="menu-admin-link"><Settings className="w-5 h-5" /> لوحة الادارة</Link>
        ) : (
          <Link to="/login" className={`${item} bg-slate-900 text-white`} data-testid="admin-login-link"><KeyRound className="w-5 h-5" /> دخول المدير</Link>
        )}
        {cabinet && (
          <Link to={`/cabinet/${encodeURIComponent(cabinet.cab_id)}`} className={`${item} bg-slate-100 text-slate-800`} data-testid="menu-cabinet-details-link">
            <FileText className="w-5 h-5" /> تفاصيل {cabinet.cab_id}
          </Link>
        )}
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-slate-600">الطبقات والفلاتر</h3>
          <MapControls {...controls} />
        </section>
        {savePoints && (
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-600">العمل بدون انترنت</h3>
            <OfflineSaveButton points={savePoints} template={template} />
          </section>
        )}
        <section className="space-y-2" data-testid="map-legend">
          <h3 className="text-sm font-bold text-slate-600">دليل الرموز</h3>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {LEGEND.map(([l, label]) => (
              <li key={l} className="flex items-center gap-2"><LayerGlyph layer={l} size={14} />{label}</li>
            ))}
            <li className="flex items-center gap-2"><span className="w-3 h-3 rounded-[2px] bg-[#64748b]" />FAT غير فعال</li>
            <li className="flex items-center gap-2"><span className="w-5 h-1 rounded bg-[#16a34a]" />مسار الكابل</li>
            <li className="flex items-center gap-2"><span className="w-5 h-1 rounded bg-[#2563eb]" />ربط الكابينة</li>
          </ul>
        </section>
      </SheetContent>
    </Sheet>
  );
}
