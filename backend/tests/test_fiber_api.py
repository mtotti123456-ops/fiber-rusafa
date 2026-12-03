# Fiber Rusafa cabinets API regression tests (auth, search, CRUD, import, export, orphans, backup/restore, pin)
# Run serially: pytest /app/backend/tests/test_fiber_api.py -n 0
import io
import json
import os
import time

import pandas as pd
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
PIN = "193746"
SAMPLE = "/app/tests/samples/fats_test.csv"


def login(pin=PIN):
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": pin})
    return s, r


@pytest.fixture(scope="module")
def client():
    s, r = login()
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code} {r.text}")
    return s


def wait_job(s, job_id, timeout=30):
    for _ in range(timeout * 2):
        j = s.get(f"{BASE_URL}/api/jobs/{job_id}").json()
        if j["status"] in ("done", "failed"):
            return j
        time.sleep(0.5)
    raise AssertionError("job timeout")


def cleanup(s):
    for layer, key in [("fats", "TEST_F1"), ("fats", "TEST_F4"), ("fats", "TEST_G1"), ("fats", "TEST_X1"),
                       ("poles", "TEST_P1"), ("cabinets", "TEST_CAB1"), ("handholes", "TEST_H1"),
                       ("handholes", "TEST_H1B"), ("fats", "TEST_FAT1"), ("handholes", "TEST_GH1")]:
        s.delete(f"{BASE_URL}/api/layers/{layer}/{key}")


# ---- Auth: unauthenticated 401 ----
class TestUnauth:
    @pytest.mark.parametrize("method,path", [
        ("get", "/api/stats"), ("get", "/api/cabinets/search?q=fbg"), ("get", "/api/layers/cabinets"),
        ("get", "/api/export/poles"), ("get", "/api/backup"), ("get", "/api/orphans"), ("get", "/api/logs"),
        ("get", "/api/auth/me"), ("get", "/api/cabinets/FBG1900/full"), ("post", "/api/layers/poles"),
        ("delete", "/api/layers/poles/FBG1900-P1"), ("post", "/api/auth/change-pin"),
        ("get", "/api/jobs/x"),
    ])
    def test_401(self, method, path):
        r = getattr(requests, method)(f"{BASE_URL}{path}", json={})
        assert r.status_code == 401, f"{path} -> {r.status_code}"

    def test_bad_token_401(self):
        r = requests.get(f"{BASE_URL}/api/stats", cookies={"fiber_session": "abc.def.ghi"})
        assert r.status_code == 401


# ---- Auth: login ----
class TestLogin:
    def test_wrong_pin_remaining(self):
        s, r = login("000000")
        assert r.status_code == 401
        assert r.json()["detail"]["remaining"] == 4
        s, r = login()  # reset counter
        assert r.status_code == 200

    def test_login_cookie(self):
        s, r = login()
        assert r.status_code == 200 and r.json()["ok"] is True
        sc = r.headers.get("set-cookie", "").lower()
        assert "fiber_session=" in sc and "httponly" in sc and "secure" in sc  # preview ingress rewrites samesite to none
        assert s.get(f"{BASE_URL}/api/auth/me").status_code == 200

    def test_long_pin_no_500(self):
        s, r = login("1" * 200)
        assert r.status_code != 500, "long pin caused 500"
        login()


# ---- Search / cabinet ----
class TestSearch:
    @pytest.mark.parametrize("q", ["fbg 1900", "Fbg1900", "FBG19", " f b g 1 9 0 0 "])
    def test_search(self, client, q):
        r = client.get(f"{BASE_URL}/api/cabinets/search", params={"q": q})
        assert r.status_code == 200
        assert "FBG1900" in [c["cab_id"] for c in r.json()]

    def test_full(self, client):
        d = client.get(f"{BASE_URL}/api/cabinets/fbg 1900/full").json()
        assert d["cabinet"]["cab_id"] == "FBG1900"
        assert len(d["poles"]) == 3 and len(d["fats"]) == 4 and len(d["handholes"]) == 2
        assert sum(1 for f in d["fats"] if f["status"] == "In-Active") == 1

    def test_full_404(self, client):
        assert client.get(f"{BASE_URL}/api/cabinets/NOPE999/full").status_code == 404

    def test_stats(self, client):
        d = client.get(f"{BASE_URL}/api/stats").json()
        assert d["cabinets"] >= 5


# ---- CRUD ----
class TestCRUD:
    def test_crud_all_layers(self, client):
        items = {
            "cabinets": {"cab_id": "TEST_CAB1", "name": "TEST", "lat": 33.3, "lng": 44.4},
            "poles": {"pole_id": "TEST_P1", "pole_no": "P9", "lat": 33.3, "lng": 44.4, "cab_id": "TEST_CAB1"},
            "fats": {"fat_id": "TEST_FAT1", "fat_no": "F9", "lat": 33.3, "lng": 44.4, "cab_id": "TEST_CAB1", "status": "Active"},
            "handholes": {"hole_id": "TEST_H1", "hole_no": "H9", "lat": 33.3, "lng": 44.4, "cab_id": "TEST_CAB1"},
        }
        idf = {"cabinets": "cab_id", "poles": "pole_id", "fats": "fat_id", "handholes": "hole_id"}
        try:
            for layer, body in items.items():
                r = client.post(f"{BASE_URL}/api/layers/{layer}", json=body)
                assert r.status_code == 200, r.text
                assert r.json()[idf[layer]] == body[idf[layer]] and "_id" not in r.json()
                assert client.post(f"{BASE_URL}/api/layers/{layer}", json=body).status_code == 409
                bad = {**body, idf[layer]: "TEST_BAD", "lat": 40}
                assert client.post(f"{BASE_URL}/api/layers/{layer}", json=bad).status_code == 400
                lst = client.get(f"{BASE_URL}/api/layers/{layer}", params={"q": body[idf[layer]]}).json()
                assert lst["total"] >= 1
                upd = {**body, "lat": 33.31}
                r = client.put(f"{BASE_URL}/api/layers/{layer}/{body[idf[layer]]}", json=upd)
                assert r.status_code == 200 and r.json()["lat"] == 33.31
                assert client.put(f"{BASE_URL}/api/layers/{layer}/{body[idf[layer]]}", json={**body, "lng": 45}).status_code == 400
            full = client.get(f"{BASE_URL}/api/cabinets/TEST_CAB1/full").json()
            assert len(full["poles"]) == 1 and len(full["fats"]) == 1
            # rename id via PUT
            r = client.put(f"{BASE_URL}/api/layers/handholes/TEST_H1", json={**items["handholes"], "hole_id": "TEST_H1B"})
            assert r.status_code == 200
            assert client.get(f"{BASE_URL}/api/layers/handholes", params={"q": "TEST_H1B"}).json()["total"] == 1
            for layer, key in [("poles", "TEST_P1"), ("fats", "TEST_FAT1"), ("handholes", "TEST_H1B"), ("cabinets", "TEST_CAB1")]:
                assert client.delete(f"{BASE_URL}/api/layers/{layer}/{key}").status_code == 200
                assert client.delete(f"{BASE_URL}/api/layers/{layer}/{key}").status_code == 404
            logs = client.get(f"{BASE_URL}/api/logs", params={"limit": 50}).json()["items"]
            acts = {(l["action"], l["item_id"]) for l in logs}
            assert ("create", "TEST_CAB1") in acts and ("update", "TEST_P1") in acts and ("delete", "TEST_FAT1") in acts
        finally:
            cleanup(client)

    def test_unknown_layer(self, client):
        assert client.get(f"{BASE_URL}/api/layers/foo").status_code == 404


# ---- Import ----
class TestImport:
    def test_csv_import_and_reimport(self, client):
        try:
            with open(SAMPLE, "rb") as f:
                r = client.post(f"{BASE_URL}/api/import/fats", files={"file": ("fats_test.csv", f.read(), "text/csv")})
            j = wait_job(client, r.json()["job_id"])
            assert j["status"] == "done", j
            assert (j["rows"], j["added"], j["updated"], j["duplicates"], j["invalid_coords"]) == (5, 2, 0, 2, 1), j
            with open(SAMPLE, "rb") as f:
                r = client.post(f"{BASE_URL}/api/import/fats", files={"file": ("fats_test.csv", f.read(), "text/csv")})
            j = wait_job(client, r.json()["job_id"])
            assert (j["added"], j["updated"]) == (0, 2), j
            orph = client.get(f"{BASE_URL}/api/orphans").json()
            assert "TEST_F4" in [x["fat_id"] for x in orph["fats"]["items"]]
            assert "TEST_F1" not in [x["fat_id"] for x in orph["fats"]["items"]]
        finally:
            cleanup(client)

    def test_geojson_import(self, client):
        gj = {"type": "FeatureCollection", "features": [
            {"type": "Feature", "geometry": {"type": "Point", "coordinates": [44.43, 33.35]},
             "properties": {"Hole_ID": "TEST_GH1", "hole_no": "H1", "cab_id": "FBG1900"}},
            {"type": "Feature", "geometry": {"type": "Point", "coordinates": [44.9, 33.35]},
             "properties": {"hole_id": "TEST_GH2", "cab_id": "FBG1900"}}]}
        try:
            r = client.post(f"{BASE_URL}/api/import/handholes", files={"file": ("h.geojson", json.dumps(gj).encode(), "application/json")})
            j = wait_job(client, r.json()["job_id"])
            assert j["status"] == "done" and j["added"] == 1 and j["invalid_coords"] == 1, j
        finally:
            cleanup(client)

    def test_xlsx_import(self, client):
        df = pd.DataFrame([{"fat_id": "TEST_X1", "fat_no": "X1", "Latitude": "33.34", "Longitude": "44.41", "cab_id": "FBG1901", "status": "Active"},
                           {"fat_id": "", "fat_no": "X2", "Latitude": "33.34", "Longitude": "44.41", "cab_id": "FBG1901", "status": "Active"}])
        buf = io.BytesIO()
        df.to_excel(buf, index=False)
        try:
            r = client.post(f"{BASE_URL}/api/import/fats", files={"file": ("f.xlsx", buf.getvalue(), "application/octet-stream")})
            j = wait_job(client, r.json()["job_id"])
            assert j["status"] == "done" and j["added"] == 1 and j["errors"] == 1, j
        finally:
            cleanup(client)

    def test_bad_ext(self, client):
        r = client.post(f"{BASE_URL}/api/import/fats", files={"file": ("a.txt", b"xx", "text/plain")})
        j = wait_job(client, r.json()["job_id"])
        assert j["status"] == "failed"


# ---- Export / backup / restore ----
class TestExportBackup:
    @pytest.mark.parametrize("layer", ["cabinets", "poles", "fats", "handholes"])
    def test_export(self, client, layer):
        r = client.get(f"{BASE_URL}/api/export/{layer}", params={"format": "csv"})
        assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
        assert len(r.content.decode("utf-8-sig").strip().splitlines()) > 1
        g = client.get(f"{BASE_URL}/api/export/{layer}", params={"format": "geojson"})
        assert g.status_code == 200 and len(g.json()["features"]) >= 5

    def test_backup_restore_roundtrip(self, client):
        before = client.get(f"{BASE_URL}/api/stats").json()
        b = client.get(f"{BASE_URL}/api/backup")
        assert b.status_code == 200
        data = b.json()
        with open("/tmp/fiber_backup_pre_restore.json", "wb") as f:
            f.write(b.content)
        assert len(data["cabinets"]) == before["cabinets"]
        r = client.post(f"{BASE_URL}/api/restore", files={"file": ("b.json", b.content, "application/json")})
        j = wait_job(client, r.json()["job_id"], 60)
        assert j["status"] == "done", j
        after = client.get(f"{BASE_URL}/api/stats").json()
        assert after == before
        full = client.get(f"{BASE_URL}/api/cabinets/FBG1900/full").json()
        assert len(full["fats"]) == 4

    def test_restore_invalid(self, client):
        r = client.post(f"{BASE_URL}/api/restore", files={"file": ("b.json", b'{"x":1}', "application/json")})
        j = wait_job(client, r.json()["job_id"])
        assert j["status"] == "failed"
        assert client.get(f"{BASE_URL}/api/stats").json()["cabinets"] >= 5


# ---- Change PIN / logout ----
class TestPinLogout:
    def test_change_pin_flow(self):
        s, r = login()
        assert r.status_code == 200
        r = s.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": "999999", "new_pin": "555555"})
        assert r.status_code == 400
        r = s.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": PIN, "new_pin": "12"})
        assert r.status_code == 400
        try:
            r = s.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": PIN, "new_pin": "555555"})
            assert r.status_code == 200
            assert s.get(f"{BASE_URL}/api/auth/me").status_code == 200
            assert login(PIN)[1].status_code == 401
            s2, r2 = login("555555")
            assert r2.status_code == 200
        finally:
            r = s.post(f"{BASE_URL}/api/auth/change-pin", json={"current_pin": "555555", "new_pin": PIN})
            assert r.status_code == 200
        assert login(PIN)[1].status_code == 200

    def test_logout(self):
        s, _ = login()
        r = s.post(f"{BASE_URL}/api/auth/logout")
        assert r.status_code == 200
        assert s.get(f"{BASE_URL}/api/stats").status_code == 401
