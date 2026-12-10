ORIGIN = {"Origin": "http://127.0.0.1:5173"}
PASSWORD = "Test-only-password-123"


def test_new_user_guide_completion_is_persisted(client):
    register = client.post("/api/auth/register", headers=ORIGIN, json={
        "student_no": "GUIDE_NEW_USER",
        "nickname": "新同学",
        "password": PASSWORD,
        "campus": "五山校区",
    })
    assert register.status_code == 201
    login = client.post("/api/auth/login", headers=ORIGIN, json={
        "student_no": "GUIDE_NEW_USER",
        "password": PASSWORD,
    })
    assert login.status_code == 200
    assert login.json()["guide_completed"] is False
    assert client.get("/api/guide/status").json() == {"completed": False}
    assert client.post("/api/guide/complete").status_code == 403
    completed = client.post("/api/guide/complete", headers=ORIGIN)
    assert completed.status_code == 200
    assert completed.json() == {"completed": True}
    assert client.get("/api/guide/status").json() == {"completed": True}
    assert client.get("/api/auth/me").json()["guide_completed"] is True
