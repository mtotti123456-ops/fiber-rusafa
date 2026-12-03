import os
import time

import requests

BASE = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL=")][0]
s = requests.Session()
assert s.post(f"{BASE}/api/auth/login", json={"pin": "11223344"}).status_code == 200
t0 = time.time()
up = s.post(f"{BASE}/api/gpkg/upload", files={"file": ("TEST_perf.gpkg", open("/tmp/TEST_perf.gpkg", "rb"))})
print("upload", up.status_code, round(time.time() - t0, 1), os.path.getsize("/tmp/TEST_perf.gpkg"))
up = up.json()
print([(l["name"], l["count"], l["guess"]) for l in up["layers"]])
jid = s.post(f"{BASE}/api/gpkg/import", json={"upload_id": up["upload_id"], "mapping": {l["name"]: l["guess"] for l in up["layers"]}}).json()["job_id"]
seen = []
while True:
    j = s.get(f"{BASE}/api/jobs/{jid}").json()
    seen.append((j["phase"], j["processed"], j["total"]))
    if j["status"] in ("done", "failed"):
        break
    time.sleep(0.5)
print("job", j["status"], round(time.time() - t0, 1), j.get("message"))
print("progress samples", seen[:: max(1, len(seen) // 10)])
r = j.get("report", {})
print({k: r.get(k) for k in ("cabinets_total", "auto_created", "unknown_total", "dropped")})
pc = r.get("per_cabinet", [])
print(len(pc), pc[:2], all(c["poles"] == 100 and c["fats"] == 10 for c in pc))
t = time.time()
l = requests.get(f"{BASE}/api/cabinets/list", params={"q": "9150"}).json()
print("list", l["items"][:1], round(time.time() - t, 2))
t = time.time()
f = requests.get(f"{BASE}/api/cabinets/FBG9150/full").json()
print("full", len(f["poles"]), len(f["fats"]), round(time.time() - t, 2))
