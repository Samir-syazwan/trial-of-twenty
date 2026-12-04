"""Password-reset mail, sent from the player's own address with an app password.

Mail is only sent when MAIL_ADDRESS and MAIL_APP_PASSWORD are set (from .env
or the first-run pop-up). The mail server is guessed from the address.

Developers can instead point MAIL_SMTP_HOST at a test mailbox on their own computer
(docker compose starts Mailpit: host localhost, port 1025, read the mail at
http://localhost:8025). A local server needs no app password and no encryption.
"""
import smtplib
import ssl
from email.message import EmailMessage

from twenty.settings import get

PROVIDERS = {
    "gmail.com": ("smtp.gmail.com", 587),
    "googlemail.com": ("smtp.gmail.com", 587),
    "outlook.com": ("smtp.office365.com", 587),
    "hotmail.com": ("smtp.office365.com", 587),
    "live.com": ("smtp.office365.com", 587),
    "msn.com": ("smtp.office365.com", 587),
    "yahoo.com": ("smtp.mail.yahoo.com", 587),
    "ymail.com": ("smtp.mail.yahoo.com", 587),
}


LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class MailError(RuntimeError):
    pass


def guess_server(address: str):
    domain = address.rsplit("@", 1)[-1].lower().strip()
    return PROVIDERS.get(domain)


def config(values: dict | None = None) -> dict | None:
    """Mail settings from `values` (pop-up test) or the saved settings."""
    pick = (lambda k: (values or {}).get(k) or "") if values is not None else get
    address = pick("MAIL_ADDRESS").strip()
    password = pick("MAIL_APP_PASSWORD").replace(" ", "").strip()
    host = pick("MAIL_SMTP_HOST").strip()
    port = str(pick("MAIL_SMTP_PORT")).strip()
    local = host.lower() in LOCAL_HOSTS
    if not address or not (password or local):
        return None
    if not host:
        guessed = guess_server(address)
        if not guessed:
            return None
        host, default_port = guessed
        port = port or str(default_port)
    return {"address": address, "password": password, "host": host, "port": int(port or 587), "local": local}


def enabled() -> bool:
    return config() is not None


def send(to: str, subject: str, body: str, values: dict | None = None) -> None:
    cfg = config(values)
    if not cfg:
        raise MailError("Email is not set up.")
    msg = EmailMessage()
    msg["From"] = f"Trial of Twenty <{cfg['address']}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        if cfg["local"]:  # a test mailbox on this computer
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=20) as server:
                if cfg["password"]:
                    server.login(cfg["address"], cfg["password"])
                server.send_message(msg)
        elif cfg["port"] == 465:
            with smtplib.SMTP_SSL(cfg["host"], 465, context=ssl.create_default_context(), timeout=20) as server:
                server.login(cfg["address"], cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=20) as server:
                server.starttls(context=ssl.create_default_context())
                server.login(cfg["address"], cfg["password"])
                server.send_message(msg)
    except smtplib.SMTPAuthenticationError as error:
        raise MailError("The mail server refused the address or app password.") from error
    except (smtplib.SMTPException, OSError) as error:
        raise MailError(f"Could not send mail: {type(error).__name__}") from error
