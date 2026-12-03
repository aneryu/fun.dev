# fun.dev — Paper Town

A minimalist 3D open world built with ink lines, flat colour blocks, and living stick-figure citizens on `fun.dev`, powered by the custom renderer in `site/show/` (**zero build step**). The only third-party code is Jolt Physics for `/world`, vendored as static files (see below).

## Architecture

- **Live 3D Cover Homepage (`/`, `site/index.html` + `site/home.css` + `site/home.js`)**: Edge-to-edge panoramic 3D view of Paper Town with minimal editorial typography resting in the upper-left warm-paper sky, bilingual toggle, and clean links to `/world`, `/characters`, and `/assets`.
- **Playable Open World (`/world`, `site/world.html` + `site/world/app.js`)**: Fullscreen first-person 3D open world using WebGPU (`site/world/gfx-webgpu.js`) with automatic WebGL2 fallback (`site/world/gfx-webgl2.js`) for universal desktop & mobile browser support.
- **Parametric Character Lab & Citizen Roster (`/characters`, `site/characters.html` + `site/world/characters-app.js`)**: Dedicated 360° character studio powered by `site/show/character.js`, supporting 14 everyday & whimsical role templates, deterministic seeds, full part/color/vibe customization, live stand/walk/sit/wave preview, `?char=...` sharing, and sending up to 5 custom citizens into `/world`.
- **360° 3D Asset Inspector (`/assets`, `site/assets.html` + `site/world/assets-app.js`)**: Single-viewport interactive turntable showcasing 12 reusable 3D architectural props, vehicles, and street/indoor items (`site/world/props.js`) with category filtering, orbit/zoom, and live triangle/stroke metrics.
- **Town simulation (`site/world/sim/`)**: a deterministic fixed-step simulation (60 Hz physics, 10 Hz decisions) running in a Web Worker (`sim/worker.js`, page side `site/world/sim-client.js`): the town clock, Jolt Physics (player character, scenery colliders, scripted movers, loose props) and fast-forward from 06:00 to the visitor's entry hour. No `Math.random` or wall-clock time inside `sim/`; `tests/world-sim.test.mjs` checks that a day replays tick for tick.
- **Static geometry cache (`site/world/static-layer.js`)**: zones draw their unchanging scenery once (`d.part === "static"`), split into 25 m chunks and uploaded once; only the dynamic layer (people, vehicles, lights, props) is rebuilt per frame. `npm run bench:world` reports the CPU cost per frame.
- **Time-of-day lighting (`site/world/clock.js`, `site/world/lighting.js`)**: sun/moon, sky, shadows (WebGPU), point lights and emissive windows/bulbs; design notes in `docs/town-life-design.md`.
- **Page side (`site/world/client/`)**: input (`WASD` / mouse Pointer Lock / touch joystick), the first-person view, reticle-first interaction focus and the action bar, conversations, lead notes, and frame assembly; movement and collision themselves run in the simulation (`site/world/sim/core.js`, Jolt character).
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

# /world CPU frame-build benchmark, lighting contact sheets, touch-control checks
npm run bench:world
node scripts/world-times.mjs 6.3 12.5 19.6 21 --views=street,plaza
node scripts/world-touch.mjs

# /world physics: ragdoll tuning lab, physics stress benchmark, scripted play-through captures
node scripts/body-lab.mjs
node scripts/world-stress.mjs
node scripts/world-play.mjs --only=bike,cart,pond,laundry
```

### Jolt Physics (why there is a dependency)

`/world` uses [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) (MIT) for rigid bodies, the
player character, vehicles and ragdolls. It is a devDependency pinned in `package.json`; the
single-threaded WebAssembly build is copied into `site/vendor/jolt/` and committed, so Cloudflare
Pages still deploys `site/` with no build step. To update it:

```sh
npm install            # or: npm install --save-exact jolt-physics@<version>
npm run vendor:jolt    # copies dist/jolt-physics.wasm.{js,wasm} + LICENSE into site/vendor/jolt/
```

Because the page compiles WebAssembly and (in production) starts its worker from a same-origin
`blob:` shim that imports the real worker from `static.fun.dev`, `site/_headers` allows
`'wasm-unsafe-eval'` in `script-src`, and `blob:` plus `https://static.fun.dev` in `worker-src`
(a module worker's own imports are checked as worker scripts).

## Deployment

There is no build step: deploy the `site/` directory directly to Cloudflare Pages.
