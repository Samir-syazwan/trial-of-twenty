import pytest

from twenty import rules


def test_every_secret_has_facts_and_a_category():
    assert len(rules.SECRETS) >= 6
    for secret in rules.SECRETS:
        assert secret["facts"] and secret["category"]
        assert rules.BY_ID[secret["id"]] is secret


def test_limits_match_the_game_rules():
    assert rules.MAX_QUESTIONS == 20
    assert rules.HINT_AFTER == 10


def test_guesses_ignore_articles_case_and_plurals():
    assert rules.is_correct("elephant", "An Elephant")
    assert rules.is_correct("elephant", "elephants")
    assert rules.is_correct("bicycle", "the bike")
    assert not rules.is_correct("elephant", "a cat")


def test_lines_are_cleaned_and_limited():
    assert rules.clean_line("  is   it\talive? ") == "is it alive?"
    with pytest.raises(rules.BadMove):
        rules.clean_line("a")
    with pytest.raises(rules.BadMove):
        rules.clean_line("x" * (rules.MAX_LINE + 1))


def test_hints_never_name_the_secret():
    for secret in rules.SECRETS:
        assert not rules.mentions_secret(secret["id"], rules.fallback_hint(secret["id"]))
