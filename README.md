# Neon Racers

Neon Racers is a browser-based arcade racing game with drifting, nitro boosts, nine colorful tracks, solo racing against CPU opponents, and PeerJS-powered multiplayer rooms.

The complete game is contained in [`index.html`](index.html), with no build step or local dependencies beyond a web browser.

## Features

- Nine selectable race tracks
- Three-lap racing
- Checkpoints and finish gates
- Normal steering and high-angle drift mode
- Nitro boosts
- Collectible coins and boost pads
- Race obstacles and track-specific scenery
- CPU opponents in solo mode
- Live multiplayer rooms for up to six players
- Public room discovery and private six-digit room codes
- Race position, lap, drift, coin, and timer HUD
- Leaderboard and minimap
- Pause and fullscreen support
- Keyboard, touch, and mobile controls

## Play

### Hosted version

If GitHub Pages is enabled for the repository, open:

https://basolt2012-cell.github.io/neon-racers/

### Run locally

You can open `index.html` directly in a browser, or serve the repository with a local static server:

```bash
python3 -m http.server 8000
```

Then visit:

```text
http://localhost:8000
```

## Controls

| Action | Keyboard |
|---|---|
| Accelerate | `W` or `↑` |
| Brake / reverse | `S` or `↓` |
| Steer left | `A` or `←` |
| Steer right | `D` or `→` |
| Drift | `Space` |
| Nitro | `Shift` |
| Pause / resume | `P` |
| Reset to track | `R` |

On smaller screens, on-screen controls are shown automatically.

## Game modes

### Solo Race

Start a race with three CPU-controlled opponents on the selected track.

### Multiplayer

Open the multiplayer lobby to:

- Create a public room visible in the room browser
- Create a private room with a six-digit code
- Join a room using a six-digit code
- Browse and join available public rooms

The lobby uses [PeerJS](https://peerjs.com/) for browser-to-browser connections. This repository includes a self-hostable PeerServer configured with peer discovery enabled. After deploying it, set the hostname in `peer-config.js`; until then, the game falls back to the default PeerJS Cloud service.

> Multiplayer behavior depends on WebRTC and PeerJS availability in the browser and on the network.

## Tracks

- Neon Bay
- Desert Run
- Metro Circuit
- Alpine Loop
- Harbor Rush
- Solar Speedway
- Twilight Woods
- Volcano Run
- Skyport Express

The track selector also provides a short description for each course.

## How the game works

Neon Racers uses the HTML Canvas API for rendering and vanilla JavaScript for game logic. Tracks are generated from Catmull-Rom curves over predefined route points. The game loop handles:

- Acceleration and braking
- Steering and drifting
- Grass and surface penalties
- Nitro and boost pads
- Obstacle collisions
- Coins and respawning pickups
- Checkpoints and lap completion
- CPU opponent routing
- Multiplayer state synchronization
- Canvas drawing and HUD updates

## Project structure

```text
.
└── index.html    # UI, styling, canvas rendering, and all game logic
```

## Browser support

Use a modern desktop or mobile browser with support for:

- HTML Canvas 2D
- WebRTC
- The Fullscreen API
- JavaScript ES6 features

## Multiplayer server setup

A deployable PeerServer is included in `server/` and `render.yaml`.

1. Push this repository to GitHub.
2. In Render, create a new Blueprint from this repository and deploy the `render.yaml` service (`neon-racers-peer-server`).
3. Copy the deployed service hostname (for example, `your-service.onrender.com`).
4. Open `peer-config.js` and set `host` to that hostname. Keep `port: 443`, `path: "/peerjs"`, and `secure: true` for the Render HTTPS service.
5. Commit the config change and reload the game. The public room browser will then use the self-hosted server's peer directory.

The server is separate from GitHub Pages; committing the files does not deploy the server automatically. The game falls back to PeerJS Cloud while `host` is blank. The server provides signaling and peer discovery; race state remains peer-to-peer and is not stored in a database.

## Multiplayer limitations

- A room supports up to six players.
- The PeerServer must be deployed and `peer-config.js` must contain its hostname for self-hosted public room discovery.
- Room discovery and connection reliability vary by browser, firewall, network, and hosting-service availability.

## License

No license has been specified for this project. All rights remain with the repository owner unless a license is added.
