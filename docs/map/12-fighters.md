# Fighters

[← Back to the map](../../MAP.md) · Status: 🟥 Playable now · Folder: `fighters/`

Gameplay treats every fighter as the same body with a few numbers changed. Fighters differ in model, animations, size and effects.

```mermaid
flowchart TD
    subgraph COMMON["fighters/_common: shared by every fighter"]
        FI["fighters.js<br/>per-fighter state: position, speed, gauge, move"]
        MO["model.js<br/>load model, choose animation for each state"]
        RG["rig.js<br/>animation pack, mirroring, find the hit frame,<br/>convert other skeletons to Mixamo, keep the face rigid"]
        PO["pose.js<br/>fallback poses when no model is loaded"]
    end
    F1["fighter1/<br/>bib sway, skin and lighting"]
    F2["fighter2/<br/>hair sway code from an earlier model<br/>(the new model doesn't need it)"]
    AS["assets/<br/>models + anim.pack"] --> MO
    COMMON --> F1
    COMMON --> F2
```

| | Fighter 1 | Fighter 2 |
|---|---|---|
| Look | horned hood, bodybuilder, bib | dreadlocks, colourful scarf, SUMO77 trunks |
| Size | 205 cm incl. hood, heavier, walks slower | 180 cm |
| Slash effect | light | purple mist |
| Moves | standard set | own zombie-style set: hunched idle, lurching run, swinging punches, lopsided dive |

Animations come from Mixamo and other libraries. They are packed into one file, `assets/anim.pack`, for fast loading. Each attack animation is lined up so the fist or foot reaches furthest exactly when the attack becomes active.
