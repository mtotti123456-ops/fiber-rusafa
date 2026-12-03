# One-click project import: POST /api/project/import, auto-detect layers, BOQ, warnings, idempotency
# Run serially: pytest /app/backend/tests/test_project_import.py -n 0
import io
import os
import shutil
import sqlite3
import time
import zipfile

import pyogrio
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
PIN = "11223344"
D = "/app/tests/samples"
ZIP = f"{D}/TEST 20240813 FBG7059 Pulling FOC with BOQ v17.zip"
GOOD_GPKG = f"{D}/TEST_FBG7059.gpkg"


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return s


def wait_job(client, jid, n=240):
    for _ in range(n):
        j = client.get(f"{BASE_URL}/api/jobs/{jid}").json()
        if j["status"] in ("done", "failed"):
            return j
        time.sleep(0.5)
    pytest.fail("job timeout")


def import_project(client, name, data):
    r = client.post(f"{BASE_URL}/api/project/import", files={"file": (name, data, "application/zip")})
    assert r.status_code == 200, r.text
    jid = r.json()["job_id"]
    assert isinstance(jid, str) and jid
    return wait_job(client, jid)


def read(p):
    with open(p, "rb") as f:
        return f.read()


def bad_layer_gpkg() -> bytes:
    """Good FBG7059 gpkg plus a Bad_FAT layer whose geometry column is renamed (lists OK, read fails)."""
    dst = "/tmp/TEST_badlayer.gpkg"
    shutil.copy(GOOD_GPKG, dst)
    gdf = pyogrio.read_dataframe(GOOD_GPKG, layer="FAT")
    pyogrio.write_dataframe(gdf, dst, layer="Bad_FAT", driver="GPKG")
    con = sqlite3.connect(dst)
    con.execute("ALTER TABLE Bad_FAT RENAME COLUMN geom TO geomx")
    con.commit()
    con.close()
    return read(dst)


def make_zip(files: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for n, b in files.items():
            z.writestr(n, b)
    return buf.getvalue()


# --- access & validation
def test_visitor_401():
    r = requests.post(f"{BASE_URL}/api/project/import", files={"file": ("x.zip", b"PK", "application/zip")})
    assert r.status_code == 401


def test_csv_400(client):
    r = client.post(f"{BASE_URL}/api/project/import", files={"file": ("x.csv", b"a,b\n1,2", "text/csv")})
    assert r.status_code == 400
    assert "zip" in r.json()["detail"].lower()


# --- happy path
def test_import_sample_zip(client):
    j = import_project(client, os.path.basename(ZIP), read(ZIP))
    assert j["status"] == "done", j
    assert j["cabinet"] == "FBG7059"
    assert j["summary"].get("poles") == 12
    assert j["summary"].get("fats") == 2
    assert j["summary"].get("cables") == 1
    assert j["message"] == "تم" and j["pct"] == 100
    assert not j.get("warnings")


def test_full_has_project_boq(client):
    r = requests.get(f"{BASE_URL}/api/cabinets/FBG7059/full")
    assert r.status_code == 200
    d = r.json()
    assert len(d["poles"]) == 12
    nos = sorted(int(p["pole_no"]) for p in d["poles"])
    assert nos == [1, 2, 4, 7, 8, 9, 16, 18, 20, 22, 23, 24]
    assert len(d["fats"]) == 2
    assert len(d["cables"]) == 1 and len(d["cables"][0]["lines"][0]) == 12
    p = d["project"]
    assert p and "_id" not in p
    assert p["boq"]["cable_length_m"] == 1250
    assert p["boq"]["poles_qty"] == 12
    assert len(p["boq"]["materials"]) == 4
    # UTM->WGS84 sanity (Rusafa/Baghdad)
    assert all(33 < pl["lat"] < 34 and 44 < pl["lng"] < 45 for pl in d["poles"])


def test_reimport_idempotent(client):
    j = import_project(client, os.path.basename(ZIP), read(ZIP))
    assert j["status"] == "done" and j["summary"]["poles"] == 12
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7059/full").json()
    assert len(d["poles"]) == 12 and len(d["fats"]) == 2 and len(d["cables"]) == 1


# --- error resilience
def test_corrupt_layer_skipped(client):
    data = make_zip({"FBG7058/Layers.gpkg": bad_layer_gpkg()})
    j = import_project(client, "TEST 20240813 FBG7058 Pulling FOC.zip", data)
    assert j["status"] == "done", j
    assert j["cabinet"] == "FBG7058"
    assert j["summary"]["poles"] == 12
    assert any("Bad_FAT" in w and "صار خطأ" in w for w in j["warnings"]), j["warnings"]


def test_corrupt_second_gpkg_skipped(client):
    data = make_zip({"a/Good.gpkg": read(GOOD_GPKG), "a/Broken.gpkg": b"not a sqlite file" * 100})
    j = import_project(client, "TEST 20240813 FBG7057 Pulling FOC.zip", data)
    assert j["status"] == "done", j
    assert j["cabinet"] == "FBG7057"
    assert j["summary"]["poles"] == 12
    assert any("Broken.gpkg" in w and "صار خطأ" in w for w in j["warnings"]), j["warnings"]


def test_zip_without_gpkg_failed(client):
    j = import_project(client, "TEST_none.zip", read(f"{D}/TEST_none.zip"))
    assert j["status"] == "failed"
    assert "gpkg" in j["message"]
    names = [i.filename.rsplit("/", 1)[-1] for i in zipfile.ZipFile(f"{D}/TEST_none.zip").infolist() if not i.is_dir()]
    assert any(n in j["message"] for n in names), j["message"]


def test_bad_zip_failed(client):
    j = import_project(client, "TEST_FBG7056_bad.zip", b"garbage not zip")
    assert j["status"] == "failed"
    assert "ZIP" in j["message"]
