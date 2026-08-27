// Optional real shoe art. Drop PNGs at public/shoes/<style>.png (sneaker/boot/sandal/heel) and
// they take over automatically — nothing else to wire up. Until a given style's file exists,
// buildShoeIcon() in main.js keeps using the hand-drawn inline-SVG fallback for it. See
// public/shoes/README.md for exactly what to generate.
//
// How the recoloring works: each PNG is a black-outline/white(or shaded)-fill line drawing on
// a transparent background. getRecoloredShoeUrl() composites a one-off colored copy on an
// offscreen <canvas> per (style, color) pair the first time it's needed, then caches the
// result as a data URL:
//   1. drawImage + globalCompositeOperation 'source-in' + fillRect: flattens the art to a
//      solid silhouette in the target color (clipped exactly to its own alpha shape).
//   2. drawImage again with globalCompositeOperation 'multiply': re-applies the original
//      line art over that flat color, so the black outline (and any shading, e.g. the boot's
//      highlight) survives instead of the whole shape flattening to one solid block.
// This was tried first as a live CSS mask-image / SVG <mask> (recolor without ever touching
// pixels) — both rendered as an unclipped rectangle in testing despite textually-correct CSS,
// a known rough edge in bitmap-source CSS masking. Canvas compositing has none of that
// uncertainty: drawImage + globalCompositeOperation are old, basic, and universally reliable.
"use strict";

var STYLES = ["sneaker", "boot", "sandal", "heel"];
var status = {}; // style -> 'pending' | 'ok' | 'missing'
var loadedImg = {}; // style -> the loaded HTMLImageElement, once status is 'ok'
var recolorCache = {}; // "style|hex" -> data URL

// Guards against a real gotcha some export tools have: showing a checkerboard as a *preview*
// of transparency, but flattening it into solid opaque pixels in the actual saved file unless
// "transparent background" was explicitly selected on export. A file like that loads fine (no
// onerror) but recoloring it would paint the whole rectangle, not just the shoe — so this
// checks a handful of corner pixels for genuine alpha and, if they're all fully opaque, treats
// the file the same as "missing" (falls back to the SVG art) rather than showing that.
function hasRealTransparency(img) {
  try {
    var c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    var w = img.naturalWidth, h = img.naturalHeight;
    var inset = Math.max(1, Math.round(Math.min(w, h) * 0.01));
    var corners = [
      [inset, inset], [w - 1 - inset, inset],
      [inset, h - 1 - inset], [w - 1 - inset, h - 1 - inset]
    ];
    return corners.some(function (p) {
      return ctx.getImageData(p[0], p[1], 1, 1).data[3] < 250;
    });
  } catch (err) {
    return true; // can't tell (e.g. a canvas restriction) — don't block real art over it
  }
}

STYLES.forEach(function (style) {
  status[style] = 'pending';
  var img = new Image();
  img.onload = function () {
    if (hasRealTransparency(img)) {
      status[style] = 'ok';
      loadedImg[style] = img;
    } else {
      status[style] = 'missing';
      console.warn(
        '[shoeArt] ' + shoeImageUrl(style) + ' loaded but has no real transparency ' +
        '(every sampled corner pixel is fully opaque) — falling back to the SVG art for ' +
        'this style. This usually means the file was exported/flattened without a true ' +
        'alpha channel (a checkerboard shown as a preview isn’t the same as an actual ' +
        'transparent PNG). Re-export with "transparent background" explicitly enabled.'
      );
    }
  };
  img.onerror = function () { status[style] = 'missing'; };
  img.src = shoeImageUrl(style);
});

export function shoeImageUrl(style) {
  return '/shoes/' + style + '.png';
}

export function shoeImageReady(style) {
  return status[style] === 'ok';
}

/** Returns a data: URL for this style recolored to hex, or null if the source art isn't
 * loaded (caller should fall back to the SVG art in that case). Cached per (style, hex). */
export function getRecoloredShoeUrl(style, hex) {
  var key = style + '|' + hex;
  var cached = recolorCache[key];
  if (cached) return cached;

  var img = loadedImg[style];
  if (!img) return null;

  var w = img.naturalWidth, h = img.naturalHeight;
  var canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  var ctx = canvas.getContext('2d');

  ctx.drawImage(img, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(img, 0, 0, w, h);

  var url = canvas.toDataURL('image/png');
  recolorCache[key] = url;
  return url;
}
