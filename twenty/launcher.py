"""Start the installed game: a local server on 127.0.0.1 and the player's browser.

The shortcut runs this. It picks the usual port (8401) or a free one if that
is busy, opens the browser at it, and stops the game when this window closes.
"""
import os
import socket
import sys
import threading
import time
import webbrowser

from twenty import settings

USUAL_PORT = 8401


def free_port(preferred: int = USUAL_PORT) -> int:
    for port in [preferred, *range(preferred + 1, preferred + 50)]:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_and_open(url: str, port: int) -> None:
    for _ in range(200):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                webbrowser.open(url)
                return
        time.sleep(0.1)


def main() -> None:
    port = free_port()
    url = f"http://127.0.0.1:{port}"
    print("=" * 56)
    print("  TRIAL OF TWENTY")
    print(f"  The game is running at {url}")
    print("  Your browser will open. Keep this window open while you play.")
    print("  Close this window to stop the game.")
    print(f"  Your data and settings: {settings.data_dir()}")
    print("=" * 56, flush=True)
    if not os.environ.get("TWENTY_NO_BROWSER"):  # set by automated checks
        threading.Thread(target=wait_and_open, args=(url, port), daemon=True).start()
    try:
        from twenty.api import main as serve
        serve(port=port)
    except KeyboardInterrupt:
        pass
    except Exception as error:  # keep the window open so the player can read it
        print(f"\nThe game could not start: {error}")
        input("Press Enter to close...")
        sys.exit(1)


if __name__ == "__main__":
    main()
