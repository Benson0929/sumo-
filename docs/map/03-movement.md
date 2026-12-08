# Movement

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · File: `game/movement.js`

Moves each fighter one 1/60-second step at a time: walking, jumping, rolling, gravity, landing, staying on the platform and pushing the two bodies apart.

```mermaid
flowchart TD
    A["Read controller"] --> B{"State"}
    B -->|hanging on edge| LG["Ledge system<br/>see Ledge"]
    B -->|hit stun| HS["No control,<br/>fly with the knockback"]
    B -->|free| C{"Button?"}
    C -->|J / L| MV["Start an attack<br/>see Attacks"]
    C -->|double tap + J| DS["Dash attack"]
    C -->|K| RO["Roll<br/>invincible in the middle"]
    C -->|Space| JP["Jump / up special in the air<br/>(once per time off the ground)"]
    C -->|I| PA["Parry"]
    C -->|none| WK["Walk / run"]
    WK --> PH["Physics: acceleration, friction,<br/>gravity, platform slope"]
    JP --> PH
    RO --> PH
    PH --> E{"At the edge?"}
    E -->|walked there yourself| EH["Wobble and stop for 0.3 s,<br/>keep pushing to fall off"]
    E -->|knocked there| FALL["Fall off"]
    PH --> PU["Push the two bodies apart"]
    PH --> OUT{"Out of bounds?"}
    OUT -->|yes| KO["Ring out → round ends"]
```

- **Slope:** the platform tilts (see [Platform](09-platform.md)); fighters slide downhill and are pulled towards a collapsed corner.
- **Off-stage recovery:** in the air beyond the edge, fighters steer faster and fall slower, so a far launch can still be saved with the up special.
- **Out of bounds:** 22 m past the edge, touching the floor under the platform (in sumo, touching the ground loses), or flying too high.
- **Fighter 1** is heavier and walks a bit slower.
