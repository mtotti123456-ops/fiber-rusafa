import math
import re
import warnings

import pyogrio

warnings.filterwarnings("ignore", message=".*non conformant file extension")

KINDS = ["poles", "fats", "handholes", "cabinets", "cables"]
DEFAULT_CRS = 32638
GUESS = [
    ("cables", r"cable|كيبل|كابل|route|duct"),
    ("fats", r"fat|fdb|splitter"),
    ("handholes", r"hand|hole|\bhh|foc|manhole|closure|joint|splice|حفر"),
    ("poles", r"pole|عمود|اعمدة|أعمدة"),
    ("cabinets", r"cabinet|fdt|fbg|\bcab|كابين|كبائن"),
]
CAB_RX = re.compile(r"(?:FBG|FDT)\s*-?\s*\d+", re.I)
CLOSURE_RX = re.compile(r"closure|joint|splice", re.I)
CAB_FIELDS = ["cabinet", "cabinet_id", "cab_id", "cabinet_name", "cab", "cab_name", "fdt", "fdt_name", "fbg", "fbg_name"]

ALIASES = {
    "poles": {
        "pole_id": ["pole_id", "poleid", "id", "pole_name", "name", "label"],
        "pole_no": ["pole_no", "pole_num", "pole_number", "number", "no", "num"],
        "status": ["status", "state", "condition"],
        "province": ["province", "area", "region", "district"],
    },
    "fats": {
        "fat_id": ["fat_id", "fatid", "id", "fat_name", "name", "label"],
        "fat_no": ["fat_no", "fat_num", "fat_number", "number", "no", "fat_name", "name"],
        "slot": ["slot"], "port": ["port"],
        "pole_no": ["pole_no", "pole", "pole_id", "pole_name"],
        "status": ["status", "state", "activation"],
        "fat_type": ["fat_type", "type"],
    },
    "handholes": {
        "hole_id": ["hole_id", "hh_id", "id", "name", "label"],
        "hole_no": ["hole_no", "hh_no", "number", "no", "name"],
        "type": ["type"], "subtype": ["subtype", "sub_type"], "material": ["material"],
    },
    "cabinets": {
        "name": ["name", "label", "cabinet_name", "location"],
        "slots": ["slots"], "ring": ["ring"],
        "install_status": ["install_status", "installation", "status"],
        "activation": ["activation", "active"],
        "province": ["province", "area", "region"],
        "notes": ["notes", "note", "remarks", "comment"],
    },
    "cables": {
        "cable_id": ["cable_id", "id", "name", "label"],
        "name": ["name", "label", "cable_name"],
        "type": ["type", "cable_type"],
        "cores": ["cores", "core", "fiber_count", "fibers", "capacity"],
    },
}
ID_FIELD = {"poles": "pole_id", "fats": "fat_id", "handholes": "hole_id", "cables": "cable_id"}
NO_FIELD = {"poles": "pole_no", "fats": "fat_no", "handholes": "hole_no"}


def guess_kind(name: str) -> str:
    for kind, rx in GUESS:
        if re.search(rx, name, re.I):
            return kind
    return "skip"


def list_layers(path: str) -> list[dict]:
    out = []
    for name, gtype in pyogrio.list_layers(path):
        info = pyogrio.read_info(path, layer=name)
        out.append({"name": name, "geometry_type": gtype or "None", "count": int(info.get("features") or 0),
                    "fields": [str(f) for f in info.get("fields", [])][:40], "crs": info.get("crs") or "", "guess": guess_kind(name)})
    return out


def sval(v) -> str:
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


def norm_cab(v: str) -> str:
    s = re.sub(r"\s+", "", v).upper()
    return re.sub(r"(FBG|FDT)-(?=\d)", r"\1", s)


def extract_cab(props: dict, kind: str) -> str:
    for f in CAB_FIELDS:
        v = props.get(f)
        if v:
            m = CAB_RX.search(v)
            return norm_cab(m.group(0) if m else v)
    cands = ["name", "label", "id"] + ([ID_FIELD[kind]] if kind in ID_FIELD else []) + ([NO_FIELD[kind]] if kind in NO_FIELD else [])
    for f in cands:
        m = CAB_RX.search(props.get(f, ""))
        if m:
            return norm_cab(m.group(0))
    return "UNKNOWN"


def strip_cab(v: str) -> str:
    return CAB_RX.sub("", v).strip(" -_/")


def trailing_no(v: str) -> str:
    m = re.search(r"(\d+)\s*$", v)
    return m.group(1) if m else v


def last_segment(v: str) -> str:
    return v.rsplit("-", 1)[-1].strip() or v


def pick(props: dict, cands: list[str]) -> str:
    for c in cands:
        if props.get(c):
            return props[c]
    return ""


def map_row(kind: str, props: dict, layer: str, fid: int, default_cab: str = "", tag: str = "", force: bool = False) -> dict:
    row = {f: pick(props, c) for f, c in ALIASES[kind].items()}
    cab = default_cab if force and default_cab else extract_cab(props, kind)
    if cab == "UNKNOWN" and default_cab:
        cab = default_cab
    row["cab_id"] = cab
    if kind == "cabinets":
        row["name"] = row["name"] or cab
        return row
    idf = ID_FIELD[kind]
    nof = NO_FIELD.get(kind)
    rid = row[idf] or (row[nof] if nof and row[nof] else "")
    if not rid or norm_cab(rid) == norm_cab(cab):
        rid = f"{tag}{layer}-{fid}"
    if cab != "UNKNOWN" and norm_cab(cab) not in norm_cab(rid):
        rid = f"{cab}-{rid}"
    row[idf] = rid
    if kind in NO_FIELD:
        nof = NO_FIELD[kind]
        no = strip_cab(row[nof]) or last_segment(strip_cab(rid) or rid)
        row[nof] = (trailing_no if kind == "poles" else last_segment)(no)
    if kind == "fats" and row["pole_no"]:
        row["pole_no"] = trailing_no(strip_cab(row["pole_no"]) or row["pole_no"])
    if kind == "handholes" and CLOSURE_RX.search(layer):
        row["type"] = "Closure"
        if row[nof].isdigit():
            row[nof] = f"C{row[nof]}"
    return row


def _point(geom):
    if geom is None or geom.is_empty:
        return "", ""
    p = geom if geom.geom_type == "Point" else (geom.geoms[0] if geom.geom_type == "MultiPoint" else geom.representative_point())
    return round(p.y, 7), round(p.x, 7)


def _lines(geom):
    if geom is None or geom.is_empty:
        return []
    parts = list(geom.geoms) if geom.geom_type.startswith("Multi") else [geom]
    return [[[round(y, 7), round(x, 7)] for x, y, *_ in part.coords] for part in parts if part.geom_type == "LineString"]


def read_layer(path, layer: str, kind: str, default_cab: str = "", tag: str = "", force: bool = False) -> list[dict]:
    gdf = pyogrio.read_dataframe(path, layer=layer)
    if gdf.crs is None:
        minx, miny, maxx, maxy = gdf.total_bounds
        lonlat = -180 <= minx <= 180 and -90 <= miny <= 90 and -180 <= maxx <= 180 and -90 <= maxy <= 90
        gdf = gdf.set_crs(4326 if lonlat else DEFAULT_CRS, allow_override=True)
        if not lonlat:
            gdf = gdf.to_crs(4326)
    elif gdf.crs.to_epsg() != 4326:
        gdf = gdf.to_crs(4326)
    cols = [c for c in gdf.columns if c != gdf.geometry.name]
    keys = {c: re.sub(r"[\s\-]+", "_", str(c).strip().lower()) for c in cols}
    rows = []
    for fid, (rec, geom) in enumerate(zip(gdf[cols].to_dict("records"), gdf.geometry), start=1):
        props = {keys[k]: sval(v) for k, v in rec.items()}
        row = map_row(kind, props, layer, fid, default_cab, tag, force)
        if kind == "cables":
            row["lines"] = _lines(geom)
        else:
            row["lat"], row["lng"] = _point(geom)
        rows.append(row)
    return rows


def cab_from_text(text: str) -> str:
    m = CAB_RX.search(text or "")
    return norm_cab(m.group(0)) if m else ""


def auto_kinds(layers: list[dict]) -> dict:
    out = {}
    for lyr in layers:
        g = (lyr["geometry_type"] or "").lower()
        k = lyr["guess"]
        if "line" in g:
            k = "cables"
        elif "polygon" in g:
            k = "cabinets" if k == "cabinets" else "skip"
        elif "point" not in g or k == "cables":
            k = "skip"
        out[lyr["name"]] = k if lyr["count"] else "skip"
    if "poles" not in out.values():
        for lyr in layers:
            if out[lyr["name"]] == "skip" and "point" in (lyr["geometry_type"] or "").lower() and lyr["count"]:
                out[lyr["name"]] = "poles"
    return out


CABLE_RX = re.compile(r"cable|كيبل|كابل|\bfoc\b|fib(?:er|re)|ofc|drop", re.I)
POLE_RX = re.compile(r"\bpoles?\b|عمود|اعمدة|أعمدة", re.I)
METER_RX = re.compile(r"^(m|mtr|meter|metre|lm|متر|م\.?ط?)$|\bm\b|meter|metre|متر", re.I)
UNIT_RX = re.compile(r"^(m|mtr|meter|metre|km|pcs?|no\.?|nos|each|ea|set|lot|unit|roll|متر|عدد|قطعة)$", re.I)


FIELD_RX = {
    "slots": re.compile(r"\bslots?\b|سلوت|عدد المنافذ", re.I),
    "ring": re.compile(r"\bring\b|رنك|حلقة", re.I),
    "install_status": re.compile(r"install(ation)?[\s_]*status|حالة التنصيب", re.I),
}


def _cells(row):
    return [c for c in row if c is not None and not (isinstance(c, float) and math.isnan(c)) and str(c).strip() != ""]


def parse_boq(name: str, data: bytes) -> dict:
    import io
    import pandas as pd
    if name.lower().endswith(".csv"):
        sheets = {"csv": pd.read_csv(io.BytesIO(data), header=None, dtype=object, encoding_errors="ignore")}
    else:
        sheets = pd.read_excel(io.BytesIO(data), sheet_name=None, header=None, dtype=object)
    materials, cable, poles, fields = [], 0.0, 0.0, {}
    for df in sheets.values():
        for row in df.itertuples(index=False):
            cells = _cells(row)
            for i, c in enumerate(cells[:-1]):
                for f, rx in FIELD_RX.items():
                    if f not in fields and isinstance(c, str) and rx.search(c) and len(c) < 40:
                        fields[f] = sval(cells[i + 1])[:40]
            texts = [str(c).strip() for c in cells if isinstance(c, str)]
            nums = [float(c) for c in cells if isinstance(c, (int, float)) and not isinstance(c, bool)]
            if not texts or not nums:
                continue
            if isinstance(cells[0], (int, float)) and len(nums) > 1 and float(cells[0]).is_integer():
                nums = nums[1:]
            unit = next((t for t in texts if UNIT_RX.match(t)), "")
            desc = max((t for t in texts if t != unit), key=len, default="")[:140]
            if len(desc) < 3 or nums[0] <= 0:
                continue
            qty = nums[0]
            if CABLE_RX.search(desc) and (METER_RX.search(unit) or METER_RX.search(desc) or unit.lower() == "km"):
                cable += qty * (1000 if unit.lower() == "km" else 1)
            elif POLE_RX.search(desc):
                poles += qty
            if len(materials) < 120:
                materials.append({"item": desc, "unit": unit, "qty": round(qty, 2)})
    return {"files": [name], "cable_length_m": round(cable, 1), "poles_qty": round(poles), "materials": materials, "fields": fields}
