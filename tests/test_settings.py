import json
import os

from twenty import settings


def test_data_folder_can_be_overridden(tmp_path):
    assert settings.data_dir() == tmp_path / "data"
    assert settings.settings_path().parent == tmp_path / "data"


def test_environment_wins_over_settings_file(monkeypatch):
    settings.save({"OPENAI_MODEL": "from-file"})
    monkeypatch.setenv("OPENAI_MODEL", "from-env")
    assert settings.get("OPENAI_MODEL") == "from-env"
    monkeypatch.delenv("OPENAI_MODEL")
    assert settings.get("OPENAI_MODEL") == "from-file"


def test_only_known_settings_are_saved_and_empty_values_remove_them():
    settings.save({"OPENAI_API_KEY": "abc123456789", "SOMETHING_ELSE": "x", "MAIL_ADDRESS": "me@example.test"})
    data = json.loads(settings.settings_path().read_text())
    assert data == {"OPENAI_API_KEY": "abc123456789", "MAIL_ADDRESS": "me@example.test"}
    settings.save({"MAIL_ADDRESS": ""})
    assert "MAIL_ADDRESS" not in json.loads(settings.settings_path().read_text())


def test_settings_file_is_owner_only_on_linux():
    settings.save({"OPENAI_MODEL": "m"})
    if os.name != "nt":
        assert oct(os.stat(settings.settings_path()).st_mode & 0o777) == "0o600"


def test_secrets_are_only_shown_masked():
    assert settings.mask("abcdefgh1234") == "••••1234"
    assert settings.mask("") == ""
