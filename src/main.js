// Sole Match — catch each falling shoe, park it in a box, then drop its match on top to
// ship the pair before the box fills up wrong. See README.md for rules and project layout.
"use strict";

// ---------- Attribute pools ----------
var STYLES = ["sneaker", "boot", "sandal", "heel"];
var COLORS = [
  { key: "crimson", hex: "#E14B4B" },
  { key: "ocean", hex: "#3E7CB1" },
  { key: "forest", hex: "#4C9A6B" },
  { key: "sunflower", hex: "#E8B33D" },
  { key: "grape", hex: "#8B5FBF" }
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
var BEST_KEY = "sole-match-best";

var state = null;
var chosenDiff = "normal";
var chosenCrit = { color: true, style: false, size: false };
var rafId = null;

var startScreen = document.getElementById('startScreen');
var pauseOverlay = document.getElementById('pauseOverlay');
var overScreen = document.getElementById('overScreen');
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

// ---------- Setup screen interactions ----------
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
document.getElementById('changeDiffBtn').addEventListener('click', function () {
  overScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
});
document.getElementById('pauseBtn').addEventListener('click', function () { togglePause(); });
document.getElementById('resumeBtn').addEventListener('click', function () { togglePause(); });
document.getElementById('restartFromPauseBtn').addEventListener('click', function () { startGame(chosenDiff, chosenCrit); });

// ---------- Best score (local top score, same localStorage approach as Par Five's leaderboard) ----------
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

// ---------- Game lifecycle ----------
function startGame(diffKey, crit) {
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
    items: [],
    itemSeq: 0,
    crates: [] // {el, parked: item|null}
  };

  relaxLabel.style.display = state.relax ? 'flex' : 'none';
  heartsEl.style.display = state.relax ? 'none' : 'flex';

  renderHearts();
  renderCriteriaBar();
  renderCrates();
  updateScoreUI();

  startScreen.classList.add('hidden');
  overScreen.classList.add('hidden');
  pauseOverlay.classList.add('hidden');

  state.lastSpawn = -state.spawnMs;
  rafId = requestAnimationFrame(loop);
}

function endGame() {
  state.running = false;
  cancelAnimationFrame(rafId);
  var best = Math.max(state.score, getBest());
  document.getElementById('overSummary').textContent = "Score: " + state.score;
  document.getElementById('overBest').textContent = "Best: " + best;
  saveBestIfNeeded(state.score);
  overScreen.classList.remove('hidden');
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

function updateScoreUI() { scoreVal.textContent = state.score; }

// ---------- Shoe generation ----------
function randomAttrs() {
  var style = state.pools.style[Math.floor(Math.random() * state.pools.style.length)];
  var color = state.pools.color[Math.floor(Math.random() * state.pools.color.length)];
  var size = state.pools.size[Math.floor(Math.random() * state.pools.size.length)];
  return { style: style, color: color, size: size };
}

function buildShoeIcon(attrs, scaleOverride) {
  var wrap = document.createElement('div');
  wrap.className = 'shoe-icon style-' + attrs.style;
  wrap.style.setProperty('--shoe-color', attrs.color.hex);
  if (scaleOverride) wrap.style.transform = 'scale(' + scaleOverride + ')';
  else wrap.style.transform = 'scale(' + attrs.size.scale + ')';

  var sole = document.createElement('div'); sole.className = 'sole';
  var upper = document.createElement('div'); upper.className = 'upper';
  wrap.appendChild(sole); wrap.appendChild(upper);

  if (attrs.style === 'sandal') {
    var s1 = document.createElement('div'); s1.className = 'strap strap1'; wrap.appendChild(s1);
    var s2 = document.createElement('div'); s2.className = 'strap strap2'; wrap.appendChild(s2);
  }

  var badge = document.createElement('div');
  badge.className = 'size-badge';
  badge.textContent = attrs.size.label;
  wrap.appendChild(badge);

  return wrap;
}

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
  var x = margin + Math.random() * (areaW - margin * 2 - 48);

  var el = document.createElement('div');
  el.className = 'shoe';
  el.appendChild(buildShoeIcon(attrs));
  el.style.left = x + 'px';
  el.style.top = '-52px';
  chute.appendChild(el);

  var item = {
    id: state.itemSeq++,
    attrs: attrs,
    el: el,
    startY: -52,
    startTime: now,
    duration: state.fallMs,
    dragging: false,
    dragOffsetX: 0, dragOffsetY: 0,
    curY: -52,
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
    if (!state || !state.running) return;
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

    var crateObj = crateUnder(e.clientX, e.clientY);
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

    var crateObj = crateUnder(e.clientX, e.clientY);
    if (crateObj) {
      resolveDrop(item, crateObj, e.clientX, e.clientY);
    } else {
      item.startTime = performance.now() - (item.curY / (gameArea.clientHeight - 10 - item.startY)) * item.duration;
    }
  });
}

function crateUnder(clientX, clientY) {
  var el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;
  var crateEl = el.closest('.crate');
  if (!crateEl) return null;
  return state.crates.filter(function (c) { return c.el === crateEl; })[0] || null;
}

function resolveDrop(item, crateObj, clientX, clientY) {
  if (!crateObj.parked) {
    // park it
    removeFromFallList(item, false);
    crateObj.parked = item;
    crateObj.hint.style.display = 'none';
    crateObj.el.classList.add('parked');
    var iconWrap = buildShoeIcon(item.attrs, 0.7);
    iconWrap.classList.add('park-shoe');
    crateObj.el.appendChild(iconWrap);
    crateObj.iconEl = iconWrap;
    return;
  }
  // attempt pair
  var good = matches(item.attrs, crateObj.parked.attrs);
  spawnToast(good, clientX, clientY);
  if (good) {
    state.combo++;
    var bonus = 10 * state.critList.length + Math.min(state.combo, 20) * 3;
    state.score += bonus;
    flashCombo();
    shipCrate(crateObj);
  } else {
    state.combo = 0;
    loseLife();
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

function spawnToast(good, clientX, clientY) {
  var areaRect = gameArea.getBoundingClientRect();
  var t = document.createElement('div');
  t.className = 'toast ' + (good ? 'good' : 'bad');
  t.textContent = good ? 'Shipped! +' + (10 * state.critList.length + Math.min(state.combo, 20) * 3) : 'No match!';
  t.style.left = (clientX - areaRect.left - 20) + 'px';
  t.style.top = (clientY - areaRect.top - 10) + 'px';
  gameArea.appendChild(t);
  setTimeout(function () { t.remove(); }, 700);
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
  if (state.relax) return;
  state.lives--;
  renderHearts();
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
    if (item.dragging) continue;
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
