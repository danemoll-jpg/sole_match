// A tiny seeded PRNG so two devices racing each other can generate the *same sequence* of
// shoes without any frame-by-frame network sync — see README's "Race mode" section. Solo play
// never touches this file; it just keeps calling Math.random() as before.
"use strict";

// mulberry32 — small, fast, good enough statistical quality for "which of 4 styles falls
// next", not for anything cryptographic. Returns a function with the same shape as
// Math.random() (call it, get a number in [0, 1)) so it's a drop-in replacement at call sites.
export function makeRng(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A fresh, unpredictable seed for whoever hosts a race — Firestore field, so it just needs to
// be a plain number both clients can plug into makeRng().
export function randomSeed() {
  return Math.floor(Math.random() * 0xffffffff);
}
