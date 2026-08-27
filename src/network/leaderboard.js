// A single shared top-10 leaderboard across every device — one Firestore document
// (leaderboard/global) so every client's realtime listener sees the same list. Direct port of
// Golf's src/network/globalLeaderboard.ts (itself following Par Five's pattern), sorted
// descending since a higher score is better here (unlike Golf's lowest-wins scoring).
"use strict";
import { doc, onSnapshot, runTransaction } from "firebase/firestore";
import { db } from "./firebase";

var MAX_ENTRIES = 10;

function leaderboardRef() {
  if (!db) throw new Error("Leaderboard isn't set up yet (no Firebase config) — see README.");
  return doc(db, "leaderboard", "global");
}

/** Calls callback(entries) immediately with whatever's cached/known, then again on every
 * change. Returns an unsubscribe function. */
export function subscribeToGlobalLeaderboard(callback) {
  return onSnapshot(leaderboardRef(), function (snap) {
    callback(snap.exists() ? (snap.data().entries || []) : []);
  }, function () {
    callback([]);
  });
}

/** Adds one finished game's score. Returns the 1-based rank it landed at, or null if it didn't
 * make the top 10. */
export async function addScoreToLeaderboard(name, score) {
  var ref = leaderboardRef();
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
