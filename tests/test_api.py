import json

from twenty import api, llm, settings
from tests.conftest import FAKE_KEY


def test_a_full_question_over_http(player):
    client, headers = player
    game = client.post("/api/games", headers=headers).json()
    assert game["used"] == 0 and "answer" in game and game["answer"] is None
    view = client.post(f"/api/games/{game['id']}/ask", json={"text": "Is it alive? yes"}, headers=headers).json()
    assert view["used"] == 1
    assert client.get("/api/games/latest", headers=headers).json()["id"] == game["id"]


def test_another_players_game_is_hidden(player, client):
    _, headers = player
    game = client.post("/api/games", headers=headers).json()
    other = client.post("/api/auth/register", json={"email": "zz_two@example.test", "username": "zz_two", "password": "longpassword1"}).json()
    r = client.get(f"/api/games/{game['id']}", headers={"Authorization": f"Bearer {other['token']}"})
    assert r.status_code == 404


def test_login_is_required(client):
    assert client.post("/api/games").status_code == 401


def test_unknown_endpoints_are_refused(client):
    assert client.get("/api/secret-admin").status_code == 404


def test_only_localhost_is_answered(client):
    assert client.get("/api/leaderboard", headers={"host": "evil.example"}).status_code == 403


def test_writes_must_come_from_the_games_own_page(client):
    r = client.post("/api/auth/login", json={"login": "x", "password": "y"}, headers={"origin": "https://evil.example"})
    assert r.status_code == 403


def test_setup_needs_a_key_and_never_returns_it(client, monkeypatch):
    assert client.get("/api/setup/status").json()["configured"] is False
    assert client.post("/api/setup/save", json={"skip_email": True}).status_code == 400
    r = client.post("/api/setup/save", json={"api_key": FAKE_KEY, "skip_email": True})
    assert r.status_code == 200
    body = r.json()
    assert body["configured"] and body["key_hint"] == "••••0000" and FAKE_KEY not in json.dumps(body)
    assert json.loads(settings.settings_path().read_text())["OPENAI_API_KEY"] == FAKE_KEY
    assert body["reset_enabled"] is False


def test_test_key_reports_a_bad_key(client, monkeypatch):
    monkeypatch.setattr(llm, "test_key", lambda key, model: "OpenAI rejected this key.")
    r = client.post("/api/setup/test-key", json={"api_key": "bad-key", "model": "gpt-4o-mini"})
    assert r.status_code == 400 and "rejected" in r.json()["detail"]
    monkeypatch.setattr(llm, "test_key", lambda key, model: None)
    assert client.post("/api/setup/test-key", json={"api_key": "good-key"}).json()["ok"]


def test_setup_is_refused_from_another_site(client):
    r = client.post("/api/setup/save", json={"api_key": FAKE_KEY}, headers={"origin": "https://evil.example"})
    assert r.status_code == 403


def test_a_rejected_key_reopens_settings_instead_of_crashing(player, monkeypatch):
    client, headers = player
    from twenty import graph

    def refuse(*args, **kwargs):
        raise llm.KeyProblem("OpenAI rejected your API key. Check it in Settings.")

    monkeypatch.setattr(graph, "ask_json", refuse)
    game = client.post("/api/games", headers=headers).json()
    r = client.post(f"/api/games/{game['id']}/ask", json={"text": "Is it alive?"}, headers=headers)
    assert r.status_code == 424 and r.json()["code"] == "key"
    assert client.get(f"/api/games/{game['id']}", headers=headers).json()["used"] == 0


def test_forgot_password_is_off_without_email_in_the_installed_game(client, monkeypatch):
    monkeypatch.setattr(settings, "FROZEN", True)
    r = client.post("/api/auth/forgot", json={"email": "zz_player@example.test"})
    assert r.status_code == 400 and "Password reset is off" in r.json()["detail"]


def test_forgot_password_emails_a_working_link_and_code(client, monkeypatch):
    from twenty import mail
    sent = []
    monkeypatch.setattr(mail, "enabled", lambda: True)
    monkeypatch.setattr(mail, "send", lambda to, subject, body, values=None: sent.append((to, body)))
    client.post("/api/auth/register", json={"email": "zz_reset@example.test", "username": "zz_reset", "password": "longpassword1"})
    page = {"origin": "http://127.0.0.1:8401"}
    r = client.post("/api/auth/forgot", json={"email": "zz_reset@example.test"}, headers=page)
    assert r.status_code == 200 and len(sent) == 1 and sent[0][0] == "zz_reset@example.test"
    body = sent[0][1]
    assert "http://127.0.0.1:8401/reset?token=" in body
    token = body.split("/reset?token=")[1].split()[0]
    code = body.split("Forgot password page: ")[1][:6]
    nobody = client.post("/api/auth/forgot", json={"email": "zz_nobody@example.test"}, headers=page)
    assert nobody.json()["message"] == r.json()["message"] and len(sent) == 1
    assert client.post("/api/auth/reset", json={"token": "nope", "password": "brandnewpass2"}).status_code == 400
    ok = client.post("/api/auth/reset", json={"token": token, "password": "brandnewpass2"})
    assert ok.status_code == 200
    assert client.post("/api/auth/login", json={"login": "zz_reset", "password": "brandnewpass2"}).status_code == 200
    assert client.post("/api/auth/login", json={"login": "zz_reset", "password": "longpassword1"}).status_code != 200
    again = client.post("/api/auth/reset", json={"email": "zz_reset@example.test", "code": code, "password": "thirdpass33"})
    assert again.status_code == 400  # the code died with the link


def test_local_test_mailbox_needs_no_app_password():
    from twenty import mail
    cfg = mail.config({"MAIL_ADDRESS": "game@example.test", "MAIL_SMTP_HOST": "localhost", "MAIL_SMTP_PORT": "1025"})
    assert cfg and cfg["local"] and cfg["port"] == 1025
    assert mail.config({"MAIL_ADDRESS": "game@example.test", "MAIL_SMTP_HOST": "smtp.example.test", "MAIL_SMTP_PORT": "587"}) is None


def test_the_built_page_is_served_with_a_fallback(client, tmp_path, monkeypatch):
    site = tmp_path / "public"
    site.mkdir()
    (site / "index.html").write_text("<html>home</html>")
    (site / "logo.txt").write_text("logo")
    monkeypatch.setenv("TWENTY_STATIC", str(site))
    assert client.get("/logo.txt").text == "logo"
    assert "home" in client.get("/leaderboard").text
    assert client.get("/../../etc/passwd").status_code in (200, 404)
    assert "root:" not in client.get("/../../etc/passwd").text
