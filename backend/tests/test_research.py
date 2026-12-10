from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.models.research import SurveyResponse
from app.models.user import User
from test_items import ORIGIN, register_and_login

SURVEY = {
    "usage_frequency": "one_or_two",
    "common_categories": ["tools", "books"],
    "current_channels": ["group_chat", "friends"],
    "pain_points": ["slow_response", "no_tracking"],
    "willingness": "depends",
    "concerns": ["damage", "overdue"],
    "preferred_scope": "dorm",
    "desired_features": ["status", "double_confirm", "reminder"],
    "open_comment": "希望先在宿舍楼试点。",
    "consent": True,
}


def test_survey_requires_login_origin_and_upserts(client, test_app):
    with TestClient(test_app) as anonymous:
        assert anonymous.get("/api/research/survey/me").status_code == 401
        assert anonymous.post("/api/research/survey", headers=ORIGIN, json=SURVEY).status_code == 401
    register_and_login(client, "RESEARCH_USER", "调研同学")
    assert client.get("/api/research/survey/me").status_code == 404
    assert client.post("/api/research/survey", json=SURVEY).status_code == 403
    assert client.post("/api/research/survey", headers=ORIGIN, json=SURVEY | {"consent": False}).status_code == 422
    created = client.post("/api/research/survey", headers=ORIGIN, json=SURVEY)
    assert created.status_code == 200
    assert created.json()["common_categories"] == ["tools", "books"]
    updated = client.post("/api/research/survey", headers=ORIGIN, json=SURVEY | {"willingness": "yes"})
    assert updated.status_code == 200 and updated.json()["id"] == created.json()["id"]
    assert client.get("/api/research/survey/me").json()["willingness"] == "yes"
    with test_app.state.session_factory() as db:
        assert db.scalar(select(func.count()).select_from(SurveyResponse)) == 1


def test_admin_research_overview_is_aggregated_and_private(client, test_app):
    register_and_login(client, "RESEARCH_ADMIN", "调研管理员")
    assert client.post("/api/research/survey", headers=ORIGIN, json=SURVEY).status_code == 200
    assert client.get("/api/admin/research/overview").status_code == 403
    with test_app.state.session_factory() as db:
        user = db.scalar(select(User).where(User.student_no == "RESEARCH_ADMIN"))
        user.is_admin = True
        db.commit()
    overview = client.get("/api/admin/research/overview")
    assert overview.status_code == 200
    data = overview.json()
    assert data["registered_users"] == 1 and data["survey_responses"] == 1
    assert data["borrow_funnel"]["total_requests"] == 0
    assert {row["key"] for row in data["top_categories"]} == {"tools", "books"}
