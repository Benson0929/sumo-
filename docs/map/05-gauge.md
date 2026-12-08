# Damage gauge and knockback

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/params.js`, `game/combat.js`, display in `ui/hud.js`

There is no health bar. Getting hit fills a gauge, and **the fuller the gauge, the further you fly**. You lose by being knocked off the platform.

```mermaid
flowchart TD
    H["Get hit"] --> A["Gauge fills<br/>3 rows × 12 cells"]
    A --> F{"Did this hit fill a whole row?"}
    F -->|no| KB["Knockback"]
    F -->|yes, on the platform| CL["12-hit clash<br/>see Clash"]
    CL -->|attacker wins| LOCK["Row locks red<br/>and the finisher launches"]
    CL -->|attacker fails| HALF["Row drops back to half"]
    A --> R{"No hits for 6 s?"}
    R -->|yes| DEC["Unlocked cells drain slowly<br/>(1 cell per 1.5 s)"]
```

**Knockback** = (base power + growth × gauge + row bonus) × slope factor ÷ fighter weight

| Locked rows | Heavy attack | Jab 3 / dash / air attack |
|---|---|---|
| 0 | stays on the platform | near the edge: ends up hanging |
| 1 | from the centre: off the platform; near the edge: ring out | near the edge: off the platform |
| 2 | ring out even from the centre | near the edge: ring out; centre: off the platform |

Each cell = 6 points. Locked (red) rows never drain.
