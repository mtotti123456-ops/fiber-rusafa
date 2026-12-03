import math
import os
import re
import sys
from datetime import datetime, timezone

from pymongo import MongoClient, UpdateOne

sys.path.insert(0, "/app/backend")
import gpkg  # noqa: E402

CAB = "FBG2059"
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
rx = re.compile(f"^.+-{CAB}$")
link = {"cab_id": CAB, "cab_key": CAB, "cabinet_id": CAB}
ts = datetime.now(timezone.utc).isoformat()


def hav(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b[1] - a[1]) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


ops = []
for f in db.fats.find({"cab_key": {"$in": [CAB, rx]}}):
    no = gpkg.last_segment(gpkg.strip_cab(f["cab_id"]) or gpkg.strip_cab(f["fat_id"]) or f["fat_id"])
    ops.append(UpdateOne({"_id": f["_id"]}, {"$set": {**link, "fat_no": no, "updated_at": ts}}))
if ops:
    db.fats.bulk_write(ops)
ops = []
for h in db.handholes.find({"cab_key": {"$in": [CAB, rx]}}):
    no = gpkg.last_segment(gpkg.strip_cab(h["hole_id"]) or h["hole_id"])
    ops.append(UpdateOne({"_id": h["_id"]}, {"$set": {**link, "hole_no": no, "updated_at": ts}}))
if ops:
    db.handholes.bulk_write(ops)
db.cables.update_many({"cab_key": rx}, {"$set": {**link, "updated_at": ts}})

poles, seen = [], set()
for f in db.fats.find({"cab_key": CAB}):
    no = f.get("pole_no") or gpkg.trailing_no(f["fat_no"])
    key = f"{CAB}-P{no}".upper()
    if key in seen:
        continue
    seen.add(key)
    poles.append(UpdateOne({"key": key}, {"$set": {"pole_id": f"{CAB}-P{no}", "pole_no": no, "lat": f["lat"], "lng": f["lng"], **link,
                                                   "status": f.get("status") or "", "province": "Rusafa", "key": key, "updated_at": ts},
                                          "$setOnInsert": {"created_at": ts}}, upsert=True))
if poles:
    db.poles.bulk_write(poles)

fake = db.cabinets.delete_many({"key": rx, "notes": {"$regex": "^انشئت تلقائياً"}}).deleted_count
cab = db.cabinets.find_one({"key": CAB})
sets = {f: "غير محدد" for f in ("slots", "ring", "install_status", "activation") if not cab.get(f)}
if not cab.get("province"):
    sets["province"] = "Rusafa"
counts = {f"{l}_count": db[l].count_documents({"cab_key": CAB}) for l in ("poles", "fats", "handholes")}
db.cabinets.update_one({"key": CAB}, {"$set": {**sets, **counts}})
length = sum(hav(a, b) for c in db.cables.find({"cab_key": CAB}) for ln in c.get("lines") or [] for a, b in zip(ln, ln[1:]))
summary = {"cabinets": 1, "poles": counts["poles_count"], "fats": counts["fats_count"], "handholes": counts["handholes_count"],
           "cables": db.cables.count_documents({"cab_key": CAB}), "cable_length_m": round(length, 1)}
db.projects.update_one({"cab_key": CAB}, {"$set": {"summary": summary}})
print("fake cabinets removed:", fake, "summary:", summary, "cabinets left:", db.cabinets.count_documents({}))
print("leftover wrong links:", sum(db[l].count_documents({"cab_key": rx}) for l in ("poles", "fats", "handholes", "cables")))
