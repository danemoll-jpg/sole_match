// Optional sound effects. Drop files at public/sounds/<name>.mp3 (see public/sounds/README.md
// for exactly what's needed and how to describe them to an AI sound generator) and they play
// automatically — nothing else to wire up. Missing files just play silently (no console
// spam, no crash), so it's fine to add these one at a time.
"use strict";

var NAMES = ["pickup", "match", "combo", "fail", "gameover", "racewin", "raceloss"];
var MUTE_KEY = "sole-match-muted";

function getMuted() {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch (err) { return false; }
}
var muted = getMuted();

export function isMuted() { return muted; }

export function setMuted(next) {
  muted = next;
  try { localStorage.setItem(MUTE_KEY, next ? "1" : "0"); } catch (err) { /* ignore */ }
}

export function toggleMuted() {
  setMuted(!muted);
  return muted;
}

/** name: one of NAMES above. Fire-and-forget — a missing file, a blocked-autoplay policy
 * (before any user gesture), or a mid-sentence rapid replay are all just silently ignored. */
export function playSound(name) {
  if (muted || NAMES.indexOf(name) === -1) return;
  try {
    var audio = new Audio('/sounds/' + name + '.mp3');
    audio.volume = 0.55;
    audio.play().catch(function () { /* autoplay-blocked or file missing — fine, stay quiet */ });
  } catch (err) { /* ignore */ }
}
