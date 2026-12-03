# Twenty Questions: cost and speed report

Model: gpt-6-luna. Games played: 20 (20 won). Each game is a fixed script: 18 questions, 1 hint and a final correct guess (20 moves).

## Latency (seconds)

| What | Average | Median | 95th percentile | Slowest |
|---|---|---|---|---|
| Game (20 moves) | 23.35 | 22.66 | 25.80 | 32.24 |
| Model move | 1.23 | 1.12 | 1.84 | 9.76 |
| Model call | 1.20 | 1.10 | 1.82 | 9.74 |

## Tokens and calls (average per game)

- Model calls: 19.0
- Input tokens: 2606
- Output tokens: 810
- Retries after an unreadable reply (all games): 0

## Cost (USD)

Prices used: $0.1 per million input tokens, $0.15 per million output tokens.

| What | Average | Median | 95th percentile | Most expensive |
|---|---|---|---|---|
| One game | $0.00038 | $0.00038 | $0.00040 | $0.00040 |

Total for 20 games: $0.00764
