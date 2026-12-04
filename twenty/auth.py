import hashlib
import hmac
import re
import secrets
import string
import time

from twenty import db

RESET_MINUTES = 15
ITERATIONS = 200_000
USERNAME = re.compile(r"^[A-Za-z0-9_]{3,20}$")
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ID_LETTERS = string.ascii_uppercase + string.digits

class AuthError(Exception):
    pass

def hash_password(password:str):
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return f"pbkdf2${ITERATIONS}${salt}${digest}"

def check_password(password:str, stored:str):
    _, iterations, salt, digest = stored.split("$")
    test = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations)).hex()
    return hmac.compare_digest(test, digest)

def hash_token(token:str):
    return hashlib.sha256(token.encode()).hexdigest()

def clean_email(email:str):
    email = email.strip().lower()
    if not EMAIL.match(email) or len(email) > 200:
        raise AuthError("Enter a valid email address.")
    return email

def clean_username(username:str):
    username = username.strip()
    if not USERNAME.match(username):
        raise AuthError("Username must be 3 to 20 letters, numbers or _.")
    return username

def check_new_password(password:str):
    if not 8 <= len(password) <= 128:
        raise AuthError("Password must be 8 to 128 characters.")

def new_player_id():
    return "TQ-" + "".join(secrets.choice(ID_LETTERS) for _ in range(6))

def public(user:dict):
    return {"player_id": user["player_id"], "username": user["username"], "email": user["email"]}

def register(email:str, username:str, password:str):
    email = clean_email(email)
    username = clean_username(username)
    check_new_password(password)
    if db.one("SELECT 1 FROM users WHERE lower(email) = lower(%s)", (email,)):
        raise AuthError("That email is already registered.")
    if db.one("SELECT 1 FROM users WHERE lower(username) = lower(%s)", (username,)):
        raise AuthError("That username is taken.")
    for _ in range(10):
        try:
            return db.one("INSERT INTO users (player_id, email, username, password_hash) VALUES (%s, %s, %s, %s) RETURNING id",
                          (new_player_id(), email, username, hash_password(password)))["id"]
        except db.Duplicate as error:
            if "player_id" not in error.what:
                raise AuthError("That email or username is already taken.")
    raise AuthError("Could not create a player id. Please try again.")

def login(identifier:str, password:str):
    identifier = identifier.strip()
    user = db.one("SELECT * FROM users WHERE email = %s OR lower(username) = lower(%s)", (identifier.lower(), identifier))
    if not user or not check_password(password, user["password_hash"]):
        raise AuthError("Wrong email/username or password.")
    return new_session(user["id"])

def new_session(user_id:int):
    token = secrets.token_urlsafe(32)
    db.run("INSERT INTO sessions (token_hash, user_id) VALUES (%s, %s)", (hash_token(token), user_id))
    return token

def user_from_token(token:str):
    return db.one("SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = %s",
                  (hash_token(token),))

def user_by_id(user_id:int):
    return db.one("SELECT * FROM users WHERE id = %s", (user_id,))

def logout(token:str):
    db.run("DELETE FROM sessions WHERE token_hash = %s", (hash_token(token),))

CODE_TRIES = 5
_wrong_codes: dict[int, int] = {}  # user id -> wrong codes since the last reset mail

def _code_hash(user_id:int, code:str):
    return hash_token(f"reset:{user_id}:{code.strip()}")

def start_reset(email:str):
    """Start a reset for this email's account: a link token and a 6-digit code (both go in one
    email; either one works, once). Returns None if there is no account. A new reset replaces
    any earlier one."""
    user = db.one("SELECT id FROM users WHERE email = %s", (email.strip().lower(),))
    if not user:
        return None
    token = secrets.token_urlsafe(32)
    code = f"{secrets.randbelow(1_000_000):06d}"
    expires = time.time() + RESET_MINUTES * 60
    db.run("DELETE FROM password_resets WHERE user_id = %s", (user["id"],))
    for key in (hash_token(token), _code_hash(user["id"], code)):
        db.run("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (%s, %s, %s)", (key, user["id"], expires))
    _wrong_codes.pop(user["id"], None)
    return {"token": token, "code": code}

def _set_new_password(user_id:int, password:str):
    db.run("UPDATE users SET password_hash = %s WHERE id = %s", (hash_password(password), user_id))
    db.run("DELETE FROM password_resets WHERE user_id = %s", (user_id,))
    db.run("DELETE FROM sessions WHERE user_id = %s", (user_id,))
    _wrong_codes.pop(user_id, None)

def finish_reset(password:str, token:str = "", email:str = "", code:str = ""):
    """Set a new password with the link token, or with the email and the 6-digit code."""
    check_new_password(password)
    now = time.time()
    if token:
        reset = db.one("SELECT user_id FROM password_resets WHERE token_hash = %s AND expires_at > %s", (hash_token(token), now))
        if not reset:
            raise AuthError("This reset link is invalid or has expired. Ask for a new one.")
        return _set_new_password(reset["user_id"], password)
    wrong = AuthError("That code is wrong or has expired. Ask for a new one.")
    user = db.one("SELECT id FROM users WHERE email = %s", (email.strip().lower(),))
    if not user or not code.strip():
        raise wrong
    reset = db.one("SELECT user_id FROM password_resets WHERE token_hash = %s AND expires_at > %s", (_code_hash(user["id"], code), now))
    if not reset:
        tries = _wrong_codes.get(user["id"], 0) + 1
        _wrong_codes[user["id"]] = tries
        if tries >= CODE_TRIES:  # too many guesses: this reset stops working
            db.run("DELETE FROM password_resets WHERE user_id = %s", (user["id"],))
            _wrong_codes.pop(user["id"], None)
            raise AuthError("Too many wrong codes. Ask for a new one.")
        raise wrong
    _set_new_password(user["id"], password)

def change_password(user:dict, old:str, new:str, token:str):
    if not check_password(old, user["password_hash"]):
        raise AuthError("Your current password is wrong.")
    check_new_password(new)
    db.run("UPDATE users SET password_hash = %s WHERE id = %s", (hash_password(new), user["id"]))
    db.run("DELETE FROM sessions WHERE user_id = %s AND token_hash != %s", (user["id"], hash_token(token)))

def set_username(user:dict, username:str):
    username = clean_username(username)
    try:
        db.run("UPDATE users SET username = %s WHERE id = %s", (username, user["id"]))
    except db.Duplicate:
        raise AuthError("That username is taken.")
