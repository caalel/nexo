import { defineConfig } from 'vitest/config';
import base from './vitest.config.js';

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: ['test/**/*.integration-spec.ts'],
    hookTimeout: 15000,
    testTimeout: 15000,
  },
});
