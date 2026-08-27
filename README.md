# Sole Match 👟

A browser arcade game: shoes fall one at a time from the top of the screen — catch one and
drag it into an empty box to park it, then drop its match on top to ship the pair before the
box fills up wrong (or the shoe falls past the bottom and costs a life).

Play solo, or race a friend on another device — you both get the exact same run of shoes, so
whoever plays it better wins. There's also a shared, global top-10 leaderboard.

## Quick start

```
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173, or the next free port if
that one's taken).

Solo play works immediately with zero setup. **Play Online** and the **leaderboard** need a
Firebase project's config filled into `src/network/firebase.js` first — see "Play online
setup" below; until then, those two buttons fail with an on-screen error instead of crashing.

## How to play

- Pick which attributes have to match — **Color**, **Style**, **Size**, any combination.
  Matching more attributes at once pays a bigger bonus per shipped pair.
- Shoes fall down the chute one at a time. Drag one into any empty box to park it there.
- Drag a second shoe onto a box that already has one parked: if it matches on every attribute
  you picked, the pair ships (score, then the box clears) — if not, you lose a life and the
  combo resets. Boxes glow green while you're hovering a match, red for a mismatch, so it stays
  readable even with several attributes active at once.
- Let a shoe fall past the bottom of the chute unclaimed and that's also a lost life.
- Chain shipped pairs back-to-back for a combo multiplier.
- **Difficulty presets**: Easy / Normal / Hard change lives, fall speed, and spawn rate (all
  ramp up gradually as a run goes on); **Relax** removes lives and the speed ramp entirely.
- Pause any time with the ⏸ button top-right. Your best score is saved locally (`localStorage`)
  and shown on the Game Over screen.

### Play Online (race mode)

**Play Online** from the start screen lets you create or join a 2-player race with a 4-letter
room code. The host picks the difficulty and match-by criteria, then starts the race — both
players get the exact same sequence of shoes (a shared random seed, not synced screens), so
it's a fair head-to-head: skill and reflexes decide it, not luck. Each player's board is their
own; a live strip at the top shows the opponent's current lives and score as they play. Relax
difficulty isn't offered for races since it never ends on its own.

Whoever's game ends first sees a "waiting for opponent" screen (still updating live) until the
other player finishes, then a result screen with both final scores and the winner.

### Leaderboard

**Top Scores** shows a shared, realtime global top-10 (any device, solo or race scores both
count). After any game with a score above 0, you can save it under a name — saved once,
remembered for next time.

## Project layout

- `index.html` — page shell and all screen markup: start/setup, pause, solo game-over, and the
  online flow (Play Online hub, race lobby, race-over, leaderboard), plus the in-game HUD and
  play area.
- `src/style.css` — visuals: felt-and-gold theme shared with the author's other games (see
  below), plus the shoe art and every screen added for online play.
- `src/main.js` — game logic: spawning, the fall/drag physics, matching rules, scoring/combo,
  difficulty ramp, race-mode state machine, and leaderboard/score-save wiring. No framework, no
  build-time dependencies beyond Vite and the Firebase SDK.
- `src/rng.js` — a small seeded PRNG (mulberry32). Solo play just uses `Math.random`; race mode
  seeds this from the room's shared `seed` so both devices generate the identical sequence of
  shoe attributes without any frame-by-frame network sync.
- `src/network/` — `firebase.js` (project init/config), `clientId.js` (persistent per-browser
  id), `rooms.js` (race room create/join/start/subscribe), `leaderboard.js` (global top-10).
- `firestore.rules` — security rules for the two Firestore collections this uses
  (`rooms/{code}`, `leaderboard/global`).

## Play online setup

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com),
   enable **Firestore** (Standard edition, production mode).
2. Project Settings → General → Your apps → add a **Web app**, copy its config object into
   `src/network/firebase.js`.
3. Paste this repo's `firestore.rules` into Firestore → Rules → Publish.

No environment variables are needed at build time — the Firebase web config isn't a secret
(access control is enforced by `firestore.rules`, not by hiding the config), so it just gets
committed directly in `firebase.js` once filled in.

**Score-integrity caveat**: there's no login system, so a room code (or just knowing the
leaderboard doc exists) is the only access control — same tradeoff the author's other games
(Golf, Durak) make for casual play against a friend. A technically determined opponent could
write a fake score straight through the Firestore SDK instead of actually playing. Fine for a
casual game; not meant to resist someone who wants to cheat.

## Visual style

Reuses the felt-green + gold + cream look and the Georgia/system-ui font pairing from the
author's other browser games (Golf, Durak, Par Five, Mexican Train) — same `--felt`,
`--felt-dark`, `--gold`, `--cream`, `--panel-bg`, `--text-light` custom-property names as
`Golf/packages/client/src/styles/index.css`, so this game reads as part of the same family at
a glance.

Shoes are inline SVG (no image files), colored per-attribute via a `--shoe-color` CSS custom
property, so the 10-color palette is just data — adding another color never needs new art.

## Possible next steps

- Sound effects (synthesized via Web Audio API, matching the no-asset-files approach the other
  games use).
- A rematch/"play again" shortcut from the race-result screen that reuses the same room instead
  of returning to the menu.
