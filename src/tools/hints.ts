/**
 * Context-group hints, published on each tool as `_meta.mint` (the mcp-host
 * context-groups contract, held in `@chrischall/mcp-utils/mint`). Every tool
 * here is in the `home` group. No tool names a `subject`: Echo devices and
 * lists are things a command runs ON, not whose news a person asks after.
 *
 * Two reads are canonical, one per question: `alexa_list_alarms_reminders`
 * answers what is ON in a date range (alarms, timers, reminders), and
 * `alexa_get_smart_home_state` answers what is on or off NOW.
 */
import { mintMeta } from '@chrischall/mcp-utils/mint';

/** `_meta` for an Alexa tool. */
export const homeMeta = mintMeta('home');

/**
 * The smart-home state read: the home group's answer to "what is on or off
 * now" (lights, plugs, switches and fans, `view: "brief"`). No `when`: it has
 * no time window. Its other views also read thermostats, locks and sensors,
 * which is what the rest of the aliases are for.
 */
export const STATUS_META = homeMeta('whats-status', {
  canonical: true,
  aliases: ['thermostat', 'temperature', 'lights', 'sensors', 'is the door locked', 'plugs', 'switches', 'fans'],
});
