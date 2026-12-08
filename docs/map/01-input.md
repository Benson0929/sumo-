# Input

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/input.js`, `game/controller.js`

Keyboard and gamepad presses are turned into the same small "controller" that the CPU also uses. The game rules never look at the keyboard directly, only at the controller. This means a human, the CPU, or (later) an online opponent can all drive a fighter the same way.

```mermaid
flowchart LR
    K["Keyboard"] --> H["Player controller"]
    G["Gamepad"] --> H
    AI["CPU brain<br/>game/ai.js"] --> C2["CPU controller"]
    H --> F1["Player's fighter"]
    C2 --> F2["CPU's fighter"]
    NET["Online opponent<br/>(planned)"] -.-> C2
```

**The controller** holds a move direction plus a short buffer of pressed buttons. A press is remembered for about 0.15 s (0.3 s for roll), so a button pressed slightly early still counts.

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | W A S D / arrows | Left stick / d-pad (half = walk, full = run) |
| Jump (in the air again = up special) | Space | A |
| Attack | J | X |
| Heavy attack (hold to charge) | L | Y / RT |
| Roll | K | B / LB |
| Parry | I | RB |
| Taunt | P | LT |
| Dash attack | tap a direction twice, then J | flick the stick, then X |
| Pause | Esc | Menu |
| Rematch | R | Y while paused |

Movement is relative to the screen: "up" always means away from the camera, even when the camera turns.
