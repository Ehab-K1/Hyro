# Hyro preview

After npm ci, run `node design-preview/preview.cjs` from the repository root.
Open http://127.0.0.1:4181/ for interactive Home or http://127.0.0.1:4181/gallery for the screen inventory.
Each sheet pairs 1440 × 900 and 390 × 900 frames in light and dark mode.

The preview uses the real shell and runtime with fictional in-memory responses.
Some dialogs use synthetic action triggers. React account and setup screens are
static renders with mock server props. This cannot verify real authentication,
uploads or submissions. Keep the server on loopback.
