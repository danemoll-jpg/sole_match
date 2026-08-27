# Sound effects drop-in

Save 7 files here, named exactly (mp3, short, mono, normalized, no reverb tail):

```
public/sounds/pickup.mp3      public/sounds/fail.mp3
public/sounds/match.mp3       public/sounds/gameover.mp3
public/sounds/combo.mp3       public/sounds/racewin.mp3
                               public/sounds/racelose.mp3
```

Each takes over automatically the moment it exists at that path (see `src/sound.js`) — nothing
else to wire up, and it's fine to add them one at a time.

## What each one is, and how to describe it to an AI sound generator

The one thing to steer away from explicitly in every prompt: **not** 8-bit/chiptune/square-wave/
"Atari" — ask for a real instrument or foley sound instead (mallet, bell, marimba, soft synth
pad, felt/cloth foley), warm and a little playful, matching a felt-and-gold tabletop-game look
rather than a retro arcade one.

- **pickup** (~100–150ms) — the moment you grab a falling shoe. A very small, soft tactile
  tap/thunk — barely-there, not musical. "A soft, quiet foley tap, like picking up a small
  soft object, 100ms, no music."
- **match** (~300–500ms) — a shipped pair. Bright, satisfying, a short rising chime or bell/
  marimba phrase (2–3 notes ascending). "A short bright ascending marimba or bell chime, warm
  and satisfying, like a small reward jingle, no distortion, clean."
- **combo** (~300–400ms) — same moment as match, but for a combo streak (2+ in a row) — should
  sound like a slightly higher-energy sibling of `match`, not a totally different sound.
  "A short ascending sparkle/twinkle chime, brighter and a bit more excited than a plain bell,
  like a small streak bonus."
- **fail** (~300–400ms) — a bad pair attempt, or a shoe missed entirely (both lose a life).
  Soft, not harsh or punishing. "A short soft low buzzer or muted 'womp' thud, gentle, not
  jarring, cartoon-ish rather than an alarm."
- **gameover** (~1–1.5s) — the run ends. A short descending musical stinger. "A short gentle
  descending phrase on a warm synth pad or marimba, wistful/conclusive, not sad, ~1.5 seconds."
- **racewin** (~1–1.5s) — you won a race. Short triumphant fanfare, upbeat. "A short warm
  triumphant fanfare, a few bright ascending notes, playful not epic/orchestral, ~1.5 seconds."
- **racelose** (~1–1.5s) — the opponent won. Gentle, good-natured, not harsh. "A short gentle
  'aw, close one' descending phrase, soft synth or marimba, friendly rather than a failure
  buzzer, ~1.5 seconds."

## Format

MP3 (or WAV), 44.1kHz, mono is fine. Keep each file trimmed tightly to its own length above —
no long silence or reverb tail at the end, since these can fire back-to-back during a combo.
