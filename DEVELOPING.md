# Developing Trial of Twenty

Players use the installer (see [README.md](README.md)). This page is for people who change the code.

## Getting the code

- **Collaborator:** the owner adds you under *Settings, Collaborators* and you accept the invitation by email. Then:

  ```powershell
  git clone https://github.com/Samir-syazwan/trial-of-twenty.git
  ```

- **Outside contributor:** fork the repository on GitHub, clone your fork, and open a pull request to the original.

## Run it from source

You need **Python 3.12**, **Node.js 22 LTS** (20 or newer works), and **Docker only if you want PostgreSQL or a test mailbox**
(the default is an embedded SQLite file, so no database server is needed). Run everything inside the project folder, in two terminal windows.

1. **Settings.** Copy the template and fill in your key. Never share or commit `.env`.

   | Windows (PowerShell) | Linux |
   |---|---|
   | `Copy-Item .env.example .env` | `cp .env.example .env` |

   Set `OPENAI_API_KEY=` and `OPENAI_MODEL=` (for example `gpt-4o-mini`). If you leave the key empty, the game shows the same
   first-run pop-up as the installed game and saves the key in your data folder instead.

2. **Database and test mailbox (optional).** `docker compose up -d --wait` starts PostgreSQL on `localhost:5432` and a test
   mailbox (Mailpit) whose inbox is at **http://localhost:8025**. Stop them with `docker compose down`.
   - *SQLite (default):* leave `DATABASE_URL` empty. The file `twenty.db` is created in your data folder
     (`%APPDATA%\TrialOfTwenty` or `~/.config/trial-of-twenty`).
   - *PostgreSQL:* with docker compose set `DATABASE_URL=postgresql://twenty:twenty@localhost:5432/twenty`; with your own
     server, create a database (for example `twenty`) and set `DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/twenty`. The backend creates the tables on start. To create them
     yourself, run **`schema.sql`**:
     - pgAdmin: right-click the database, *Query Tool*, open `schema.sql`, press *Execute* (F5).
     - psql: `psql -d twenty -f schema.sql`

     `schema.sql` is the same file as `twenty/sql/postgres.sql` (a test checks they match); `twenty/sql/sqlite.sql` is the
     SQLite version used by the installed game.

3. **Install the backend once.**

   | Windows (PowerShell) | Linux |
   |---|---|
   | `py -3.12 -m venv .venv` | `python3.12 -m venv .venv` |
   | `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` | `.venv/bin/python -m pip install -r requirements.txt` |

4. **Terminal 1: the backend** (http://127.0.0.1:8401).

   | Windows (PowerShell) | Linux |
   |---|---|
   | `.\.venv\Scripts\python.exe -m twenty.api` | `.venv/bin/python -m twenty.api` |

5. **Terminal 2: the page** (`npm install` the first time only).

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

6. Open **http://localhost:3010**.

To try the installed-game layout without building an installer: `cd frontend; npm run generate`, then start the backend and
open http://127.0.0.1:8401 (the backend serves `frontend/.output/public` itself). `python -m twenty.launcher` does the same and
opens the browser.

A text-only version for quick checks: `python play.py`.

### Forgot password

The player presses **Lost your key?** on the login page and enters their email. The email holds a **link** to `/reset` and a
**6-digit code** for the Forgot password page; either one sets a new password, once, within 15 minutes. Five wrong codes cancel
the reset, and the answer is the same whether or not the email has an account. To try it from source:

| Mail setting in `.env` | Where the reset email goes |
|---|---|
| none (`MAIL_ADDRESS` empty) | nowhere: the link and the code are printed in **Terminal 1** (the backend) |
| `MAIL_ADDRESS=game@example.test`, `MAIL_SMTP_HOST=localhost`, `MAIL_SMTP_PORT=1025`, no app password | the docker compose test mailbox: open http://localhost:8025 |
| a real address and its app password (as a player sets it in the pop-up) | the real inbox |

The installed game never prints the link: without an email in Settings the login page says *Password reset is off. Add an email
in Settings*, as the submission guide requires. The link points at the address the page was opened from (set `FRONTEND_URL`
to override).

## Tests

| Windows (PowerShell) | Linux |
|---|---|
| `.\.venv\Scripts\python.exe -m pytest -q` | `.venv/bin/python -m pytest -q` |

Each test gets an empty data folder and its own SQLite file, and the model is replaced by a stand-in, so the tests cost nothing
and make no OpenAI calls. They cover the rules, settings order and file permissions, the SQLite rules (Game ID cannot change,
case-insensitive email and username), accounts, password reset by link and by code, the game flow (hint after 10, loss after 20, win), and the API (local only,
setup pop-up, masked key, a rejected key, the static page). All must pass before you open a pull request.

## Build the installers

Each installer is built **on its own operating system**; PyInstaller does not cross-compile. Everything is in `installer/`:

| File | What it is |
|---|---|
| `trial_of_twenty.spec` | PyInstaller recipe: bundles Python, the libraries, `twenty/` and the built page (`frontend/.output/public`) into `build/dist/TrialOfTwenty/`. Starts `twenty/launcher.py` |
| `windows.iss` | Inno Setup script: Start menu and desktop shortcuts, keeps data on update, asks "Also remove my data?" (default No) on uninstall |
| `build_windows.ps1` | All Windows steps by hand (needs Inno Setup 6) |
| `build_linux.sh`, `AppRun`, `trial-of-twenty.desktop` | AppImage steps by hand |
| `icon.png`, `icon.ico`, `make_icon.py` | the icon and the script that drew it |

By hand:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build_windows.ps1 -Version 1.0.0
```

```bash
bash installer/build_linux.sh 1.0.0
```

The results land in `build/installer/` (ignored by git).

**Automatic releases.** `.github/workflows/release.yml` runs on every `v*` tag: it runs the tests, builds on a Windows runner
and an Ubuntu 22.04 runner, checks that no key or `.env` is inside, smoke-tests the Linux build, and attaches both files to the
GitHub Release for that tag:

```powershell
git tag v1.0.1
git push origin v1.0.1
```

Then test the installers on clean machines (no Python, Node.js or Docker), one Windows and one Ubuntu, as a player would.

> Building from an Anaconda Python on Windows can bundle a mismatched OpenSSL DLL (`DLL load failed while importing _ssl`).
> Use the python.org build of Python 3.12 for installers, as the workflow does.

## The cost report

A developer tool, not part of the installer. It plays full games against the real model (18 questions, 1 hint, 1 correct
guess = 19 paid calls per game) and measures latency and cost.

1. In `.env` set `OPENAI_MODEL`, `OPENAI_PRICE_INPUT_PER_M` and `OPENAI_PRICE_OUTPUT_PER_M` (US dollars per million tokens).
2. Run `.\.venv\Scripts\python.exe -m twenty.report --runs 20` (add `--yes` to skip the question). It uses a throw-away
   SQLite file and never touches your real database.
3. Copy `reports/cost_report_<date>_<time>.md` and `.csv` to `submission/cost_report.md` and `submission/cost_report.csv`.

## Working rules

1. Never work on `main`: `git switch -c feature/<short-name>`, commit small, push the branch, open a pull request.
2. Never commit `.env`, `settings.json`, `twenty.db`, `reports/`, `node_modules/`, `build/`, `dist/`, installer files or a key.
   Before you push, both of these must print nothing:

   ```powershell
   git ls-files | Select-String -Pattern '(^|/)\.env$'
   ```

   ```powershell
   git grep -n -I -E "sk-[A-Za-z0-9_-]{20,}"
   ```

3. A pull request says what changed and how you checked it. Another team member reviews it before it is merged.
4. A new setting goes in `.env.example` with an empty value, and, if players should set it, in `SAVABLE` in
   `twenty/settings.py` and the pop-up.

## Where things live

| To change | Edit |
|---|---|
| The secrets, their facts, the 20-question and hint rules | `twenty/rules.py` |
| The host's prompts and the game flow (ask, guess, hint, out of questions) | `twenty/graph.py` |
| Starting, loading and saving games; leaderboard and stats | `twenty/game.py` |
| Which model is called, retries, a rejected key, timing and token counts | `twenty/llm.py`, `twenty/meter.py` |
| Accounts, sessions, password reset | `twenty/auth.py`, `twenty/mail.py` |
| The database (SQLite or PostgreSQL) and the tables | `twenty/db.py`, `twenty/sql/`, `schema.sql` |
| The settings loader and the settings file | `twenty/settings.py` |
| A web endpoint, the setup endpoints, serving the built page | `twenty/api.py`, then allow its path in `frontend/server/api/[...path].ts` |
| The launcher of the installed game | `twenty/launcher.py` |
| The first-run settings pop-up | `frontend/app/components/SetupDialog.vue`, `frontend/app/composables/useSetup.js` |
| The walk-around realm (terrain, sky, light, shrines, relic, altar, the wanderer, camera) | `frontend/app/utils/realm3d.js` (3D), `realmTextures.js` (the stone, bark, ground and cloth surfaces, drawn in code) and `frontend/app/components/RealmView.vue` (controls, dialogs, journal, map) |
| The realm's sounds (wind, crickets, fire, footsteps) and all other sounds | `frontend/app/composables/useSettings.js` |
| Forgot password pages | `frontend/app/pages/forgot.vue` (email, then code), `reset.vue` (the link) |
| The game page (start, realm, end), the duel intro, death and victory scenes | `frontend/app/pages/index.vue`, `frontend/app/components/TrialIntro.vue`, `DeathScreen.vue`, `VictoryScreen.vue` |
| The 3D world, fighters and Oracle | `frontend/app/utils/arena3d.js`, `duel3d.js`, `duel.js`, `frontend/app/components/ArenaBackground.vue`, `Oracle3D.vue` |
| Installer scripts and the release workflow | `installer/`, `.github/workflows/release.yml` |
