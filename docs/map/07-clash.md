# 12-hit clash

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · File: `game/combat.js` (`startClash`, `stepClash`, `endClash`)

When a hit fills a whole row of the opponent's gauge, the fight pauses into a button-mash finisher.

```mermaid
sequenceDiagram
    participant A as Attacker
    participant V as Defender
    participant C as Camera
    A->>V: hit fills a gauge row
    Note over A,V: defender is frozen and can't act
    C->>C: moves in close, circles once in 3 s
    loop press J or L, 12 times within 4 s
        A->>V: one punch per press (fast presses = fast punches)
        Note over V: one cell of the row turns red
    end
    alt 12 presses in time
        A->>V: 12th: close-up hook finisher
        Note over V: row locks red, launched with the next row's power
    else time runs out
        Note over V: row drops back to half, 1 s invincible
        V-->>A: attacker is pushed away
    end
```

- Only starts if the defender is on the platform. Off-stage, the gauge stops just short of full.
- In the air, both fighters stay in the air until it's done, then both get their jump and up special back.
- Fighter 2 throws its own zombie-style punches in the combo.
