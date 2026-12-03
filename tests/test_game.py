import pytest

from twenty import rules
from twenty.game import Store


@pytest.fixture
def store():
    return Store()


def ask(store, game_id, text="Is it big? yes"):
    return store.play(game_id, {"action": "ask", "text": text})


def test_a_question_uses_one_turn_and_the_answer_stays_hidden(store, sandbox):
    game_id = store.create(secret_id="cat")
    view = ask(store, game_id)
    assert view["used"] == 1 and view["status"] == "playing"
    assert view["history"][-1] == {"who": "host", "text": "yes"}
    assert view["answer"] is None
    assert sandbox.calls == 1


def test_hint_unlocks_after_ten_questions_and_only_once(store):
    game_id = store.create(secret_id="cat")
    with pytest.raises(rules.BadMove):
        store.play(game_id, {"action": "hint"})
    for _ in range(rules.HINT_AFTER):
        view = ask(store, game_id)
    assert view["hint_ready"]
    view = store.play(game_id, {"action": "hint"})
    assert view["history"][-1]["text"].startswith("Hint:")
    with pytest.raises(rules.BadMove):
        store.play(game_id, {"action": "hint"})


def test_right_guess_wins_and_reveals_the_answer(store):
    game_id = store.create(secret_id="elephant")
    view = store.play(game_id, {"action": "guess", "text": "an elephant"})
    assert view["status"] == "won" and view["answer"] == "elephant"


def test_wrong_guess_costs_a_turn(store):
    game_id = store.create(secret_id="elephant")
    view = store.play(game_id, {"action": "guess", "text": "a cat"})
    assert view["status"] == "playing" and view["used"] == 1


def test_twenty_moves_without_the_answer_lose(store):
    game_id = store.create(secret_id="cat")
    for _ in range(rules.MAX_QUESTIONS):
        view = ask(store, game_id, "Is it heavy?")
    assert view["status"] == "lost" and view["answer"] == "cat"
    with pytest.raises(rules.BadMove):
        ask(store, game_id)


def test_results_are_saved_for_the_leaderboard(store):
    from twenty import auth, db
    from twenty.game import leaderboard, stats
    user_id = auth.register("zz_me@example.test", "zz_me", "longpassword1")
    game_id = store.create(user_id, "cat")
    store.play(game_id, {"action": "guess", "text": "cat"})
    assert stats(user_id)["wins"] == 1
    assert leaderboard()[0]["username"] == "zz_me"
    assert db.one("SELECT finished_at FROM games WHERE id = %s", (game_id,))["finished_at"]
