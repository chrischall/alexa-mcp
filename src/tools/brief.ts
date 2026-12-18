/**
 * The smart-home state read's `view: "brief"`: what is on or off right now,
 * one line per light, plug, switch and fan (`Porch Light — no date — on`), as a
 * host composing a spoken answer reads it.
 *
 * Locks, garage doors, alarms, cameras, sensors, thermostats and scenes are
 * never answered here, not even when asked for by name or kind: they are not
 * on or off, and whether a home is secured is not a line in a list of lamps.
 *
 * What cannot be known is an `-- error:` note, never "off" and never "none".
 * Each note gives its reason first and the device name last, so a long name is
 * what the 120-character limit cuts.
 */
import { NO_DATE, briefLine, briefResult } from '@chrischall/mcp-utils';
import { compactSmartHomeState } from '../views.js';
import type { Entity, EntityState } from './smarthome.js';

/** The Alexa device types that are on or off. */
const BRIEF_KINDS: readonly string[] = ['LIGHT', 'SMARTPLUG', 'SWITCH', 'FAN'];

/** A hub can publish a lock, a garage door, a thermostat or a scene as a "switch"; what it can be told to do gives it away. */
const LEFT_OUT_ACTIONS: readonly string[] = ['lock', 'unlock', 'open', 'close', 'setTemperature', 'setThermostatMode', 'sceneActivate'];

const WHO_WROTE = 'Device names are set by people in the household.';

export const isBriefKind = (kind: string | null | undefined): boolean => BRIEF_KINDS.includes((kind ?? '').toUpperCase());

/**
 * Whether the brief view answers for an entity. Alexa's own groups are left
 * out: one has no state of its own, and its members are in the same list.
 */
export function isBriefEntity(e: Entity): boolean {
  return e.entityType !== 'GROUP' && isBriefKind(e.kind) && !e.actions.some((a) => LEFT_OUT_ACTIONS.includes(a));
}

const leftOut = (e: Entity): string =>
  e.entityType === 'GROUP'
    ? `a group has no state of its own, so name its devices instead: ${e.name}`
    : `not a light, plug, switch or fan, so not read here: ${e.name}`;

const unreachable = (name: string) => `not reachable, so on or off is unknown: ${name}`;

/** `on`/`off`, or why neither can be said. */
function judge({ entity, states, error, stateError }: EntityState): { status: 'on' | 'off' } | { problem: string } {
  const failures = [error, stateError].filter((e) => e !== null);
  if (failures.includes('ENDPOINT_UNREACHABLE')) return { problem: unreachable(entity.name) };
  const { power, connectivity } = compactSmartHomeState(states ?? []);
  // Alexa keeps the last report of a device that has dropped off; that is not "now".
  if (connectivity === undefined ? !entity.available : connectivity !== 'OK') return { problem: unreachable(entity.name) };
  if (failures.length === 0 && power === 'ON') return { status: 'on' };
  if (failures.length === 0 && power === 'OFF') return { status: 'off' };
  return { problem: `on or off could not be read: ${entity.name}` };
}

/** The answer to a left-out kind: a note, so it never reads as "nothing is on". */
export const briefWrongKind = (kind: string) =>
  briefResult([], { errors: [`brief reads lights, plugs, switches and fans only, not the kind: ${kind}`], whoWrote: WHO_WROTE });

/**
 * @param rows the states read
 * @param skipped entities asked for by name that this view does not answer for
 * @param total how many entities were in scope, when not all of them were read
 */
export function briefStates(rows: EntityState[], skipped: Entity[], total: number) {
  const lines: string[] = [];
  const errors: string[] = [];
  for (const row of rows) {
    const verdict = judge(row);
    if ('status' in verdict) lines.push(briefLine({ title: row.entity.name, date: NO_DATE, status: verdict.status }));
    else errors.push(verdict.problem);
  }
  return briefResult(lines, {
    ...(total > rows.length ? { total } : {}),
    errors: [...errors, ...skipped.map(leftOut)],
    whoWrote: WHO_WROTE,
  });
}
