import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { McpToolError } from '@chrischall/mcp-utils';
import { AlexaClient } from '../src/client.js';
import type { Refresher } from '../src/remote.js';
import { DEVICES, REGISTRATION, fakeRemote, type Handlers } from './fakes.js';

let dir: string;
let env: Record<string, string | undefined>;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'alexa-pacing-'));
  env = { HOME: dir, ALEXA_STATE_DIR: dir, ALEXA_REGISTRATION: JSON.stringify(REGISTRATION) };
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

/** What alexa-remote2 rejects with when a request answers HTTP 429. */
const tooMany = (retryAfter?: string) =>
  Object.assign(new Error('Request failed (HTTP 429)'), { statusCode: 429, ...(retryAfter === undefined ? {} : { retryAfter }) });

function make(handlers: Handlers, opts: { minIntervalMs?: number } = {}) {
  const remote = fakeRemote(handlers);
  const refresh = vi.fn<Refresher>(async (r) => r);
  const client = new AlexaClient({ env, factory: remote.factory, refresh, ...opts });
  return { client, remote };
}

const listCalls = (remote: ReturnType<typeof fakeRemote>, method: string) => remote.calls.filter((c) => c.method === method);

describe('AlexaClient — no rate-limit retry', () => {
  it.each([
    ['a read', 'getDevices', (c: AlexaClient) => c.listDevices()],
    ['a write', 'sendSequenceCommand', (c: AlexaClient) => c.setVolume('G0001', 20)],
  ] as const)('makes %s Amazon refused with a 429 once, and fails', async (_name, method, run) => {
    const { client, remote } = make(
      { [method]: () => { throw tooMany('1'); } },
      { minIntervalMs: 0 },
    );
    const err = await run(client).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(McpToolError);
    expect((err as Error).message).toContain('HTTP 429');
    expect(listCalls(remote, method)).toHaveLength(1);
  });
});

describe('AlexaClient — request pacing', () => {
  it('starts library calls at least 250 ms apart by default', async () => {
    vi.useFakeTimers();
    const starts: number[] = [];
    const stamp = () => { starts.push(Date.now()); return []; };
    const { client } = make({ getAutomationRoutines: stamp, getSmarthomeEntities: stamp, getListsV2: stamp });
    const all = Promise.all([client.listRoutines(), client.listSmartHomeEntities(), client.listLists()]);
    await vi.runAllTimersAsync();
    await all;
    expect(starts).toHaveLength(3);
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(250);
    expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(250);
  });
});
