# Camera

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · File: `match/camera.js`

The camera frames both fighters automatically and switches to "event shots" when something important happens. Every move is eased with a spring, so it never jumps.

```mermaid
flowchart TD
    N["Normal: keep both fighters in frame,<br/>slow floating 'breath'"] --> E{"Event?"}
    E -->|round intro| I["Fall with both fighters,<br/>release before they land"]
    E -->|hit| HK["Pushed in the hit direction<br/>and bounces back"]
    E -->|charging heavy| CH["Slow push in on the charger"]
    E -->|launched off the platform| SD["Orbit to a low side view:<br/>flyer on one side, opponent on the other"]
    E -->|someone off-stage or hanging| OF["Centre on both, zoom in"]
    E -->|close call| CC["Lean towards the flyer"]
    E -->|12-hit clash| CL["Close in, circle once"]
    E -->|match won| W["Close-up, circle the winner"]
```

Safety rule: the camera always stays above the platform's surface, so the underside never shows when the platform tilts.
