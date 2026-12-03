# Kept for old habits: `python main.py` still starts the backend.
# The real entry point is `python -m twenty.api` (see DEVELOPING.md).
from twenty.api import main

if __name__ == "__main__":
    main()
