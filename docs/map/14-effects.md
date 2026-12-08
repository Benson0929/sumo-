# Effects

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Folder: `fx/`

Effects only react to what the game does. They never change the rules. The art rule is realistic material instead of glowing graphics.

```mermaid
flowchart LR
    HIT["Hit"] --> SL["Slash trail<br/>slashvfx.js"]
    HIT --> SW["Sweat drops + splash<br/>sweat.js, splash.js"]
    HIT --> RP["Muscle ripple on the skin<br/>ripple.js"]
    HIT --> PT["Sparks, dust, impact ring<br/>particles.js"]
    COL["Corner pressure / collapse"] --> DB["Debris falls from the platform<br/>debris.js"]
    KO["Ring out"] --> KD["Body dissolves into red points<br/>koDissolve.js"]
    KO --> RED["Screen turns red"]
    ALW["Always"] --> HZ["Haze and dust in the light beam<br/>haze.js"]
```

| Effect | Note |
|---|---|
| Slash trail | Different per fighter: Fighter 1 light, Fighter 2 purple mist |
| Sweat / splash | Splash is a real Blender fluid simulation baked into a sprite sheet |
| Muscle ripple | The skin dents and ripples outward from the hit point |
| Ring-out dissolve | Over 10,000 red points scatter from the fighter's last pose |
