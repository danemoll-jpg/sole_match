# Shoe art drop-in

Save 4 PNG files here, named exactly:

```
public/shoes/sneaker.png
public/shoes/boot.png
public/shoes/sandal.png
public/shoes/heel.png
```

Each one takes over automatically the moment it exists at that path — no code changes, no
rebuild step to wire it up (see `src/shoeArt.js`). Any style whose file is missing keeps using
the current hand-drawn placeholder, so it's fine to drop these in one at a time.

## What to generate (one prompt per file)

For each of the 4 — **sneaker**, **ankle boot**, **flip-flop/thong sandal**, **high heel pump**:

- **A single shoe, side profile, facing right.** Same angle and same rough scale across all
  4 files — they get swapped for each other at runtime and shouldn't visually jump in framing.
- **Fully transparent background** (real alpha transparency, not a white/checkered background
  flattened to white). This is the one hard requirement: the app only reads the image's alpha
  channel to cut out a shape — it re-colors that shape itself via CSS, so whatever color the
  shoe comes out as in the generated image doesn't matter and gets discarded. A mid-gray or
  solid-color shoe is completely fine as long as the background is truly transparent.
- **Square canvas**, generous padding around the shoe (it shouldn't touch the edges) — 512×512
  or 1024×1024 both work.
- **Flat, bold, clean-lined illustration style** — think simple vector/cartoon icon, not a
  photo and not fine linework. At the size this actually renders in-game (roughly 56px), fussy
  detail just turns to mud; bold silhouettes read best.
- No text, no logos, no watermark, no ground shadow (the app adds its own drop-shadow).
- Format: PNG with alpha.

Example prompt shape you can adapt per style:

> "A single [sneaker / ankle boot / flip-flop sandal / high-heel pump], side profile facing
> right, flat bold vector illustration style, clean thick outlines, simple shapes, no
> gradients, transparent background, centered with padding, square image."

## Why this shape (not a photo, not 4 colors × 4 styles)

The game already has a 10-color palette (`COLORS` in `src/main.js`) and recolors whatever
shape it's given — that's the same trick the current CSS/SVG art uses. One flat-alpha image
per *style* keeps that "add a color for free" property; a literal photo would carry its own
baked-in color and lighting that CSS can't cleanly strip back out.
