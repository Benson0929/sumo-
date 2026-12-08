# Platform tilt and corner collapse

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/combat.js` (`stepTilt`), `match/bearers.js` (corner pressure), `match/statues.js` (the four statues), `fx/debris.js`

The platform is held up by four bronze statues. It tilts under the fighters' weight, and heavy hits can make a corner give way.

```mermaid
flowchart TD
    W["Fighters' positions × weight"] --> T["Platform tilts towards them<br/>(spring: overshoots and settles)"]
    LD["Landings, heavy hits"] --> K["Platform jolts"]
    K --> T
    HV["Heavy hits, slams, launched<br/>fighters landing near a corner"] --> P["Corner pressure builds<br/>debris falls"]
    P --> F{"Pressure full?"}
    F -->|no, and no attacks for a while| DEC["Pressure fades"]
    F -->|yes| COL["Collapse: statue kneels,<br/>platform tips hard to that corner,<br/>white flash, debris"]
    COL --> PULL["Fighters pulled towards the corner;<br/>hits towards it launch further"]
    COL -->|after 7 s| UP["Pushed back up,<br/>4 s protection"]
    T --> SL["Fighters slide downhill;<br/>downhill hits launch further"]
```

Normal walking and landing don't build corner pressure; only attacks do.
