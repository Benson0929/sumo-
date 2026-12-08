# Ledge: hanging and climbing back

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Files: `game/combat.js` (`tryLedge`), `game/movement.js`

A fighter falling close to the edge grabs it automatically. This is where most comebacks and most finishes happen.

```mermaid
stateDiagram-v2
    [*] --> Falling
    Falling --> Hanging: close to the edge
    Hanging --> Climbing: after 3 s
    Hanging --> Falling: press away from the platform (let go)
    Hanging --> Launched: opponent slams near the edge
    Climbing --> OnPlatform: queued button runs
    Launched --> Falling
    Falling --> RingOut: out of bounds
    OnPlatform --> [*]
    RingOut --> [*]
```

| Climb option (press while hanging; the last press counts) | Result |
|---|---|
| nothing | stand up, short opening |
| Space | jump up |
| J | get-up attack |
| K | roll onto the platform |

- **While anyone is hanging the whole game runs at half speed**, to build tension.
- The first 0.3 s after grabbing are safe from the slam shake-off.
- Climbing is invincible.
- Grabbing again without touching the platform gives less invincibility, so nobody can stall.
- Only one fighter can hang at the same spot.
