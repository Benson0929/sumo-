# CPU opponent

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · File: `game/ai.js`

The CPU presses buttons on the same controller a player uses (see [Input](01-input.md)). It cannot do anything a player can't. Level 1–9 changes how fast it reacts and how often it makes the right choice.

```mermaid
flowchart TD
    S["Every decision"] --> T{"Tutorial running?"}
    T -->|yes| SB["Stand still as a sandbag<br/>(parry step: throws slow, readable heavy attacks)"]
    T -->|no| L{"Where am I?"}
    L -->|hanging on the edge| LE["Choose once: climb, jump up,<br/>attack up or roll up"]
    L -->|off the platform| REC["Steer back,<br/>use up special to return"]
    L -->|on the platform| O{"What is the opponent doing?"}
    O -->|charging a heavy attack| R1["Roll behind them"]
    O -->|attacking| R2["Back off, jump or roll away"]
    O -->|about to land a parryable hit| R3["Parry (level 4 and up)"]
    O -->|hanging on the edge| R4["Guard the edge,<br/>jump and slam them off"]
    O -->|open after a whiff| R5["Punish"]
    O -->|neutral| R6["Walk into range, then<br/>jab combo or heavy finisher"]
```

| Level | Difference |
|---|---|
| 1–3 | Handicapped: thinks longer, sometimes doesn't attack, rarely dodges, slow to recover, walks slower, short combos |
| 4+ | Full strength, also uses parry |
| Higher | Reacts faster and picks the right counter more often |
