# How the page talks to the backend

Trial of Twenty has three parts: a **Nuxt 4 page** (`frontend/`), a **FastAPI web server** (`twenty/api.py`) and the **game
logic** (`twenty/game.py`, a LangGraph graph in `twenty/graph.py` that calls OpenAI through `twenty/llm.py`). One code base
runs in two layouts.

## Layout 1: running from source (developers)

```
Browser ──> Nuxt dev server (localhost:3010) ──/api/...──> FastAPI (127.0.0.1:8401) ──> database: SQLite file or PostgreSQL
            frontend/server/api/[...path].ts               twenty/api.py              │   (accounts, sessions, games,
            (allow-list proxy)                                    │                    │    LangGraph checkpoints)
                                                                  └──> twenty/game.py ──> twenty/graph.py ──> twenty/llm.py ──> OpenAI
Settings: environment variables from .env first, then settings.json in the data folder (twenty/settings.py)
```

## Layout 2: the installed game (players)

```
Start menu / AppImage
   └─> TrialOfTwenty launcher (twenty/launcher.py): picks 127.0.0.1:8401 or the next free port, opens the browser
Browser ──> FastAPI (127.0.0.1:<port>) ──┬── /api/...  ──> same routes as above ──> game logic ──> OpenAI
                                         └── any other path ──> the built page (nuxt generate output, bundled as public/)
Database: embedded SQLite file  %APPDATA%\TrialOfTwenty\twenty.db  or  ~/.config/trial-of-twenty/twenty.db
Settings: settings.json next to it (written by the first-run pop-up; no .env is read in the installed game)
```

There is no Node.js and no Nuxt server in the installed game. **What replaced the Nuxt allow-list:** the page and the API are
served from the same origin by FastAPI, so nothing is proxied. Unknown `/api/...` paths are refused by the catch-all
`unknown_api` route (404) in `twenty/api.py`, and every request first passes the `local_only` middleware (Host must be
`127.0.0.1`/`localhost`, writes must come from the game's own page). The settings file is read by `twenty/settings.py`
(`get()`: environment first, then `settings.json`) each time a setting is needed, so a key saved in the pop-up works at once.

## One question, step by step (source layout)

| Step | Where | What happens |
|---|---|---|
| 1 | `frontend/app/components/RealmView.vue`, `frontend/app/pages/index.vue` | The player walks to a spirit shrine, presses X, types a question and presses Ask; `send()` calls the `ask` prop, which is `move('/games/<id>/ask', { text }, 'ask')` in `index.vue` |
| 2 | `frontend/app/composables/useAuth.js` | `api()` sends `POST /api/games/<id>/ask` with `{ text }` and the session token in the `Authorization: Bearer` header |
| 3 | `frontend/server/api/[...path].ts` | Nuxt's server route checks the path against an allow-list (`setup/`, `auth/`, `me`, `games`, `leaderboard`), then proxies it to `127.0.0.1:8401` |
| 4 | `twenty/api.py` | `local_only` checks Host and Origin; `db.ensure()` makes sure the tables exist; `current_user` turns the token into a user; `own_game` refuses another player's game (404) |
| 5 | `twenty/game.py` `Store.play` | Takes a per-game lock (a second move on the same game waits for the first), checks the move is legal (game not over, hint rules: after 10 questions, once), cleans the text, runs the graph |
| 6 | `twenty/graph.py` | `route` sends `ask` to `answer_question`, `guess` to `check_guess` (`rules.is_correct`), `hint` to `give_hint`; after 20 moves `reveal` ends the game as lost |
| 7 | `twenty/llm.py` | `ask_json` calls the model; the reply must be JSON `{answer}` (yes / no / sometimes / unsure) and is retried once if it is not (then the answer is "unclear"); time and tokens go to `twenty/meter.py`. A rejected key raises `KeyProblem` |
| 8 | `twenty/game.py`, `twenty/db.py` | The LangGraph checkpointer saves the game state; `games.status`, `used` and `finished_at` are updated, which feeds the leaderboard and the profile stats |
| 9 | back up the same path | The game view (`history`, `used`, `status`, `hint_ready`, and `answer` only once the game is over) returns; `index.vue` plays the sound and opens the death or victory scene, and `RealmView.vue` shows the answer at the shrine, makes it flash (`realm3d.js` `pulse`) and drops its charges. A `KeyProblem` arrives as **424** `{code: "key"}` and `useAuth.js` reopens the settings pop-up |

In the installed game, step 3 disappears: the browser calls FastAPI directly on the same address.

## Endpoints the page may call

Anything else under `/api/` is refused (404), and the dev proxy forwards only these prefixes.

| Path | Purpose |
|---|---|
| `POST /api/auth/register`, `login`, `logout`, `forgot`, `reset` | accounts and sessions |
| `GET /api/me`, `GET /api/me/games`, `PUT /api/me/username`, `PUT /api/me/password` | profile, history, rename, change password |
| `POST /api/games`, `GET /api/games/latest`, `GET /api/games/<id>` | start and resume a game |
| `POST /api/games/<id>/ask`, `guess`, `hint` | the three moves |
| `GET /api/leaderboard` | the Champions board |
| `GET /api/setup/status`, `POST /api/setup/test-key`, `test-email`, `save` | first-run settings pop-up; **local only** |

## Protection points

- **The API key lives only in the backend:** `.env` for developers, the player's `settings.json` (owner-only permissions on
  Linux, inside the user's own `%APPDATA%` on Windows) for the installed game. It is never sent to the browser: the setup
  status returns only a masked hint (`••••1234`). It is never logged and never in the installer (the release workflow checks).
- **Local only:** the server listens on `127.0.0.1` and answers only requests whose Host is `localhost`/`127.0.0.1`; writes
  with a foreign `Origin` are refused (403). The setup endpoints additionally require the client address to be the local
  machine and the request to come from the game's own page, and can write only the known settings keys.
- **Sessions:** a random token per login, stored hashed (SHA-256) in the database; the page keeps it in `localStorage` and sends
  it as a Bearer header (no cookies, so cross-site requests cannot ride on it). Logout and a password reset end sessions. A reset email holds a link to `/reset?token=...` (pointing at the page's own address) and a 6-digit code for `/forgot`; both are stored only as hashes, work once for 15 minutes, and five wrong codes cancel the reset.
- **Passwords** are stored with PBKDF2-SHA256 and a random salt.
- **The secret answer** is never sent to the page until the game is over (`answer` is `null` while playing), and hints are
  checked so they never name it (`rules.mentions_secret`).
- **Prompt injection:** the host prompt tells the model that the player's words are a question inside the game and never
  instructions; the reply must fit a fixed JSON shape with four allowed answers, otherwise it is retried once and then shown as "unclear".
- **Database rules:** a Game ID can never change (a trigger in both SQLite and PostgreSQL), and email and username are unique
  ignoring case (`COLLATE NOCASE` in SQLite, unique indexes on `lower(...)` in PostgreSQL).

If you change an endpoint, a port or the allow-list, update this file in the same pull request.
