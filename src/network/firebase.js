// Firebase project init — the one shared backend both players' browsers connect to for
// online play, and where the global leaderboard lives. The config below is NOT secret
// (Firebase web config is meant to be public in client code — actual access control is
// enforced by firestore.rules, not by hiding this object). Same pattern as Golf's and Durak's
// src/network/firebase.ts, ported to plain JS since this repo has no TypeScript build step.
//
// SETUP (one-time, see README's "Play online setup"):
//   1. Create a project at console.firebase.google.com.
//   2. Enable Firestore (Standard edition, production mode).
//   3. Project Settings -> General -> Your apps -> add a Web app, copy its config below.
//   4. Paste this repo's firestore.rules into Firestore -> Rules -> Publish.
// Until this is filled in, Play Online and the Leaderboard fail soft with an on-screen error
// instead of crashing the app — see the try/catch wrapping in network/rooms.js and
// network/leaderboard.js.
"use strict";
import { initializeApp } from "firebase/app";
import { initializeFirestore } from "firebase/firestore";

var firebaseConfig = {
  apiKey: "AIzaSyBy4FJDT0d5hhKRU2wUOj0mAjgG-y-CML4",
  authDomain: "solesort-748a3.firebaseapp.com",
  projectId: "solesort-748a3",
  storageBucket: "solesort-748a3.firebasestorage.app",
  messagingSenderId: "729720364151",
  appId: "1:729720364151:web:552337478256679ffefa72"
};

export var firebaseConfigured = !!firebaseConfig.apiKey;

var app = firebaseConfigured ? initializeApp(firebaseConfig) : null;
// See Golf's firebase.ts for why ignoreUndefinedProperties is worth keeping even though this
// app's documents don't currently have optional fields — cheap insurance against a future
// field going through as `undefined` instead of being omitted.
export var db = app ? initializeFirestore(app, { ignoreUndefinedProperties: true }) : null;
