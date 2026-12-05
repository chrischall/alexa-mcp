/**
 * End-to-end boot guard: the built npm bin (with node_modules) and the `.mcpb`
 * bundle (copied ALONE into an empty dir) must both answer `initialize` →
 * `tools/list` with NO Alexa registration — the deferred-config-error pattern
 * end to end.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineServerBootSuite } from '@chrischall/mcp-utils/test';

defineServerBootSuite({
  root: join(import.meta.dirname, '..'),
  // A floor, never the exact count: a branch adding a tool must stay green.
  minTools: 38,
  mustInclude: ['alexa_healthcheck', 'alexa_session_status', 'alexa_list_devices'],
  blankEnv: ['ALEXA_REGISTRATION'],
  // A throwaway state dir, so a developer's real saved registration never leaks into (or is mutated by) the boot.
  env: { ALEXA_STATE_DIR: mkdtempSync(join(tmpdir(), 'alexa-boot-state-')) },
});
