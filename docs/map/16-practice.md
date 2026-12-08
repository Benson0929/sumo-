# Practice / tutorial

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · File: `ui/tutorial.js`

A 12-step tutorial inside a real match. The CPU becomes a sandbag that doesn't fight back, and nobody can win or lose.

```mermaid
flowchart LR
    S1["1 Move"] --> S2["2 Jump"] --> S3["3 Up special"] --> S4["4 Roll"] --> S5["5 Jab ×3"] --> S6["6 Heavy"]
    S6 --> S7["7 Charged heavy"] --> S8["8 Dash"] --> S9["9 Air attack"] --> S10["10 Slam"] --> S11["11 Parry"] --> S12["12 Clash ×12"]
    S12 --> FREE["Free practice<br/>vs. the sandbag"]
```

- Each step shows the keys, and it has to be done twice to pass (moving only once).
- In the parry step, the sandbag walks up and throws slow charged heavies with the same timing every time, so the timing is easy to learn.
- Enter skips the tutorial.
