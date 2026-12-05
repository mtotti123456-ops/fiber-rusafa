import asyncio
import csv
import io
import json
import logging
import math
import os
import re
import tempfile
import uuid
import zipfile
from collections import Counter
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path

import bcrypt
import jwt
import pandas as pd
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import RedirectResponse, StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorGridFSBucket
from pydantic import BaseModel
from pymongo import ASCENDING, DESCENDING, IndexModel, InsertOne, UpdateOne
from starlette.middleware.cors import CORSMiddleware

import gpkg

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
JWT_SECRET = os.environ["JWT_SECRET"]
ADMIN_PIN = os.environ["ADMIN_PIN"]
TRUSTED_PROXY_HOPS = int(os.environ["TRUSTED_PROXY_HOPS"])
COOKIE = "fiber_session"
SESSION_HOURS = 8
MAX_ATTEMPTS = 5
LOCK_MINUTES = 15
GLOBAL_MAX_FAILS = 30
BG_TASKS: set = set()
BATCH = 1000
LAT_RANGE = (33.0, 33.6)
LNG_RANGE = (44.2, 44.6)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

LAYERS = {
    "cabinets": {"id": "cab_id", "fields": ["cab_id", "name", "lat", "lng", "slots", "ring", "install_status", "activation", "province", "notes"]},
    "poles": {"id": "pole_id", "fields": ["pole_id", "pole_no", "lat", "lng", "cab_id", "status", "province"]},
    "fats": {"id": "fat_id", "fields": ["fat_id", "fat_no", "lat", "lng", "cab_id", "slot", "port", "pole_no", "status", "fat_type"]},
    "handholes": {"id": "hole_id", "fields": ["hole_id", "hole_no", "lat", "lng", "cab_id", "type", "subtype", "material"]},
}
ELEMENT_LAYERS = ["poles", "fats", "handholes"]
CABLE_FIELDS = ["cable_id", "name", "cab_id", "type", "cores", "lines"]
gridfs = AsyncIOMotorGridFSBucket(db, bucket_name="gpkg_uploads")
ALIASES = {"latitude": "lat", "y": "lat", "longitude": "lng", "lon": "lng", "long": "lng", "x": "lng"}

INDEXES: dict[str, list[IndexModel]] = {
    **{
        layer: [
            IndexModel([("key", ASCENDING)], name="key", unique=True),
            IndexModel([("cab_id", ASCENDING)], name="cab_id"),
            IndexModel([("cab_key", ASCENDING)], name="cab_key"),
            IndexModel([("cabinet_id", ASCENDING)], name="cabinet_id"),
        ]
        for layer in [*LAYERS, "cables"]
    },
    "logs": [IndexModel([("at", DESCENDING)], name="at_desc")],
    "login_attempts": [IndexModel([("ip", ASCENDING)], name="ip", unique=True)],
    "jobs": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "projects": [IndexModel([("cab_key", ASCENDING)], name="cab_key", unique=True)],
    "failed_logins": [IndexModel([("at", ASCENDING)], name="at_ttl", expireAfterSeconds=86400)],
}
INDEXES["cabinets"].append(IndexModel([("lat", ASCENDING), ("lng", ASCENDING)], name="lat_lng"))


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


def now():
    return datetime.now(timezone.utc)


def norm_key(v) -> str:
    return re.sub(r"\s+", "", str(v or "")).upper()


def haversine_m(lat1, lng1, lat2, lng2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(a))


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if not fwd:
        return request.client.host if request.client else "unknown"
    parts = [p.strip() for p in fwd.split(",") if p.strip()]
    return parts[max(0, len(parts) - 1 - TRUSTED_PROXY_HOPS)]


async def add_log(action: str, layer: str = "", item_id: str = "", details: str = "", ip: str = ""):
    await db.logs.insert_one({"id": str(uuid.uuid4()), "action": action, "layer": layer, "item_id": item_id,
                              "details": details, "ip": ip, "at": now().isoformat()})


# ---------- Auth ----------
async def get_settings() -> dict:
    return await db.settings.find_one({"_id": "admin"}) or {}


async def seed_admin():
    if not await db.settings.find_one({"_id": "admin"}):
        pin_hash = bcrypt.hashpw(ADMIN_PIN.encode(), bcrypt.gensalt()).decode()
        await db.settings.insert_one({"_id": "admin", "pin_hash": pin_hash, "pv": 1})


def issue_cookie(response: Response, pv: int):
    exp = now() + timedelta(hours=SESSION_HOURS)
    token = jwt.encode({"sub": "admin", "pv": pv, "exp": exp}, JWT_SECRET, algorithm="HS256")
    response.set_cookie(COOKIE, token, httponly=True, secure=True, samesite="none", max_age=SESSION_HOURS * 3600, path="/")


async def require_auth(request: Request):
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "غير مصرح")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "غير مصرح")
    settings = await get_settings()
    if payload.get("sub") != "admin" or payload.get("pv") != settings.get("pv"):
        raise HTTPException(401, "غير مصرح")
    return payload


class LoginIn(BaseModel):
    pin: str


class ChangePinIn(BaseModel):
    current_pin: str
    new_pin: str


auth_router = APIRouter(prefix="/api/auth")


@auth_router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    ip = client_ip(request)
    window_start = now() - timedelta(minutes=LOCK_MINUTES)
    if await db.failed_logins.count_documents({"at": {"$gte": window_start}}) >= GLOBAL_MAX_FAILS:
        raise HTTPException(429, {"message": "تم قفل الدخول مؤقتاً بسبب كثرة المحاولات", "retry_after": LOCK_MINUTES * 60})
    att = await db.login_attempts.find_one({"ip": ip}) or {}
    locked_until = att.get("locked_until")
    if locked_until and datetime.fromisoformat(locked_until) > now():
        secs = int((datetime.fromisoformat(locked_until) - now()).total_seconds())
        raise HTTPException(429, {"message": "تم قفل الدخول مؤقتاً بسبب كثرة المحاولات", "retry_after": secs})
    settings = await get_settings()
    if not bcrypt.checkpw(body.pin.encode(), settings["pin_hash"].encode()):
        await db.failed_logins.insert_one({"ip": ip, "at": now()})
        count = (0 if locked_until else att.get("count", 0)) + 1
        upd = {"count": count, "locked_until": None}
        if count >= MAX_ATTEMPTS:
            upd = {"count": 0, "locked_until": (now() + timedelta(minutes=LOCK_MINUTES)).isoformat()}
            await add_log("login_locked", details=f"قفل الدخول {LOCK_MINUTES} دقيقة", ip=ip)
        await db.login_attempts.update_one({"ip": ip}, {"$set": upd}, upsert=True)
        if count >= MAX_ATTEMPTS:
            raise HTTPException(429, {"message": "تم قفل الدخول مؤقتاً بسبب كثرة المحاولات", "retry_after": LOCK_MINUTES * 60})
        raise HTTPException(401, {"message": "الرمز غير صحيح", "remaining": MAX_ATTEMPTS - count})
    await db.login_attempts.delete_one({"ip": ip})
    issue_cookie(response, settings["pv"])
    await add_log("login", details="تسجيل دخول ناجح", ip=ip)
    return {"ok": True}


@auth_router.get("/me")
async def me(_=Depends(require_auth)):
    return {"ok": True, "role": "admin"}


@auth_router.post("/logout")
async def logout(request: Request, response: Response):
    if request.cookies.get(COOKIE):
        await add_log("logout", details="تسجيل خروج", ip=client_ip(request))
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="none")
    return {"ok": True}


@auth_router.post("/change-pin")
async def change_pin(body: ChangePinIn, request: Request, response: Response, _=Depends(require_auth)):
    settings = await get_settings()
    if not bcrypt.checkpw(body.current_pin.encode(), settings["pin_hash"].encode()):
        raise HTTPException(400, "الرمز الحالي غير صحيح")
    if not re.fullmatch(r"\S{4,32}", body.new_pin):
        raise HTTPException(400, "الرمز الجديد يجب ان يكون من 4 الى 32 حرف بدون مسافات")
    pv = settings["pv"] + 1
    pin_hash = bcrypt.hashpw(body.new_pin.encode(), bcrypt.gensalt()).decode()
    await db.settings.update_one({"_id": "admin"}, {"$set": {"pin_hash": pin_hash, "pv": pv}})
    issue_cookie(response, pv)
    await add_log("change_pin", details="تم تغيير رمز المدير", ip=client_ip(request))
    return {"ok": True}


# ---------- Data helpers ----------
def build_doc(layer: str, raw: dict):
    cfg = LAYERS[layer]
    doc = {}
    for f in cfg["fields"]:
        if f in ("lat", "lng"):
            continue
        v = raw.get(f, "")
        doc[f] = "" if v is None or (isinstance(v, float) and math.isnan(v)) else str(v).strip()
    if not doc[cfg["id"]]:
        return None, "error", f"المعرف {cfg['id']} فارغ"
    try:
        lat, lng = float(str(raw.get("lat", "")).strip()), float(str(raw.get("lng", "")).strip())
    except ValueError:
        return None, "coords", "احداثيات غير صالحة"
    if not (LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LNG_RANGE[0] <= lng <= LNG_RANGE[1]):
        return None, "coords", "احداثيات خارج نطاق الرصافة"
    doc.update(lat=lat, lng=lng, key=norm_key(doc[cfg["id"]]), cab_key=norm_key(doc.get("cab_id", "")))
    doc["cabinet_id"] = doc["cab_key"]
    return doc, None, None


def normalize_columns(row: dict) -> dict:
    out = {}
    for k, v in row.items():
        nk = re.sub(r"[\s\-]+", "_", str(k).strip().lower())
        out[ALIASES.get(nk, nk)] = v
    return out


def parse_file(name: str, data: bytes) -> list[dict]:
    ext = name.lower().rsplit(".", 1)[-1]
    if ext in ("geojson", "json"):
        gj = json.loads(data.decode("utf-8-sig"))
        feats = gj.get("features", []) if isinstance(gj, dict) else gj
        rows = []
        for ft in feats:
            p = normalize_columns(dict(ft.get("properties") or {}))
            g = ft.get("geometry") or {}
            if g.get("type") == "Point" and g.get("coordinates"):
                if p.get("lng") in (None, ""):
                    p["lng"] = g["coordinates"][0]
                if p.get("lat") in (None, ""):
                    p["lat"] = g["coordinates"][1]
            rows.append(p)
        return rows
    if ext == "xlsx":
        df = pd.read_excel(io.BytesIO(data), dtype=str, keep_default_na=False)
    elif ext == "csv":
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = data.decode("cp1256")
        df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False)
    else:
        raise ValueError("صيغة غير مدعومة، استخدم CSV او GeoJSON او Excel xlsx")
    return [normalize_columns(r) for r in df.to_dict("records")]


def clean_rows(layer: str, rows: list[dict]):
    stats = {"errors": 0, "invalid_coords": 0, "duplicates": 0}
    samples, valid, seen, seen_pair = [], [], set(), set()
    for i, raw in enumerate(rows):
        doc, kind, msg = build_doc(layer, raw)
        if kind:
            stats["errors" if kind == "error" else "invalid_coords"] += 1
            if len(samples) < 30:
                samples.append({"row": i + 2, "error": msg})
            continue
        if doc["key"] in seen:
            stats["duplicates"] += 1
            continue
        if layer == "fats" and doc["fat_no"]:
            pair = (doc["cab_key"], norm_key(doc["fat_no"]))
            if pair in seen_pair:
                stats["duplicates"] += 1
                continue
            seen_pair.add(pair)
        seen.add(doc["key"])
        valid.append(doc)
    return valid, stats, samples


async def set_job(job_id: str, **fields):
    await db.jobs.update_one({"id": job_id}, {"$set": fields})


async def run_import(job_id: str, layer: str, filename: str, data: bytes, ip: str):
    try:
        rows = await asyncio.to_thread(parse_file, filename, data)
        valid, stats, samples = await asyncio.to_thread(clean_rows, layer, rows)
        await set_job(job_id, phase="writing", rows=len(rows), total=len(valid), samples=samples, **stats)
        added = updated = 0
        coll = db[layer]
        for i in range(0, len(valid), BATCH):
            ts = now().isoformat()
            ops = [UpdateOne({"key": d["key"]}, {"$set": {**d, "updated_at": ts}, "$setOnInsert": {"created_at": ts}}, upsert=True)
                   for d in valid[i:i + BATCH]]
            res = await coll.bulk_write(ops, ordered=False)
            added += res.upserted_count
            updated += res.matched_count
            await set_job(job_id, processed=min(i + BATCH, len(valid)), added=added, updated=updated)
        await set_job(job_id, status="done", phase="done")
        await refresh_counts()
        await add_log("import", layer, "", f"{filename}: اضيف {added}، تحدث {updated}، اخطاء {stats['errors']}، احداثيات مرفوضة {stats['invalid_coords']}، مكرر {stats['duplicates']}", ip)
    except Exception as exc:
        logger.exception("import failed")
        await set_job(job_id, status="failed", phase="failed", message=str(exc))


async def run_restore(job_id: str, data: bytes, ip: str):
    try:
        payload = json.loads(data.decode("utf-8-sig"))
        if not isinstance(payload, dict) or not all(isinstance(payload.get(layer), list) for layer in LAYERS):
            raise ValueError("ملف النسخة الاحتياطية غير صالح")
        prepared, dropped = {}, 0
        for layer in LAYERS:
            valid, st, _ = await asyncio.to_thread(clean_rows, layer, payload[layer])
            prepared[layer] = valid
            dropped += sum(st.values())
        if isinstance(payload.get("cables"), list):
            valid, st, _ = clean_cables(payload["cables"])
            prepared["cables"] = valid
            dropped += sum(st.values())
        total = sum(len(v) for v in prepared.values())
        await set_job(job_id, phase="writing", total=total, errors=dropped)
        done, ts = 0, now().isoformat()
        for layer, docs in prepared.items():
            tmp = db[f"{layer}__restore"]
            await tmp.drop()
            await tmp.create_indexes(INDEXES[layer])
            for i in range(0, len(docs), BATCH):
                await tmp.insert_many([{**d, "created_at": ts, "updated_at": ts} for d in docs[i:i + BATCH]], ordered=False)
                done += len(docs[i:i + BATCH])
                await set_job(job_id, processed=done, added=done)
        for layer in prepared:
            if prepared[layer]:
                await db[f"{layer}__restore"].rename(layer, dropTarget=True)
            else:
                await db[layer].delete_many({})
                await db[f"{layer}__restore"].drop()
        await refresh_counts()
        await set_job(job_id, status="done", phase="done")
        await add_log("restore", "", "", f"استرجاع نسخة احتياطية: {total} سجل، سطور مرفوضة {dropped}", ip)
    except Exception as exc:
        logger.exception("restore failed")
        await set_job(job_id, status="failed", phase="failed", message=str(exc))


def in_rusafa(lat, lng) -> bool:
    return LAT_RANGE[0] <= lat <= LAT_RANGE[1] and LNG_RANGE[0] <= lng <= LNG_RANGE[1]


def clean_cables(rows: list[dict]):
    stats = {"errors": 0, "invalid_coords": 0, "duplicates": 0}
    samples, valid, seen = [], [], set()
    for i, raw in enumerate(rows):
        doc = {f: str(raw.get(f, "") or "").strip() for f in CABLE_FIELDS if f != "lines"}
        lines = [ln for ln in (raw.get("lines") or []) if len(ln) >= 2]
        reason = None
        if not doc["cable_id"]:
            reason, kind = "معرف الكيبل فارغ", "errors"
        elif not lines or not any(in_rusafa(p[0], p[1]) for ln in lines for p in ln):
            reason, kind = "احداثيات الكيبل خارج الرصافة او فارغة", "invalid_coords"
        if reason:
            stats[kind] += 1
            if len(samples) < 30:
                samples.append({"row": i + 1, "error": reason})
            continue
        key = norm_key(doc["cable_id"])
        if key in seen:
            stats["duplicates"] += 1
            continue
        seen.add(key)
        cab_key = norm_key(doc["cab_id"])
        valid.append({**doc, "lines": lines, "key": key, "cab_key": cab_key, "cabinet_id": cab_key})
    return valid, stats, samples


async def refresh_counts(cab_keys: list[str] | None = None):
    match = [{"$match": {"cab_key": {"$in": cab_keys}}}] if cab_keys else []
    reset = {"key": {"$in": cab_keys}} if cab_keys else {}
    await db.cabinets.update_many(reset, {"$set": {f"{layer}_count": 0 for layer in ELEMENT_LAYERS}})
    for layer in ELEMENT_LAYERS:
        groups = await db[layer].aggregate([*match, {"$group": {"_id": "$cab_key", "n": {"$sum": 1}}}]).to_list(None)
        ops = [UpdateOne({"key": g["_id"]}, {"$set": {f"{layer}_count": g["n"]}}) for g in groups if g["_id"]]
        for i in range(0, len(ops), BATCH):
            await db.cabinets.bulk_write(ops[i:i + BATCH], ordered=False)


async def auto_create_cabinets(docs_by_kind: dict) -> int:
    sums = {}
    for kind in ["poles", "fats", "handholes"]:
        for d in docs_by_kind.get(kind, []):
            if d["cab_key"] and d["cab_key"] != "UNKNOWN":
                s = sums.setdefault(d["cab_key"], [0.0, 0.0, 0, d["cab_id"]])
                s[0] += d["lat"]
                s[1] += d["lng"]
                s[2] += 1
    existing = set(await db.cabinets.distinct("key", {"key": {"$in": list(sums)}}))
    ts, created = now().isoformat(), []
    for key, (la, ln, n, cid) in sums.items():
        if key in existing:
            continue
        doc, kind, _ = build_doc("cabinets", {"cab_id": cid, "name": cid, "lat": la / n, "lng": ln / n, "notes": "انشئت تلقائياً من ملف GPKG (الموقع = مركز عناصرها)"})
        if doc:
            created.append({**doc, "created_at": ts, "updated_at": ts})
    for i in range(0, len(created), BATCH):
        await db.cabinets.insert_many(created[i:i + BATCH], ordered=False)
    return len(created)


async def run_gpkg(job_id: str, file_id, filename: str, mapping: dict, ip: str):
    try:
        stream = await gridfs.open_download_stream(file_id)
        data = await stream.read()
        layers_report, prepared = [], []
        names = [n for n, k in mapping.items() if k in gpkg.KINDS]
        for i, name in enumerate(names, start=1):
            kind = mapping[name]
            await set_job(job_id, phase="reading", message=f"قراءة الطبقة {name} ({i}/{len(names)})")
            rows = await asyncio.to_thread(gpkg.read_layer, data, name, kind)
            if kind == "cables":
                valid, st, samples = clean_cables(rows)
            else:
                valid, st, samples = await asyncio.to_thread(clean_rows, kind, rows)
            unknown = sum(1 for d in valid if d["cab_key"] == "UNKNOWN")
            layers_report.append({"layer": name, "kind": kind, "rows": len(rows), "kept": len(valid), **st, "unknown": unknown, "samples": samples[:10]})
            prepared.append((kind, valid))
        total = sum(len(v) for _, v in prepared)
        await set_job(job_id, phase="writing", total=total, layers_report=layers_report, message="")
        added = updated = done = 0
        for kind, docs in prepared:
            for i in range(0, len(docs), BATCH):
                ts = now().isoformat()
                ops = [UpdateOne({"key": d["key"]}, {"$set": {**d, "updated_at": ts}, "$setOnInsert": {"created_at": ts}}, upsert=True) for d in docs[i:i + BATCH]]
                res = await db[kind].bulk_write(ops, ordered=False)
                added += res.upserted_count
                updated += res.matched_count
                done += len(ops)
                await set_job(job_id, processed=done, added=added, updated=updated)
        by_kind = {}
        for kind, docs in prepared:
            by_kind.setdefault(kind, []).extend(docs)
        created = await auto_create_cabinets(by_kind)
        await refresh_counts()
        per_cab = {}
        for kind, docs in by_kind.items():
            for d in docs:
                c = per_cab.setdefault(d["cab_key"], {"cabinet_id": d["cab_key"], "poles": 0, "fats": 0, "handholes": 0, "cables": 0, "cabinets": 0})
                c[kind] += 1
        unknown_total = sum(r["unknown"] for r in layers_report)
        dropped = {k: sum(r[k] for r in layers_report) for k in ("errors", "invalid_coords", "duplicates")}
        cab_list = sorted((v for k, v in per_cab.items() if k != "UNKNOWN"), key=lambda v: v["cabinet_id"])
        await set_job(job_id, status="done", phase="done", report={
            "cabinets_total": len(cab_list), "auto_created": created, "unknown_total": unknown_total,
            "dropped": dropped, "per_cabinet": cab_list[:3000]})
        await add_log("import", "gpkg", "", f"{filename}: كابينات {len(cab_list)}، اضيف {added}، تحدث {updated}، UNKNOWN {unknown_total}، محذوف {sum(dropped.values())}", ip)
    except Exception as exc:
        logger.exception("gpkg import failed")
        await set_job(job_id, status="failed", phase="failed", message=str(exc))
    finally:
        with suppress(Exception):
            await gridfs.delete(file_id)


async def new_job(kind: str, layer: str, filename: str) -> str:
    job_id = str(uuid.uuid4())
    await db.jobs.insert_one({"id": job_id, "kind": kind, "layer": layer, "filename": filename, "status": "running",
                              "phase": "parsing", "total": 0, "processed": 0, "added": 0, "updated": 0,
                              "errors": 0, "invalid_coords": 0, "duplicates": 0, "samples": [], "created_at": now().isoformat()})
    return job_id


def spawn(coro):
    task = asyncio.create_task(coro)
    BG_TASKS.add(task)
    task.add_done_callback(BG_TASKS.discard)


def check_layer(layer: str):
    if layer not in LAYERS:
        raise HTTPException(404, "طبقة غير معروفة")


# ---------- Protected API ----------
api = APIRouter(prefix="/api", dependencies=[Depends(require_auth)])
public = APIRouter(prefix="/api")
PROJ = {"_id": 0}


@api.get("/stats")
async def stats():
    return {**{layer: await db[layer].estimated_document_count() for layer in LAYERS}, "cables": await db.cables.estimated_document_count()}


@public.get("/cabinets/search")
async def search_cabinets(q: str = ""):
    k = norm_key(q)
    if not k:
        return []
    fields = {"_id": 0, "cab_id": 1, "name": 1, "lat": 1, "lng": 1, "key": 1}
    res = await db.cabinets.find({"key": {"$regex": "^" + re.escape(k)}}, fields).sort("key", 1).limit(10).to_list(10)
    if len(res) < 10:
        more = await db.cabinets.find({"key": {"$regex": re.escape(k), "$nin": [r["key"] for r in res]}}, fields).limit(10 - len(res)).to_list(10)
        res += more
    return res


@public.get("/cabinets/nearest")
async def nearest_cabinets(lat: float, lng: float, limit: int = Query(3, ge=1, le=10)):
    fields = {"_id": 0, "cab_id": 1, "name": 1, "lat": 1, "lng": 1, "key": 1}

    async def in_box(d):
        dl = d / max(math.cos(math.radians(lat)), 0.1)
        box = {"lat": {"$gte": lat - d, "$lte": lat + d}, "lng": {"$gte": lng - dl, "$lte": lng + dl}}
        return await db.cabinets.find(box, fields).to_list(20000)

    d = 0.005
    found = await in_box(d)
    while len(found) < limit and d < 200:
        d *= 3
        found = await in_box(d)
    found = await in_box(d * 1.5)
    for c in found:
        c["distance_m"] = round(haversine_m(lat, lng, c["lat"], c["lng"]))
    found.sort(key=lambda c: c["distance_m"])
    return found[:limit]


@public.get("/cabinets/list")
async def cabinets_list(q: str = "", page: int = Query(1, ge=1), limit: int = Query(50, ge=1, le=200)):
    filt = {"key": {"$regex": re.escape(norm_key(q))}} if q.strip() else {}
    fields = {"_id": 0, "cab_id": 1, "name": 1, "key": 1, "lat": 1, "lng": 1, "poles_count": 1, "fats_count": 1, "handholes_count": 1}
    total = await db.cabinets.count_documents(filt)
    items = await db.cabinets.find(filt, fields).sort("key", 1).skip((page - 1) * limit).limit(limit).to_list(limit)
    return {"total": total, "items": items}


@public.get("/cabinets/{cab_id}/full")
async def cabinet_full(cab_id: str):
    k = norm_key(cab_id)
    cab = await db.cabinets.find_one({"key": k}, PROJ)
    if not cab:
        raise HTTPException(404, "الكابينة غير موجودة")
    out = {"cabinet": cab}
    for layer in ELEMENT_LAYERS:
        out[layer] = await db[layer].find({"cab_key": k}, PROJ).sort("key", 1).to_list(5000)
    out["cables"] = await db.cables.find({"cab_key": k}, PROJ).to_list(2000)
    out["project"] = await db.projects.find_one({"cab_key": k}, PROJ)
    out["counts"] = {**{layer: len(out[layer]) for layer in ELEMENT_LAYERS}, "cables": len(out["cables"]),
                     "cable_length_m": cables_length_m(out["cables"])}
    return out


@api.get("/layers/{layer}")
async def list_layer(layer: str, q: str = "", page: int = Query(1, ge=1), limit: int = Query(50, ge=1, le=200)):
    check_layer(layer)
    filt = {}
    if q.strip():
        rx = {"$regex": "^" + re.escape(norm_key(q))}
        filt = {"$or": [{"key": rx}, {"cab_key": rx}]}
    total = await db[layer].count_documents(filt)
    items = await db[layer].find(filt, PROJ).sort("key", 1).skip((page - 1) * limit).limit(limit).to_list(limit)
    return {"total": total, "items": items, "page": page, "limit": limit}


@api.post("/layers/{layer}")
async def create_item(layer: str, body: dict, request: Request):
    check_layer(layer)
    doc, kind, msg = build_doc(layer, body)
    if kind:
        raise HTTPException(400, msg)
    if await db[layer].find_one({"key": doc["key"]}):
        raise HTTPException(409, "المعرف موجود مسبقاً")
    ts = now().isoformat()
    await db[layer].insert_one({**doc, "created_at": ts, "updated_at": ts})
    await refresh_counts([doc["cab_key"]])
    await add_log("create", layer, doc[LAYERS[layer]["id"]], "اضافة عنصر", client_ip(request))
    return await db[layer].find_one({"key": doc["key"]}, PROJ)


MAX_UPLOAD = 500 * 1024 * 1024
ZIP_CHUNK = 4 * 1024 * 1024
MAX_EXTRACTED = 1024 * 1024 * 1024


async def cleanup_uploads():
    cutoff = (now() - timedelta(hours=2)).isoformat()
    async for old in gridfs.find({"metadata.at": {"$lt": cutoff}}):
        with suppress(Exception):
            await gridfs.delete(old._id)


def upload_size(file: UploadFile) -> int:
    file.file.seek(0, 2)
    size = file.file.tell()
    file.file.seek(0)
    return size


async def gpkg_layers_of(file_id) -> list[dict]:
    stream = await gridfs.open_download_stream(file_id)
    return await asyncio.to_thread(gpkg.list_layers, await stream.read())


def zip_gpkg_entries(zf: zipfile.ZipFile):
    entries = [i for i in zf.infolist() if not i.is_dir() and not i.filename.startswith("__MACOSX/")]
    gpkgs = [i for i in entries if i.filename.lower().endswith(".gpkg") and not os.path.basename(i.filename).startswith("._")]
    return entries, gpkgs


async def run_unzip(job_id: str, zip_id, zip_name: str):
    try:
        with tempfile.TemporaryFile() as tmp:
            await gridfs.download_to_stream(zip_id, tmp)
            tmp.seek(0)
            zf = zipfile.ZipFile(tmp)
            entries, gpkgs = zip_gpkg_entries(zf)
            if not gpkgs:
                names = "، ".join(os.path.basename(i.filename) for i in entries[:40]) or "(فارغ)"
                raise ValueError(f"هذا الـ ZIP لا يحتوي على ملف gpkg، يوجد بداخله: {names}")
            total = sum(i.file_size for i in gpkgs)
            if total > MAX_EXTRACTED:
                raise ValueError("حجم ملفات gpkg بعد فك الضغط كبير جداً (اكثر من 1 غ.ب)")
            await set_job(job_id, phase="extracting", total=total, message=f"فك الضغط: {len(gpkgs)} ملف gpkg")
            done, files = 0, []
            for info in gpkgs:
                upload_id = uuid.uuid4().hex
                name = os.path.basename(info.filename)
                grid_in = gridfs.open_upload_stream(upload_id, metadata={"filename": name, "at": now().isoformat()})
                with zf.open(info) as src:
                    while chunk := await asyncio.to_thread(src.read, ZIP_CHUNK):
                        await grid_in.write(chunk)
                        done += len(chunk)
                        await set_job(job_id, processed=done)
                await grid_in.close()
                try:
                    layers = await gpkg_layers_of(grid_in._id)
                except Exception as exc:
                    layers, name = [], f"{name} (تعذرت قراءته: {exc})"
                files.append({"upload_id": upload_id, "filename": name, "path": info.filename, "size": info.file_size, "layers": layers})
        await set_job(job_id, status="done", phase="done", gpkg_files=files, ignored=len(entries) - len(gpkgs), message="")
    except zipfile.BadZipFile:
        await set_job(job_id, status="failed", phase="failed", message="ملف ZIP تالف او غير صالح")
    except Exception as exc:
        logger.exception("unzip failed")
        await set_job(job_id, status="failed", phase="failed", message=str(exc))
    finally:
        with suppress(Exception):
            await gridfs.delete(zip_id)


KIND_AR = {"poles": "الاعمدة", "fats": "صناديق FAT", "handholes": "الحفر", "cables": "الكابلات", "cabinets": "الكابينات"}
BOQ_EXT = (".xlsx", ".xlsm", ".xls", ".csv")
AUTO_NOTE = "انشئت تلقائياً"
DEFAULT_VAL = "غير محدد"


def cables_length_m(cables: list[dict]) -> float:
    total = 0.0
    for cb in cables:
        for ln in cb.get("lines") or []:
            total += sum(haversine_m(a[0], a[1], b[0], b[1]) for a, b in zip(ln, ln[1:]))
    return round(total, 1)


def poles_from_fats(fats: list[dict], cab: str) -> list[dict]:
    poles, seen = [], set()
    for f in fats:
        no = f.get("pole_no") or gpkg.trailing_no(f.get("fat_no") or f["fat_id"])
        doc, kind, _ = build_doc("poles", {"pole_id": f"{cab}-P{no}", "pole_no": no, "lat": f["lat"], "lng": f["lng"],
                                           "cab_id": cab, "status": f.get("status") or "", "province": "Rusafa"})
        if doc and doc["key"] not in seen:
            seen.add(doc["key"])
            poles.append(doc)
            f["pole_no"] = no
    return poles


async def fill_cabinet(target: str, boq: dict | None):
    cab = await db.cabinets.find_one({"key": target})
    if not cab:
        return
    found = (boq or {}).get("fields") or {}
    sets = {f: found.get(f) or DEFAULT_VAL for f in ("slots", "ring", "install_status") if not cab.get(f)}
    if not cab.get("name"):
        sets["name"] = cab["cab_id"]
    if not cab.get("province"):
        sets["province"] = "Rusafa"
    if not cab.get("activation"):
        sets["activation"] = DEFAULT_VAL
    if sets:
        await db.cabinets.update_one({"key": target}, {"$set": sets})


def unzip_project(data: bytes):
    zf = zipfile.ZipFile(io.BytesIO(data))
    entries, gp = zip_gpkg_entries(zf)
    if sum(i.file_size for i in gp) > MAX_EXTRACTED:
        raise ValueError("حجم ملفات gpkg بعد فك الضغط كبير جداً (اكثر من 1 غ.ب)")
    names = [os.path.basename(i.filename) for i in entries]
    gpkgs = [(os.path.basename(i.filename), zf.read(i)) for i in gp]
    boqs = [(os.path.basename(i.filename), zf.read(i)) for i in entries
            if i.filename.lower().endswith(BOQ_EXT) and not os.path.basename(i.filename).startswith(("~$", "._")) and i.file_size < 50 * 1024 * 1024]
    return gpkgs, boqs, names


def merge_boq(parts: list[dict]) -> dict | None:
    if not parts:
        return None
    return {"files": [f for p in parts for f in p["files"]], "cable_length_m": round(sum(p["cable_length_m"] for p in parts), 1),
            "poles_qty": sum(p["poles_qty"] for p in parts), "materials": [m for p in parts for m in p["materials"]][:200],
            "fields": {k: v for p in reversed(parts) for k, v in (p.get("fields") or {}).items()}}


async def run_project(job_id: str, file_id, filename: str, ip: str):
    warnings = []

    async def step(pct, msg):
        await set_job(job_id, pct=pct, message=msg, warnings=warnings)

    try:
        await step(5, "جاري قراءة الـ ZIP...")
        stream = await gridfs.open_download_stream(file_id)
        data = await stream.read()
        if filename.lower().endswith(".gpkg"):
            gpkgs, boqs, names = [(filename, data)], [], [filename]
        else:
            try:
                gpkgs, boqs, names = await asyncio.to_thread(unzip_project, data)
            except zipfile.BadZipFile:
                raise ValueError("ملف ZIP تالف او غير صالح")
        del data
        if not gpkgs:
            raise ValueError(f"هذا الـ ZIP لا يحتوي على ملف gpkg، يوجد بداخله: {'، '.join(names[:40]) or '(فارغ)'}")
        default_cab = gpkg.cab_from_text(filename)
        await step(15, "جاري قراءة الطبقات...")
        tasks = []
        for gi, (gname, gdata) in enumerate(gpkgs):
            try:
                layers = await asyncio.to_thread(gpkg.list_layers, gdata)
            except Exception:
                warnings.append(f"صار خطأ بملف {gname}، جاري تخطيه واكمال الباقي")
                continue
            kinds = gpkg.auto_kinds(layers)
            tag = f"G{gi + 1}-" if len(gpkgs) > 1 else ""
            tasks += [(gdata, name, kind, tag) for name, kind in kinds.items() if kind != "skip"]
        prepared, layers_report, seen = [], [], set()
        for i, (gdata, lname, kind, tag) in enumerate(tasks):
            await step(15 + int(35 * i / max(1, len(tasks))), f"جاري قراءة {KIND_AR[kind]}... ({lname})")
            try:
                rows = await asyncio.to_thread(gpkg.read_layer, gdata, lname, kind, default_cab, tag, bool(default_cab))
                valid, st, _ = clean_cables(rows) if kind == "cables" else await asyncio.to_thread(clean_rows, kind, rows)
            except Exception as exc:
                logger.warning("project layer %s failed: %s", lname, exc)
                warnings.append(f"صار خطأ بطبقة {lname}، جاري تخطيها واكمال الباقي")
                continue
            fresh = [d for d in valid if (kind, d["key"]) not in seen]
            seen.update((kind, d["key"]) for d in fresh)
            st["duplicates"] += len(valid) - len(fresh)
            layers_report.append({"layer": lname, "kind": kind, "rows": len(rows), "kept": len(fresh), **st})
            prepared.append((kind, fresh))
        boq_parts = []
        if boqs:
            await step(52, "جاري قراءة ملفات BOQ...")
            for bname, bdata in boqs:
                try:
                    boq_parts.append(await asyncio.to_thread(gpkg.parse_boq, bname, bdata))
                except Exception:
                    warnings.append(f"صار خطأ بملف {bname}، جاري تخطيه واكمال الباقي")
        kinds_found = {k for k, v in prepared if v}
        if "poles" not in kinds_found and "fats" in kinds_found:
            fats_all = [d for k, v in prepared if k == "fats" for d in v]
            by_cab = {}
            for d in fats_all:
                by_cab.setdefault(d["cab_id"], []).append(d)
            derived = [p for cab, fs in by_cab.items() for p in poles_from_fats(fs, cab)]
            if derived:
                prepared.append(("poles", derived))
                layers_report.append({"layer": "FAT → اعمدة", "kind": "poles", "rows": len(fats_all), "kept": len(derived), "errors": 0, "invalid_coords": 0, "duplicates": len(fats_all) - len(derived)})
        prepared.sort(key=lambda kv: ["cabinets", "poles", "fats", "handholes", "cables"].index(kv[0]))
        total = sum(len(v) for _, v in prepared)
        if not total:
            raise ValueError("ما لكينا اعمدة او FAT او حفر او كابلات باحداثيات ضمن الرصافة داخل الملف")
        await step(55, "جاري حفظ البيانات...")
        done = 0
        for kind, docs in prepared:
            for i in range(0, len(docs), BATCH):
                ts = now().isoformat()
                ops = [UpdateOne({"key": d["key"]}, {"$set": {**d, "updated_at": ts}, "$setOnInsert": {"created_at": ts}}, upsert=True) for d in docs[i:i + BATCH]]
                await db[kind].bulk_write(ops, ordered=False)
                done += len(ops)
                await step(55 + int(40 * done / total), f"جاري اضافة {KIND_AR[kind]}... {done}/{total}")
        by_kind = {}
        for kind, docs in prepared:
            by_kind.setdefault(kind, []).extend(docs)
        await auto_create_cabinets(by_kind)
        await refresh_counts()
        counts = Counter(d["cab_key"] for docs in by_kind.values() for d in docs if d["cab_key"] != "UNKNOWN")
        dk = norm_key(default_cab)
        target = dk if dk and counts.get(dk) else (counts.most_common(1)[0][0] if counts else "")
        summary = {k: sum(1 for d in docs if d["cab_key"] == target) for k, docs in by_kind.items()}
        if target:
            for kind, docs in by_kind.items():
                keep = [d["key"] for d in docs if d["cab_key"] == target]
                await db[kind].delete_many({"cab_key": target, "key": {"$nin": keep}})
            await refresh_counts([target])
        await db.cabinets.delete_many({"key": {"$regex": f"^.+-{re.escape(target)}$"} if target else {"$exists": False},
                                       "notes": {"$regex": f"^{AUTO_NOTE}"}, "poles_count": {"$in": [0, None]},
                                       "fats_count": {"$in": [0, None]}, "handholes_count": {"$in": [0, None]}})
        boq = merge_boq(boq_parts)
        if target:
            await fill_cabinet(target, boq)
            summary["cable_length_m"] = cables_length_m(by_kind.get("cables", []))
            await db.projects.update_one({"cab_key": target}, {"$set": {
                "cab_key": target, "zip_name": filename, "boq": boq, "layers": layers_report,
                "summary": summary, "warnings": warnings, "imported_at": now().isoformat()}}, upsert=True)
        done_msg = f"تم اضافة الكابينة {target} بنجاح" if target else "تم"
        await set_job(job_id, status="done", phase="done", pct=100, message=done_msg, cabinet=target, summary=summary,
                      cabinets=len(counts), warnings=warnings, layers_report=layers_report)
        await add_log("import", "project", target, f"{filename}: {json.dumps(summary, ensure_ascii=False)}", ip)
    except Exception as exc:
        logger.exception("project import failed")
        await set_job(job_id, status="failed", phase="failed", message=str(exc), warnings=warnings)
    finally:
        with suppress(Exception):
            await gridfs.delete(file_id)


@api.post("/project/import")
async def project_import(request: Request, file: UploadFile = File(...)):
    fname = (file.filename or "").lower()
    if not fname.endswith((".gpkg", ".zip")):
        raise HTTPException(400, "اختر ملف المشروع بصيغة .zip او .gpkg")
    if upload_size(file) > MAX_UPLOAD:
        raise HTTPException(413, "حجم الملف اكبر من 500 م.ب")
    await cleanup_uploads()
    file_id = await gridfs.upload_from_stream(uuid.uuid4().hex, file.file, metadata={"filename": file.filename, "at": now().isoformat()})
    job_id = await new_job("project", "", file.filename)
    spawn(run_project(job_id, file_id, file.filename, client_ip(request)))
    return {"job_id": job_id}


# ---------- CSV project import (Foc.csv / fats.csv) ----------
CSV_MAX = 50 * 1024 * 1024
CSV_CAB_COLS = ["cab_id", "cabinet_id", "cabinet", "cab", "fdt", "fdt_id", "fbg", "cab_name"]
CSV_ID_COLS = {"fats": ["fat_id", "id", "fid", "name", "label", "fat_name"], "handholes": ["hole_id", "id", "fid", "name", "label", "hole_name"]}
CSV_NO_COLS = {"fats": ["fat_no", "no", "number", "name", "label"], "handholes": ["hole_no", "no", "number", "name", "label"]}


def csv_kind(filename: str):
    n = (filename or "").lower()
    if not n.endswith(".csv"):
        return None
    if "foc" in n:
        return "handholes"
    if "fat" in n:
        return "fats"
    if "hole" in n or "hh" in n:
        return "handholes"
    return None


def csv_parse(data: bytes) -> list[dict]:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("cp1256")
    df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False, sep=None, engine="python")
    return [normalize_columns(r) for r in df.to_dict("records")]


def _first(row: dict, cols: list[str]) -> str:
    for c in cols:
        v = str(row.get(c) or "").strip()
        if v and v.lower() != "nan":
            return v
    return ""


def csv_rows(kind: str, rows: list[dict], file_cab: str) -> list[dict]:
    out = []
    for r in rows:
        cab = _first(r, CSV_CAB_COLS) or file_cab
        m = gpkg.CAB_RX.search(cab)
        cab = re.sub(r"[\s\-]+", "", m.group(0)).upper() if m else cab
        id_col = LAYERS[kind]["id"]
        no_col = "fat_no" if kind == "fats" else "hole_no"
        ident = _first(r, CSV_ID_COLS[kind])
        if not ident and cab and r.get("lat") not in (None, "") and r.get("lng") not in (None, ""):
            ident = f"{cab}-{'F' if kind == 'fats' else 'H'}-{r['lat']}-{r['lng']}"
        row = {**r, "cab_id": cab, id_col: ident, no_col: _first(r, CSV_NO_COLS[kind])}
        if kind == "handholes" and not str(r.get("type") or "").strip():
            row["type"] = "Foc"
        out.append(row)
    return out


async def run_csv(job_id: str, files: list[tuple[str, str, bytes]], ip: str):
    try:
        report, prepared, warnings = [], {}, []
        for name, kind, data in files:
            await set_job(job_id, phase="reading", message=f"قراءة {name}")
            raw = await asyncio.to_thread(csv_parse, data)
            m = gpkg.CAB_RX.search(name)
            rows = csv_rows(kind, raw, re.sub(r"[\s\-]+", "", m.group(0)).upper() if m else "")
            if rows and not any(k in raw[0] for k in ("lat", "lng")):
                warnings.append(f"{name}: لا توجد اعمدة lat و lng")
            valid, st, samples = await asyncio.to_thread(clean_rows, kind, rows)
            no_cab = [d for d in valid if not d["cab_key"]]
            valid = [d for d in valid if d["cab_key"]]
            if no_cab:
                warnings.append(f"{name}: {len(no_cab)} سطر بدون cab_id تم تجاهله")
            report.append({"file": name, "kind": kind, "rows": len(raw), "kept": len(valid), "no_cab": len(no_cab), **st, "samples": samples[:10]})
            prepared.setdefault(kind, []).extend(valid)
        total = sum(len(v) for v in prepared.values())
        await set_job(job_id, phase="writing", total=total, message="")
        added = updated = done = 0
        for kind, docs in prepared.items():
            for i in range(0, len(docs), BATCH):
                ts = now().isoformat()
                ops = [UpdateOne({"key": d["key"]}, {"$set": {**d, "updated_at": ts}, "$setOnInsert": {"created_at": ts}}, upsert=True) for d in docs[i:i + BATCH]]
                res = await db[kind].bulk_write(ops, ordered=False)
                added += res.upserted_count
                updated += res.matched_count
                done += len(ops)
                await set_job(job_id, processed=done, added=added, updated=updated)
        created = await auto_create_cabinets(prepared)
        cab_keys = sorted({d["cab_key"] for docs in prepared.values() for d in docs})
        await refresh_counts(cab_keys or None)
        cabs = await db.cabinets.find({"key": {"$in": cab_keys}}, {"_id": 0, "cab_id": 1, "key": 1}).to_list(None)
        cab_ids = sorted(c["cab_id"] for c in cabs)
        msg = f"تم استيراد {total} عنصر (اضيف {added}، تحدث {updated}) في {len(cab_ids)} كابينة" + (f"، كابينات جديدة {created}" if created else "")
        rejected = sum(r["invalid_coords"] + r["errors"] + r["no_cab"] for r in report)
        if rejected:
            msg += f"، سطور مرفوضة {rejected}"
        await set_job(job_id, status="done", phase="done", message=msg, warnings=warnings, csv_report=report,
                      cabinets=cab_ids[:500], cabinet=cab_ids[0] if len(cab_ids) == 1 else None)
        await add_log("import", "csv", "", f"{', '.join(n for n, _, _ in files)}: اضيف {added}، تحدث {updated}، كابينات {len(cab_ids)}", ip)
    except Exception as exc:
        logger.exception("csv import failed")
        await set_job(job_id, status="failed", phase="failed", message=str(exc))


@api.post("/project/import-csv")
async def project_import_csv(request: Request, files: list[UploadFile] = File(...)):
    picked = []
    for f in files:
        kind = csv_kind(f.filename)
        if not kind:
            raise HTTPException(400, f"الملف {f.filename} غير معروف: اسم الملف لازم يحتوي Foc (للحفر) او fats (للـ FAT) وبصيغة .csv")
        if upload_size(f) > CSV_MAX:
            raise HTTPException(413, f"حجم الملف {f.filename} اكبر من 50 م.ب")
        picked.append((f.filename, kind, await f.read()))
    if not picked:
        raise HTTPException(400, "اختر ملف CSV")
    job_id = await new_job("csv", "", ", ".join(n for n, _, _ in picked))
    spawn(run_csv(job_id, picked, client_ip(request)))
    return {"job_id": job_id}



@api.post("/gpkg/upload")
async def gpkg_upload(file: UploadFile = File(...)):
    fname = (file.filename or "").lower()
    if not fname.endswith((".gpkg", ".zip")):
        raise HTTPException(400, "يرجى رفع ملف GeoPackage بصيغة .gpkg او ملف .zip يحتويه")
    if upload_size(file) > MAX_UPLOAD:
        raise HTTPException(413, "حجم الملف اكبر من 500 م.ب")
    await cleanup_uploads()
    upload_id = uuid.uuid4().hex
    meta = {"filename": file.filename, "at": now().isoformat()}
    if fname.endswith(".zip"):
        zip_id = await gridfs.upload_from_stream(upload_id, file.file, metadata=meta)
        job_id = await new_job("unzip", "", file.filename)
        spawn(run_unzip(job_id, zip_id, file.filename))
        return {"zip": True, "job_id": job_id, "filename": file.filename}
    data = await file.read()
    try:
        layers = await asyncio.to_thread(gpkg.list_layers, data)
    except Exception as exc:
        raise HTTPException(400, f"تعذر قراءة ملف GPKG: {exc}")
    await gridfs.upload_from_stream(upload_id, data, metadata=meta)
    return {"upload_id": upload_id, "filename": file.filename, "layers": layers}


class GpkgImportIn(BaseModel):
    upload_id: str
    mapping: dict[str, str]


@api.post("/gpkg/import")
async def gpkg_import(body: GpkgImportIn, request: Request):
    if not re.fullmatch(r"[0-9a-f]{32}", body.upload_id):
        raise HTTPException(400, "معرف غير صالح")
    files = await gridfs.find({"filename": body.upload_id}).to_list(1)
    if not files:
        raise HTTPException(404, "الملف غير موجود، ارفعه من جديد")
    if not any(k in gpkg.KINDS for k in body.mapping.values()):
        raise HTTPException(400, "اختر طبقة واحدة على الاقل")
    name = (files[0].get("metadata") or {}).get("filename", "Layers.gpkg")
    job_id = await new_job("gpkg", "", name)
    spawn(run_gpkg(job_id, files[0]["_id"], name, body.mapping, client_ip(request)))
    return {"job_id": job_id}


@api.put("/layers/{layer}/{item_key}")
async def update_item(layer: str, item_key: str, body: dict, request: Request):
    check_layer(layer)
    old = await db[layer].find_one({"key": norm_key(item_key)}, PROJ)
    if not old:
        raise HTTPException(404, "العنصر غير موجود")
    doc, kind, msg = build_doc(layer, body)
    if kind:
        raise HTTPException(400, msg)
    if doc["key"] != old["key"] and await db[layer].find_one({"key": doc["key"]}):
        raise HTTPException(409, "المعرف موجود مسبقاً")
    await db[layer].update_one({"key": old["key"]}, {"$set": {**doc, "updated_at": now().isoformat()}})
    await refresh_counts(list({doc["cab_key"], old.get("cab_key", "")}))
    changes = [f"{f}: من {old.get(f)} الى {doc.get(f)}" for f in LAYERS[layer]["fields"] if str(old.get(f)) != str(doc.get(f))]
    await add_log("update", layer, doc[LAYERS[layer]["id"]], "، ".join(changes)[:1000] or "بدون تغيير", client_ip(request))
    return await db[layer].find_one({"key": doc["key"]}, PROJ)


@api.delete("/layers/{layer}/{item_key}")
async def delete_item(layer: str, item_key: str, request: Request):
    check_layer(layer)
    old = await db[layer].find_one({"key": norm_key(item_key)}, PROJ)
    if not old:
        raise HTTPException(404, "العنصر غير موجود")
    await db[layer].delete_one({"key": old["key"]})
    await add_log("delete", layer, old[LAYERS[layer]["id"]], json.dumps({f: old.get(f) for f in LAYERS[layer]["fields"]}, ensure_ascii=False), client_ip(request))
    return {"ok": True}


@api.post("/import/{layer}")
async def import_layer(layer: str, request: Request, file: UploadFile = File(...)):
    check_layer(layer)
    data = await file.read()
    job_id = await new_job("import", layer, file.filename)
    spawn(run_import(job_id, layer, file.filename, data, client_ip(request)))
    return {"job_id": job_id}


@api.get("/jobs/{job_id}")
async def get_job(job_id: str):
    job = await db.jobs.find_one({"id": job_id}, PROJ)
    if not job:
        raise HTTPException(404, "غير موجود")
    return job


def _csv_line(values) -> str:
    buf = io.StringIO()
    csv.writer(buf).writerow(values)
    return buf.getvalue()


@api.get("/export/{layer}")
async def export_layer(layer: str, format: str = "csv"):
    check_layer(layer)
    fields = LAYERS[layer]["fields"]
    cursor = db[layer].find({}, PROJ).sort("key", 1)

    async def gen_csv():
        yield "\ufeff" + _csv_line(fields)
        async for d in cursor:
            yield _csv_line([d.get(f, "") for f in fields])

    async def gen_geojson():
        yield '{"type":"FeatureCollection","features":['
        first = True
        async for d in cursor:
            props = {f: d.get(f, "") for f in fields if f not in ("lat", "lng")}
            feat = {"type": "Feature", "geometry": {"type": "Point", "coordinates": [d["lng"], d["lat"]]}, "properties": props}
            yield ("" if first else ",") + json.dumps(feat, ensure_ascii=False)
            first = False
        yield "]}"

    if format == "geojson":
        return StreamingResponse(gen_geojson(), media_type="application/geo+json",
                                 headers={"Content-Disposition": f'attachment; filename="{layer}.geojson"'})
    return StreamingResponse(gen_csv(), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": f'attachment; filename="{layer}.csv"'})


@api.get("/orphans")
async def orphans(limit: int = Query(300, ge=1, le=2000)):
    cab_keys = await db.cabinets.distinct("key")
    out = {}
    for layer in ELEMENT_LAYERS:
        filt = {"cab_key": {"$nin": cab_keys}}
        out[layer] = {"count": await db[layer].count_documents(filt),
                      "items": await db[layer].find(filt, PROJ).sort("cab_key", 1).limit(limit).to_list(limit)}
    return out


@api.get("/backup")
async def backup(request: Request):
    await add_log("backup", details="تحميل نسخة احتياطية", ip=client_ip(request))

    async def gen():
        yield '{"version":1,"created_at":' + json.dumps(now().isoformat())
        for layer in LAYERS:
            yield f',"{layer}":['
            first = True
            async for d in db[layer].find({}, PROJ):
                yield ("" if first else ",") + json.dumps({f: d.get(f, "") for f in LAYERS[layer]["fields"]}, ensure_ascii=False)
                first = False
            yield "]"
        yield ',"cables":['
        first = True
        async for d in db.cables.find({}, PROJ):
            yield ("" if first else ",") + json.dumps({f: d.get(f, "") for f in CABLE_FIELDS}, ensure_ascii=False)
            first = False
        yield "]}"

    name = f"fiber_backup_{now().strftime('%Y%m%d_%H%M')}.json"
    return StreamingResponse(gen(), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@api.post("/restore")
async def restore(request: Request, file: UploadFile = File(...)):
    data = await file.read()
    job_id = await new_job("restore", "", file.filename)
    spawn(run_restore(job_id, data, client_ip(request)))
    return {"job_id": job_id}


@api.get("/logs")
async def get_logs(page: int = Query(1, ge=1), limit: int = Query(50, ge=1, le=200)):
    total = await db.logs.count_documents({})
    items = await db.logs.find({}, PROJ).sort("at", -1).skip((page - 1) * limit).limit(limit).to_list(limit)
    return {"total": total, "items": items}


# ---------- Seed ----------
SEED_CABINETS = [
    ("FBG1900", "شارع فلسطين", 33.3460, 44.4300),
    ("FBG1901", "زيونة", 33.3240, 44.4700),
    ("FBG1902", "الكرادة الشرقية", 33.3020, 44.4250),
    ("FBG1903", "شارع المغرب - الاعظمية", 33.3700, 44.3800),
    ("FBG1904", "الوزيرية", 33.3600, 44.3950),
]


async def seed_data():
    if await db.settings.find_one({"_id": "seeded"}) or await db.cabinets.estimated_document_count():
        return
    ts = now().isoformat()
    ops = {layer: [] for layer in LAYERS}
    for ci, (cid, name, lat, lng) in enumerate(SEED_CABINETS):
        ops["cabinets"].append({"cab_id": cid, "name": name, "lat": lat, "lng": lng, "slots": "16", "ring": f"R{ci + 1}",
                                "install_status": "Installed", "activation": "Active", "province": "Rusafa", "notes": "بيانات تجريبية"})
        for j in range(3):
            ops["poles"].append({"pole_id": f"{cid}-P{j + 1}", "pole_no": f"P{j + 1}", "lat": lat + 0.0012 * (j + 1), "lng": lng - 0.0009 * (j + 1),
                                 "cab_id": cid, "status": "Good", "province": "Rusafa"})
        for j in range(4):
            ops["fats"].append({"fat_id": f"{cid}-F{j + 1}", "fat_no": f"F{j + 1}", "lat": lat - 0.0011 * (j + 1), "lng": lng + 0.0008 * (j + 1) - 0.0015 * (j % 2),
                                "cab_id": cid, "slot": str(j // 2 + 1), "port": str(j + 1), "pole_no": f"P{j % 3 + 1}",
                                "status": "In-Active" if j == 3 else "Active", "fat_type": "16 Port"})
        for j in range(2):
            ops["handholes"].append({"hole_id": f"{cid}-H{j + 1}", "hole_no": f"H{j + 1}", "lat": lat + 0.0007 * (j + 1), "lng": lng + 0.0014 * (j + 1),
                                     "cab_id": cid, "type": "Handhole", "subtype": "Type A", "material": "Concrete"})
    for layer, rows in ops.items():
        docs = [{**build_doc(layer, r)[0], "created_at": ts, "updated_at": ts} for r in rows]
        await db[layer].bulk_write([InsertOne(d) for d in docs])
    await db.settings.insert_one({"_id": "seeded", "at": ts})


# ---------- App ----------
app = FastAPI()


@app.middleware("http")
async def https_only(request: Request, call_next):
    if request.headers.get("x-forwarded-proto") == "http":
        return RedirectResponse(str(request.url.replace(scheme="https")), status_code=301)
    response = await call_next(request)
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


app.include_router(auth_router)
app.include_router(public)
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await seed_admin()
    await seed_data()
    for layer in LAYERS:
        await db[layer].update_many({"cabinet_id": {"$exists": False}}, [{"$set": {"cabinet_id": "$cab_key"}}])
    if await db.cabinets.count_documents({"poles_count": {"$exists": False}}, limit=1):
        await refresh_counts()
    app.state.index_task = asyncio.create_task(ensure_indexes())


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
