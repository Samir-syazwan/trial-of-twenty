import sqlite3
from pathlib import Path

import pytest

from twenty import db, settings


def make_user(player_id="TQ-AAAAAA", email="zz_a@example.test", username="zz_a"):
    db.run("INSERT INTO users (player_id, email, username, password_hash) VALUES (%s, %s, %s, %s)",
           (player_id, email, username, "x"))


def test_default_database_is_an_embedded_file(monkeypatch):
    monkeypatch.delenv("DATABASE_URL")
    assert db.kind() == "sqlite"
    assert db.sqlite_path().endswith("twenty.db")
    assert str(settings.data_dir()) in db.sqlite_path()


def test_postgres_url_selects_postgres(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://user@localhost/twenty")
    assert db.kind() == "postgres"


def test_game_id_can_never_change():
    db.init()
    make_user()
    with pytest.raises(sqlite3.IntegrityError):
        db.run("UPDATE users SET player_id = 'TQ-BBBBBB' WHERE username = 'zz_a'")
    db.run("UPDATE users SET username = 'zz_renamed' WHERE player_id = 'TQ-AAAAAA'")  # other columns may change


def test_email_and_username_are_unique_ignoring_case():
    db.init()
    make_user()
    with pytest.raises(db.Duplicate):
        make_user("TQ-CCCCCC", "ZZ_A@EXAMPLE.TEST", "zz_other")
    with pytest.raises(db.Duplicate):
        make_user("TQ-DDDDDD", "zz_b@example.test", "ZZ_A")


def test_schema_sql_for_developers_matches_the_backend():
    root = Path(__file__).resolve().parents[1]
    assert (root / "schema.sql").read_text(encoding="utf-8") == (root / "twenty" / "sql" / "postgres.sql").read_text(encoding="utf-8")
    assert len(db.schema("postgres")) >= 8
