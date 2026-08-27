// Firestore-backed race room — the one shared document two browsers use to find each other,
// agree on a difficulty/match-by setup, and then race the same seeded run of shoes. Modeled on
// Golf's src/network/rooms.ts, trimmed down: exactly 2 seats, no bots, no turn structure — once
// a race starts each client just plays its own local game (see src/main.js) and pushes its own
// seat's score/lives/finished state here so the other browser's live "opponent" strip can show
// it. Fairness comes from both clients seeding src/rng.js with the same `seed` field, not from
// syncing gameplay itself.
//
// Room shape (rooms/{code}):
//   {
//     createdAt, hostClientId,
//     phase: 'lobby' | 'racing',
//     diff: 'easy' | 'normal' | 'hard',   // relax has no natural end condition — excluded
//     crit: { color, style, size },
//     seed: number | null,                 // set by the host when the race starts
//     seats: [{ clientId, name, score, lives, finished, finishedAt }, ...]   // up to 2
//   }
//
// CAVEAT (same accepted tradeoff as Golf's rooms.ts / firestore.rules comment): there's no
// Firebase Auth + server-side validation here, so a technically determined opponent could
// write a fake score straight through the Firestore SDK instead of actually playing. Fine for
// a casual game against a friend; not meant to resist a cheater who wants to try.
"use strict";
import { doc, onSnapshot, runTransaction, setDoc } from "firebase/firestore";
import { db, firebaseConfigured } from "./firebase";
import { getClientId } from "./clientId";

// No 0/O/1/I — easy to read aloud or type from a text message without second-guessing a
// character. Same alphabet Golf's room codes use.
var ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(length) {
  var code = "";
  for (var i = 0; i < (length || 4); i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

function roomRef(code) {
  if (!db) throw new Error("Online play isn't set up yet (no Firebase config) — see README.");
  return doc(db, "rooms", code.toUpperCase());
}

function freshSeat(name, clientId) {
  return { clientId: clientId, name: name.trim() || "Player", score: 0, lives: 0, finished: false, finishedAt: null };
}

/** Creates a new lobby room with the caller as seat 0 (host). Returns the room code. */
export async function createRoom(name) {
  var code = generateRoomCode();
  var clientId = getClientId();
  var room = {
    createdAt: Date.now(),
    hostClientId: clientId,
    phase: "lobby",
    diff: "normal",
    crit: { color: true, style: false, size: false },
    seed: null,
    seats: [freshSeat(name, clientId)]
  };
  await setDoc(roomRef(code), room);
  return code;
}

/** Claims the second seat in an existing lobby. Throws if the room doesn't exist, is full, or
 * has already started. Re-joining with the same clientId (e.g. after a refresh) is a no-op. */
export async function joinRoom(code, name) {
  var clientId = getClientId();
  await runTransaction(db, async function (tx) {
    var ref = roomRef(code);
    var snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("No race found with that code.");
    var room = snap.data();
    if (room.seats.some(function (s) { return s.clientId === clientId; })) return;
    if (room.phase !== "lobby") throw new Error("That race has already started.");
    if (room.seats.length >= 2) throw new Error("That race already has two players.");
    tx.update(ref, { seats: room.seats.concat([freshSeat(name, clientId)]) });
  });
  return code.toUpperCase();
}

/** Host-only: updates the agreed difficulty + match-by criteria while still in the lobby. */
export async function setRoomSetup(code, diff, crit) {
  await runTransaction(db, async function (tx) {
    var ref = roomRef(code);
    var snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Room not found.");
    tx.update(ref, { diff: diff, crit: crit });
  });
}

/** Host-only: locks in a random seed, sets each seat's starting lives for the agreed
 * difficulty, and flips the room into "racing". Every subscribed client reacts by starting its
 * own local game with that seed. */
export async function startRace(code, diff, crit, startingLives) {
  await runTransaction(db, async function (tx) {
    var ref = roomRef(code);
    var snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Room not found.");
    var room = snap.data();
    if (room.seats.length < 2) throw new Error("Waiting for a second player.");
    var seed = Math.floor(Math.random() * 0xffffffff);
    var seats = room.seats.map(function (s) {
      return Object.assign({}, s, { score: 0, lives: startingLives, finished: false, finishedAt: null });
    });
    tx.update(ref, { phase: "racing", diff: diff, crit: crit, seed: seed, seats: seats });
  });
}

/** Subscribes to realtime updates for a room. callback(roomData | null) fires immediately with
 * whatever's cached/known, then again on every change. Returns an unsubscribe function. */
export function subscribeToRoom(code, callback) {
  return onSnapshot(roomRef(code), function (snap) {
    callback(snap.exists() ? snap.data() : null);
  });
}

/** Pushes this client's own seat fields (score/lives/finished) up to the room. Called
 * throttled during a race (see main.js) plus once, unthrottled, the moment the local game
 * ends — reads-then-writes via a transaction so a same-instant write from the other seat
 * can't get clobbered. */
export async function writeMySeatUpdate(code, patch) {
  var clientId = getClientId();
  await runTransaction(db, async function (tx) {
    var ref = roomRef(code);
    var snap = await tx.get(ref);
    if (!snap.exists()) return;
    var room = snap.data();
    var seats = room.seats.map(function (s) {
      return s.clientId === clientId ? Object.assign({}, s, patch) : s;
    });
    tx.update(ref, { seats: seats });
  });
}

export function isRoomHost(room, clientId) {
  return room.hostClientId === clientId;
}

export { getClientId, firebaseConfigured };
