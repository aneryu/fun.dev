# DESIGN.md

## Status

Version: `alpha`

This is the current visual direction for `fun.dev`, not a permanent brand lock.
Keep content and structure independent from these tokens so the direction can be
replaced later without rebuilding the site.

## Visual Theme

`fun.dev` is a tiny, playful corner of the internet. Its visual identity is
based on the cheerful directness of a yellow rubber duck: one unmistakable
yellow field, dark simple marks, and very small touches of beak orange and water
blue.

The page should feel lightweight, curious, and personal. Prefer one strong idea
over a collection of polished portfolio components. The homepage (`/`) pairs the
minimalist `Code for / − work. / + fun.` poster identity (`Things I make for fun.`)
with a crisp local SVG rubber duck on the Duck Yellow canvas. The standalone `/studio`
code-generated video studio (WebGPU + WGSL) is hidden for now: it has no entry on the
homepage or in the sitemap, but its address still works. Inside `/studio`, Duck Yellow and
Duck Cream surfaces frame a dark Ink viewport (`#16140F`) so procedural shaders
and 3D WebGPU video frames stay vivid and readable.

## Color Palette

### Core colors

| Token | Value | Role |
| --- | --- | --- |
| Duck Yellow | `#FFD43B` | Dominant page canvas and identity color |
| Duck Ink | `#211F17` | Primary text, wordmark, and structural marks |
| Duck Brown | `#5C5133` | Secondary text and quiet labels |
| Beak Orange | `#F28C28` | Decorative accent only; not body text |
| Beak Deep | `#9C3A12` | Accessible removal state and strike-through |
| Water Blue | `#4BA3C7` | Decorative water accent only |
| Water Deep | `#064F67` | Added state and strong secondary accent |
| Focus Blue | `#004E89` | Keyboard focus outlines |
| Duck Cream | `#FFF7D6` | Inset surface for studio panels and controls |
| Stage Ink | `#16140F` | Dark video frame backdrop inside `/studio` |

Duck Yellow must remain the dominant color. Duck Ink and Duck Brown provide the
neutral hierarchy. Beak Orange and Water Blue are supporting colors, not equal
brand colors.

On Duck Yellow, use the darker text variants:

- Duck Ink for normal text.
- Duck Brown for secondary text.
- Beak Deep instead of Beak Orange for text.
- Water Deep instead of Water Blue for text.

Do not put Beak Orange, Water Blue, Duck Cream, or white body text directly on
Duck Yellow; their contrast is too low.

## Typography

Use the local system monospace stack:

```css
"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace
```

Do not load remote fonts. Monospace is part of the current character, not a
signal that the site must look like a terminal.

- Hero: fluid `clamp()` sizing, regular weight, tight tracking.
- Added line: bold.
- Body: regular weight with a comfortable `1.5` line height.
- Keep paragraphs narrow enough to scan in one glance.

## Layout

- Use a full-viewport yellow canvas.
- Keep the `fun.dev` wordmark in the top-left corner. The top-right corner is empty while `/studio` is hidden.
- On the minimalist `/` homepage, balance the left-hand `Code for / − work. / + fun.` hero statement (`Things I make for fun.`) with the right-hand rubber duck SVG poster on desktop, and stack vertically on mobile without extra control panels, badges, or captions.
- On `/studio`, give the WebGPU video viewport and timeline scrubbing controls primary visual focus, with Duck Cream panels (`#FFF7D6`) and `2px` Duck Ink (`#211F17`) borders for scene selection, transport, export actions, and source inspection.
- Preserve generous empty space; do not fill the page to prove it has content.
- Keep every diff line intact on desktop when possible.
- On mobile, reduce type size before changing the composition.
- Minimum supported viewport width: `320px`.

## Components

### Wordmark

Plain text, bold monospace, no logo lockup. Its hover underline uses Beak Deep.

### Diff statement

- Context line: Duck Ink.
- Removed `work.` line: Beak Deep with a clear strike-through and `−` marker.
- Added `fun.` line: Water Deep at bold weight with a `+` marker.
- Markers are generated with CSS so copied text remains clean.

### Supporting copy

Short and set in regular-weight Duck Brown. It should quietly anchor
the page without competing with the diff statement. The current line is
`Things I make for fun.`

### Studio surfaces

Use Duck Cream (`#FFF7D6`) with `2px` Duck Ink (`#211F17`) borders. Avoid
generic white cards, shadows, glass effects, and large collections of rounded
pills. The video stage itself uses Stage Ink (`#16140F`) behind the canvas so
3D and shader frames have crisp contrast.

## Motion and Interaction

The baseline homepage does not require JavaScript or motion. On `/studio`,
respect `prefers-reduced-motion` by starting paused on frame `0` (while still
allowing manual scrubbing, frame stepping, and explicit playback).

## Accessibility

- Preserve the current high-contrast text variants on Duck Yellow.
- Use Focus Blue for a visible `3px` keyboard outline.
- Do not communicate diff meaning through color alone; retain `+`, `−`,
  insertion, deletion, and strike-through semantics.
- Keep touch controls at least `44px` high on coarse pointers / mobile viewports.
- Decorative images and marks must be hidden from assistive technology.

## Do

- Let yellow occupy most of the viewport.
- Use a single memorable typographic idea.
- Keep markup semantic and the homepage useful without JavaScript.
- Prefer local SVG and CSS over third-party assets.
- Allow small imperfections and humor in content.

## Do Not

- Do not add gradients, glassmorphism, photorealistic stock 3D assets, or SaaS-style card grids.
- Do not use several saturated colors at equal visual weight.
- Do not use Beak Orange or Water Blue for small text on yellow.
- Do not introduce a framework, CSS library, icon set, or remote font for
  visual convenience.
- Do not copy another site's brand assets or wording.
