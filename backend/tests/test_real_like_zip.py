# Real-like customer ZIP (FAT/Passive_Cabinet/FDT_Holes/FDT_Closure/FDT_Excavation/Pulling_FOC, no pole layer, no CRS)
# Run serially: pytest /app/backend/tests/test_real_like_zip.py -n 0
import os
import re
import time

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
PIN = "11223344"
ZIP = "/app/tests/samples/TEST 20240813 FBG9059 Pulling FOC with BOQ v17.zip"
CAB = "FBG9059"


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return s


def do_import(client):
    with open(ZIP, "rb") as f:
        r = client.post(f"{BASE_URL}/api/project/import", files={"file": (os.path.basename(ZIP), f.read(), "application/zip")})
    assert r.status_code == 200, r.text
    jid = r.json()["job_id"]
    for _ in range(240):
        j = client.get(f"{BASE_URL}/api/jobs/{jid}").json()
        if j["status"] in ("done", "failed"):
            return j
        time.sleep(0.5)
    pytest.fail("job timeout")


def full():
    r = requests.get(f"{BASE_URL}/api/cabinets/{CAB}/full")
    assert r.status_code == 200, r.text
    return r.json()


# --- access
def test_visitor_import_401():
    r = requests.post(f"{BASE_URL}/api/project/import", files={"file": ("x.zip", b"PK", "application/zip")})
    assert r.status_code == 401


# --- import job
def test_import_job(client):
    j = do_import(client)
    assert j["status"] == "done", j
    assert j["cabinet"] == CAB
    assert j["message"] == f"تم اضافة الكابينة {CAB} بنجاح"
    s = j["summary"]
    assert s["poles"] == 48 and s["fats"] == 48 and s["handholes"] == 30, s
    assert s["cable_length_m"] > 100


# --- cabinet full payload
def test_full_counts_and_cab_ids():
    d = full()
    assert len(d["poles"]) == 48
    assert len(d["fats"]) == 48
    assert len(d["handholes"]) == 30
    assert len(d["cables"]) > 0
    for kind in ("poles", "fats", "handholes", "cables"):
        for it in d[kind]:
            assert it.get("cab_id") == CAB, (kind, it.get("cab_id"))
            assert it.get("cab_key") == CAB, (kind, it.get("cab_key"))


def test_full_cabinet_fields():
    c = full()["cabinet"]
    assert str(c["slots"]) == "32"
    assert c["ring"] == "R7"
    assert c["install_status"] == "Installed"
    assert c["province"] == "Rusafa"
    assert 33 < float(c["lat"]) < 34 and 44 < float(c["lng"]) < 45


def test_full_poles_and_closure():
    d = full()
    nos = sorted(int(p["pole_no"]) for p in d["poles"])
    assert nos == list(range(1, 49))
    assert all(33 < p["lat"] < 34 and 44 < p["lng"] < 45 for p in d["poles"])
    assert any((h.get("type") or "") == "Closure" for h in d["handholes"])


def test_full_project_boq():
    d = full()
    p = d["project"]
    assert p and "_id" not in p
    assert p["boq"]["cable_length_m"] == 2300
    assert p["summary"]["cable_length_m"] > 100


# --- no fake cabinets
def test_no_fake_cabinets(client):
    r = client.get(f"{BASE_URL}/api/cabinets/list")
    assert r.status_code == 200
    data = r.json()
    items = data if isinstance(data, list) else data.get("items") or data.get("cabinets") or []
    ids = [i.get("cab_id") or i.get("key") if isinstance(i, dict) else i for i in items]
    fakes = [x for x in ids if x and re.match(r"^[A-Z]+\d+-FBG9059$", str(x))]
    assert not fakes, fakes
    assert CAB in ids


# --- idempotent re-import
def test_reimport_same_counts(client):
    j = do_import(client)
    assert j["status"] == "done"
    d = full()
    assert (len(d["poles"]), len(d["fats"]), len(d["handholes"])) == (48, 48, 30)


def test_search_single(client):
    r = requests.get(f"{BASE_URL}/api/cabinets/search", params={"q": CAB})
    assert r.status_code == 200
