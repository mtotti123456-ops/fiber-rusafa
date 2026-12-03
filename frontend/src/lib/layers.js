export const LAYERS = {
  cabinets: {
    label: "الكابينات", single: "كابينة", id: "cab_id", no: "cab_id", color: "#dc2626", icon: "cabinet",
    fields: ["cab_id", "name", "lat", "lng", "slots", "ring", "install_status", "activation", "province", "notes"],
  },
  poles: {
    label: "الاعمدة", single: "عمود", id: "pole_id", no: "pole_no", color: "#2563eb", icon: "pole",
    fields: ["pole_id", "pole_no", "lat", "lng", "cab_id", "status", "province"],
  },
  fats: {
    label: "صناديق FAT", single: "FAT", id: "fat_id", no: "fat_no", color: "#16a34a", icon: "fat",
    fields: ["fat_id", "fat_no", "lat", "lng", "cab_id", "slot", "port", "pole_no", "status", "fat_type"],
  },
  handholes: {
    label: "الحفر اليدوية", single: "حفرة يدوية", id: "hole_id", no: "hole_no", color: "#ea580c", icon: "hole",
    fields: ["hole_id", "hole_no", "lat", "lng", "cab_id", "type", "subtype", "material"],
  },
};

export const ELEMENT_LAYERS = ["poles", "fats", "handholes"];

export const FIELD_LABELS = {
  cab_id: "رقم الكابينة", name: "الاسم / الموقع", lat: "خط العرض", lng: "خط الطول", slots: "السلوتات", ring: "الرنك",
  install_status: "حالة التنصيب", activation: "التفعيل", province: "المنطقة", notes: "ملاحظات",
  pole_id: "معرف العمود", pole_no: "رقم العمود", status: "الحالة", fat_id: "معرف FAT", fat_no: "رقم FAT",
  slot: "السلوت", port: "البورت", fat_type: "نوع FAT", hole_id: "معرف الحفرة", hole_no: "رقم الحفرة",
  type: "النوع", subtype: "النوع الفرعي", material: "المادة",
};

export const isActive = (s) => String(s || "").toLowerCase().replace(/[\s_-]/g, "") === "active";

export const elementColor = (layer, item) => (layer === "fats" && !isActive(item.status) ? "#64748b" : LAYERS[layer].color);

export const fmtCoord = (v) => Number(v).toFixed(5);
