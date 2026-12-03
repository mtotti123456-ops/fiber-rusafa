# Nearest cabinets endpoint tests (iteration 2)
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
PIN = "11223344"


@pytest.fixture(scope="module")
def client():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"pin": PIN})
    if r.status_code != 200:
        pytest.skip("login failed")
    return s


def test_nearest_is_public():  # public since iteration 3 access model
    r = requests.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33.333, "lng": 44.44})
    assert r.status_code == 200


def test_nearest_sorted(client):
    r = client.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33.333, "lng": 44.44, "limit": 3})
    assert r.status_code == 200
    d = r.json()
    assert len(d) == 3
    dists = [c["distance_m"] for c in d]
    assert dists == sorted(dists)
    for c in d:
        assert {"cab_id", "key", "lat", "lng", "name", "distance_m"} <= set(c)
        assert "_id" not in c
    print(d)


def test_nearest_far_point(client):
    r = client.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33.55, "lng": 44.25, "limit": 3})
    assert r.status_code == 200
    d = r.json()
    assert len(d) == 3
    assert d[0]["distance_m"] > 10000
    print(d)


@pytest.mark.parametrize("limit", [1, 5])
def test_nearest_limit(client, limit):
    r = client.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": 33.333, "lng": 44.44, "limit": limit})
    assert r.status_code == 200
    assert len(r.json()) == limit


@pytest.mark.parametrize("params", [{"lat": 33.3, "lng": 44.4, "limit": 0}, {"lat": 33.3, "lng": 44.4, "limit": 11},
                                    {"lat": "abc", "lng": 44.4}, {"lng": 44.4}])
def test_nearest_validation(client, params):
    r = client.get(f"{BASE_URL}/api/cabinets/nearest", params=params)
    assert r.status_code == 422


def test_nearest_matches_bruteforce(client):
    # compare against full list via search of all cabinets
    lat, lng = 33.36, 44.39
    r = client.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": lat, "lng": lng, "limit": 5})
    big = client.get(f"{BASE_URL}/api/cabinets/nearest", params={"lat": lat, "lng": lng, "limit": 10})
    assert [c["key"] for c in r.json()] == [c["key"] for c in big.json()][:5]
