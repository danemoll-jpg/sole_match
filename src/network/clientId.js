// A persistent per-browser identity — not a user account, just enough to recognize "this is
// the same browser that claimed a seat earlier" across a refresh/reconnect. Generated once,
// stored locally, never sent anywhere except as a plain field on the room document we already
// own writing to. Direct port of Golf's src/network/clientId.ts.
"use strict";

var KEY = "soleMatchClientId";

export function getClientId() {
  try {
    var id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : (Date.now() + "-" + Math.random().toString(36).slice(2));
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch (err) {
    // localStorage unavailable — fall back to a per-session id so the room flow still works,
    // it just won't survive a refresh.
    return "session-" + Math.random().toString(36).slice(2);
  }
}
