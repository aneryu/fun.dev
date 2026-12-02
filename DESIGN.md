# DESIGN.md

## Status

Version: `beta` — **Paper Town (`fun.dev`)**

Built on the minimalist ink-line, flat colour-block, and stick-figure 3D engine from `site/show/`.

## Visual Theme

`fun.dev` is a single-style, playful 3D paper neighborhood drawn in **steady hand-drawn ink + flat colour blocks** (`WORLD_LOOK` in `site/world/palette.js`):
- Warm cream paper (`#FBF8EF`) and crisp dark ink (`#211F17`) with subtle organic pen wobble, corner overshoots, pressure tapering, and diagonal hatched ground shadows — with **zero boil/jitter** (`boil: 0`) so the architectural lines stay calm and legible.
- Flat blocks of **Duck Yellow (`#FFD43B`)**, **Beak Orange (`#F28C28`)**, **Terracotta (`#E58D5B`)**, **Soft Green (`#A8C686`)**, and **Water Blue (`#4BA3C7`)**.

## Color Palette

| Token | Value | Role |
| --- | --- | --- |
| Paper | `#FFFFFF` / `#FBF8EF` | 3D world backdrop and unpainted architectural surfaces |
| Duck Yellow | `#FFD43B` | Sunlight, Route 7 bus, active buttons, wordmark |
| Duck Ink | `#211F17` | 3D ink outlines, HUD borders (`2px`), primary text |
| Duck Cream | `#FFF7D6` | HUD badges, dialogue cards, welcome card |
| Duck Brown | `#5C5133` | Secondary labels and hints |
| Beak Orange | `#F28C28` | Benches, chairs, café seats, decorative accents |
| Water Blue | `#4BA3C7` | Pond, windows, glass shelter, street signs |
| Focus Blue | `#004E89` | `3px` keyboard focus outlines |

## Typography & UI

- **No remote fonts**: uses local system sans-serif for dialogue readability and system monospace (`"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace`) for coordinates, badges, and key hints.
- **No heavy blur/glassmorphism**: crisp `2px` Duck Ink borders on Duck Cream surfaces so HUD elements feel cut out of the same paper world.
- **Responsive & Accessible**: supports desktop (`WASD` + Pointer Lock / drag look) and mobile (virtual joystick + drag look + `48px` touch buttons), respects `prefers-reduced-motion`, and maintains high contrast.
