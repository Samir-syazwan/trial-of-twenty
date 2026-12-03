"""Shared test setup.

Every test gets its own empty data folder and SQLite file, and a stand-in
model, so the tests cost nothing and never call OpenAI.
"""
import pytest

from twenty import api, db, graph, llm
from twenty.models import Hint, Reply

FAKE_KEY = "test-key-not-real-0000"


class FakeModel:
    """Answers 'yes' to questions containing 'yes', else 'no'; hints are fixed."""

    def __init__(self):
        self.calls = 0

    def __call__(self, system, user, shape, tries=2):
        self.calls += 1
        if shape is Hint:
            return Hint(hint="It is often seen in pictures.")
        return Reply(answer="yes" if "yes" in user.lower() else "no")


@pytest.fixture(autouse=True)
def sandbox(tmp_path, monkeypatch):
    monkeypatch.setenv("TWENTY_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
    for name in ("OPENAI_API_KEY", "MAIL_ADDRESS", "MAIL_APP_PASSWORD", "MAIL_SMTP_HOST", "MAIL_SMTP_PORT", "FRONTEND_URL", "TWENTY_STATIC"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("OPENAI_MODEL", "gpt-4o-mini")
    fake = FakeModel()
    monkeypatch.setattr(graph, "ask_json", fake)
    db.reset_for_tests()
    api._store = None
    llm.forget_llm()
    yield fake
    db.reset_for_tests()
    api._store = None


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    return TestClient(api.app, client=("127.0.0.1", 50000))


@pytest.fixture
def player(client):
    """A registered player: (client, auth headers)."""
    r = client.post("/api/auth/register", json={"email": "zz_player@example.test", "username": "zz_player", "password": "longpassword1"})
    assert r.status_code == 200, r.text
    return client, {"Authorization": f"Bearer {r.json()['token']}"}
