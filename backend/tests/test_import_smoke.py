# Non-destructive smoke tests after project import (public APIs, auth, admin-only read APIs). No restore/change-pin/delete.
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
PIN = "11223344"
SAMPLE = ["FBG1900", "FBG1901", "FBG1902", "FBG1903", "FBG1904"]


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code} {r.text}")
    return s


# ---- Public APIs ----
def test_list_has_samples():
    r = requests.get(f"{BASE_URL}/api/cabinets/list")
    assert r.status_code == 200
    d = r.json()
    ids = [c["cab_id"] for c in d["items"]]
    for s in SAMPLE:
        assert s in ids
    assert d["total"] >= 5


def test_list_filter():
    d = requests.get(f"{BASE_URL}/api/cabinets/list", params={"q": "1902"}).json()
    assert [c["cab_id"] for c in d["items"]] == ["FBG1902"]


def test_search():
    r = requests.get(f"{BASE_URL}/api/cabinets/search", params={"q": "fbg 1900"})
    assert r.status_code == 200
    assert r.json()[0]["cab_id"] == "FBG1900"
    assert requests.get(f"{BASE_URL}/api/cabinets/search", params={"q": ""}).json() == []


def test_nearest():
    r = requests.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33.346, "lng": 44.43, "limit": 3})
    assert r.status_code == 200
    d = r.json()
    assert len(d) == 3
    assert d[0]["cab_id"] == "FBG1900" and d[0]["distance_m"] < 50
    assert d[0]["distance_m"] <= d[1]["distance_m"] <= d[2]["distance_m"]


def test_nearest_validation():
    assert requests.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33, "lng": 44, "limit": 99}).status_code == 422
    assert requests.get(f"{BASE_URL}/api/cabinets/nearest").status_code == 422


def test_full():
    r = requests.get(f"{BASE_URL}/api/cabinets/fbg1900/full")
    assert r.status_code == 200
    d = r.json()
    assert d["cabinet"]["cab_id"] == "FBG1900"
    assert d["counts"]["fats"] == 4 and d["counts"]["poles"] == 3 and d["counts"]["handholes"] == 2
    assert "_id" not in d["cabinet"]


def test_full_404():
    assert requests.get(f"{BASE_URL}/api/cabinets/NOPE999/full").status_code == 404


# ---- Auth ----
def test_wrong_pin_rejected():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"pin": "00000000"})
    assert r.status_code == 401
    assert "remaining" in r.json()["detail"]


def test_me_anon_401():
    assert requests.get(f"{BASE_URL}/api/auth/me").status_code == 401


@pytest.mark.parametrize("method,path", [
    ("get", "/api/stats"), ("get", "/api/layers/cabinets"), ("get", "/api/orphans"), ("get", "/api/backup"),
    ("get", "/api/logs"), ("get", "/api/export/cabinets"), ("post", "/api/restore"), ("post", "/api/auth/change-pin"),
    ("delete", "/api/layers/poles/FBG1900-P1"), ("put", "/api/layers/poles/FBG1900-P1"), ("post", "/api/layers/poles"),
])
def test_management_requires_auth(method, path):
    r = getattr(requests, method)(f"{BASE_URL}{path}")
    assert r.status_code == 401, f"{method} {path} -> {r.status_code}"


# ---- Admin read APIs ----
def test_admin_me_stats(admin):
    assert admin.get(f"{BASE_URL}/api/auth/me").json()["role"] == "admin"
    st = admin.get(f"{BASE_URL}/api/stats").json()
    assert st["cabinets"] >= 5


def test_admin_reads(admin):
    for p in ["/api/layers/cabinets", "/api/orphans", "/api/logs"]:
        r = admin.get(f"{BASE_URL}{p}")
        assert r.status_code == 200, p
    assert admin.get(f"{BASE_URL}/api/backup").status_code == 200
    assert admin.get(f"{BASE_URL}/api/export/cabinets").status_code == 200


def test_logout():
    s = requests.Session()
    assert s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN}).status_code == 200
    assert s.get(f"{BASE_URL}/api/auth/me").status_code == 200
    assert s.post(f"{BASE_URL}/api/auth/logout").status_code == 200
    s.cookies.clear()
    assert s.get(f"{BASE_URL}/api/auth/me").status_code == 401
