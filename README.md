# nani-render

Render project for **"Nani Wartabone — Gorontalo Merdeka Lebih Dulu" Bagian 2**
(S9–S16, 792 frames, 1080×1920 @30fps), rendered on GitHub Actions.

- Composition: `NaniB2` (`src/index.ts` → `src/Nani.tsx`, three.js cartoon kit in `src/nani/`)
- Dispatch the **Nani B2 Render** workflow with mode `stills` for QA frames or
  `render` for the full part in 4 parallel chunks (frames 0-197 / 198-395 / 396-593 / 594-791).
- Audio is muxed separately during assembly (the composition renders video only).
