import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import {
  declarationsEndpointPlugin,
  tunerTransformPlugin,
} from './src/lib/tuner/browser-tests/support/vite-plugins.ts';
import path from 'node:path';

const ALIASES = {
  '@': path.resolve(import.meta.dirname, 'src'),
};
const PREBUNDLED_BROWSER_DEPENDENCIES = [
  '@base-ui/react/meter',
  '@base-ui/react/select',
  '@base-ui/react/slider',
  '@base-ui/react/toggle',
  'bezier-easing',
  'culori/fn',
];

export default defineConfig({
  resolve: { alias: ALIASES },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/lib/tuner/**/*.test.ts', 'src/dev-tools/**/*.test.ts'],
          exclude: ['src/lib/tuner/**/*.browser.test.{ts,tsx}'],
          typecheck: {
            enabled: true,
            include: ['src/lib/tuner/**/*.test-d.ts'],
            tsconfig: './tsconfig.json',
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'canvas',
          environment: 'node',
          include: ['src/components/**/*.test.ts'],
          exclude: ['src/components/**/*.browser.test.{ts,tsx}'],
        },
      },
      {
        extends: true,
        plugins: [tunerTransformPlugin(), declarationsEndpointPlugin()],
        optimizeDeps: { include: PREBUNDLED_BROWSER_DEPENDENCIES },
        test: {
          name: 'browser',
          include: ['src/lib/tuner/**/*.browser.test.{ts,tsx}', 'src/components/**/*.browser.test.{ts,tsx}'],
          setupFiles: ['./src/lib/tuner/browser-tests/support/fresh-storage.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
