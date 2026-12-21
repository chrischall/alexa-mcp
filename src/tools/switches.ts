/**
 * The smart-home switches: the plain on/off devices `alexa_control_smart_home`
 * publishes by name, so a host can offer "turn the porch light off" and build
 * the call itself (the `switch` hint, `@chrischall/mcp-utils/mint`).
 *
 * At start the server lists the smart-home entities once (`loadSwitchLabels`).
 * A device is a switch when it is a light, plug, switch or fan that is not a
 * group (`isBriefEntity`, which also drops anything a hub lets lock, unlock,
 * open or close), it takes BOTH turnOn and turnOff, so the same call switches
 * it back, and its name does not say lock, door, garage, gate or alarm: Alexa
 * publishes a relay on a garage door or a siren as a plain SWITCH, and the
 * name is all that tells it apart. Leaving those out is the point; they keep
 * their own tools.
 *
 * It fails closed. A listing that rejects or misses the deadline (no sign-in
 * yet, Amazon down), no plain device at all, a name another entity shares
 * (it would reach neither, `findEntity` refusing the ambiguity), or a name
 * with outer spaces (the server trims what it is sent) publishes NO list, and
 * then the tool carries no enum and no `switch` for that run. Never a partial
 * list: a host would read it as every switch there is.
 */
import { withTimeoutOr } from '@chrischall/mcp-utils';
import type { AlexaClient } from '../client.js';
import { compactSmartHomeEntity } from '../views.js';
import { isBriefEntity } from './brief.js';

/** How long the start-up listing may hold the boot before the server serves without the list. */
export const SWITCH_LABELS_DEADLINE_MS = 5_000;

/** Names that mark something that must not be switched by a host's one-word "off". */
const SECURITY_WORDS = /\b(lock|locks|bolt|deadbolt|door|doors|garage|gate|gates|alarm|alarms|siren|security)\b/i;

/** The plain on/off devices' names, each once, or undefined when the list cannot be complete and exact. */
export function switchLabels(entities: readonly Record<string, unknown>[]): string[] | undefined {
  const all = entities.map(compactSmartHomeEntity);
  const plain = all.filter(
    (e) => isBriefEntity(e) && e.actions.includes('turnOn') && e.actions.includes('turnOff') && !SECURITY_WORDS.test(e.name),
  );
  if (plain.length === 0) return undefined;
  for (const e of plain) {
    if (e.name !== e.name.trim() || e.name.length === 0) return undefined;
    const key = e.name.toLowerCase();
    if (all.filter((x) => x.name.toLowerCase() === key).length !== 1) return undefined;
  }
  return plain.map((e) => e.name);
}

/** List the entities once, within the deadline; undefined when that fails or the list is not exact. */
export async function loadSwitchLabels(
  client: Pick<AlexaClient, 'listSmartHomeEntities'>,
  deadlineMs = SWITCH_LABELS_DEADLINE_MS,
): Promise<string[] | undefined> {
  const list = await withTimeoutOr(client.listSmartHomeEntities(), deadlineMs, undefined);
  return list ? switchLabels(list) : undefined;
}
