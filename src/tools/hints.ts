/**
 * Context-group hints, published on each tool as `_meta.mint` (the mcp-host
 * context-groups contract, held in `@chrischall/mcp-utils/mint`). Every tool
 * here is in the `home` group. No tool names a `subject`: Echo devices and
 * lists are things a command runs ON, not whose news a person asks after.
 */
import { mintMeta } from '@chrischall/mcp-utils/mint';

/** `_meta` for an Alexa tool. */
export const homeMeta = mintMeta('home');
