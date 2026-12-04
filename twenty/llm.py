import json
import re
import time
from functools import lru_cache

import openai
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, ValidationError

from twenty.meter import meter
from twenty.settings import openai_settings


class BadReply(RuntimeError):
    pass


class KeyProblem(RuntimeError):
    """OpenAI refused the key (missing, revoked, no credit). The page reopens Settings."""


@lru_cache
def get_llm():
    options = openai_settings()
    return ChatOpenAI(model=options["model"], api_key=options["api_key"], temperature=1)


def forget_llm():
    """Call after the key or model changes in Settings."""
    get_llm.cache_clear()


def ask(system: str, user: str):
    try:
        llm = get_llm()
    except RuntimeError as error:  # no key saved yet
        raise KeyProblem("Add your OpenAI API key in Settings to play.") from error
    started = time.perf_counter()
    try:
        reply = llm.invoke([SystemMessage(system), HumanMessage(user)])
    except openai.AuthenticationError as error:
        raise KeyProblem("OpenAI rejected your API key. Check it in Settings.") from error
    except openai.PermissionDeniedError as error:
        raise KeyProblem("Your OpenAI key cannot use this model. Check it in Settings.") from error
    except openai.RateLimitError as error:
        if "insufficient_quota" in str(error):
            raise KeyProblem("Your OpenAI account has no credit left. Add credit or change the key in Settings.") from error
        raise
    usage = getattr(reply, "usage_metadata", None) or {}
    meter.record(time.perf_counter() - started, int(usage.get("input_tokens", 0)), int(usage.get("output_tokens", 0)))
    return str(reply.text).strip()


def ask_json(system: str, user: str, shape: type[BaseModel], tries: int = 2):
    rule = "\nReply with only a Json object with the fields: " + ", ".join(shape.model_fields) + "."
    for _ in range(tries):
        found = re.search(r"\{.*\}", ask(system + rule, user), re.DOTALL)
        try:
            return shape.model_validate(json.loads(found.group(0)))
        except (AttributeError, json.JSONDecodeError, ValidationError):
            continue
    raise BadReply(f"No valid {shape.__name__} in the model's answers")


def test_key(api_key: str, model: str) -> str | None:
    """One tiny request. Returns None when the key works, else a message.

    No token limit is sent: newer models refuse the old `max_tokens` setting with a
    "bad request", and the game itself never sets one. The reply is one word anyway."""
    try:
        client = openai.OpenAI(api_key=api_key, timeout=30)
        client.chat.completions.create(model=model, messages=[{"role": "user", "content": "Reply with the single word: ok"}])
        return None
    except openai.AuthenticationError:
        return "OpenAI rejected this key."
    except openai.NotFoundError:
        return f"The model '{model}' was not found for this key."
    except openai.PermissionDeniedError:
        return "This key cannot use that model."
    except openai.RateLimitError as error:
        return "This account has no credit left." if "insufficient_quota" in str(error) else "OpenAI is busy, try again."
    except openai.APIConnectionError:
        return "Could not reach OpenAI. Check your internet connection."
    except openai.BadRequestError as error:
        # OpenAI says why (for example a mistyped model name); show that, never the key
        body = error.body if isinstance(error.body, dict) else {}
        reason = str((body.get("error") or body).get("message") or "").strip()
        reason = re.sub(r"sk-[A-Za-z0-9_\-*]{6,}", "sk-…", reason)[:220]
        return f"OpenAI refused the test for model '{model}': {reason}" if reason else f"OpenAI refused the test for model '{model}'."
    except openai.OpenAIError as error:
        return f"OpenAI error: {type(error).__name__}"
