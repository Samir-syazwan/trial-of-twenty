import pytest

from twenty import auth, db


@pytest.fixture(autouse=True)
def tables():
    db.init()


def test_register_gives_a_game_id_and_login_works_with_email_or_username():
    user_id = auth.register("Zz_Me@Example.test", "zz_me", "longpassword1")
    user = auth.user_by_id(user_id)
    assert user["player_id"].startswith("TQ-") and len(user["player_id"]) == 9
    assert user["email"] == "zz_me@example.test"
    assert auth.user_from_token(auth.login("ZZ_ME", "longpassword1"))["id"] == user_id
    assert auth.user_from_token(auth.login("zz_me@example.test", "longpassword1"))["id"] == user_id


def test_wrong_password_and_duplicates_are_refused():
    auth.register("zz_me@example.test", "zz_me", "longpassword1")
    with pytest.raises(auth.AuthError):
        auth.login("zz_me", "wrong-password")
    with pytest.raises(auth.AuthError):
        auth.register("ZZ_ME@example.test", "zz_other", "longpassword1")
    with pytest.raises(auth.AuthError):
        auth.register("zz_x@example.test", "ZZ_Me", "longpassword1")


def test_passwords_are_hashed():
    user_id = auth.register("zz_me@example.test", "zz_me", "longpassword1")
    stored = auth.user_by_id(user_id)["password_hash"]
    assert "longpassword1" not in stored and stored.startswith("pbkdf2$")


def test_reset_changes_the_password_and_ends_sessions():
    user_id = auth.register("zz_me@example.test", "zz_me", "longpassword1")
    old = auth.new_session(user_id)
    token = auth.start_reset("zz_me@example.test")
    auth.finish_reset(token, "brandnewpass2")
    assert auth.user_from_token(old) is None
    auth.login("zz_me", "brandnewpass2")
    with pytest.raises(auth.AuthError):
        auth.finish_reset(token, "anotherpass3")


def test_username_change_keeps_the_game_id():
    user_id = auth.register("zz_me@example.test", "zz_me", "longpassword1")
    before = auth.user_by_id(user_id)
    auth.set_username(before, "zz_new_name")
    after = auth.user_by_id(user_id)
    assert after["username"] == "zz_new_name" and after["player_id"] == before["player_id"]
