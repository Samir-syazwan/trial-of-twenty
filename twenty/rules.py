import re
import secrets

from twenty.settings import clean_text

MAX_QUESTIONS = 20
HINT_AFTER = 10
MAX_LINE = 200

SECRETS = [
    {"id": "elephant", "name": "elephant", "aliases": ["elephants"], "category": "animal",
     "facts": ["it is an animal", "it is very big", "it has a trunk", "it has four legs",
               "it is grey", "it lives on lands", "it has big ears", "it lives in Africa or Asia"]},
    {"id": "cat", "name": "cat", "aliases": ["cats", "kitten"], "category": "animal",
     "facts": ["it is an animal", "it is a pet", "it has four legs", "it has whiskers",
               "it says meow", "it has fur", "it likes to chase mice"]},
    {"id": "penguin", "name": "penguin", "aliases": ["penguins"], "category": "animal",
     "facts": ["it is an animal", "it is a bird", "it cannot fly", "it can swim",
               "it is black and white", "it lives in cold places", "it eats fish"]},
    {"id": "apple", "name": "apple", "aliases": ["apples"], "category": "food",
     "facts": ["it is a food", "it is a fruit", "it grows on a tree", "it can be red or green",
               "it is round", "it is sweet", "it has seeds inside"]},
    {"id": "pizza", "name": "pizza", "aliases": ["pizzas"], "category": "food",
     "facts": ["it is a food", "it is round and flat", "it has cheese on top",
               "it is baked in an oven", "it comes from italy", "it is cut into slices"]},
    {"id": "bicycle", "name": "bicycle", "aliases": ["bike", "bicycles", "bikes"], "category": "vehicle",
     "facts": ["it is a vehicle", "it has two wheels", "it has pedals", "it has no engine",
               "people ride it", "it has handlebars", "it has a chain"]},
    {"id": "car", "name": "car", "aliases": ["cars", "automobile"], "category": "vehicle",
     "facts": ["it is a vehicle", "it has four wheels", "it has an engine", "it drives on roads",
               "it has doors", "it has a steering wheel", "it needs fuel or electricity"]},
    {"id": "guitar", "name": "guitar", "aliases": ["guitars"], "category": "object",
     "facts": ["it is a musical instrument", "it has strings", "it is made of wood",
               "you play it with your fingers", "it has a neck", "it makes music"]},
    {"id": "umbrella", "name": "umbrella", "aliases": ["umbrellas"], "category": "object",
     "facts": ["it is an object", "it keeps you dry", "it is used in the rain", "it can open and close",
               "it has a handle", "you hold it over your head"]},
    {"id": "sun", "name": "sun", "aliases": ["the sun"], "category": "nature",
     "facts": ["it is in the sky", "it is very hot", "it is a star", "it gives light",
               "it is very far away", "it is yellow", "you see it in the day", "it is round"]},
]

BY_ID = {item["id"]: item for item in SECRETS}

class BadMove(Exception):
    pass

def pick_secret():
    return secrets.choice(SECRETS)["id"]

def clean_line(text:str):
    text = clean_text(text)
    if not 2 <= len(text) <= MAX_LINE:
        raise BadMove(f"Type between 2 and {MAX_LINE} characters.")
    return text

def normal(text:str):
    text = " ".join(re.findall(r"[a-z]+", text.lower()))
    return re.sub(r"^(a|an|the) ", "", text)

def is_correct(secret_id:str, guess:str):
    secret = BY_ID[secret_id]
    return normal(guess) in {normal(name) for name in [secret["name"], *secret["aliases"]]}

def mentions_secret(secret_id:str, text:str):
    secret = BY_ID[secret_id]
    lowered = text.lower()
    return any(re.search(rf"\b{re.escape(name.lower())}\b", lowered) for name in {secret["name"], *secret["aliases"]})

def fallback_hint(secret_id:str):
    return BY_ID[secret_id]["facts"][3].capitalize() + "."