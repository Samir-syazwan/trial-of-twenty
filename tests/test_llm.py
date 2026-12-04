import httpx
import openai

from twenty import llm

FAKE_KEY = "sk-test-not-a-real-key-000000000000"


def bad_request(message):
    response = httpx.Response(400, request=httpx.Request("POST", "https://api.openai.com/v1/chat/completions"))
    return openai.BadRequestError(message, response=response, body={"message": message, "type": "invalid_request_error"})


class NewerModel:
    """Acts like a newer OpenAI model: the old max_tokens setting is a bad request."""
    calls = []

    def __init__(self, api_key, timeout):
        self.chat = self
        self.completions = self

    def create(self, **kwargs):
        NewerModel.calls.append(kwargs)
        if "max_tokens" in kwargs:
            raise bad_request("Unsupported parameter: 'max_tokens' is not supported with this model.")
        if kwargs["model"] == "gpt-typo":
            raise bad_request(f"The model `gpt-typo` does not exist. Your key {FAKE_KEY} was used.")
        return object()


def test_test_key_works_with_newer_models(monkeypatch):
    monkeypatch.setattr(openai, "OpenAI", NewerModel)
    assert llm.test_key(FAKE_KEY, "gpt-6-luna") is None
    assert "max_tokens" not in NewerModel.calls[-1]


def test_a_bad_request_says_why_and_hides_the_key(monkeypatch):
    monkeypatch.setattr(openai, "OpenAI", NewerModel)
    message = llm.test_key(FAKE_KEY, "gpt-typo")
    assert "gpt-typo" in message and "does not exist" in message
    assert FAKE_KEY not in message
