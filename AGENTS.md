`klavier` is an interactive piano keyboard library. This pnpm monorepo holds the library and its website. V3 is in development on the `v3` branch. `beta` holds the v2 version until v3 is complete.

- `packages/klavier` is the published library. It has a framework-free core, `createKlavier`, and a React wrapper at `klavier/react`. tsdown builds it.
- `website` is a Next.js 16 site, exported as static files in production. It imports `klavier` through the package's `exports`, which point at `packages/klavier/dist`. Run `pnpm --filter klavier build`, or `pnpm --filter klavier dev` to rebuild on change, before the site can see library changes.

## Commands

Run `pnpm lint`, `pnpm format:check`, `pnpm build`, `pnpm typecheck` and `pnpm test` from the root. CI runs them in that order. The pre-commit hook runs eslint `--fix` and prettier on staged files.

Run Vitest from the package directory. Each package has its own projects:

- klavier has `unit`, which runs in Node, and one Chromium project per pixel ratio: `chromium@1x`, `chromium@1.25x`, `chromium@1.5x` and `chromium@2x`. Its `pnpm test` also runs `test:smoke` against the built package.
- website has `node` for the tuner, dev-tools and `*.test-d.ts` type tests, `canvas` for Node tests under `src/components`, and `browser` for every `*.browser.test.tsx`.

To run one file:

```bash
cd packages/klavier && pnpm exec vitest run --project 'chromium@1x' src/default-painter.browser.test.ts
```

```bash
cd website && pnpm exec vitest run --project canvas src/components/hardware/canvas/frame-diff.test.ts
```

- Run `pnpm --filter klavier exec playwright install chromium` once before the first browser test run.
- Screenshot baselines are in `packages/klavier/src/__screenshots__/<test file>/<name>-<ratio>x.png`, one per pixel ratio. Update them with `-u`.
- The `website` entry in `.claude/launch.json` starts the dev server on port 3200.

## klavier package

- `create-klavier.ts` holds the whole runtime. It mounts a 2D canvas and one hidden `<button>` per key. The buttons, built in `key-buttons.ts`, handle focus, screen readers and assistive clicks. The runtime emits `noteon`, `noteoff` and `layout` events and repaints on animation frames.
- `note-by-input-id.ts` tracks which note each pointer, computer key or assistive click holds.
- `layout-keys.ts` computes key geometry and has no side effects. `layoutKeys` is public, and the website uses it to size the layout around the keyboard.
- The `painter` and `overlay` options take a `(ctx, frame) => void` function that draws on the 2D canvas. `default-painter.ts` draws the default keys.
- The public API is only what `src/index.ts` and `src/react/index.ts` export. `isolatedDeclarations` is on, so exported functions need explicit return types.
- Browser tests run each scenario against both `createKlavier` and `<Klavier>`, using `mountCore` and `mountReact` from `src/testing/`. `real-input.ts` sends real input through Playwright.

## Website

@website/AGENTS.md
