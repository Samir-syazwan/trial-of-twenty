"""The web server: the JSON API under /api, and (in the installed game) the built page.

Run from source:  python -m twenty.api        (http://127.0.0.1:8401)
Installed game:   twenty/launcher.py starts this on a free port and opens the browser.
"""
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

import uvicorn
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

from twenty import auth, db, llm, mail, rules, settings
from twenty.game import Store, leaderboard, recent_games, stats

LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1", "[::1]", "testserver"}
DEFAULT_PORT = 8401

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
_store = None


def store() -> Store:
    global _store
    if _store is None:
        _store = Store()
    return _store


# ---------- request bodies ----------
class Move(BaseModel):
    text: str = Field(min_length=2, max_length=rules.MAX_LINE)

class Register(BaseModel):
    email: str
    username: str
    password: str

class Login(BaseModel):
    login: str
    password: str

class Forgot(BaseModel):
    email: str

class Reset(BaseModel):
    password: str
    token: str = ""   # from the link in the email
    email: str = ""   # or the email and the 6-digit code
    code: str = ""

class Username(BaseModel):
    username: str

class ChangePassword(BaseModel):
    old_password: str
    new_password: str

class KeyTest(BaseModel):
    api_key: str = ""
    model: str = ""

class MailTest(BaseModel):
    email: str
    app_password: str = ""
    smtp_host: str = ""
    smtp_port: str = ""

class Setup(BaseModel):
    api_key: str = ""
    model: str = ""
    email: str = ""
    app_password: str = ""
    smtp_host: str = ""
    smtp_port: str = ""
    skip_email: bool = False


# ---------- local-only protection ----------
def host_of(value: str | None) -> str:
    if not value:
        return ""
    parsed = urlparse(value if "://" in value else f"http://{value}")
    return (parsed.hostname or "").lower()


@app.middleware("http")
async def local_only(request: Request, call_next):
    # The game only answers its own machine, and only its own page may write.
    if host_of(request.headers.get("host")) not in LOCAL_HOSTS:
        return JSONResponse({"detail": "This game only answers on localhost."}, status_code=403)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if origin and host_of(origin) not in LOCAL_HOSTS:
            return JSONResponse({"detail": "Requests must come from the game's own page."}, status_code=403)
    if request.url.path.startswith("/api/") and not request.url.path.startswith("/api/setup/"):
        db.ensure()
    return await call_next(request)


def local_page(request: Request):
    """Setup endpoints: only from 127.0.0.1 and the game's own page."""
    client = request.client.host if request.client else ""
    if client not in LOCAL_HOSTS:
        raise HTTPException(403, "Settings can only be changed on this computer.")
    origin = request.headers.get("origin") or request.headers.get("referer")
    if origin and host_of(origin) not in LOCAL_HOSTS:
        raise HTTPException(403, "Settings can only be changed from the game's own page.")


# ---------- errors ----------
@app.exception_handler(rules.BadMove)
def bad_move(request, error: rules.BadMove):
    return JSONResponse({"detail": str(error)}, status_code=409)

@app.exception_handler(auth.AuthError)
def auth_error(request, error: auth.AuthError):
    return JSONResponse({"detail": str(error)}, status_code=400)

@app.exception_handler(llm.KeyProblem)
def key_problem(request, error: llm.KeyProblem):
    # 424: the page shows the message and reopens the Settings pop-up.
    return JSONResponse({"detail": str(error), "code": "key"}, status_code=424)

@app.exception_handler(RequestValidationError)
def invalid(request, error: RequestValidationError):
    first = error.errors()[0]
    if first["loc"][-1] == "text":
        return JSONResponse({"detail": f"Type between 2 and {rules.MAX_LINE} characters."}, status_code=422)
    return JSONResponse({"detail": f"{first['loc'][-1]}: {first['msg']}"}, status_code=422)


# ---------- sessions ----------
def token_from(authorization: str | None):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please log in.")
    return authorization[7:]

def current_token(authorization: str | None = Header(default=None)):
    return token_from(authorization)

def current_user(token: str = Depends(current_token)):
    user = auth.user_from_token(token)
    if not user:
        raise HTTPException(401, "Your session has ended. Please log in again.")
    return user

def own_game(game_id: str, user: dict):
    try:
        game = store().game(game_id)
    except KeyError:
        raise HTTPException(404, "No such game.")
    if game["user_id"] != user["id"]:
        raise HTTPException(404, "No such game.")
    return game_id

def profile(user: dict):
    return {**auth.public(user), "stats": stats(user["id"])}


# ---------- first-run settings (local only) ----------
def status_view():
    key = settings.get("OPENAI_API_KEY")
    address = settings.get("MAIL_ADDRESS")
    return {
        "configured": bool(key),
        "key_hint": settings.mask(key),
        "model": settings.get("OPENAI_MODEL", settings.DEFAULT_MODEL),
        "email": address,
        "reset_enabled": mail.enabled(),
        "smtp_host": settings.get("MAIL_SMTP_HOST"),
        "smtp_port": settings.get("MAIL_SMTP_PORT"),
        "smtp_guess": bool(address and mail.guess_server(address)),
        "installed": bool(settings.FROZEN),
    }

@app.get("/api/setup/status")
def setup_status():
    return status_view()

@app.post("/api/setup/test-key", dependencies=[Depends(local_page)])
def setup_test_key(body: KeyTest):
    key = body.api_key.strip() or settings.get("OPENAI_API_KEY")
    if not key:
        raise HTTPException(400, "Paste your OpenAI API key first.")
    problem = llm.test_key(key, body.model.strip() or settings.DEFAULT_MODEL)
    if problem:
        raise HTTPException(400, problem)
    return {"ok": True, "message": "The key works."}

@app.post("/api/setup/test-email", dependencies=[Depends(local_page)])
def setup_test_email(body: MailTest):
    values = {"MAIL_ADDRESS": body.email, "MAIL_APP_PASSWORD": body.app_password or settings.get("MAIL_APP_PASSWORD"),
              "MAIL_SMTP_HOST": body.smtp_host, "MAIL_SMTP_PORT": body.smtp_port}
    if not mail.config(values):
        raise HTTPException(400, "Enter the address and app password (and the server for other providers).")
    try:
        mail.send(body.email, "Trial of Twenty: test email", "Your email works. Forgot password is now on.", values)
    except mail.MailError as error:
        raise HTTPException(400, str(error))
    return {"ok": True, "message": f"A test email was sent to {body.email}."}

@app.post("/api/setup/save", dependencies=[Depends(local_page)])
def setup_save(body: Setup):
    key = body.api_key.strip()
    if not key and not settings.get("OPENAI_API_KEY"):
        raise HTTPException(400, "The OpenAI API key is required.")
    values = {"OPENAI_MODEL": body.model.strip() or settings.DEFAULT_MODEL}
    if key:
        values["OPENAI_API_KEY"] = key
    if body.skip_email:
        # an empty value removes that setting from settings.json
        values.update({"MAIL_ADDRESS": "", "MAIL_APP_PASSWORD": "", "MAIL_SMTP_HOST": "", "MAIL_SMTP_PORT": ""})
    else:
        values.update({"MAIL_ADDRESS": body.email.strip(), "MAIL_SMTP_HOST": body.smtp_host.strip(), "MAIL_SMTP_PORT": body.smtp_port.strip()})
        if body.app_password.strip():
            values["MAIL_APP_PASSWORD"] = body.app_password.strip()
    settings.save(values)
    llm.forget_llm()
    return status_view()


# ---------- accounts ----------
@app.post("/api/auth/register")
def register(body: Register):
    user_id = auth.register(body.email, body.username, body.password)
    token = auth.new_session(user_id)
    return {"token": token, "user": profile(auth.user_from_token(token))}

@app.post("/api/auth/login")
def login(body: Login):
    token = auth.login(body.login, body.password)
    return {"token": token, "user": profile(auth.user_from_token(token))}

@app.post("/api/auth/logout")
def logout(token: str = Depends(current_token)):
    auth.logout(token)
    return {"ok": True}

@app.post("/api/auth/forgot")
def forgot(body: Forgot, request: Request):
    if not mail.enabled() and settings.FROZEN:
        raise HTTPException(400, "Password reset is off. Add an email in Settings.")
    email = body.email.strip().lower()
    reset = auth.start_reset(email)
    if reset:
        # the page's own address: the Nuxt page when run from source, the game itself when installed
        base = (settings.get("FRONTEND_URL") or request.headers.get("origin") or str(request.base_url)).rstrip("/")
        link = f"{base}/reset?token={reset['token']}"
        if mail.enabled():
            try:
                mail.send(email, "Trial of Twenty: reset your password",
                          "Someone asked to reset your Trial of Twenty password.\n\n"
                          f"Open this link to choose a new password:\n{link}\n\n"
                          f"Or type this code on the Forgot password page: {reset['code']}\n\n"
                          f"The link and the code work once, for {auth.RESET_MINUTES} minutes, while the game is running.\n"
                          "If it was not you, ignore this email: your password stays the same.")
            except mail.MailError as error:
                raise HTTPException(502, str(error))
        else:  # running from source with no mail set up: developers read it here
            print(f"\n[password reset, no mail set up] {email}\n  link: {link}\n  code: {reset['code']}\n", flush=True)
    # the same answer either way, so the page does not reveal which emails have accounts
    return {"message": "If that email has an account, a reset email has been sent.", "minutes": auth.RESET_MINUTES}

@app.post("/api/auth/reset")
def reset(body: Reset):
    auth.finish_reset(body.password, token=body.token.strip(), email=body.email, code=body.code)
    return {"message": "Your password has been changed. Please log in."}


# ---------- profile ----------
@app.get("/api/me")
def me(user: dict = Depends(current_user)):
    return profile(user)

@app.get("/api/me/games")
def my_games(user: dict = Depends(current_user)):
    return recent_games(user["id"])

@app.put("/api/me/username")
def change_username(body: Username, user: dict = Depends(current_user)):
    auth.set_username(user, body.username)
    return profile(auth.user_by_id(user["id"]))

@app.put("/api/me/password")
def change_password(body: ChangePassword, user: dict = Depends(current_user), token: str = Depends(current_token)):
    auth.change_password(user, body.old_password, body.new_password, token)
    return {"message": "Your password has been changed."}

@app.get("/api/leaderboard")
def board():
    return leaderboard()


# ---------- games ----------
@app.post("/api/games")
def new_game(user: dict = Depends(current_user)):
    return store().view(store().create(user["id"]))

@app.get("/api/games/latest")
def latest_game(user: dict = Depends(current_user)):
    game_id = store().latest_id(user["id"])
    return store().view(game_id) if game_id else None

@app.get("/api/games/{game_id}")
def one_game(game_id: str, user: dict = Depends(current_user)):
    return store().view(own_game(game_id, user))

@app.post("/api/games/{game_id}/ask")
def ask(game_id: str, move: Move, user: dict = Depends(current_user)):
    return store().play(own_game(game_id, user), {"action": "ask", "text": move.text})

@app.post("/api/games/{game_id}/guess")
def guess(game_id: str, move: Move, user: dict = Depends(current_user)):
    return store().play(own_game(game_id, user), {"action": "guess", "text": move.text})

@app.post("/api/games/{game_id}/hint")
def hint(game_id: str, user: dict = Depends(current_user)):
    return store().play(own_game(game_id, user), {"action": "hint"})

@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "DELETE"])
def unknown_api(rest: str):
    raise HTTPException(404, "Unknown endpoint.")


# ---------- the built page (installed game, or after `npm run generate`) ----------
def static_dir() -> Path | None:
    custom = os.environ.get("TWENTY_STATIC", "").strip()
    candidates = [Path(custom)] if custom else []
    if settings.FROZEN:
        candidates.append(Path(getattr(sys, "_MEIPASS", ".")) / "public")
    candidates.append(settings.ROOT / "frontend" / ".output" / "public")
    for folder in candidates:
        if (folder / "index.html").is_file():
            return folder.resolve()
    return None


@app.get("/{path:path}", include_in_schema=False)
def page(path: str):
    folder = static_dir()
    if folder is None:
        raise HTTPException(404, "The page is not built. Run the Nuxt dev server (see DEVELOPING.md).")
    target = (folder / path).resolve()
    if path and target.is_file() and folder in target.parents:
        return FileResponse(target)
    fallback = folder / "200.html"
    return FileResponse(fallback if fallback.is_file() else folder / "index.html")


def main(host: str = "127.0.0.1", port: int = DEFAULT_PORT):
    store()  # create tables and the game graph before the first request
    uvicorn.run(app, host=host, port=port, log_level="warning")


if __name__ == "__main__":
    main(port=int(os.environ.get("PORT", DEFAULT_PORT)))
