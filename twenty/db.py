"""Database access for both layouts.

- Installed game (default): an embedded SQLite file in the player's data folder.
- Developers: set DATABASE_URL=postgresql://... to use PostgreSQL instead.

The SQL in the code is written once with %s placeholders; for SQLite they are
turned into ?. The schemas live in twenty/sql/ (schema.sql at the repository
root is the same PostgreSQL schema, for developers).
"""
import re
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from twenty.settings import data_dir, get

SQL_DIR = Path(__file__).resolve().parent / "sql"


class Duplicate(Exception):
    """A UNIQUE rule was broken. .what names the column or constraint."""

    def __init__(self, what: str):
        super().__init__(what)
        self.what = what


def url() -> str:
    value = get("DATABASE_URL")
    if value.startswith(("postgres://", "postgresql://")):
        return value
    if value.startswith("sqlite:///"):
        return value
    return f"sqlite:///{data_dir() / 'twenty.db'}"


def kind() -> str:
    return "postgres" if url().startswith("postgres") else "sqlite"


def sqlite_path() -> str:
    return url()[len("sqlite:///"):]


def now() -> str:
    """A timestamp both databases accept and that sorts correctly."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")


def schema(name: str) -> list[str]:
    text = (SQL_DIR / f"{name}.sql").read_text(encoding="utf-8")
    parts = re.split(r"^-- next\s*$", text, flags=re.M)
    statements = []
    for part in parts:
        body = "\n".join(line for line in part.splitlines() if not line.strip().startswith("--") or "$$" in line)
        if body.strip():
            statements.append(body.strip())
    return statements


# ---------- PostgreSQL ----------
_pool = None


def pool():
    global _pool
    if _pool is None:
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool
        _pool = ConnectionPool(url(), min_size=1, max_size=10, open=True,
                               check=ConnectionPool.check_connection,
                               kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row})
    return _pool


# ---------- SQLite ----------
_local = threading.local()
_sqlite_ready = set()


def _sqlite():
    path = sqlite_path()
    conn = getattr(_local, "conn", None)
    if conn is None or getattr(_local, "path", None) != path:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(path, timeout=15, isolation_level=None, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA busy_timeout = 15000")
        if path not in _sqlite_ready:
            conn.execute("PRAGMA journal_mode = WAL")
            _sqlite_ready.add(path)
        _local.conn = conn
        _local.path = path
    return conn


def _duplicate(error: Exception):
    text = str(error)
    if kind() == "postgres":
        name = getattr(getattr(error, "diag", None), "constraint_name", None) or text
        return Duplicate(name)
    match = re.search(r"UNIQUE constraint failed: (\S+)", text)
    return Duplicate(match.group(1) if match else text)


def _execute(sql: str, params: tuple):
    if kind() == "postgres":
        from psycopg.errors import UniqueViolation
        with pool().connection() as conn:
            try:
                cur = conn.execute(sql, params)
                return cur.fetchall() if cur.description else []
            except UniqueViolation as error:
                raise _duplicate(error) from error
    conn = _sqlite()
    try:
        cur = conn.execute(sql.replace("%s", "?"), params)
        return [dict(row) for row in cur.fetchall()] if cur.description else []
    except sqlite3.IntegrityError as error:
        if "UNIQUE" in str(error):
            raise _duplicate(error) from error
        raise


def init():
    for statement in schema(kind()):
        if kind() == "postgres":
            with pool().connection() as conn:
                conn.execute(statement)
        else:
            _sqlite().execute(statement)


_ready = set()


def ensure():
    """Create the tables once per database (safe to call on every request)."""
    if url() not in _ready:
        init()
        _ready.add(url())


def run(sql: str, params: tuple = ()):
    _execute(sql, params)


def one(sql: str, params: tuple = ()):
    rows = _execute(sql, params)
    return rows[0] if rows else None


def many(sql: str, params: tuple = ()):
    return _execute(sql, params)


def checkpointer():
    """The LangGraph saver that keeps each game's history in the same database."""
    if kind() == "postgres":
        from langgraph.checkpoint.postgres import PostgresSaver
        return PostgresSaver(pool())
    from langgraph.checkpoint.sqlite import SqliteSaver
    conn = sqlite3.connect(sqlite_path(), timeout=15, check_same_thread=False)
    conn.execute("PRAGMA busy_timeout = 15000")
    return SqliteSaver(conn)


def reset_for_tests():
    """Forget cached connections (tests switch DATABASE_URL between runs)."""
    global _pool
    _ready.clear()
    conn = getattr(_local, "conn", None)
    if conn is not None:
        conn.close()
    _local.conn = None
    _local.path = None
    if _pool is not None:
        _pool.close()
        _pool = None
