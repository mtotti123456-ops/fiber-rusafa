# Access model tests: public visitor endpoints vs admin-only endpoints (iteration 3)
# Run serially: pytest /app/backend/tests/test_access_model.py -n 0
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
OLD_PIN = "193746"


@pytest.fixture
def anon():
    return requests.Session()


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code} {r.text}")
    return s


# ---- Public (visitor) endpoints ----
class TestPublic:
    def test_search(self, anon):
        r = anon.get(f"{BASE_URL}/api/cabinets/search", params={"q": "fbg 1900"})
        assert r.status_code == 200
        assert any(c["key"] == "FBG1900" for c in r.json())

    def test_nearest(self, anon):
        r = anon.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33.33, "lng": 44.42, "limit": 3})
        assert r.status_code == 200
        d = r.json()
        assert len(d) == 3 and "distance_m" in d[0]

    def test_full(self, anon):
        r = anon.get(f"{BASE_URL}/api/cabinets/FBG1900/full")
        assert r.status_code == 200
        d = r.json()
        assert d["cabinet"]["key"] == "FBG1900"
        for k in ("poles", "fats", "handholes"):
            assert isinstance(d[k], list)
        assert "_id" not in d["cabinet"]

    def test_me_401(self, anon):
        assert anon.get(f"{BASE_URL}/api/auth/me").status_code == 401


# ---- Admin-only endpoints must be 401 for visitors ----
PROTECTED = [
    ("get", "/api/stats", None),
    ("get", "/api/layers/cabinets", None),
    ("get", "/api/export/poles", None),
    ("get", "/api/orphans", None),
    ("get", "/api/backup", None),
    ("get", "/api/logs", None),
    ("get", "/api/jobs/x", None),
    ("post", "/api/layers/poles", {"pole_id": "TEST_X", "lat": 33.3, "lng": 44.4, "cab_id": "FBG1900"}),
    ("put", "/api/layers/poles/FBG1900-P1", {"pole_id": "FBG1900-P1"}),
    ("delete", "/api/layers/poles/FBG1900-P1", None),
    ("post", "/api/import/fats", None),
    ("post", "/api/restore", None),
    ("post", "/api/auth/change-pin", {"current_pin": PIN, "new_pin": "99999999"}),
]


@pytest.mark.parametrize("method,path,body", PROTECTED)
def test_protected_401(anon, method, path, body):
    kw = {"json": body} if body is not None else {}
    if path in ("/api/import/fats", "/api/restore"):
        kw = {"files": {"file": ("a.csv", b"x,y\n1,2\n")}}
    r = getattr(anon, method)(f"{BASE_URL}{path}", **kw)
    assert r.status_code == 401, f"{method} {path} -> {r.status_code}"


# ---- Admin login and features ----
class TestAdmin:
    def test_old_pin_rejected(self, anon):
        r = anon.post(f"{BASE_URL}/api/auth/login", json={"pin": OLD_PIN})
        assert r.status_code == 401
        assert "remaining" in r.json()["detail"]
        # clean via successful login resets counter
        anon.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})

    def test_cookie_flags(self):
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
        assert r.status_code == 200
        sc = r.headers.get("set-cookie", "").lower()
        assert "httponly" in sc and "secure" in sc and "fiber_session" in sc

    def test_admin_endpoints(self, admin):
        assert admin.get(f"{BASE_URL}/api/auth/me").status_code == 200
        assert admin.get(f"{BASE_URL}/api/stats").status_code == 200
        assert admin.get(f"{BASE_URL}/api/orphans").status_code == 200
        assert admin.get(f"{BASE_URL}/api/logs").status_code == 200
        r = admin.get(f"{BASE_URL}/api/export/poles")
        assert r.status_code == 200 and len(r.content) > 0

    def test_crud_pole(self, admin):
        body = {"pole_id": "TEST_P_ACCESS", "lat": 33.33, "lng": 44.42, "cab_id": "FBG1900"}
        r = admin.post(f"{BASE_URL}/api/layers/poles", json=body)
        assert r.status_code in (200, 201), r.text
        try:
            r = admin.get(f"{BASE_URL}/api/layers/poles", params={"q": "TEST_P_ACCESS"})
            assert r.json()["total"] == 1
        finally:
            d = admin.delete(f"{BASE_URL}/api/layers/poles/TEST_P_ACCESS")
            assert d.status_code in (200, 204)
        assert admin.get(f"{BASE_URL}/api/layers/poles", params={"q": "TEST_P_ACCESS"}).json()["total"] == 0

    def test_logout_revokes(self):
        s = requests.Session()
        assert s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN}).status_code == 200
        assert s.post(f"{BASE_URL}/api/auth/logout").status_code == 200
        assert s.get(f"{BASE_URL}/api/stats").status_code == 401
        assert s.get(f"{BASE_URL}/api/cabinets/search", params={"q": "FBG"}).status_code == 200
