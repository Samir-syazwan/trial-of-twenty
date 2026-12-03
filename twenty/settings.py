"""One settings loader for everyone.

Order: environment variables (developers, loaded from .env) first, then the
player's settings.json (the installed game). The setting names are the same
as in .env.example.

settings.json lives in the player's own data folder, outside the install
folder: %APPDATA%\\TrialOfTwenty on Windows, ~/.config/trial-of-twenty on
Linux. TWENTY_DATA_DIR overrides it (used by tests).
"""
import json
import logging
import os
import re
import sys
from pathlib import Path

APP_NAME = "TrialOfTwenty"
APP_SLUG = "trial-of-twenty"
ROOT = Path(__file__).resolve().parents[1]
FROZEN = getattr(sys, "frozen", False)  # True inside the PyInstaller build

if not FROZEN:  # the installed game never reads a .env file
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")

logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

# Everything the player may save from the first-run pop-up.
SAVABLE = ("OPENAI_API_KEY", "OPENAI_MODEL", "MAIL_ADDRESS", "MAIL_APP_PASSWORD", "MAIL_SMTP_HOST", "MAIL_SMTP_PORT")
DEFAULT_MODEL = "gpt-6-luna"  # the model measured in submission/cost_report.md


def data_dir() -> Path:
    custom = os.environ.get("TWENTY_DATA_DIR", "").strip()
    if custom:
        folder = Path(custom)
    elif os.name == "nt":
        folder = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming") / APP_NAME
    else:
        folder = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / APP_SLUG
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def settings_path() -> Path:
    return data_dir() / "settings.json"


def saved() -> dict:
    try:
        return json.loads(settings_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save(values: dict) -> None:
    """Write only known settings, readable by the owner only."""
    data = {**saved(), **{k: str(v).strip() for k, v in values.items() if k in SAVABLE and v is not None}}
    data = {k: v for k, v in data.items() if v}
    path = settings_path()
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    if os.name != "nt":
        os.chmod(tmp, 0o600)
    os.replace(tmp, path)
    if os.name != "nt":
        os.chmod(path, 0o600)


def get(name: str, default: str = "") -> str:
    value = os.environ.get(name, "").strip()
    if value:
        return value
    return str(saved().get(name, "") or default).strip()


def setting(name: str) -> str:
    value = get(name)
    if not value:
        raise RuntimeError(f"{name} is not set. Add it to .env (developers) or in the game's Settings.")
    return value


def openai_settings() -> dict:
    return {"api_key": setting("OPENAI_API_KEY"), "model": get("OPENAI_MODEL", DEFAULT_MODEL)}


def prices():
    try:
        return {"input": float(setting("OPENAI_PRICE_INPUT_PER_M")),
                "output": float(setting("OPENAI_PRICE_OUTPUT_PER_M"))}
    except (RuntimeError, ValueError):
        return None


def mask(secret: str) -> str:
    return f"••••{secret[-4:]}" if secret else ""


def clean_text(text: str):
    return re.sub(r"\s+", " ", re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", text)).strip()
