# SUMO77 — Game Map

How the game is put together: what the player goes through, what happens inside a match, and how the code is organised.
Play the current build: **https://benson0929.github.io/sumo-/**

Every step is marked with one of four statuses:

| Status | Meaning |
|---|---|
| 🟥 **Playable now** | In the live build and working |
| 🟧 **Temporary version** | Works in the live build, but is a placeholder for the final design |
| ⬜ **Built, not connected** | Exists in the project, not yet linked into the live build |
| ⬛ **Planned** | Not built yet |

---

## 1. Player flow (whole game)

```mermaid
flowchart TD
    A["Warning card"] --> B["Opening<br/>the screen gets smashed"]
    B --> C["Elevator<br/>counts down to -77"]
    C --> D["Menu: choose a mode"]
    D -->|PRACTICE| T["Practice / tutorial"]
    D -->|1 VS 1| E["Character select"]
    D -->|4 PLAYERS| F4["4-player match"]
    D -->|SETTINGS| S["Settings"]
    E --> M["Match"]
    T --> M
    M --> R["Result"]
    R -->|rematch| M

    classDef live fill:#2a0b08,stroke:#e0301f,color:#fff,stroke-width:2px
    classDef temp fill:#2a1a08,stroke:#e08a1f,color:#fff,stroke-width:2px
    classDef built fill:#151516,stroke:#f0ede8,color:#f0ede8,stroke-dasharray:5 4
    classDef planned fill:#151516,stroke:#666,color:#999,stroke-dasharray:3 3
    class M,T live
    class E,R temp
    class A,B,C built
    class D,F4,S planned
```

| Step | Status | Notes |
|---|---|---|
| Warning card | ⬜ Built, not connected | `opening.html`, `ui/warning.js` |
| Opening (screen smash) | ⬜ Built, not connected | `opening.html`, `ui/opening.js` |
| Elevator (count down to -77) | ⬜ Built, not connected | `opening.html` plays it after the opening; stops there for now |
| Menu: choose a mode | ⬛ Planned | Form not decided yet |
| ・PRACTICE | 🟥 Playable now | 12-step tutorial, `ui/tutorial.js` |
| ・1 VS 1 | 🟥 Playable now | |
| ・4 PLAYERS | ⬛ Planned | |
| ・SETTINGS | ⬛ Planned | |
| Character select | 🟧 Temporary version | Button in the match screen, `ui/pick.js` |
| Match | 🟥 Playable now | First to 2 rounds, `sumo.html` (live site: `index.html`) |
| Result | 🟧 Temporary version | Winner and score; press R for a rematch |
| Sound and music | ⬛ Planned | The game has no sound yet |

---

## Systems in detail

Each system has its own page with a diagram and the key numbers.

| # | System | Status |
|---|---|---|
| 1 | [Input](docs/map/01-input.md): keyboard, gamepad, shared controller | 🟥 |
| 2 | [CPU opponent](docs/map/02-cpu.md) | 🟥 |
| 3 | [Movement](docs/map/03-movement.md): walk, jump, roll, edges, out of bounds | 🟥 |
| 4 | [Attacks and hits](docs/map/04-attacks.md): move list, hit stop | 🟥 |
| 5 | [Damage gauge and knockback](docs/map/05-gauge.md) | 🟥 |
| 6 | [Parry and dodging](docs/map/06-parry.md) | 🟥 |
| 7 | [12-hit clash](docs/map/07-clash.md) | 🟥 |
| 8 | [Ledge: hanging and climbing back](docs/map/08-ledge.md) | 🟥 |
| 9 | [Platform tilt and corner collapse](docs/map/09-platform.md) | 🟥 |
| 10 | [Combo counter](docs/map/10-combo.md) | 🟥 |
| 11 | [Rounds and match](docs/map/11-rounds.md) | 🟥 / 🟧 result screen |
| 12 | [Fighters](docs/map/12-fighters.md): models, animation | 🟥 |
| 13 | [Camera](docs/map/13-camera.md) | 🟥 |
| 14 | [Effects](docs/map/14-effects.md) | 🟥 |
| 15 | [On-screen interface](docs/map/15-ui.md) | 🟥 / 🟧 / ⬜ / ⬛ per part |
| 16 | [Practice / tutorial](docs/map/16-practice.md) | 🟥 |
| 17 | [Opening: warning card, screen smash, elevator](docs/map/17-opening.md) | ⬜ |

---

## 2. Match flow (one match)

```mermaid
stateDiagram-v2
    [*] --> intro: startMatch
    intro: INTRO<br/>both fighters drop from the sky<br/>and land on the platform
    play: PLAY<br/>fight
    roundEnd: ROUND END<br/>slow motion, winner gets a point
    over: MATCH OVER<br/>first to 2 rounds
    intro --> play: both landed
    play --> roundEnd: a fighter falls off the platform
    roundEnd --> intro: nobody has 2 wins yet
    roundEnd --> over: someone has 2 wins
    over --> intro: rematch
```

`game.state` in `game/match.js` holds this state. Everything else (camera, HUD, effects) reads it but never changes it.

### What happens during PLAY

```mermaid
flowchart LR
    IN["Input<br/>keyboard / gamepad / CPU"] --> MV["Move, attack,<br/>roll, parry"]
    MV --> HIT{"Hit lands?"}
    HIT -->|parried / dodged| MV
    HIT -->|yes| G["Damage gauge fills<br/>3 rows of 12 cells"]
    G --> CB["Combo counter<br/>3+ hits within 1.5 s each"]
    G -->|a row is full| CL["12-hit clash<br/>button-mash finisher"]
    CL --> L
    G --> L["Knockback grows<br/>with the gauge"]
    L --> EDGE{"Near the edge?"}
    EDGE -->|no| MV
    EDGE -->|grabs ledge| H["Hanging<br/>game slows down,<br/>climb back up"]
    H --> MV
    EDGE -->|launched off| OUT["Ring out<br/>round ends"]
    MV --> TILT["Platform tilts<br/>with weight and heavy hits"]
    TILT --> COL["Corner collapses<br/>under pressure, statue kneels"]
    COL --> EDGE
```

---

## 3. Code structure

The project is split by responsibility. The key rule: **`game/` is pure logic**. It never draws, plays sound or spawns effects; it only changes state and sends events. Everything visual reads that state afterwards. This keeps the rules in one place and makes online play (rollback) possible later.

```mermaid
flowchart TB
    subgraph PAGE["sumo.html — entry point: loads everything, runs the main loop"]
    end

    subgraph INPUT["Input"]
        IN1["game/input.js<br/>keyboard + gamepad"]
        IN2["game/ai.js<br/>CPU opponent"]
        IN3["game/controller.js<br/>same controller for both"]
    end

    subgraph LOGIC["game/ — rules, fixed 60 Hz"]
        L1["movement.js<br/>walking, jumping, pushing"]
        L2["combat.js<br/>hits, parry, clash, ledge, tilt, KO"]
        L3["match.js<br/>rounds and score"]
        L4["combo.js<br/>combo counter"]
        L5["params.js / state.js<br/>tuning values, shared state"]
    end

    subgraph VIEW["Drawn every frame"]
        V1["fighters/<br/>models, animation, cloth and hair"]
        V2["match/<br/>platform, statues, camera"]
        V3["fx/<br/>slash trails, sparks, debris, KO dissolve"]
        V4["ui/<br/>HUD, combo badge, pause, tutorial, text"]
    end

    SH["shared/<br/>materials, LED font, post-processing"]
    AU["audio/ (planned)<br/>sound effects, music"]
    AS["assets/<br/>models, animations, textures"]

    PAGE --> INPUT --> LOGIC
    LOGIC -->|state| VIEW
    LOGIC -.->|events| AU
    SH --> VIEW
    AS --> V1
```

### Folders

| Folder | What it holds | Main files |
|---|---|---|
| `game/` | Rules only, no drawing | `combat.js`, `movement.js`, `match.js`, `combo.js`, `ai.js`, `input.js`, `params.js` |
| `fighters/` | Characters. `_common/` is shared by all fighters; each fighter has its own folder | `_common/model.js`, `_common/rig.js`, `_common/pose.js`, `fighter1/bib.js`, `fighter2/ponytail.js` |
| `match/` | The match scene | `arena.js` (platform, lights, rendering), `statues.js`, `camera.js` |
| `fx/` | Visual effects that react to game events | `slashvfx.js`, `particles.js`, `debris.js`, `koDissolve.js` |
| `ui/` | Everything on screen that is not 3D | `hud.js`, `combo.js`, `pause.js`, `tutorial.js`, `i18n.js` (Chinese / English) |
| `scenes/` | Scenes outside the match | `elevator.html`, `menu.html`, `walkout.html` |
| `shared/` | Pieces used by several scenes | `materials/`, `led/font.js`, `post/` |
| `assets/` | Models, packed animations, textures | `anim.pack`, `*.glb` |
| `audio/` | Planned: sound effects and music, reacting to game events | — |
| `dev/` | Test pages and tuning tools (not part of the game) | — |

---

## 4. One frame

```mermaid
sequenceDiagram
    participant B as Browser (each frame)
    participant G as game/ (60 Hz steps)
    participant D as Drawing
    B->>G: time since last frame
    Note over G: hit-stop freezes time,<br/>slow motion stretches it
    loop as many 1/60 s steps as fit
        G->>G: read input and CPU
        G->>G: move fighters, check hits
        G->>G: platform tilt, combo timer, effects timers
    end
    G->>D: positions and states
    D->>D: animate fighters, platform, statues
    D->>D: camera, HUD, combo badge
    D->>B: render image
```

Logic runs in fixed 1/60-second steps no matter how fast the computer draws. A slow laptop draws fewer frames, but the fight plays out the same. This is the groundwork for online play.

---

## 5. What comes next

```mermaid
flowchart LR
    A["Now<br/>the match, in the browser"] --> B["Connect the full flow<br/>opening, elevator, menu"]
    B --> SND["Sound and music"]
    SND --> C["Online 1 vs 1<br/>server for rooms and matchmaking"]
    C --> D["Rollback netcode<br/>both screens stay in sync"]
```
