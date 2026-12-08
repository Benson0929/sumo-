# Attacks and hits

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/combat.js`, move table in `game/params.js`

Every attack has three phases: **startup** (wind-up), **active** (can hit), **recovery** (cool-down). A hit freezes the game for a moment ("hit stop"), so heavier hits feel heavier.

```mermaid
flowchart LR
    P["Press attack"] --> SU["Startup"] --> AC["Active<br/>check reach and angle"] --> RC["Recovery"]
    AC --> H{"Touches opponent?"}
    H -->|no| WH["Whiff: longer recovery,<br/>open to punishment"]
    H -->|invincible: rolling, climbing| WH
    H -->|parried| PR["See Parry"]
    H -->|yes| HIT["Hit"]
    HIT --> D["Add to gauge<br/>see Gauge"]
    HIT --> ST["Hit stop + screen shake"]
    HIT --> FX["Effects: slash trail, sweat,<br/>muscle ripple"]
    HIT --> CB["Combo counter"]
    D --> KB["Knockback"]
```

| Move | Input | Role |
|---|---|---|
| Jab 1 → 2 → 3 | J, J, J | Fast, long reach, builds the gauge; only the 3rd hit really pushes |
| Dash attack | tap direction twice + J | Rush forward and push the opponent away |
| Heavy | L (hold up to 2 s to charge) | Slow, short, big knockback; finisher. Charging gives armour: jabs can't interrupt it |
| Air attack | Space + J | Hits all around in the air |
| Slam | Space + L | Dive straight down; shakes the platform and can knock hanging opponents off |
| Up special | Space in the air | Rising hit; used to get back to the platform |
| Get-up attack | J while climbing back | Hit the opponent guarding the edge |
| Taunt | P | No hitbox |

Rules between moves: air attack beats slam (a slam can't hit someone doing an air attack). Hitting downhill on a tilted platform launches further; hitting towards a collapsed corner launches further still.

**Close call:** if a hit is predicted to knock the opponent out, the game briefly goes into slow motion and the camera leans towards them.
