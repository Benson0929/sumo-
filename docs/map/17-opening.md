# Opening: warning card → screen smash → elevator

[← Back to the map](../../MAP.md) · Status: ⬜ Built, not connected · Files: `opening.html`, `ui/warning.js`, `ui/opening.js`, `ui/impact.js`, `scenes/elevator.html`

```mermaid
sequenceDiagram
    participant P as Player
    participant W as Warning card
    participant O as Opening
    participant E as Elevator
    W->>P: black card, red text
    P->>W: press any key (unlocks sound and gamepad)
    W->>O: start
    Note over O: Fighter 1 tumbles in from the distance,<br/>hits the screen back-first, glass shatters
    O->>E: elevator video starts
    Note over E: camera comes down and around the corner,<br/>through the window, floor display counts down to -77
    Note over E: stops, doors open onto black
    E-->>P: (next: mode menu, planned)
```

- The elevator was built in real time in three.js (`scenes/elevator.html`), then recorded as a video. Playing the video means it never stutters.
- After the doors open, the flow is meant to continue to the mode menu. The menu's form is not decided yet, so this part isn't connected to the match.
