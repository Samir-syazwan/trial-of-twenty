import threading
import uuid

from twenty import db, rules
from twenty.graph import build_graph

class Store:
    def __init__(self):
        db.init()
        saver = db.checkpointer()
        saver.setup()
        self.graph = build_graph(saver)
        self.locks: dict[str, threading.Lock] = {}

    def create(self, user_id:int|None=None, secret_id:str|None=None):
        game_id = uuid.uuid4().hex
        db.run("INSERT INTO games (id, user_id, secret_id, created_at) VALUES (%s, %s, %s, %s)",
               (game_id, user_id, secret_id or rules.pick_secret(), db.now()))
        return game_id

    def game(self, game_id:str):
        row = db.one("SELECT * FROM games WHERE id = %s", (game_id,))
        if not row:
            raise KeyError(game_id)
        return row

    def latest_id(self, user_id:int):
        row = db.one("SELECT id FROM games WHERE user_id = %s ORDER BY created_at DESC LIMIT 1", (user_id,))
        return row["id"] if row else None

    def state(self, game_id:str):
        return self.graph.get_state({"configurable": {"thread_id": game_id}}).values

    def check(self, game_id:str, turn:dict):
        values = self.state(game_id)
        if values.get("status") in ("won", "lost"):
            raise rules.BadMove("Game Over. Start a new one.")
        if turn["action"] == "hint":
            if values.get("hinted"):
                raise rules.BadMove("You have already used your hint.")
            if values.get("used", 0) < rules.HINT_AFTER:
                raise rules.BadMove(f"A hint unlocks after {rules.HINT_AFTER} questions.")

    def play(self, game_id:str, turn:dict):
        game = self.game(game_id)
        with self.locks.setdefault(game_id, threading.Lock()):
            self.check(game_id, turn)
            if turn["action"] != "hint":
                turn = {"action": turn["action"], "text": rules.clean_line(turn.get("text", ""))}
            self.graph.invoke({"turn": turn, "secret_id": game["secret_id"]}, {"configurable": {"thread_id": game_id}})
            view = self.view(game_id)
            finished = None if view["status"] == "playing" else db.now()
            db.run("UPDATE games SET status = %s, used = %s, finished_at = %s WHERE id = %s",
                   (view["status"], view["used"], finished, game_id))
        return view

    def view(self, game_id:str):
        values = self.state(game_id)
        secret = rules.BY_ID[self.game(game_id)["secret_id"]]
        status = values.get("status", "playing")
        used = values.get("used", 0)
        return {
            "id": game_id,
            "category": secret["category"],
            "history": values.get("history", []),
            "used": used,
            "max": rules.MAX_QUESTIONS,
            "status": status,
            "hint_ready": status == "playing" and used >= rules.HINT_AFTER and not values.get("hinted", False),
            "answer": secret["name"] if status != "playing" else None,
        }

def leaderboard(limit:int=20):
    return db.many("""
        SELECT users.username, users.player_id,
               COUNT(games.id) AS played,
               COUNT(*) FILTER (WHERE games.status = 'won') AS wins,
               MIN(CASE WHEN games.status = 'won' THEN games.used END) AS best
        FROM users JOIN games ON games.user_id = users.id
        WHERE games.status IN ('won', 'lost')
        GROUP BY users.id
        ORDER BY wins DESC, best ASC NULLS LAST, played ASC
        LIMIT %s""", (limit,))

def recent_games(user_id:int, limit:int=10):
    rows = db.many("SELECT id, secret_id, status, used, created_at FROM games WHERE user_id = %s ORDER BY created_at DESC LIMIT %s",
                   (user_id, limit))
    return [{
        "id": row["id"],
        "category": rules.BY_ID[row["secret_id"]]["category"],
        "answer": rules.BY_ID[row["secret_id"]]["name"] if row["status"] != "playing" else None,
        "status": row["status"],
        "used": row["used"],
        "created_at": row["created_at"] if isinstance(row["created_at"], str) else row["created_at"].isoformat(),
    } for row in rows]

def stats(user_id:int):
    return db.one("""
        SELECT COUNT(*) AS played,
               COUNT(*) FILTER (WHERE status = 'won') AS wins,
               MIN(CASE WHEN status = 'won' THEN used END) AS best
        FROM games WHERE user_id = %s AND status IN ('won', 'lost')""", (user_id,))
