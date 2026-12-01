# fun.dev

A static personal playground & WebGPU cinema studio on `fun.dev`, built just for fun with **zero build step** and **zero npm runtime dependencies**.

## Architecture

### Two-Route Static Site (`/` & `/studio`)

- **`/` (`site/index.html` + `site/home.js`)**: Minimalist Duck Yellow poster homepage (`Code for / − work. / + fun.`, static SVG rubber duck, `Studio ↗` link). Completely isolated from WebGPU and studio runtime code.
- **`/studio` (`site/studio.html` + `site/studio.js` + `site/video/` + `site/videos/`)**: Fullscreen edge-to-edge native WebGPU cinema stage (with automatic Android/mobile WebGL2 fallback), mouse Free Orbit & zoom, and a collapsible 4-layer Director Drawer:
  1. **Scene (`场景`)** — Physical coastal atmosphere controls (sun elevation, swell, wind, sea mist, interior lamps) + **8-Model Quick-Focus Inspector**.
  2. **Camera (`机位`)** — Auto Script, Free Orbit, and named camera rigs (`establishing`, `water_low`, `window_craft`, `aerial`, `pier_fp`).
  3. **Shot (`镜头`)** — Optical lens presets (`28mm`, `35mm`, `55mm`) with focal length, focus distance, aperture, and AgX exposure controls.
  4. **Script (`脚本`)** — 4-shot deterministic film timeline (`00:00`–`00:28`) with shot-locked sun angles and live scrubbing.

### Drift Outpost WebGPU Pipeline (`site/video/gfx/` & `site/videos/drift-outpost/`)

- **Modular Scene Asset Library (`site/videos/drift-outpost/models/*.js`)**: 8 independent grounded procedural models (`deck`, `cabin`, `interior`, `machinery`, `botanical`, `pier-props`, `lighting-ropes`, `wildlife`) built with `addLathe` & `addBeveledBox` primitives and validated against floor-sinking, AABB overlap, and arch penetration in `tests/models.test.mjs`.
- **6-Cascade Tessendorf FFT + LEAN Ocean (`site/video/gfx/ocean-fft.js`)**: Adapted from `noniv/web-ocean` (MIT), running 256×256×6 Radix-2 GPU FFT cascades, 9-mip LEAN slope moments, advected whitecap clipmaps, and real screen-space Beer-Lambert underwater refraction.
- **Physical Sky, Compute IBL & 4096 Soft Shadows (`site/video/gfx/shaders.js`, `site/video/gfx/renderer.js`)**: Pure GPU Rayleigh/Mie sky & volumetric clouds, `@compute` GGX IBL prefiltering, `4096×4096` tight-frustum shadows with 25-tap Gaussian-weighted hardware PCF, 4× MSAA + FXAA, HDR Bloom, and AgX Filmic tone mapping.
- **Deterministic Offline Renderer (`npm run render`)**: Drives headless Chrome via CDP to render deterministic frames from `/studio` and pipe raw RGBA + procedural stereo audio (`site/video/audio.js`) into `ffmpeg` for H.264 MP4 output.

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
