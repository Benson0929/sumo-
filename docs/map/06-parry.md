# Parry and dodging

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/movement.js`, `game/combat.js`

Defence is about timing, not holding a button. (Shield, grab and air dodge exist in the code but are switched off.)

```mermaid
flowchart TD
    P["Press I"] --> W["0.4 s parry window<br/>pale blue flash"]
    W --> Q{"Hit arrives in the window?"}
    Q -->|yes| OK["Success: attacker bounces back, is stunned,<br/>and takes half of their own damage"]
    Q -->|no| MISS["Miss: stuck for 0.35 s"]
    Q -->|jab 1, jab 2, air attack or slam| NO["Cannot be parried: hit lands normally"]
```

- **Roll (K):** invincible in the middle of the roll; a heavy attack right after a roll comes out almost instantly.
- **Reflected damage never fills a gauge row**, so a parry can't start the 12-hit clash.
- The CPU uses parry from level 4. Against a held, charging heavy attack it has to guess, so it can be faked out.
