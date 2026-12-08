# Combo counter

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/combo.js` (counting), `ui/combo.js` (badge)

```mermaid
flowchart LR
    H["Hit lands"] --> Q{"Same target and<br/>within 1.5 s of the last hit?"}
    Q -->|yes| UP["Count +1"]
    Q -->|no| ONE["Count = 1"]
    UP --> S{"Count ≥ 3?"}
    S -->|yes| B["Show 'N COMBOS' on that<br/>player's side of the screen"]
    BL["Hit parried"] --> Z["Count = 0"]
    GH["Getting hit"] --> Z
    TM["1.5 s with no hit"] --> Z
```

The timer runs in game time, so it stops during hit stop and pause. Player 1's badge is on the left, player 2's on the right. The badge's font is still being designed.
