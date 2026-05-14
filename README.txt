FaceAI Studio — Vanilla HTML / CSS / JS
========================================

Files:
  index.html  — UI markup
  styles.css  — Theme & layout
  app.js      — All app logic (upload, history, AI edits, manual blur/night, adjustments)

How to run:
  1. Extract the folder.
  2. Open index.html in any modern browser (Chrome, Edge, Safari, Firefox).
     No build step, no npm install required.

Features:
  • Upload portrait (drag & drop or click).
  • One-tap "Generate Best Version of You" — runs a 4-step AI pipeline
    (color correction → smile → studio background → final polish).
  • Quick edits: Smile, Enhance, Studio BG, Color Grade.
  • Scene FX:
      - Auto Blur / Auto Night — AI-powered (subject stays sharp/lit, background is processed).
      - Manual Blur / Manual Night — drag an ellipse to position the focus area yourself.
  • Live CSS adjustments (brightness/contrast/saturation/blur) — click "Bake" to commit.
  • Full Undo / Redo with a clickable history strip.
  • Download the current image as PNG.

Backend:
  AI edits call the Lovable Cloud edge function `face-edit` at
  https://jnbvwmomteplrxsiuqnx.supabase.co/functions/v1/face-edit
  using the public anon key (already embedded in app.js — safe to ship).

Notes:
  • If you see "Rate limit exceeded" or "AI credits exhausted", wait or top up credits.
  • Manual FX runs entirely in-browser via the Canvas API — no network calls.
