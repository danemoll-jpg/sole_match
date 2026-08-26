# Sole Match 👟

A browser arcade game: shoes fall one at a time from the top of the screen — catch one and
drag it into an empty box to park it, then drop its match on top to ship the pair before the
box fills up wrong (or the shoe falls past the bottom and costs a life). Solo, local play only
— no accounts, no server, no multiplayer.

## Quick start

```
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173).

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

## Project layout

- `index.html` — page shell and all screen markup (start/setup, pause, game over, the
  in-game HUD and play area).
- `src/style.css` — visuals: felt-and-gold theme shared with the author's other games (see
  below), plus the shoe silhouettes, which are plain CSS shapes (no image assets) so they're
  easy to swap for real art later.
- `src/main.js` — game logic: spawning, the fall/drag physics, matching rules, scoring/combo,
  difficulty ramp, and the local best-score persistence. No framework, no build-time
  dependencies beyond Vite itself.

## Visual style

Reuses the felt-green + gold + cream look and the Georgia/system-ui font pairing from the
author's other browser games (Golf, Durak, Par Five, Mexican Train) — same `--felt`,
`--felt-dark`, `--gold`, `--cream`, `--panel-bg`, `--text-light` custom-property names as
`Golf/packages/client/src/styles/index.css`, so this game reads as part of the same family at
a glance.

## Possible next steps

- Real shoe artwork/sprites in place of the CSS silhouettes.
- A shared top-10 leaderboard (Firestore), the way the author's other games do it, instead of
  just a local best score.
- Sound effects (synthesized via Web Audio API, matching the no-asset-files approach the other
  games use).
