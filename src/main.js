// Sole Match — catch each falling shoe, park it in a box, then drop its match on top to
// ship the pair before the box fills up wrong. See README.md for rules and project layout.
"use strict";

import { makeRng } from "./rng.js";
import {
  createRoom, joinRoom, setRoomSetup, startRace, resetToLobby, subscribeToRoom, writeMySeatUpdate,
  getClientId, isRoomHost
} from "./network/rooms.js";
import { subscribeToGlobalLeaderboard, addScoreToLeaderboard } from "./network/leaderboard.js";
import { shoeImageReady, getRecoloredShoeUrl } from "./shoeArt.js";
import { playSound, isMuted, toggleMuted } from "./sound.js";

// ---------- Attribute pools ----------
var STYLES = ["sneaker", "boot", "sandal", "heel"];
// Chosen/checked for pairwise separation, not just "10 different-looking swatches" — measured
// via a weighted RGB distance (see scratch color-audit script) rather than eyeballing, since a
// pair can look fine side by side in a palette swatch and still get mixed up on a small,
// fast-moving, briefly-glimpsed falling shoe. Two rounds of this: "coral" was originally
// #F2795C, a warm orange-red that sat only ~12° of hue away from crimson and got reported as
// genuinely confusable in play; moved it out of the red/orange cluster entirely into a
// lime/yellow-green (renamed to match) instead of just nudging the same hue further out. Teal
// also got pulled further from both ocean (blue) and forest (green), the next-closest pair.
var COLORS = [
  { key: "crimson", hex: "#E14B4B" },
  { key: "ocean", hex: "#3E7CB1" },
  { key: "forest", hex: "#4C9A6B" },
  { key: "sunflower", hex: "#E8B33D" },
  { key: "grape", hex: "#8B5FBF" },
  { key: "lime", hex: "#A9C23F" },
  { key: "teal", hex: "#2FB5A8" },
  { key: "navy", hex: "#2E4374" },
  { key: "blush", hex: "#E88FB0" },
  { key: "charcoal", hex: "#3B3B3F" }
];
var SIZES = [
  { key: "S", scale: 0.82, label: "S" },
  { key: "M", scale: 1.0, label: "M" },
  { key: "L", scale: 1.18, label: "L" }
];
var CRIT_ICON = { color: "🎨", style: "👟", size: "📏" };
var CRIT_LABEL = { color: "Color", style: "Style", size: "Size" };

var PRESETS = {
  easy: { lives: 5, fallMs: 7600, minFallMs: 4600, spawnMs: 1550, minSpawnMs: 1000, rampEveryMs: 16000, rampAmt: 0.90, unlockEveryMs: 22000 },
  normal: { lives: 3, fallMs: 6400, minFallMs: 3400, spawnMs: 1250, minSpawnMs: 720, rampEveryMs: 14000, rampAmt: 0.87, unlockEveryMs: 17000 },
  hard: { lives: 2, fallMs: 5200, minFallMs: 2500, spawnMs: 980, minSpawnMs: 520, rampEveryMs: 12000, rampAmt: 0.84, unlockEveryMs: 12000 },
  relax: { lives: 99, fallMs: 8200, minFallMs: 8200, spawnMs: 1700, minSpawnMs: 1700, rampEveryMs: 999999, rampAmt: 1.0, unlockEveryMs: 26000 }
};
var CRATE_COUNT = 5;
// .shoe's actual size is responsive (see the clamp() in style.css) so it stays a sensible
// fraction of the play area on a tablet/desktop instead of shrinking relative to a now-fullscreen
// stage — this mirrors that same clamp() in JS so spawn-position math matches the real
// rendered size instead of assuming a fixed pixel value. Keep the two in sync if either changes.
function getShoeSize() {
  return Math.max(48, Math.min(84, gameArea.clientWidth * 0.09));
}
var BEST_KEY = "sole-match-best";
var NAME_KEY = "sole-match-name";

// ---------- Shoe art (inline SVG, colored via --shoe-color) ----------
// One shared sole shape for the three low-profile styles; the heel style gets its own
// shorter sole plus a raised heel post, since a stiletto's sole doesn't span the full
// footprint the way a sneaker/boot/sandal's does.
var SOLE_D = "M6,88 C4,94 8,97 16,97 L84,97 C93,97 96,93 94,86 C92,81 84,80 78,80 L14,80 C9,80 7,83 6,88 Z";
var TREAD =
  '<g class="shoe-tread">' +
  '<rect x="20" y="91" width="3" height="4"/><rect x="38" y="91" width="3" height="4"/>' +
  '<rect x="56" y="91" width="3" height="4"/><rect x="74" y="91" width="3" height="4"/>' +
  '</g>';
var SHOE_SVG = {
  sneaker:
    '<svg viewBox="0 0 100 100">' +
    '<path class="shoe-sole" d="' + SOLE_D + '"/>' +
    '<path class="shoe-upper" d="M14,80 C11,62 15,44 28,36 C38,30 52,28 64,32 C78,37 88,48 90,62 L90,80 Z"/>' +
    '<line class="shoe-lace" x1="34" y1="35" x2="40" y2="45"/>' +
    '<line class="shoe-lace" x1="42" y1="32" x2="48" y2="42"/>' +
    '<line class="shoe-lace" x1="50" y1="32" x2="56" y2="42"/>' +
    TREAD +
    '</svg>',
  boot:
    '<svg viewBox="0 0 100 100">' +
    '<path class="shoe-sole" d="' + SOLE_D + '"/>' +
    '<path class="shoe-upper" d="M12,80 C10,55 10,30 14,16 C16,8 22,4 30,4 L78,4 C86,4 90,8 88,16 C88,30 86,48 88,62 C92,68 92,74 90,80 Z"/>' +
    '<rect class="shoe-cuff" x="12" y="3" width="76" height="9" rx="4"/>' +
    TREAD +
    '</svg>',
  sandal:
    '<svg viewBox="0 0 100 100">' +
    '<path class="shoe-sole" d="' + SOLE_D + '"/>' +
    '<path class="shoe-upper" d="M10,80 C8,72 12,66 20,64 L80,64 C88,66 92,72 90,80 Z"/>' +
    '<path class="shoe-strap" d="M50,63 L36,74"/>' +
    '<path class="shoe-strap" d="M50,63 L64,74"/>' +
    '<circle class="shoe-buckle" cx="50" cy="63" r="3.5"/>' +
    '</svg>',
  heel:
    '<svg viewBox="0 0 100 100">' +
    '<path class="shoe-sole" d="M86,48 C89,60 86,70 78,77 L83,84 C87,89 93,89 97,85 C100,81 99,73 95,65 C92,58 89,52 86,48 Z"/>' +
    '<path class="shoe-heel-block" d="M16,55 L13,97 L25,55 Z"/>' +
    '<path class="shoe-upper" d="M20,55 C17,36 27,19 45,17 C62,16 75,27 80,44 C83,56 80,66 72,73 L26,64 C22,62 20,59 20,55 Z"/>' +
    '<line class="shoe-strap" x1="28" y1="30" x2="70" y2="26" stroke-width="3" opacity="0.6"/>' +
    '</svg>'
};

var state = null;
var chosenDiff = "normal";
var chosenCrit = { color: true, style: false, size: false };
var rafId = null;

var startScreen = document.getElementById('startScreen');
var pauseOverlay = document.getElementById('pauseOverlay');
var overScreen = document.getElementById('overScreen');
var onlineScreen = document.getElementById('onlineScreen');
var lobbyScreen = document.getElementById('lobbyScreen');
var raceOverScreen = document.getElementById('raceOverScreen');
var leaderboardScreen = document.getElementById('leaderboardScreen');
var chute = document.getElementById('chute');
var crateRow = document.getElementById('crateRow');
var criteriaBar = document.getElementById('criteriaBar');
var scoreVal = document.getElementById('scoreVal');
var heartsEl = document.getElementById('hearts');
var relaxLabel = document.getElementById('relaxLabel');
var comboWrap = document.getElementById('comboWrap');
var comboVal = document.getElementById('comboVal');
var gameArea = document.getElementById('gameArea');
var warnMsg = document.getElementById('warnMsg');
var startBtn = document.getElementById('startBtn');
var opponentBar = document.getElementById('opponentBar');
var oppNameVal = document.getElementById('oppNameVal');
var oppLivesVal = document.getElementById('oppLivesVal');
var oppScoreVal = document.getElementById('oppScoreVal');

// Play Online / lobby / race-over / leaderboard elements
var onlineNameInput = document.getElementById('onlineNameInput');
var joinCodeInput = document.getElementById('joinCodeInput');
var createRaceBtn = document.getElementById('createRaceBtn');
var joinRaceBtn = document.getElementById('joinRaceBtn');
var onlineErr = document.getElementById('onlineErr');
var lobbyCode = document.getElementById('lobbyCode');
var lobbySeats = document.getElementById('lobbySeats');
var lobbyHostControls = document.getElementById('lobbyHostControls');
var lobbyGuestNote = document.getElementById('lobbyGuestNote');
var startRaceBtn = document.getElementById('startRaceBtn');
var lobbyErr = document.getElementById('lobbyErr');
var raceOverTitle = document.getElementById('raceOverTitle');
var raceOverSummary = document.getElementById('raceOverSummary');
var raceOverStatus = document.getElementById('raceOverStatus');
var raceOverOppName = document.getElementById('raceOverOppName');
var raceOverOppLives = document.getElementById('raceOverOppLives');
var raceOverOppScore = document.getElementById('raceOverOppScore');
var raceScoreSave = document.getElementById('raceScoreSave');
var overScoreSave = document.getElementById('overScoreSave');
var leaderboardList = document.getElementById('leaderboardList');

var ALL_SCREENS = [startScreen, overScreen, onlineScreen, lobbyScreen, raceOverScreen, leaderboardScreen];
function showScreen(el) {
  ALL_SCREENS.forEach(function (s) { s.classList.add('hidden'); });
  if (el) el.classList.remove('hidden');
}

// ---------- Setup screen interactions (solo play) ----------
document.getElementById('critRow').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip-btn');
  if (!btn) return;
  var crit = btn.dataset.crit;
  var selectedCount = Object.keys(chosenCrit).filter(function (k) { return chosenCrit[k]; }).length;
  if (chosenCrit[crit] && selectedCount === 1) {
    warnMsg.textContent = "Pick at least one attribute to match by.";
    return;
  }
  chosenCrit[crit] = !chosenCrit[crit];
  btn.classList.toggle('selected', chosenCrit[crit]);
  warnMsg.textContent = "";
});

document.getElementById('diffGrid').addEventListener('click', function (e) {
  var btn = e.target.closest('.diff-btn');
  if (!btn) return;
  chosenDiff = btn.dataset.diff;
  document.querySelectorAll('.diff-btn').forEach(function (b) { b.classList.toggle('selected', b === btn); });
});

startBtn.addEventListener('click', function () { startGame(chosenDiff, chosenCrit); });
document.getElementById('retryBtn').addEventListener('click', function () { startGame(chosenDiff, chosenCrit); });
document.getElementById('changeDiffBtn').addEventListener('click', function () { showScreen(startScreen); });
document.getElementById('pauseBtn').addEventListener('click', function () { togglePause(); });

var muteBtn = document.getElementById('muteBtn');
function renderMuteBtn() { muteBtn.textContent = isMuted() ? '🔇' : '🔊'; }
muteBtn.addEventListener('click', function () { toggleMuted(); renderMuteBtn(); });
renderMuteBtn();
document.getElementById('resumeBtn').addEventListener('click', function () { togglePause(); });
document.getElementById('restartFromPauseBtn').addEventListener('click', function () { startGame(chosenDiff, chosenCrit); });
document.getElementById('endGameFromPauseBtn').addEventListener('click', function () {
  // Mainly for Relax mode, which has no lives and so never ends on its own — but works as a
  // general "quit early" for any mode. showScreen() (called inside endGame()) only manages
  // the main-navigation screens, not pauseOverlay, so it needs hiding explicitly here.
  pauseOverlay.classList.add('hidden');
  endGame();
});

// ---------- Best score (local top score) ----------
function getBest() {
  try {
    return parseInt(localStorage.getItem(BEST_KEY), 10) || 0;
  } catch (err) {
    return 0;
  }
}

function saveBestIfNeeded(score) {
  try {
    if (score > getBest()) localStorage.setItem(BEST_KEY, String(score));
  } catch (err) {
    // localStorage unavailable (private browsing, etc.) — just skip persisting.
  }
}

function getSavedName() {
  try { return localStorage.getItem(NAME_KEY) || ""; } catch (err) { return ""; }
}
function saveName(name) {
  try { localStorage.setItem(NAME_KEY, name); } catch (err) { /* ignore */ }
}

// The device's name lives on the start screen (prefilled from last time, editable any time) —
// there's no separate per-game name prompt any more, so a score can just be submitted
// automatically the instant a game ends instead of waiting on a "Save Score" click (which was
// also the source of a real bug: clicking it more than once added the same score to the
// leaderboard again each time).
var playerNameInput = document.getElementById('playerNameInput');
playerNameInput.value = getSavedName();
playerNameInput.addEventListener('input', function () { saveName(playerNameInput.value.trim()); });

// ---------- Global leaderboard: auto-submit shared by solo game-over + race-over ----------
// diff/critCount say which category this score belongs on — see leaderboard.js for why a
// single unified list wasn't a fair comparison (match-by-count directly multiplies the score).
function autoSubmitScore(container, score, diff, critCount) {
  container.innerHTML = "";
  if (score <= 0) return;
  var name = getSavedName() || 'Player';
  var status = document.createElement('div'); status.className = 'status';
  status.textContent = 'Saving…';
  container.appendChild(status);
  addScoreToLeaderboard(name, score, diff, critCount).then(function (rank) {
    status.textContent = rank ? ('🏆 Made the top 10 — #' + rank + '!') : 'Saved!';
  }).catch(function (err) {
    status.textContent = err && err.message ? err.message : 'Could not save score.';
  });
}

// ---------- Leaderboard viewer ----------
var DIFFS_FOR_LEADERBOARD = ['easy', 'normal', 'hard', 'relax'];
var leaderboardUnsub = null;
var lbDiff = 'normal';
var lbCritCount = 1;

/** diff/critCount default to whatever category was just played when opened from a game-over
 * screen; opening from the start screen just keeps whatever was last viewed. */
function openLeaderboard(diff, critCount) {
  if (diff) lbDiff = diff;
  if (critCount) lbCritCount = critCount;
  document.querySelectorAll('#lbDiffRow .chip-btn').forEach(function (b) {
    b.classList.toggle('selected', b.dataset.diff === lbDiff);
  });
  document.querySelectorAll('#lbCritRow .chip-btn').forEach(function (b) {
    b.classList.toggle('selected', Number(b.dataset.count) === lbCritCount);
  });
  showScreen(leaderboardScreen);
  subscribeLeaderboard();
}

function subscribeLeaderboard() {
  leaderboardList.innerHTML = '<div class="leaderboard-empty">Loading…</div>';
  try {
    if (leaderboardUnsub) leaderboardUnsub();
    leaderboardUnsub = subscribeToGlobalLeaderboard(lbDiff, lbCritCount, renderLeaderboard);
  } catch (err) {
    leaderboardList.innerHTML = '<div class="leaderboard-empty">' + (err.message || 'Leaderboard unavailable.') + '</div>';
  }
}

document.getElementById('lbDiffRow').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip-btn');
  if (!btn) return;
  lbDiff = btn.dataset.diff;
  document.querySelectorAll('#lbDiffRow .chip-btn').forEach(function (b) { b.classList.toggle('selected', b === btn); });
  subscribeLeaderboard();
});
document.getElementById('lbCritRow').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip-btn');
  if (!btn) return;
  lbCritCount = Number(btn.dataset.count);
  document.querySelectorAll('#lbCritRow .chip-btn').forEach(function (b) { b.classList.toggle('selected', b === btn); });
  subscribeLeaderboard();
});

// Reachable from the start screen and from both "finished a game" screens (solo game-over,
// race-over); the latter two jump straight to the category just played.
document.getElementById('viewLeaderboardBtn').addEventListener('click', function () { openLeaderboard(); });
document.getElementById('overViewLeaderboardBtn').addEventListener('click', function () {
  openLeaderboard(state.diff, state.critList.length);
});
document.getElementById('raceViewLeaderboardBtn').addEventListener('click', function () {
  openLeaderboard(state.diff, state.critList.length);
});
document.getElementById('leaderboardBackBtn').addEventListener('click', function () {
  if (leaderboardUnsub) { leaderboardUnsub(); leaderboardUnsub = null; }
  showScreen(startScreen);
});
function renderLeaderboard(entries) {
  leaderboardList.innerHTML = '';
  if (!entries.length) {
    leaderboardList.innerHTML = '<div class="leaderboard-empty">No scores yet — be the first!</div>';
    return;
  }
  entries.forEach(function (e, i) {
    var row = document.createElement('div'); row.className = 'leaderboard-row';
    var rank = document.createElement('span'); rank.className = 'rank'; rank.textContent = '#' + (i + 1);
    var name = document.createElement('span'); name.className = 'lb-name'; name.textContent = e.name;
    var score = document.createElement('span'); score.className = 'lb-score'; score.textContent = e.score;
    row.appendChild(rank); row.appendChild(name); row.appendChild(score);
    leaderboardList.appendChild(row);
  });
}

// ---------- Race mode: Play Online / lobby / live opponent / race result ----------
var raceCtrl = {
  code: null,
  myClientId: getClientId(),
  unsub: null,
  room: null,
  gameStartedForSeed: null
};

document.getElementById('playOnlineBtn').addEventListener('click', function () {
  onlineErr.textContent = '';
  onlineNameInput.value = getSavedName();
  showScreen(onlineScreen);
});
document.getElementById('onlineBackBtn').addEventListener('click', function () { showScreen(startScreen); });

createRaceBtn.addEventListener('click', function () {
  var name = onlineNameInput.value.trim() || 'Player';
  saveName(name);
  onlineErr.textContent = '';
  createRoom(name).then(function (code) {
    raceCtrl.code = code;
    subscribeRace(code);
    showScreen(lobbyScreen);
  }).catch(function (err) {
    onlineErr.textContent = err && err.message ? err.message : 'Could not create a race.';
  });
});

joinRaceBtn.addEventListener('click', function () {
  var name = onlineNameInput.value.trim() || 'Player';
  var code = joinCodeInput.value.trim();
  if (!code) { onlineErr.textContent = 'Enter a race code.'; return; }
  saveName(name);
  onlineErr.textContent = '';
  joinRoom(code, name).then(function (joinedCode) {
    raceCtrl.code = joinedCode;
    subscribeRace(joinedCode);
    showScreen(lobbyScreen);
  }).catch(function (err) {
    onlineErr.textContent = err && err.message ? err.message : 'Could not join that race.';
  });
});

function subscribeRace(code) {
  if (raceCtrl.unsub) raceCtrl.unsub();
  raceCtrl.gameStartedForSeed = null;
  raceCtrl.unsub = subscribeToRoom(code, onRoomUpdate);
}

function leaveRace() {
  clearTimeout(setupWriteTimer);
  if (raceCtrl.unsub) raceCtrl.unsub();
  raceCtrl.code = null;
  raceCtrl.unsub = null;
  raceCtrl.room = null;
  raceCtrl.gameStartedForSeed = null;
  if (state) state.race = null;
  opponentBar.classList.add('hidden');
  showScreen(startScreen);
}
document.getElementById('leaveLobbyBtn').addEventListener('click', leaveRace);
document.getElementById('raceLeaveBtn').addEventListener('click', leaveRace);

var raceAgainBtn = document.getElementById('raceAgainBtn');
raceAgainBtn.addEventListener('click', function () {
  if (!raceCtrl.code) return;
  raceAgainBtn.disabled = true;
  resetToLobby(raceCtrl.code).catch(function (err) {
    lobbyErr.textContent = err && err.message ? err.message : 'Could not start a rematch.';
  }).finally(function () { raceAgainBtn.disabled = false; });
});

function onRoomUpdate(room) {
  if (!room) {
    lobbyErr.textContent = 'The race was closed.';
    return;
  }
  raceCtrl.room = room;
  if (room.phase === 'lobby') {
    // Reached either on first entering the lobby, or a "Play Again" sending the room back
    // here from raceOverScreen (see resetToLobby) — either way, both browsers' listeners see
    // this and both land back on the lobby together, no reconnecting required.
    showScreen(lobbyScreen);
    renderLobby(room);
  } else if (room.phase === 'racing') {
    if (raceCtrl.gameStartedForSeed !== room.seed) {
      raceCtrl.gameStartedForSeed = room.seed;
      beginRace(room);
    } else {
      refreshOpponentUI(room);
    }
  }
}

function renderLobby(room) {
  lobbyCode.textContent = raceCtrl.code;
  lobbySeats.innerHTML = '';
  room.seats.forEach(function (s) {
    var chip = document.createElement('div');
    chip.className = 'seat-chip';
    chip.textContent = s.name;
    if (s.clientId === room.hostClientId) {
      var tag = document.createElement('span'); tag.className = 'host-tag'; tag.textContent = 'HOST';
      chip.appendChild(tag);
    }
    lobbySeats.appendChild(chip);
  });
  if (room.seats.length < 2) {
    var openChip = document.createElement('div');
    openChip.className = 'seat-chip open';
    openChip.textContent = 'Waiting for opponent…';
    lobbySeats.appendChild(openChip);
  }

  var amHost = isRoomHost(room, raceCtrl.myClientId);
  lobbyHostControls.style.display = amHost ? 'block' : 'none';
  lobbyGuestNote.style.display = amHost ? 'none' : 'block';
  if (amHost) {
    document.querySelectorAll('#lobbyDiffGrid .diff-btn').forEach(function (b) {
      b.classList.toggle('selected', b.dataset.diff === room.diff);
    });
    document.querySelectorAll('#lobbyCritRow .chip-btn').forEach(function (b) {
      b.classList.toggle('selected', !!room.crit[b.dataset.crit]);
    });
    startRaceBtn.disabled = room.seats.length < 2;
  }
}

// Each click updates raceCtrl.room's diff/crit LOCALLY right away (instant feedback, and both
// fields always read from the same up-to-date object regardless of click order) and the
// actual Firestore write is debounced — clicking diff then immediately clicking crit used to
// fire two separate read-modify-write transactions back to back, and the second one would
// read raceCtrl.room *before* the first write's snapshot echo had come back, silently
// reverting the first change (confirmed: the diff change was lost when a crit change followed
// it quickly) and occasionally contending with itself (a FAILED_PRECONDITION/400, same class
// of bug as the earlier startRace race). Coalescing into one write after a short pause fixes
// both.
var setupWriteTimer = null;
function queueSetupWrite() {
  renderLobby(raceCtrl.room);
  clearTimeout(setupWriteTimer);
  setupWriteTimer = setTimeout(function () {
    if (!raceCtrl.room) return;
    setRoomSetup(raceCtrl.code, raceCtrl.room.diff, raceCtrl.room.crit).catch(function (err) {
      lobbyErr.textContent = err && err.message ? err.message : 'Could not update setup.';
    });
  }, 250);
}
document.getElementById('lobbyCritRow').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip-btn');
  if (!btn || !raceCtrl.room || !isRoomHost(raceCtrl.room, raceCtrl.myClientId)) return;
  var crit = btn.dataset.crit;
  var current = raceCtrl.room.crit;
  var selectedCount = Object.keys(current).filter(function (k) { return current[k]; }).length;
  if (current[crit] && selectedCount === 1) return;
  raceCtrl.room.crit = Object.assign({}, current);
  raceCtrl.room.crit[crit] = !current[crit];
  queueSetupWrite();
});
document.getElementById('lobbyDiffGrid').addEventListener('click', function (e) {
  var btn = e.target.closest('.diff-btn');
  if (!btn || !raceCtrl.room || !isRoomHost(raceCtrl.room, raceCtrl.myClientId)) return;
  raceCtrl.room.diff = btn.dataset.diff;
  queueSetupWrite();
});
startRaceBtn.addEventListener('click', function () {
  if (!raceCtrl.room) return;
  clearTimeout(setupWriteTimer); // any pending debounced setup write is redundant now — startRace() writes the same diff/crit itself
  var room = raceCtrl.room;
  var diff = room.diff;
  var crit = room.crit;
  // Generate the seed here (host side) and start locally right away instead of waiting for
  // startRace()'s write to round-trip back through our own subscribeToRoom listener — a
  // transaction's outcome isn't applied optimistically, so waiting for it was a very
  // noticeable delay before the host's own race began. Claiming gameStartedForSeed now means
  // the eventual echo of this same seed from onRoomUpdate is recognized as already-started
  // and just refreshes the opponent strip instead of starting a second time.
  var seed = Math.floor(Math.random() * 0xffffffff);
  raceCtrl.gameStartedForSeed = seed;
  var mySeat = room.seats.filter(function (s) { return s.clientId === raceCtrl.myClientId; })[0];
  var oppSeat = room.seats.filter(function (s) { return s.clientId !== raceCtrl.myClientId; })[0];
  startGame(diff, crit, {
    code: raceCtrl.code,
    seed: seed,
    myName: mySeat ? mySeat.name : 'You',
    oppName: oppSeat ? oppSeat.name : 'Opponent'
  });
  startRace(raceCtrl.code, diff, crit, PRESETS[diff].lives, seed).catch(function (err) {
    lobbyErr.textContent = err && err.message ? err.message : 'Could not start the race.';
  });
});

function beginRace(room) {
  var mySeat = room.seats.filter(function (s) { return s.clientId === raceCtrl.myClientId; })[0];
  var oppSeat = room.seats.filter(function (s) { return s.clientId !== raceCtrl.myClientId; })[0];
  startGame(room.diff, room.crit, {
    code: raceCtrl.code,
    seed: room.seed,
    myName: mySeat ? mySeat.name : 'You',
    oppName: oppSeat ? oppSeat.name : 'Opponent'
  });
  refreshOpponentUI(room);
}

function refreshOpponentUI(room) {
  var oppSeat = room.seats.filter(function (s) { return s.clientId !== raceCtrl.myClientId; })[0];
  if (!oppSeat) return;
  oppNameVal.textContent = oppSeat.name;
  oppLivesVal.textContent = oppSeat.lives;
  oppScoreVal.textContent = oppSeat.score;

  if (!raceOverScreen.classList.contains('hidden')) {
    raceOverOppName.textContent = oppSeat.name;
    raceOverOppLives.textContent = oppSeat.lives;
    raceOverOppScore.textContent = oppSeat.score;
    if (oppSeat.finished) showRaceResult(oppSeat);
  }
}

function pushRaceState(force) {
  if (!state || !state.race) return;
  var now = performance.now();
  if (!force && now - state.race.lastPush < 500) return;
  state.race.lastPush = now;
  writeMySeatUpdate(state.race.code, { score: state.score, lives: state.lives }).catch(function () { /* best effort */ });
}

function showRaceOver() {
  raceOverSummary.textContent = 'Your score: ' + state.score;
  showScreen(raceOverScreen);
  autoSubmitScore(raceScoreSave, state.score, state.diff, state.critList.length);
  // Hidden until showRaceResult() knows the actual outcome — otherwise a "Play Again" click
  // while the opponent is still mid-race would yank the room back to the lobby out from
  // under them.
  raceAgainBtn.classList.add('hidden');

  var oppSeat = raceCtrl.room ? raceCtrl.room.seats.filter(function (s) { return s.clientId !== raceCtrl.myClientId; })[0] : null;
  if (oppSeat) {
    raceOverOppName.textContent = oppSeat.name;
    raceOverOppLives.textContent = oppSeat.lives;
    raceOverOppScore.textContent = oppSeat.score;
    if (oppSeat.finished) { showRaceResult(oppSeat); return; }
  }
  raceOverTitle.textContent = "Nice run!";
  raceOverStatus.textContent = "Waiting for " + (oppSeat ? oppSeat.name : "your opponent") + " to finish…";
}

function showRaceResult(oppSeat) {
  // Guard against re-firing (and re-playing the win/lose sound) on every subsequent snapshot
  // update after the opponent's result has already been shown once.
  if (state.race.resultShown) return;
  state.race.resultShown = true;
  raceAgainBtn.classList.remove('hidden');
  if (state.score > oppSeat.score) { raceOverTitle.textContent = "You win! 🏆"; playSound('racewin'); }
  else if (state.score < oppSeat.score) { raceOverTitle.textContent = "You Soled Out! " + oppSeat.name + " wins."; playSound('raceloss'); }
  else raceOverTitle.textContent = "It's a tie!";
  raceOverStatus.textContent = "Final — you: " + state.score + " · " + oppSeat.name + ": " + oppSeat.score;
}

// ---------- Game lifecycle ----------
function startGame(diffKey, crit, raceOpts) {
  cancelAnimationFrame(rafId);
  chute.querySelectorAll('.shoe').forEach(function (f) { f.remove(); });

  var preset = PRESETS[diffKey];
  var critList = Object.keys(crit).filter(function (k) { return crit[k]; });

  state = {
    diff: diffKey,
    preset: preset,
    relax: diffKey === "relax",
    crit: crit,
    critList: critList,
    score: 0,
    lives: preset.lives,
    combo: 0,
    comboTimer: null,
    pools: {
      style: STYLES.slice(0, crit.style ? 2 : STYLES.length),
      color: COLORS.slice(0, crit.color ? 2 : COLORS.length),
      size: SIZES.slice(0, crit.size ? 2 : SIZES.length)
    },
    fallMs: preset.fallMs,
    spawnMs: preset.spawnMs,
    lastSpawn: 0,
    lastRamp: 0,
    lastUnlock: 0,
    startedAt: performance.now(),
    pausedAccum: 0,
    pauseStart: null,
    running: true,
    gameOverHandled: false,
    items: [],
    itemSeq: 0,
    crates: [], // {el, parked: item|null}
    rng: raceOpts ? makeRng(raceOpts.seed) : Math.random,
    // lastPush starts at "now", not 0: startGame()'s own setup calls updateScoreUI() below,
    // which calls pushRaceState() — starting the throttle clock at 0 meant that very first
    // call always passed the "500ms since last push" check and fired an immediate write,
    // racing the host's own still-in-flight startRace() transaction on the same room doc
    // (both touch the same document; the loser gets a FAILED_PRECONDITION version conflict —
    // Firestore's transaction retry silently recovers, but it's a real, avoidable race).
    race: raceOpts ? { code: raceOpts.code, myName: raceOpts.myName, oppName: raceOpts.oppName, lastPush: performance.now() } : null
  };

  relaxLabel.style.display = state.relax ? 'flex' : 'none';
  heartsEl.style.display = state.relax ? 'none' : 'flex';
  opponentBar.classList.toggle('hidden', !state.race);
  if (state.race) {
    oppNameVal.textContent = state.race.oppName;
    oppLivesVal.textContent = '-';
    oppScoreVal.textContent = 0;
  }

  renderHearts();
  renderCriteriaBar();
  renderCrates();
  updateScoreUI();

  showScreen(null);
  pauseOverlay.classList.add('hidden');

  state.lastSpawn = -state.spawnMs;
  rafId = requestAnimationFrame(loop);
}

function endGame() {
  // Guards against running twice for the same game (e.g. two life-losing events landing in the
  // same frame right at 0 lives) — now that the score submits itself automatically below
  // instead of waiting on a button click, double-firing this would double-submit it.
  if (state.gameOverHandled) return;
  state.gameOverHandled = true;
  state.running = false;
  cancelAnimationFrame(rafId);
  var best = Math.max(state.score, getBest());
  saveBestIfNeeded(state.score);

  if (state.race) {
    writeMySeatUpdate(state.race.code, { score: state.score, lives: state.lives, finished: true, finishedAt: Date.now() })
      .catch(function () { /* best effort */ });
    showRaceOver();
  } else {
    playSound('gameover');
    document.getElementById('overSummary').textContent = "Score: " + state.score;
    document.getElementById('overBest').textContent = "Best: " + best;
    showScreen(overScreen);
    autoSubmitScore(overScoreSave, state.score, state.diff, state.critList.length);
  }
}

function togglePause() {
  if (!state) return;
  if (pauseOverlay.classList.contains('hidden')) {
    state.pauseStart = performance.now();
    pauseOverlay.classList.remove('hidden');
    cancelAnimationFrame(rafId);
  } else {
    state.pausedAccum += performance.now() - state.pauseStart;
    pauseOverlay.classList.add('hidden');
    rafId = requestAnimationFrame(loop);
  }
}

// ---------- Rendering ----------
function renderHearts() {
  heartsEl.innerHTML = "";
  for (var i = 0; i < state.lives; i++) {
    var span = document.createElement('span');
    span.textContent = "❤️";
    span.style.fontSize = "12px";
    heartsEl.appendChild(span);
  }
}

function renderCriteriaBar() {
  criteriaBar.innerHTML = "";
  state.critList.forEach(function (c) {
    var chip = document.createElement('div');
    chip.className = 'crit-chip';
    chip.textContent = CRIT_ICON[c] + ' ' + CRIT_LABEL[c];
    criteriaBar.appendChild(chip);
  });
}

function renderCrates() {
  crateRow.innerHTML = "";
  state.crates = [];
  for (var i = 0; i < CRATE_COUNT; i++) {
    var crate = document.createElement('div');
    crate.className = 'crate';
    var hint = document.createElement('div');
    hint.className = 'empty-hint';
    hint.textContent = 'empty';
    crate.appendChild(hint);
    crateRow.appendChild(crate);
    state.crates.push({ el: crate, hint: hint, parked: null });
  }
}

function updateScoreUI() { scoreVal.textContent = state.score; pushRaceState(); }

// ---------- Shoe generation ----------
function randomAttrs() {
  var style = state.pools.style[Math.floor(state.rng() * state.pools.style.length)];
  var color = state.pools.color[Math.floor(state.rng() * state.pools.color.length)];
  var size = state.pools.size[Math.floor(state.rng() * state.pools.size.length)];
  return { style: style, color: color, size: size };
}

function buildShoeIcon(attrs, scaleOverride) {
  var wrap = document.createElement('div');
  wrap.className = 'shoe-icon';
  wrap.style.setProperty('--shoe-color', attrs.color.hex);
  wrap.style.transform = 'scale(' + (scaleOverride || attrs.size.scale) + ')';

  var recolored = shoeImageReady(attrs.style) ? getRecoloredShoeUrl(attrs.style, attrs.color.hex) : null;
  if (recolored) {
    // Real art, canvas-recolored per (style, color) and cached — see src/shoeArt.js for why
    // this replaced an earlier live CSS-mask attempt.
    var photo = document.createElement('img');
    photo.className = 'shoe-photo';
    photo.src = recolored;
    photo.alt = '';
    wrap.appendChild(photo);
  } else {
    wrap.innerHTML = SHOE_SVG[attrs.style];
  }

  var badge = document.createElement('div');
  badge.className = 'size-badge';
  badge.textContent = attrs.size.label;
  wrap.appendChild(badge);

  return wrap;
}

// Purely decorative — a handful of oversized, near-invisible shoe silhouettes drifting in the
// deep background (see #bgShoes/.bg-shoe in style.css). Always the hand-drawn SVG shapes
// regardless of whether real art is active for gameplay (simpler, synchronous, and a flat
// silhouette is exactly what a background watermark wants). Rendered once at load, not per
// game — restarting a run shouldn't reshuffle the wall behind it.
function renderBackgroundShoes() {
  var container = document.getElementById('bgShoes');
  if (!container) return;
  var COUNT = 4;
  for (var i = 0; i < COUNT; i++) {
    var style = STYLES[Math.floor(Math.random() * STYLES.length)];
    var el = document.createElement('div');
    el.className = 'bg-shoe';
    el.style.setProperty('--shoe-color', 'var(--cream)');
    el.style.setProperty('--bg-rot', (Math.random() * 40 - 20) + 'deg');
    var size = 130 + Math.random() * 90;
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.left = (5 + Math.random() * 78) + '%';
    el.style.top = (5 + Math.random() * 75) + '%';
    el.style.animationDuration = (18 + Math.random() * 10) + 's';
    el.style.animationDelay = (-Math.random() * 20) + 's'; // negative = already mid-cycle, so they don't all start in lockstep
    el.innerHTML = SHOE_SVG[style];
    container.appendChild(el);
  }
}
renderBackgroundShoes();

function matches(a, b) {
  for (var i = 0; i < state.critList.length; i++) {
    var k = state.critList[i];
    var av = k === 'color' ? a[k].key : (k === 'size' ? a[k].key : a[k]);
    var bv = k === 'color' ? b[k].key : (k === 'size' ? b[k].key : b[k]);
    if (av !== bv) return false;
  }
  return true;
}

// ---------- Spawning ----------
function spawnShoe(now) {
  var attrs = randomAttrs();
  var areaW = gameArea.clientWidth;
  var margin = 30;
  var shoeSize = getShoeSize();
  var x = margin + state.rng() * (areaW - margin * 2 - shoeSize);

  var el = document.createElement('div');
  el.className = 'shoe';
  el.appendChild(buildShoeIcon(attrs));
  var startY = -(shoeSize + 4);
  el.style.left = x + 'px';
  el.style.top = startY + 'px';
  chute.appendChild(el);

  var item = {
    id: state.itemSeq++,
    attrs: attrs,
    el: el,
    startY: startY,
    startTime: now,
    duration: state.fallMs,
    dragging: false,
    landing: false,
    dragOffsetX: 0, dragOffsetY: 0,
    curY: startY,
    removed: false,
    parkedIn: null
  };
  state.items.push(item);
  attachDrag(item);
}

// ---------- Drag handling ----------
function attachDrag(item) {
  var el = item.el;
  el.addEventListener('pointerdown', function (e) {
    if (!state || !state.running || item.landing) return;
    playSound('pickup');
    item.dragging = true;
    el.classList.add('dragging');
    try { el.setPointerCapture(e.pointerId); } catch (err) { }
    var rect = el.getBoundingClientRect();
    item.dragOffsetX = e.clientX - rect.left;
    item.dragOffsetY = e.clientY - rect.top;
  });
  el.addEventListener('pointermove', function (e) {
    if (!item.dragging) return;
    var areaRect = gameArea.getBoundingClientRect();
    var nx = e.clientX - areaRect.left - item.dragOffsetX;
    var ny = e.clientY - areaRect.top - item.dragOffsetY;
    item.curY = ny;
    el.style.left = nx + 'px';
    el.style.top = ny + 'px';

    var crateObj = crateInColumn(e.clientX);
    state.crates.forEach(function (c) {
      c.el.classList.remove('hover-ok', 'hover-bad');
      if (c === crateObj) {
        if (!c.parked) c.el.classList.add('hover-ok');
        else c.el.classList.add(matches(item.attrs, c.parked.attrs) ? 'hover-ok' : 'hover-bad');
      }
    });
  });
  el.addEventListener('pointerup', function (e) {
    if (!item.dragging) return;
    item.dragging = false;
    el.classList.remove('dragging');
    state.crates.forEach(function (c) { c.el.classList.remove('hover-ok', 'hover-bad'); });

    // Column alignment, not a precise drop: line the shoe up over any box's column and
    // release — you don't have to actually drag it all the way down onto it.
    var crateObj = crateInColumn(e.clientX);
    if (crateObj) {
      dropIntoColumn(item, crateObj, e.clientX, e.clientY);
    } else {
      item.startTime = performance.now() - (item.curY / (gameArea.clientHeight - 10 - item.startY)) * item.duration;
    }
  });
}

// Finishes a lined-up release the way a Tetris piece finishes a drop: the shoe keeps falling
// (a quick CSS transition, not an instant teleport) down out of the play area before it
// actually lands in the box — resolveDrop only runs once that fall completes.
function dropIntoColumn(item, crateObj, clientX, clientY) {
  item.landing = true;
  var el = item.el;
  var areaH = gameArea.clientHeight;
  var dropDist = Math.max(0, areaH - item.curY);
  var dur = Math.max(120, Math.min(260, dropDist * 1.1));
  el.style.transition = 'top ' + dur + 'ms cubic-bezier(.5,0,1,1)';
  el.style.top = (areaH + 10) + 'px';
  setTimeout(function () {
    resolveDrop(item, crateObj, clientX, clientY);
  }, dur);
}

// Which crate's horizontal column a given x-coordinate falls in, regardless of how high up
// the release happens — see the pointerup handler above.
function crateInColumn(clientX) {
  for (var i = 0; i < state.crates.length; i++) {
    var r = state.crates[i].el.getBoundingClientRect();
    if (clientX >= r.left && clientX <= r.right) return state.crates[i];
  }
  return null;
}

function resolveDrop(item, crateObj, clientX, clientY) {
  if (!crateObj.parked) {
    // park it
    removeFromFallList(item, false);
    crateObj.parked = item;
    crateObj.hint.style.display = 'none';
    crateObj.el.classList.add('parked');
    var iconWrap = buildShoeIcon(item.attrs, 0.92);
    iconWrap.classList.add('park-shoe');
    crateObj.el.appendChild(iconWrap);
    crateObj.iconEl = iconWrap;
    return;
  }
  // attempt pair
  var good = matches(item.attrs, crateObj.parked.attrs);
  if (good) {
    state.combo++;
    var bonus = 10 * state.critList.length + Math.min(state.combo, 20) * 3;
    state.score += bonus;
    playSound(state.combo >= 2 ? 'combo' : 'match');
    flashCombo();
    flyPointsToScore(bonus, crateObj.el, item.attrs.color.hex);
    shipCrate(crateObj);
  } else {
    spawnToast(clientX, clientY);
    state.combo = 0;
    loseLife();
    // A wrong drop clears the box instead of leaving the mismatched shoe parked there — without
    // this, a box can get stuck holding a color/style that just doesn't come around again for a
    // long time (most visible in Relax mode, where the growing color pool made this a real
    // dead end: several boxes stuck on rare colors with no way to free them up). Any drop
    // attempt, right or wrong, now always resolves the box either way.
    clearCrate(crateObj);
  }
  updateScoreUI();
  removeFromFallList(item, true);
}

function shipCrate(crateObj) {
  crateObj.el.classList.add('shipped');
  setTimeout(function () {
    if (crateObj.iconEl) crateObj.iconEl.remove();
    crateObj.el.classList.remove('shipped', 'parked');
    crateObj.hint.style.display = 'block';
    crateObj.parked = null;
  }, 320);
}

// Same cleanup as shipCrate, different reason (a mismatch, not a success) and a distinct
// "rejected" animation instead of the triumphant pop — see resolveDrop's bad-match branch.
function clearCrate(crateObj) {
  crateObj.el.classList.add('cleared');
  setTimeout(function () {
    if (crateObj.iconEl) crateObj.iconEl.remove();
    crateObj.el.classList.remove('cleared', 'parked');
    crateObj.hint.style.display = 'block';
    crateObj.parked = null;
  }, 320);
}

// Only used for a bad-match attempt now — a good match gets the flying score number instead
// (see flyPointsToScore below).
function spawnToast(clientX, clientY) {
  var areaRect = gameArea.getBoundingClientRect();
  var t = document.createElement('div');
  t.className = 'toast bad';
  t.textContent = 'No match — box cleared!';
  t.style.left = (clientX - areaRect.left - 20) + 'px';
  t.style.top = (clientY - areaRect.top - 10) + 'px';
  gameArea.appendChild(t);
  setTimeout(function () { t.remove(); }, 700);
}

// The shipped pair's point value visibly travels from its shoebox up to the scoreboard
// instead of the score just silently changing — fromEl is the crate that just shipped,
// colorHex tints the number to match the shoe that just scored.
function flyPointsToScore(points, fromEl, colorHex) {
  var stage = document.getElementById('stage');
  var stageRect = stage.getBoundingClientRect();
  var fromRect = fromEl.getBoundingClientRect();
  var toRect = scoreVal.getBoundingClientRect();

  var fly = document.createElement('div');
  fly.className = 'score-fly';
  fly.textContent = '+' + points;
  fly.style.color = colorHex || 'var(--gold)';
  fly.style.left = (fromRect.left + fromRect.width / 2 - stageRect.left) + 'px';
  fly.style.top = (fromRect.top + fromRect.height / 2 - stageRect.top) + 'px';
  // Starts big (a clear "pop" the instant it scores) and shrinks on the way to the scoreboard
  // — the CSS transition below animates smoothly from this starting transform to the one set
  // in the rAF further down.
  fly.style.transform = 'translate(-50%, -50%) scale(1.7)';
  stage.appendChild(fly);

  // Two rAFs: let the starting position/scale actually paint before changing it, or some
  // browsers collapse the transition and the number just appears at the destination instantly.
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      fly.style.left = (toRect.left + toRect.width / 2 - stageRect.left) + 'px';
      fly.style.top = (toRect.top + toRect.height / 2 - stageRect.top) + 'px';
      fly.style.transform = 'translate(-50%, -50%) scale(0.5)';
      fly.style.opacity = '0.2';
    });
  });

  setTimeout(function () {
    fly.remove();
    bumpScore();
  }, 480);
}

function bumpScore() {
  var stat = scoreVal.closest('.stat');
  if (!stat) return;
  stat.classList.remove('score-bump');
  void stat.offsetWidth; // restart the animation even if it's still mid-play from a combo
  stat.classList.add('score-bump');
}

function flashCombo() {
  if (state.combo >= 2) {
    comboVal.textContent = state.combo;
    comboWrap.classList.add('show');
    clearTimeout(state.comboTimer);
    state.comboTimer = setTimeout(function () { comboWrap.classList.remove('show'); }, 1200);
  }
}

function loseLife() {
  playSound('fail');
  if (state.relax) return;
  state.lives--;
  renderHearts();
  pushRaceState();
  if (state.lives <= 0) endGame();
}

function removeFromFallList(item, deleteEl) {
  if (item.removed) return;
  item.removed = true;
  if (item.el && item.el.parentNode) item.el.parentNode.removeChild(item.el);
  var idx = state.items.indexOf(item);
  if (idx >= 0) state.items.splice(idx, 1);
}

// ---------- Main loop ----------
function loop(now) {
  if (!state || !state.running) return;
  var elapsed = now - state.startedAt - state.pausedAccum;

  if (elapsed - state.lastSpawn >= state.spawnMs) {
    state.lastSpawn = elapsed;
    spawnShoe(now);
  }

  var p = state.preset;
  if (elapsed - state.lastRamp >= p.rampEveryMs) {
    state.lastRamp = elapsed;
    state.fallMs = Math.max(p.minFallMs, state.fallMs * p.rampAmt);
    state.spawnMs = Math.max(p.minSpawnMs, state.spawnMs * p.rampAmt);
  }

  if (elapsed - state.lastUnlock >= p.unlockEveryMs) {
    state.lastUnlock = elapsed;
    state.critList.forEach(function (c) {
      var full = c === 'style' ? STYLES : (c === 'color' ? COLORS : SIZES);
      if (state.pools[c].length < full.length) {
        state.pools[c] = full.slice(0, state.pools[c].length + 1);
      }
    });
  }

  var areaH = gameArea.clientHeight;
  for (var i = state.items.length - 1; i >= 0; i--) {
    var item = state.items[i];
    if (item.dragging || item.landing) continue;
    var t = (now - item.startTime) / item.duration;
    if (t >= 1) {
      removeFromFallList(item, true);
      state.combo = 0;
      loseLife();
      continue;
    }
    var y = item.startY + t * (areaH - 10 - item.startY);
    item.curY = y;
    item.el.style.top = y + 'px';
  }

  if (state.running) rafId = requestAnimationFrame(loop);
}
