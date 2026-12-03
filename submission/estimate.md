# Cost and latency estimate

**Run:** model `gpt-6-luna`, 3 December 2026, 20 full games (all won), using `python -m twenty.report --runs 20`.
Each game follows the fixed script: 18 questions, 1 hint and 1 correct guess, so 20 moves and 19 paid model calls.
**Prices used:** $0.10 per million input tokens and $0.15 per million output tokens.
Full results: [cost_report.md](cost_report.md) and [cost_report.csv](cost_report.csv).

## Latency

The player waits **1.23 s on average** for the Oracle to answer one question (median 1.12 s), and **1.84 s at the 95th
percentile**. To a player this feels close to a normal chat reply: the "the Oracle ponders…" animation in the page covers it,
and 19 of 20 answers arrive in under two seconds. The slowest single answer in the run took 9.76 s, a one-off delay on
OpenAI's side; it happens rarely, but a player who meets it will notice the pause. A whole 20-move game spends about 23 s
waiting for the model in total, so nearly all of a real game's time is the player thinking and typing.

## Cost

| | Cost |
|---|---|
| One game (average) | **$0.00038** (median $0.00038, 95th percentile $0.00040) |
| 100 games | $0.00038 × 100 = **$0.038** |
| 1,000 games | $0.00038 × 1,000 = **$0.38** |

A game uses about 2,600 input tokens and 810 output tokens. Cost per game hardly varies (most expensive game $0.00040),
because every call sends the same short prompt and gets a short JSON answer. No replies needed a retry.

## One idea to lower cost and latency

The answer itself is one word, yet each call returns about 43 output tokens (810 per game, about 32% of the bill); the
rest is the model wrapping its reply in extra words. Using OpenAI's structured outputs (a JSON schema with an enum of the
four answers) and a `max_tokens` limit of about 10 would cut that to roughly 8 tokens per call, about 150 per game. I expect
the cost per game to drop by about a quarter (from $0.00038 to roughly $0.00028), and each answer to arrive a little
sooner because fewer tokens are generated. It would also make "unreadable reply" retries impossible. Input is the larger share (about 68%), so a second step is to cache the fixed part of the host prompt (rules and the secret's facts), which is the same
for every question in a game.
