# ZIP upload containing GeoPackage: unzip job, multi/none gpkg, corrupt zip, NoCRS -> UTM 38N import
# Run serially: pytest /app/backend/tests/test_zip_upload.py -n 0
import io
import os
import time
import zipfile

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
FBG_ZIP = f"{D}/TEST 20240813 FBG7001 Pulling FOC with BOQ v17.zip"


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


def upload_zip(client, path=None, name=None, data=None):
    if data is None:
        with open(path, "rb") as f:
            data = f.read()
    r = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": (name or os.path.basename(path), data, "application/zip")})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["zip"] is True and isinstance(body["job_id"], str)
    return wait_job(client, body["job_id"])


def test_visitor_upload_401():
    with open(FBG_ZIP, "rb") as f:
        r = requests.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("x.zip", f)})
    assert r.status_code == 401


def test_csv_rejected(client):
    r = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("x.csv", b"a,b\n1,2", "text/csv")})
    assert r.status_code == 400


# Single-gpkg zip (+ xlsx/pdf ignored) -> import report same as TEST_Layers.gpkg
def test_fbg_zip_single_and_import(client):
    j = upload_zip(client, FBG_ZIP)
    assert j["status"] == "done", j
    assert j["ignored"] == 2
    assert len(j["gpkg_files"]) == 1
    g = j["gpkg_files"][0]
    assert g["filename"] == "Layers.gpkg" and g["path"] == "FBG7001/Layers.gpkg"
    assert g["size"] == 159744 and len(g["upload_id"]) == 32
    names = {l["name"] for l in g["layers"]}
    assert {"Poles", "FAT_Boxes", "Foc", "Fiber_Cables"} <= names
    mapping = {l["name"]: l["guess"] for l in g["layers"]}
    r = client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": g["upload_id"], "mapping": mapping})
    assert r.status_code == 200, r.text
    imp = wait_job(client, r.json()["job_id"])
    assert imp["status"] == "done", imp
    rep = imp["report"]
    assert rep["cabinets_total"] == 2 and rep["unknown_total"] == 2
    assert rep["dropped"]["duplicates"] == 2 and rep["dropped"]["invalid_coords"] == 1
    assert {c["cabinet_id"] for c in rep["per_cabinet"]} == {"FBG7001", "FBG7002"}


# Two gpkg -> list; NoCRS import assumes UTM 38N
def test_two_zip_and_nocrs(client):
    j = upload_zip(client, f"{D}/TEST_two.zip")
    assert j["status"] == "done", j
    files = {f["filename"]: f for f in j["gpkg_files"]}
    assert set(files) == {"Layers.gpkg", "NoCRS.gpkg"}
    assert j["ignored"] == 0
    nc = files["NoCRS.gpkg"]
    assert [l["name"] for l in nc["layers"]] == ["Poles"]
    # NOTE: sample generator bug - TEST_NoCRS.gpkg actually has srs 32638; true no-CRS tested below
    r = client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": nc["upload_id"], "mapping": {"Poles": "poles"}})
    imp = wait_job(client, r.json()["job_id"])
    assert imp["status"] == "done", imp
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7005/full").json()
    assert len(d["poles"]) == 2
    p = sorted(d["poles"], key=lambda x: x["key"])[0]
    assert abs(float(p["lat"]) - 33.345) < 1e-3 and abs(float(p["lng"]) - 44.40) < 1e-3


def test_none_zip(client):
    j = upload_zip(client, f"{D}/TEST_none.zip")
    assert j["status"] == "failed"
    assert j["message"] == "هذا الـ ZIP لا يحتوي على ملف gpkg، يوجد بداخله: BOQ.xlsx، Report.pdf"


def test_corrupt_zip(client):
    j = upload_zip(client, name="TEST_bad.zip", data=b"PK\x03\x04garbage not a zip")
    assert j["status"] == "failed"
    assert j["message"] == "ملف ZIP تالف او غير صالح"


def test_macosx_and_dir_ignored(client):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("__MACOSX/._x.gpkg", b"junk")
        z.writestr("dir/._y.gpkg", b"junk")
        z.writestr("dir/readme.txt", b"hi")
    j = upload_zip(client, name="TEST_mac.zip", data=buf.getvalue())
    assert j["status"] == "failed" and "readme.txt" in j["message"]


def test_direct_gpkg_still_works(client):
    with open(f"{D}/TEST_Layers.gpkg", "rb") as f:
        r = client.post(f"{BASE_URL}/api/gpkg/upload", files={"file": ("TEST_Layers.gpkg", f)})
    assert r.status_code == 200
    body = r.json()
    assert "zip" not in body and len(body["upload_id"]) == 32 and body["layers"]


def _true_nocrs_zip() -> bytes:
    import tempfile
    import geopandas as gpd
    from shapely.geometry import Point
    pts = gpd.GeoSeries([Point(44.40, 33.345), Point(44.401, 33.346)], crs=4326).to_crs(32638)
    g = gpd.GeoDataFrame({"Name": ["TEST_FBG7006-P1", "TEST_FBG7006-P2"]}, geometry=[Point(p.x, p.y) for p in pts], crs=None)
    with tempfile.TemporaryDirectory() as d:
        g.to_file(f"{d}/TrueNoCRS.gpkg", layer="Poles", driver="GPKG")
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.write(f"{d}/TrueNoCRS.gpkg", "TrueNoCRS.gpkg")
            z.writestr("BOQ.xlsx", b"x")
    return buf.getvalue()


# True CRS-less gpkg (srs_id 0) -> crs "" and UTM 38N assumed
def test_true_nocrs_zip(client):
    j = upload_zip(client, name="TEST_truenocrs.zip", data=_true_nocrs_zip())
    assert j["status"] == "done", j
    g = j["gpkg_files"][0]
    assert g["layers"][0]["crs"] == ""
    r = client.post(f"{BASE_URL}/api/gpkg/import", json={"upload_id": g["upload_id"], "mapping": {"Poles": "poles"}})
    imp = wait_job(client, r.json()["job_id"])
    assert imp["status"] == "done", imp
    d = requests.get(f"{BASE_URL}/api/cabinets/FBG7006/full").json()
    assert len(d["poles"]) == 2
    p = sorted(d["poles"], key=lambda x: x["key"])[0]
    assert abs(float(p["lat"]) - 33.345) < 1e-3 and abs(float(p["lng"]) - 44.40) < 1e-3
