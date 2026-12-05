import { defineFleetConfig } from '@chrischall/mcp-utils/test/vitest';

export default defineFleetConfig({
  // Agent worktrees nest a second copy of this repo (`.claude/**` is excluded by the preset).
  exclude: ['**/worktrees/**'],
  test: {
    // No thresholds: this repo reports coverage, it does not enforce it.
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts'],
    },
  },
});
