# fun.dev

A static personal playground & WebGPU cinema studio on `fun.dev`, built just for fun with **zero build step** and **zero npm runtime dependencies**.

## Architecture

### Two-Route Static Site (`/` & `/studio`)

- **`/` (`site/index.html` + `site/home.js`)**: Minimalist Duck Yellow poster homepage (`Code for / − work. / + fun.`, static SVG rubber duck). Completely isolated from WebGPU and studio runtime code.
- **`/studio`** is hidden for now: no homepage entry and not in the sitemap, but the address still works. (`site/studio.html` + `site/studio.js` + `site/video/` + `site/videos/`)**: Fullscreen edge-to-edge native WebGPU cinema stage (with automatic Android/mobile WebGL2 fallback), mouse Free Orbit & zoom, and a collapsible 4-layer Director Drawer:
  1. **Scene (`场景`)** — Physical coastal atmosphere controls (sun elevation, swell, wind, sea mist, interior lamps) + **8-Model Quick-Focus Inspector**.
  2. **Camera (`机位`)** — Auto Script, Free Orbit, and named camera rigs (`establishing`, `water_low`, `window_craft`, `aerial`, `pier_fp`).
  3. **Shot (`镜头`)** — Optical lens presets (`28mm`, `35mm`, `55mm`) with focal length, focus distance, aperture, and AgX exposure controls.
  4. **Script (`脚本`)** — 4-shot deterministic film timeline (`00:00`–`00:28`) with shot-locked sun angles and live scrubbing.

### Drift Outpost WebGPU Pipeline (`site/video/gfx/` & `site/videos/drift-outpost/`)

- **Modular Scene Asset Library (`site/videos/drift-outpost/models/*.js`)**: 8 independent grounded procedural models (`deck`, `cabin`, `interior`, `machinery`, `botanical`, `pier-props`, `lighting-ropes`, `wildlife`) built with `addLathe` & `addBeveledBox` primitives and validated against floor-sinking, AABB overlap, and arch penetration in `tests/models.test.mjs`.
- **6-Cascade Tessendorf FFT + LEAN Ocean (`site/video/gfx/ocean-fft.js`)**: Adapted from `noniv/web-ocean` (MIT), running 256×256×6 Radix-2 GPU FFT cascades, 9-mip LEAN slope moments, advected whitecap clipmaps, and real screen-space Beer-Lambert underwater refraction.
- **Physical Sky, Compute IBL & 4096 Soft Shadows (`site/video/gfx/shaders.js`, `site/video/gfx/renderer.js`)**: Pure GPU Rayleigh/Mie sky & volumetric clouds, `@compute` GGX IBL prefiltering, `4096×4096` tight-frustum shadows with 25-tap Gaussian-weighted hardware PCF, 4× MSAA + FXAA, HDR Bloom, and AgX Filmic tone mapping.
- **Deterministic Offline Renderer (`npm run render`)**: Drives headless Chrome via CDP to render deterministic frames from `/studio` and pipe raw RGBA + procedural stereo audio (`site/video/audio.js`) into `ffmpeg` for H.264 MP4 output.

### Line show (`site/show/`, in production)

An animated stick-figure series: bold marker lines and flat blocks of three colours, in a real 3D world. The look is settled and casting is under way; there is no public page yet.

- **Rendering**: `gfx.js` is a WebGPU-only renderer (flat fills write depth, ink strokes are screen-space capsules tested against it). `draw.js` collects a frame and applies a look's hand (wobble, pressure, taper, overshoot). `looks.js` holds the looks; the chosen one is `marker-flat`.
- **Acting**: `figure.js` is the stick figure (two-bone IK). `act.js` turns a list of cues (walk there, look at that, hold this arm pose, sit, kneel, hop) into a pose for any moment: feet step on their own to follow the body, arms swing against the legs unless a cue holds them, and every move is timed and eased by the character's rhythm. Figures have a face (two eyes and a mouth that follow the gaze, with expressions and blinking), round hands and feet. `cast.js` holds the characters: a body, a posture, a rhythm, a default expression, and a hairstyle drawn as a block of colour with an ink outline (plus the odd accessory).
- **Clips** (`clips/`): `room.js` (the look test), `bus-stop.js` (the casting scene), `lineup.js` (the cast side by side), two rough cuts, `shadow.js` and `inertia.js`, and `howto-picture.js`, the pilot of the "how to" series (two leads told apart by colour; on-screen steps that get ticked off whatever happens, drawn by `captions.js` through the renderer's 2D overlay). `camera.js` frames a shot from the box of things that must be in the picture, so 16:9 and 9:16 each get their own composition. `stage.js` turns (clip, look, aspect, time, actor) into a frame for both 16:9 and 9:16.
- **No clipping**: `audit.js` checks a figure against a clip's solid things (and its own head). The tests run it on every frame of every clip and actor, along with checks that planted feet do not slide and no joint teleports.
- **Picking desk (`tools/pick/`, local only, never deployed)**: `npm run dev`, then open `/__pick`. Candidates of a round play live side by side on one timeline; the choice and notes are written to `picks/<round>.json` (git-ignored). Without WebGPU it plays the MP4s from `renders/`.
- **Export**: `npm run show:render -- --clip <id> [--look <id>] [--actor <id>|all]` writes MP4s to `renders/` in both aspects; `--sheet` writes a strip of stills to `test-results/` instead. `CHROME_HW=1` with a Vulkan-capable `CHROME_PATH` uses the real GPU.

## Languages

Both `/` and `/studio` support English and Chinese (`site/locale.js`, `site/studio-i18n.js`). Pass `?lang=zh` or `?lang=en` to override browser language detection.

## Local Development, Testing & Rendering

```sh
# Local static dev server: http://localhost:8000 (plus HTTPS on :8443 for LAN WebGPU)
npm run dev

# Link/asset/syntax checks, '/' dependency isolation, and unit + collision tests
npm test

# Everything above plus headless Chrome verification of / and /studio (WebGPU desktop + WebGL2 mobile)
npm run verify

# Optional: render a deterministic H.264 MP4 to renders/<id>.mp4
npm run render -- --video tidehouse-drift --width 1280 --height 720 --fps 30
```

## Deployment

There is no build step: the `site/` directory is deployed directly to Cloudflare Pages (`fundev`).

- `static.fun.dev` serves the Pages project; `fun.dev` proxies document routes via CN2 Caddy (`config/Caddyfile`) and 308-redirects asset paths to `static.fun.dev`, allowed by `site/_headers`.
- `site/sw.js` only unregisters older service workers and clears their caches.
