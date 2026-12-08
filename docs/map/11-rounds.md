# Rounds and match

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now (result screen: 🟧 temporary version) · File: `game/match.js`

```mermaid
stateDiagram-v2
    [*] --> Intro: start match
    Intro: Intro, both fighters drop from 22 m and slam onto the platform
    Play: Play, READY / GO, then fight
    RoundEnd: Round end, KO effect, winner gets a point
    Over: Match over, winner and score, press R for a rematch
    Intro --> Play: both landed and stood up
    Play --> RoundEnd: first fighter out loses the round
    RoundEnd --> Intro: nobody has 2 wins
    RoundEnd --> Over: someone has 2 wins
    Over --> Intro: R
```

- **Ring out:** the losing fighter's body breaks into a cloud of red points, and the screen turns red for a moment.
- Each round resets positions, gauges, platform tilt and corner pressure.
- Rounds needed to win can be set to 1–3 (default 2).
