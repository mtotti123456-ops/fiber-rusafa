# GPKG import (upload/layers, import job report, UTM->WGS84, public cabinets list/full, orphans, auth)
# Run serially: pytest /app/backend/tests/test_gpkg_import.py -n 0
import os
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
SAMPLE = "/app/tests/samples/TEST_Layers.gpkg"


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return s


@pytest.fixture(scope="module")
def upload(client):
    with open(SAMPLE, "rb") as f:
        r = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("TEST_Layers.gpkg", f, "application/octet-stream")})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="module")
def job(client, upload):
    mapping = {l["name"]: l["guess"] for l in upload["layers"]}
    r = client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": upload["upload_id"], "mapping": mapping})
    assert r.status_code == 200, r.text
    jid = r.json()["job_id"]
    for _ in range(120):
        j = client.get(f"{BASE_URL}/api/jobs/{jid}").json()
        if j["status"] in ("done", "failed"):
            return j
        time.sleep(0.5)
    pytest.fail("job timeout")


# Auth guard
def test_upload_requires_auth():
    with open(SAMPLE, "rb") as f:
        r = requests.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("TEST_Layers.gpkg", f)})
    assert r.status_code == 401
    r = requests.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": "a" * 32, "mapping": {"x": "poles"}})
    assert r.status_code == 401
    assert requests.get(f"{BASE_URL}/api/orphans").status_code == 401


def test_upload_rejects_non_gpkg(client):
    r = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("x.csv", b"a,b\n1,2", "text/csv")})
    assert r.status_code == 400
    r = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("bad.gpkg", b"not a gpkg", "application/octet-stream")})
    assert r.status_code == 400


def test_import_bad_ids(client):
    assert client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": "../x", "mapping": {"a": "poles"}}).status_code == 400
    assert client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": "0" * 32, "mapping": {"a": "poles"}}).status_code == 404


# Upload -> layers listing
def test_upload_layers(upload):
    assert len(upload["upload_id"]) == 32
    layers = {l["name"]: l for l in upload["layers"]}
    exp = {"Poles": ("Point", 7, "poles"), "FAT_Boxes": (None, 3, "fats"), "Foc": (None, 2, "handholes"), "Fiber_Cables": ("LineString", 1, "cables")}
    for name, (gt, cnt, guess) in exp.items():
        assert name in layers
        assert layers[name]["count"] == cnt
        assert layers[name]["guess"] == guess
        if gt:
            assert gt in layers[name]["geometry_type"]
        assert "32638" in layers[name]["crs"]


# Import job report
def test_job_report(job):
    assert job["status"] == "done", job
    rep = job["report"]
    assert rep["cabinets_total"] == 2
    assert rep["auto_created"] == 2
    assert rep["unknown_total"] == 2
    assert rep["dropped"] == {"errors": 0, "invalid_coords": 1, "duplicates": 2}
    per = {c["cabinet_id"]: c for c in rep["per_cabinet"]}
    assert set(per) == {"FBG7001", "FBG7002"}
    assert per["FBG7001"]["poles"] == 3 and per["FBG7001"]["fats"] == 2
    assert per["FBG7001"]["handholes"] == 1 and per["FBG7001"]["cables"] == 1
    assert per["FBG7002"]["poles"] == 1
    lr = {l["layer"]: l for l in job["layers_report"]}
    assert lr["Poles"]["rows"] == 7 and lr["Poles"]["kept"] == 5
    assert lr["Poles"]["invalid_coords"] == 1 and lr["Poles"]["duplicates"] == 1 and lr["Poles"]["unknown"] == 1
    assert lr["FAT_Boxes"]["duplicates"] == 1 and lr["FAT_Boxes"]["kept"] == 2
    assert lr["Foc"]["unknown"] == 1
    assert lr["Fiber_Cables"]["kept"] == 1
    assert job["processed"] == job["total"]


# Public list + full (UTM -> WGS84)
def test_public_list(job):
    r = requests.get(f"{BASE_URL}/api/cabinets/list", params={"q": "7001"})
    assert r.status_code == 200
    items = r.json()["items"]
    c = next(i for i in items if i["key"] == "FBG7001")
    assert (c["poles_count"], c["fats_count"], c["handholes_count"]) == (3, 2, 1)
    r = requests.get(f"{BASE_URL}/api/cabinets/list", params={"q": "fbg 1900"})
    assert [i["key"] for i in r.json()["items"]] == ["FBG1900"]


def test_public_full(job):
    r = requests.get(f"{BASE_URL}/api/cabinets/FBG7001/full")
    assert r.status_code == 200
    d = r.json()
    assert len(d["poles"]) == 3 and len(d["fats"]) == 2 and len(d["handholes"]) == 1
    assert len(d["cables"]) == 1 and len(d["cables"][0]["lines"][0]) == 3
    p1 = next(p for p in d["poles"] if "P1" in p["pole_id"])
    assert abs(float(p1["lat"]) - 33.34) < 1e-4 and abs(float(p1["lng"]) - 44.40) < 1e-4
    assert "_id" not in d["cabinet"]
    fat_nos = sorted(f["fat_no"] for f in d["fats"])
    assert fat_nos == ["F1", "F2"]


def test_orphans(client, job):
    d = client.get(f"{BASE_URL}/api/orphans").json()
    poles = [p["pole_id"] for p in d["poles"]["items"]]
    holes = [h["hole_id"] for h in d["handholes"]["items"]]
    assert any("P99" in p for p in poles)
    assert any("HH2" in h for h in holes)


# Re-import is idempotent (updates, no new rows)
def test_reimport_updates(client):
    with open(SAMPLE, "rb") as f:
        up = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("TEST_Layers.gpkg", f)}).json()
    mapping = {l["name"]: l["guess"] for l in up["layers"]}
    jid = client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": up["upload_id"], "mapping": mapping}).json()["job_id"]
    for _ in range(120):
        j = client.get(f"{BASE_URL}/api/jobs/{jid}").json()
        if j["status"] in ("done", "failed"):
            break
        time.sleep(0.5)
    assert j["status"] == "done"
    assert j["added"] == 0 and j["updated"] == j["total"]
    assert j["report"]["auto_created"] == 0
