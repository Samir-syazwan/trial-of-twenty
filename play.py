from twenty import rules
from twenty.game import Store

def to_turn(text:str):
    lowered = text.lower()
    if lowered == "hint":
        return {"action": "hint"}
    if lowered.startswith("guess "):
        return {"action": "guess", "text": text[6:]}
    return {"action": "ask", "text": text}

def play_one(store:Store):
    game_id = store.create()
    view = store.view(game_id)
    print(f"\nI am thinking of something. Category: {view['category']}.")
    print(f"You have {view['max']} questions. Type a question, 'guess <thing>' or 'hint'.")
    shown = 0
    hint_told = False
    while view["status"] == "playing":
        text = input(f"[{view['used']}/{view['max']}] > ").strip()
        if not text:
            continue
        try:
            view = store.play(game_id, to_turn(text))
        except rules.BadMove as error:
            print(f"! {error}")
            continue
        for item in view["history"][shown:]:
            if item["who"] == "host":
                print(f"Host: {item['text']}")
        shown = len(view["history"])
        if view["hint_ready"] and not hint_told:
            print("Your hint is ready. Type 'hint' to use it.")
            hint_told = True
    if view["status"] == "won":
        print(f"You won in {view['used']} questions! It was {view['answer']}.")
    else:
        print(f"You lost. It was {view['answer']}.")

def main():
    store = Store()
    try:
        while True:
            play_one(store)
            if input("Play again? (y/n) ").strip().lower() not in ("y", "yes"):
                break
    except (KeyboardInterrupt, EOFError):
        print()
    print("Thanks for playing. Bye!")

if __name__ == "__main__":
    main()
