import { useState } from "react";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { api, errMsg } from "@/lib/api";

const FIELDS = [
  ["current_pin", "الرمز الحالي"],
  ["new_pin", "الرمز الجديد"],
  ["confirm", "تأكيد الرمز الجديد"],
];

export function PinTab() {
  const [form, setForm] = useState({ current_pin: "", new_pin: "", confirm: "" });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.new_pin !== form.confirm) return toast.error("الرمز الجديد غير متطابق");
    setBusy(true);
    try {
      await api.post("/auth/change-pin", { current_pin: form.current_pin, new_pin: form.new_pin });
      toast.success("تم تغيير الرمز بنجاح");
      setForm({ current_pin: "", new_pin: "", confirm: "" });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-4" data-testid="pin-tab">
      <p className="text-sm text-slate-600">بعد تغيير الرمز يتم انهاء جلسات الاجهزة الاخرى تلقائياً.</p>
      {FIELDS.map(([k, label]) => (
        <label key={k} className="block space-y-1">
          <span className="text-sm font-semibold text-slate-700">{label}</span>
          <input type="password" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required minLength={k === "current_pin" ? 1 : 4}
            className="w-full h-12 rounded-xl border border-slate-300 px-3 outline-none focus:border-sky-600 text-lg" dir="ltr" data-testid={`pin-${k}-input`} />
        </label>
      ))}
      <button type="submit" disabled={busy} data-testid="pin-change-submit-btn"
        className="w-full h-12 rounded-xl bg-[#0369a1] text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />} تغيير الرمز
      </button>
    </form>
  );
}
