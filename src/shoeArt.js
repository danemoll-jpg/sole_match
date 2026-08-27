// Optional real shoe art. Drop PNGs at public/shoes/<style>.png (sneaker/boot/sandal/heel) and
// they take over automatically — nothing else to wire up. Until a given style's file exists,
// buildShoeIcon() in main.js keeps using the hand-drawn inline-SVG fallback for it. See
// public/shoes/README.md for exactly what to generate.
//
// How the recoloring works: each PNG is used as a CSS mask (not drawn directly), with the
// shoe's actual color supplied separately via the existing --shoe-color custom property as a
// background-color. Only the image's alpha channel matters — a transparent background with
// ANY opaque shoe shape on it works, the color in the source file itself is irrelevant and
// gets replaced. That's what makes the 10-color palette free: one image per STYLE, not one
// per style-per-color.
"use strict";

var STYLES = ["sneaker", "boot", "sandal", "heel"];
var status = {}; // style -> 'pending' | 'ok' | 'missing'

STYLES.forEach(function (style) {
  status[style] = 'pending';
  var img = new Image();
  img.onload = function () { status[style] = 'ok'; };
  img.onerror = function () { status[style] = 'missing'; };
  img.src = shoeImageUrl(style);
});

export function shoeImageUrl(style) {
  return '/shoes/' + style + '.png';
}

export function shoeImageReady(style) {
  return status[style] === 'ok';
}
