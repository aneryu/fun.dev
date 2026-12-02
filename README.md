# fun.dev — Paper Town

A minimalist 3D open world built with ink lines, flat colour blocks, and living stick-figure citizens on `fun.dev`, powered by the custom zero-dependency renderer in `site/show/` (**zero build step**, **zero npm runtime dependencies**).

## Architecture

- **Live 3D Cover Homepage (`/`, `site/index.html` + `site/home.css` + `site/home.js`)**: Edge-to-edge panoramic 3D view of Paper Town with minimal editorial typography resting in the upper-left warm-paper sky, bilingual toggle, and clean links to `/world`, `/characters`, and `/assets`.
- **Playable Open World (`/world`, `site/world.html` + `site/world/app.js`)**: Fullscreen first-person 3D open world using WebGPU (`site/world/gfx-webgpu.js`) with automatic WebGL2 fallback (`site/world/gfx-webgl2.js`) for universal desktop & mobile browser support.
- **Parametric Character Lab & Citizen Roster (`/characters`, `site/characters.html` + `site/world/characters-app.js`)**: Dedicated 360° character studio powered by `site/show/character.js`, supporting 14 everyday & whimsical role templates, deterministic seeds, full part/color/vibe customization, live stand/walk/sit/wave preview, `?char=...` sharing, and sending up to 5 custom citizens into `/world`.
- **360° 3D Asset Inspector (`/assets`, `site/assets.html` + `site/world/assets-app.js`)**: Single-viewport interactive turntable showcasing 12 reusable 3D architectural props, vehicles, and street/indoor items (`site/world/props.js`) with category filtering, orbit/zoom, and live triangle/stroke metrics.
- **Core Engine (`site/world/engine.js`)**: First-person movement (`WASD` / Arrows / touch joystick), mouse Pointer Lock + drag look, circle-vs-AABB collision, walkable ramps/terraces, sitting mode, and gaze-based interaction focus.
- **Modular Zone Registry (`site/world/zones/`)**:
  - `home.js` — Your sunlit room with openable door, desk note, and chair.
  - `street.js` — Main Street, crosswalk, bus stop shelter, south row-houses, and a live looping Route 7 Duck Yellow Bus.
  - `plaza.js` — Central Plaza with a spinnable kinetic wind sculpture, noticeboard, signpost, and café seating.
  - `park.js` — Sketch Park with geometric trees, a Water Blue pond with a drifting paper duck, and pondside benches.
  - `terrace.js` — Walkable stepped ramp climbing to a `3.2m` panoramic Overlook Terrace with pergola and viewfinder.
  - Add new districts by creating a module under `site/world/zones/` and registering it in `site/world/zones/index.js`.
- **Living Citizens (`site/world/npcs.js`)**: Twelve parametric stick-figure residents (6 classic Paper Town locals, 3 everyday professionals, and 3 whimsical easter-egg visitors) plus up to 5 user-created citizens saved from `/characters`, each with distinct idle habits, gaze tracking, and bilingual dialogue.
- **Unified Hand-Drawn Colour-Block Style (`site/world/palette.js`)**: Single steady architectural pen-and-flat-colour look (`#FBF8EF` warm paper, subtle static pen wobble, corner overshoots, hatched shadows, zero line jitter).

## Local Development & Verification

```sh
# Local static dev server: http://localhost:8000 (plus HTTPS on :8443 for LAN WebGPU)
npm run dev

# Link/asset/syntax checks + unit tests (show + open world)
npm test

# Full verification including headless Chrome desktop & mobile rendering checks
npm run verify
```

## Deployment

There is no build step: deploy the `site/` directory directly to Cloudflare Pages.
