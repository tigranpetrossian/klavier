<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Layout

- `src/app` holds the pages. `src/app/api/tuner` holds the tuner's dev-only routes.
- `src/components/hardware` holds the hardware kit.
- `src/components/klavier.tsx` re-exports `Klavier` from `klavier/react` as a client component. Pages import it from there.

## Hardware kit

The controls in `src/components/hardware/` look like physical hardware. Each control renders DOM elements with `hw-` prefixed classes, and CSS sets their layout, size, radii and borders. One WebGL2 canvas behind the page content measures those elements and paints them. The files below are in `src/components/hardware/canvas/`.

### Rendering

1. `KitScene` in `kit-scene.tsx` renders the canvas and creates a part registry. Components register with `useCanvasPart({ kind, ... })`. The `CanvasPart` union in `canvas-registry.ts` lists every kind.
2. `canvas-registry.ts` measures each part's boxes, including `::before` and `::after`, and reads whether the part is held through `:active`.
3. `painters/paint-parts.ts` sends each part to its painter in `painters/*-painter.ts`. Painters return `PaintOp`s, which are shadows, bodies and strokes. `paint-ops.ts` defines them and packs them into float buffers.
4. `canvas-renderer.ts` compares each frame with the last one using `frame-diff.ts` and redraws only the changed regions with the shader in `canvas-shaders.ts`.

`lifted-canvas.tsx` is a separate canvas for parts painted above the page content, such as popups and glass overlays. `canvas-fallback.css` styles each control with plain CSS until the canvas is ready, and keeps that styling when WebGL2 is unavailable.

### Lighting and materials

- `light-rig.ts` holds the tunable light settings. `light-model.ts` turns them into a `LightField` and does the shading math that painters use.
- `materials.ts` holds every part's tunable material values.
- `kit-projection.ts` writes light and material values to CSS custom properties, so details drawn only in CSS, such as glyph shadows and lamp colors, match the canvas.
- `kit-tokens.ts` reads `--page-color`, `--ink-color` and `--slider-cap-length` from CSS.

## Tuner

When working on design tasks, read src/lib/tuner/README.md to learn about the tuner, an internal tool built to aid designing and fine tuning the website.

`src/lib/tuner` holds the tuner, and `src/dev-tools/tuner-panel` holds the site's tuner panel.
