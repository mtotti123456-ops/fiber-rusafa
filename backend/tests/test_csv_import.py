# CSV project import (POST /api/project/import-csv) + ZIP import regression. Run serially: pytest -n 0
# Creates TEST cabinets FBG7777 / FBG7778 / FBG7059 and removes them (and their elements) at the end.
import os
import subprocess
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
D = "/app/tests/samples"
CREATED_CABS = set()


def read(p):
    with open(p, "rb") as f:
        return f.read()


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    yield s
    # cleanup: only cabinets created by this module
    for cab in CREATED_CABS:
        full = s.get(f"{BASE_URL}/api/cabinets/{cab}/full")
        if full.status_code != 200:
            continue
        d = full.json()
        for layer in ["fats", "handholes", "poles", "cables"]:
            for it in d.get(layer) or []:
                s.delete(f"{BASE_URL}/api/layers/{layer}/{it['key']}")
        s.delete(f"{BASE_URL}/api/layers/cabinets/{d['cabinet']['key']}")
    # cables/projects have no delete API: remove by exact cab_key of cabinets this module created
    try:
        from dotenv import dotenv_values
        from pymongo import MongoClient
        env = dotenv_values("/app/backend/.env")
        db = MongoClient(env["MONGO_URL"])[env["DB_NAME"]]
        for cab in CREATED_CABS:
            db.cables.delete_many({"cab_key": cab})
            db.projects.delete_many({"cab_key": cab})
    except Exception as exc:  # noqa: BLE001
        print("mongo cleanup skipped", exc)


def wait_job(s, jid, n=120):
    for _ in range(n):
        j = s.get(f"{BASE_URL}/api/jobs/{jid}").json()
        if j.get("status") in ("done", "failed"):
            return j
        time.sleep(0.5)
    raise AssertionError("job timeout")


def post_csv(s, files):
    return s.post(f"{BASE_URL}/api/project/import-csv", files=[("files", (n, b, "text/csv")) for n, b in files])


# ---- auth / validation ----
def test_csv_requires_admin():
    r = requests.post(f"{BASE_URL}/api/project/import-csv", files=[("files", ("fats.csv", b"a\n1", "text/csv"))])
    assert r.status_code == 401


def test_bad_filename_400(client):
    r = post_csv(client, [("other.csv", read(f"{D}/other.csv"))])
    assert r.status_code == 400
    assert "other.csv" in r.json()["detail"]


def test_non_csv_ext_400(client):
    r = post_csv(client, [("fats.xlsx", b"x")])
    assert r.status_code == 400


def test_no_files_422(client):
    r = client.post(f"{BASE_URL}/api/project/import-csv")
    assert r.status_code in (400, 422)


# ---- main flow: both sample files ----
def test_import_two_files(client):
    r = post_csv(client, [("FBG7777_Foc.csv", read(f"{D}/FBG7777_Foc.csv")), ("fats.csv", read(f"{D}/fats.csv"))])
    assert r.status_code == 200
    CREATED_CABS.add("FBG7777")
    j = wait_job(client, r.json()["job_id"])
    assert j["kind"] == "csv" and j["status"] == "done", j
    assert j["cabinet"] == "FBG7777" and j["cabinets"] == ["FBG7777"]
    rep = {x["kind"]: x for x in j["csv_report"]}
    assert rep["handholes"]["rows"] == 3 and rep["handholes"]["kept"] == 3
    assert rep["fats"]["rows"] == 3 and rep["fats"]["kept"] == 2 and rep["fats"]["invalid_coords"] == 1
    assert j["message"]


def test_full_after_import(client):
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7777/full").json()
    assert d["counts"]["handholes"] == 3 and d["counts"]["fats"] == 2
    ids = sorted(h["hole_id"] for h in d["handholes"])
    assert ids == ["H1", "H2", "H3"]
    assert all(h["type"] == "Foc" for h in d["handholes"])
    assert sorted(f["fat_id"] for f in d["fats"]) == ["F7777-1", "F7777-2"]
    cab = d["cabinet"]
    assert 33.34 < cab["lat"] < 33.342 and 44.44 < cab["lng"] < 44.442  # centroid
    assert "_id" not in cab


def test_reimport_idempotent(client):
    r = post_csv(client, [("fats.csv", read(f"{D}/fats.csv"))])
    j = wait_job(client, r.json()["job_id"])
    assert j["status"] == "done"
    assert "تحدث 2" in j["message"]
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7777/full").json()
    assert d["counts"]["fats"] == 2


# ---- aliases: x/y, cabinet_id, fdt, no id column ----
def test_aliases_xy_and_fdt(client):
    csv = b"Name,y,x,fdt\nTEST_A1,33.3420,44.4420,FBG-7778\n,33.3421,44.4421,FBG7778\n"
    r = post_csv(client, [("TEST_hh.csv", csv)])
    assert r.status_code == 200
    CREATED_CABS.add("FBG7778")
    j = wait_job(client, r.json()["job_id"])
    assert j["status"] == "done", j
    assert j["cabinet"] == "FBG7778"
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7778/full").json()
    assert d["counts"]["handholes"] == 2, d["counts"]


def test_cabinet_id_lat_lon_alias(client):
    csv = b"fat_id,Latitude,Longitude,cabinet_id\nTEST_FX1,33.3422,44.4422,FBG7778\n"
    j = wait_job(client, post_csv(client, [("TEST_fat_list.csv", csv)]).json()["job_id"])
    assert j["status"] == "done", j
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7778/full").json()
    assert d["counts"]["fats"] == 1


def test_rows_without_cab_warning(client):
    csv = b"fat_id,lat,lng\nTEST_NC1,33.3422,44.4422\n"
    j = wait_job(client, post_csv(client, [("fats_nocab.csv", csv)]).json()["job_id"])
    assert j["status"] == "done"
    assert j["cabinets"] == [] and j.get("cabinet") is None
    assert any("cab_id" in w for w in j.get("warnings") or [])


# ---- ZIP regression ----
def test_zip_import_regression(client):
    subprocess.run(["python3", f"{D}/make_project_zip.py"], check=True, capture_output=True)
    zp = f"{D}/TEST 20240813 FBG7059 Pulling FOC with BOQ v17.zip"
    r = client.post(f"{BASE_URL}/api/project/import", files={"file": (os.path.basename(zp), read(zp), "application/zip")})
    assert r.status_code == 200, r.text
    CREATED_CABS.add("FBG7059")
    j = wait_job(client, r.json()["job_id"], 240)
    assert j["status"] == "done", j
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7059/full").json()
    assert d["counts"]["poles"] == 12 and d["counts"]["fats"] == 2
    assert d["project"] and d["project"].get("boq")


def test_zip_csv_rejected_on_zip_endpoint(client):
    r = client.post(f"{BASE_URL}/api/project/import", files={"file": ("x.csv", b"a,b\n1,2", "text/csv")})
    assert r.status_code == 400
