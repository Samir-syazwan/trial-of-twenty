# PyInstaller recipe for the player build (Windows and Linux).
# Run from the repository root after `npm run generate` in frontend/:
#     pyinstaller --noconfirm --clean installer/trial_of_twenty.spec
# Output: dist/TrialOfTwenty/ (a folder with the launcher and everything it needs).
# Nothing secret goes in: no .env, no settings.json, no database, no tests, no reports.
import os
from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

ROOT = Path(SPECPATH).resolve().parent
PUBLIC = ROOT / "frontend" / ".output" / "public"
if not (PUBLIC / "index.html").exists():
    raise SystemExit("Build the page first: cd frontend && npm ci && npm run generate")

no_postgres = lambda name: "postgres" not in name
hidden = (
    collect_submodules("uvicorn")
    + collect_submodules("langgraph", filter=no_postgres)
    + collect_submodules("langchain_openai")
    + collect_submodules("tiktoken_ext")
    + ["twenty.api", "twenty.game", "twenty.graph", "twenty.llm", "twenty.mail", "twenty.auth", "twenty.db"]
)
datas = [
    (str(PUBLIC), "public"),
    (str(ROOT / "twenty" / "sql"), "twenty/sql"),
] + collect_data_files("tiktoken_ext") + collect_data_files("certifi")

a = Analysis(
    [str(ROOT / "twenty" / "launcher.py")],
    pathex=[str(ROOT)],
    datas=datas,
    hiddenimports=hidden,
    excludes=["psycopg", "psycopg_pool", "psycopg_binary", "pytest", "tkinter", "twenty.report", "dotenv"],
    noarchive=False,
)
pyz = PYZ(a.pure)
icon = str(ROOT / "installer" / ("icon.ico" if os.name == "nt" else "icon.png"))
exe = EXE(
    pyz, a.scripts, [],
    exclude_binaries=True,
    name="TrialOfTwenty",
    console=True,  # the launcher window: closing it stops the game
    icon=icon,
)
coll = COLLECT(exe, a.binaries, a.datas, name="TrialOfTwenty")
