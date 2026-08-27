// Shared top-10 leaderboards, split by category so scores are actually comparable — one
// Firestore document per (difficulty, match-by-count) pair, e.g. leaderboard/hard-2 for Hard
// difficulty matching on 2 attributes at once. Difficulty changes the pace/pressure and
// match-by-count directly multiplies the per-match score (see the `bonus` formula in
// main.js's resolveDrop — 10 points per attribute matched, before the combo bonus), so a
// Relax/3-attribute run and a Hard/1-attribute run were never really the same contest even
// though they used to land on the same list. Sorted descending — higher score wins.
"use strict";
import { doc, onSnapshot, runTransaction } from "firebase/firestore";
import { db } from "./firebase";

var MAX_ENTRIES = 10;

/** The doc id for one category — also used as-is wherever the UI needs a stable key. */
export function leaderboardCategoryId(diff, critCount) {
  return diff + "-" + critCount;
}

function leaderboardRef(diff, critCount) {
  if (!db) throw new Error("Leaderboard isn't set up yet (no Firebase config) — see README.");
  return doc(db, "leaderboard", leaderboardCategoryId(diff, critCount));
}

/** Calls callback(entries) immediately with whatever's cached/known, then again on every
 * change. Returns an unsubscribe function. */
export function subscribeToGlobalLeaderboard(diff, critCount, callback) {
  return onSnapshot(leaderboardRef(diff, critCount), function (snap) {
    callback(snap.exists() ? (snap.data().entries || []) : []);
  }, function () {
    callback([]);
  });
}

/** Adds one finished game's score to its (diff, critCount) category. Returns the 1-based rank
 * it landed at, or null if it didn't make that category's top 10. */
export async function addScoreToLeaderboard(name, score, diff, critCount) {
  var ref = leaderboardRef(diff, critCount);
  return runTransaction(db, async function (tx) {
    var snap = await tx.get(ref);
    var existing = snap.exists() ? (snap.data().entries || []) : [];
    var date = new Date().toISOString().slice(0, 10);
    var id = Date.now() + "-" + Math.random().toString(36).slice(2);
    var entry = { name: (name || "Player").trim() || "Player", score: score, date: date, _id: id };
    var combined = existing.concat([entry]);
    combined.sort(function (a, b) { return b.score - a.score; }); // highest score first
    var trimmed = combined.slice(0, MAX_ENTRIES);
    tx.set(ref, { entries: trimmed.map(function (e) { return { name: e.name, score: e.score, date: e.date }; }) });
    var rank = trimmed.findIndex(function (e) { return e._id === id; });
    return rank === -1 ? null : rank + 1;
  });
}
