import { X } from "lucide-react";
import { InfoPopup } from "@/components/InfoPopup";

export function SelectedCard({ selected, onClose }) {
  return (
    <div className="glass rounded-2xl border border-slate-200 shadow-xl p-3 max-h-[52%] overflow-y-auto rise-in relative" data-testid="selected-card">
      <button onClick={onClose} data-testid="selected-card-close-btn" aria-label="اغلاق"
        className="absolute top-2 left-2 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 inline-flex items-center justify-center">
        <X className="w-4 h-4" />
      </button>
      <InfoPopup layer={selected.layer} item={selected.item} />
    </div>
  );
}
