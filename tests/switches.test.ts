import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTestHarness } from '@chrischall/mcp-utils/test';
import { validateMintHint } from '@chrischall/mcp-utils/mint';
import { AlexaClient } from '../src/client.js';
import { toolRegistrars } from '../src/registrars.js';
import { loadSwitchLabels, switchLabels } from '../src/tools/switches.js';
import { DEVICES, REGISTRATION, type Handlers, fakeRemote } from './fakes.js';

/**
 * The smart-home switch: at start the server lists the plain on/off devices
 * once, publishes their names on alexa_control_smart_home's `target`, and only
 * then marks that tool with a `switch` hint a host may build the call from.
 */

const light = (id: string, name: string, deviceType = 'LIGHT', ops = ['turnOn', 'turnOff']) => ({
  id,
  displayName: name,
  supportedOperations: ops,
  providerData: { categoryType: 'APPLIANCE', deviceType },
  availability: 'AVAILABLE',
});

const ENTITIES = [
  light('e-porch', 'Porch Light', 'LIGHT', ['turnOn', 'turnOff', 'setBrightness']),
  light('e-plug', 'Kettle Plug', 'SMARTPLUG'),
  light('e-fan', 'Ceiling Fan', 'FAN'),
  light('e-sw', 'Hall Switch', 'SWITCH'),
  { id: 'e-movie', displayName: 'Movie Time', supportedOperations: ['sceneActivate'], providerData: { categoryType: 'SCENE', deviceType: 'SCENE_TRIGGER' } },
  { id: 'e-group', displayName: 'Downstairs', supportedOperations: ['turnOn', 'turnOff'], providerData: { categoryType: 'GROUP', deviceType: 'LIGHT' } },
  { id: 'e-lock', displayName: 'Front Door', supportedOperations: ['lockAction', 'unlockAction'], providerData: { categoryType: 'APPLIANCE', deviceType: 'SMARTLOCK' } },
  { id: 'e-thermo', displayName: 'Hallway Thermostat', supportedOperations: ['setTargetTemperature', 'setThermostatMode'], providerData: { categoryType: 'APPLIANCE', deviceType: 'THERMOSTAT' } },
  // A hub can publish a lock as a "switch": what it can be told to do gives it away.
  light('e-sneaky', 'Side Bolt', 'SWITCH', ['turnOn', 'turnOff', 'lockAction']),
  // A relay on a garage door or an alarm is a plain SWITCH to Alexa; its name is all that tells.
  light('e-relay', 'Garage Opener', 'SWITCH'),
  light('e-siren', 'Alarm Siren', 'SWITCH'),
  light('e-gate', 'Driveway Gate', 'SMARTPLUG'),
  light('e-cardoor', 'Car Door', 'SWITCH'),
  // A light that cannot be turned off by the same call is not a switch.
  light('e-dim', 'Dimmer Only', 'LIGHT', ['setBrightness']),
];

describe('switchLabels', () => {
  it('lists the plain lights, plugs, switches and fans that turn on and off, each once, by name', () => {
    expect(switchLabels(ENTITIES)).toEqual(['Porch Light', 'Kettle Plug', 'Ceiling Fan', 'Hall Switch']);
  });

  it('leaves out locks, garage doors, gates, alarms and car doors even when Alexa calls them a switch', () => {
    const labels = switchLabels(ENTITIES)!;
    for (const name of ['Front Door', 'Side Bolt', 'Garage Opener', 'Alarm Siren', 'Driveway Gate', 'Car Door']) expect(labels).not.toContain(name);
  });

  it('leaves out scenes, groups, thermostats and anything without both turnOn and turnOff', () => {
    const labels = switchLabels(ENTITIES)!;
    for (const name of ['Movie Time', 'Downstairs', 'Hallway Thermostat', 'Dimmer Only']) expect(labels).not.toContain(name);
  });

  it('publishes nothing when there is no plain device', () => {
    expect(switchLabels([])).toBeUndefined();
    expect(switchLabels([ENTITIES[4], ENTITIES[6]])).toBeUndefined();
  });

  it('publishes nothing when a plain device shares its name with another entity (the name would reach neither)', () => {
    expect(switchLabels([...ENTITIES, light('e-porch2', 'porch light', 'SMARTPLUG')])).toBeUndefined();
    expect(switchLabels([...ENTITIES, { ...ENTITIES[4], id: 'e-s2', displayName: 'Kettle Plug' }])).toBeUndefined();
  });

  it('publishes nothing when a name carries outer spaces (the server trims what it is sent)', () => {
    expect(switchLabels([light('e-x', ' Lamp ')])).toBeUndefined();
  });
});

describe('loadSwitchLabels', () => {
  it('reads the entities once', async () => {
    expect(await loadSwitchLabels({ listSmartHomeEntities: async () => ENTITIES })).toEqual(['Porch Light', 'Kettle Plug', 'Ceiling Fan', 'Hall Switch']);
  });

  it('publishes nothing when the listing fails or is slow', async () => {
    expect(await loadSwitchLabels({ listSmartHomeEntities: async () => Promise.reject(new Error('not signed in')) })).toBeUndefined();
    expect(await loadSwitchLabels({ listSmartHomeEntities: () => new Promise(() => {}) }, 10)).toBeUndefined();
  });
});

type Listed = {
  name: string;
  annotations?: { readOnlyHint?: boolean };
  inputSchema: { properties: Record<string, { enum?: unknown[]; type?: string }>; required?: string[] };
  _meta?: { mint?: Record<string, unknown> };
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'alexa-switch-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function serve(switches: readonly string[] | undefined, handlers: Handlers = { getDevices: () => ({ devices: DEVICES }), getSmarthomeEntities: () => ENTITIES }) {
  const remote = fakeRemote(handlers);
  const client = new AlexaClient({
    // Scripted calls: request pacing has its own suite (pacing.test.ts).
    minIntervalMs: 0,
    env: { HOME: dir, ALEXA_STATE_DIR: dir, ALEXA_REGISTRATION: JSON.stringify(REGISTRATION) },
    factory: remote.factory,
    refresh: async (r) => ({ ...r, csrf: 'c', localCookie: 'csrf=c' }),
    fetchImpl: (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch,
  });
  return createTestHarness((server) => {
    for (const register of toolRegistrars(switches)) register(server, client);
  });
}

async function control(switches: readonly string[] | undefined): Promise<Listed> {
  const h = await serve(switches);
  const { tools } = await h.client.listTools();
  await h.close();
  return (tools as unknown as Listed[]).find((t) => t.name === 'alexa_control_smart_home')!;
}

describe('alexa_control_smart_home with the listed switches', () => {
  const labels = switchLabels(ENTITIES)!;

  it('publishes the switch names as the target enum and a switch hint a host can build the call from', async () => {
    const t = await control(labels);
    expect(t.inputSchema.properties.target.enum).toEqual(labels);
    expect(t._meta?.mint?.switch).toEqual({ target: 'target', state: 'action', on: 'turnOn', off: 'turnOff' });
    expect(validateMintHint(t._meta?.mint, { inputProperties: t.inputSchema.properties, readOnly: false })).toEqual([]);
  });

  it('leaves every argument but target, action and confirmToken optional', async () => {
    const t = await control(labels);
    expect([...(t.inputSchema.required ?? [])].sort()).toEqual(['action', 'target']);
  });

  it('still accepts a scene by name, which is not in the enum', async () => {
    const h = await serve(labels);
    const r = await h.callTool('alexa_control_smart_home', { target: 'Movie Time', action: 'sceneActivate' });
    await h.close();
    expect(JSON.stringify(r)).toMatch(/confirm/i);
  });

  it('without a listing it publishes no enum and no switch, and the hint is otherwise unchanged', async () => {
    const t = await control(undefined);
    expect(t.inputSchema.properties.target).not.toHaveProperty('enum');
    expect(t._meta?.mint).toEqual({
      domain: 'home',
      intent: 'turn-on-off',
      aliases: ['lights', 'lamp', 'plug', 'switch', 'fan', 'scene', 'brightness', 'light colour'],
    });
  });

  it('no other tool carries a switch', async () => {
    const h = await serve(labels);
    const { tools } = await h.client.listTools();
    await h.close();
    expect((tools as unknown as Listed[]).filter((t) => t._meta?.mint?.switch).map((t) => t.name)).toEqual(['alexa_control_smart_home']);
  });
});
