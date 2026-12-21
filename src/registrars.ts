/**
 * The server's tool surface, in one list — kept out of `index.ts` (which boots
 * a stdio server on import) so tests can assert the real roster.
 */

import type { ToolRegistrar } from '@chrischall/mcp-utils';
import type { AlexaClient } from './client.js';
import { registerActionTools } from './tools/actions.js';
import { registerDeviceTools } from './tools/devices.js';
import { registerHealthcheckTools } from './tools/healthcheck.js';
import { registerListTools } from './tools/lists.js';
import { registerLoginTools } from './tools/login.js';
import { registerModeTools } from './tools/modes.js';
import { registerNotificationTools } from './tools/notifications.js';
import { registerRoutineTools } from './tools/routines.js';
import { registerSessionTools } from './tools/session.js';
import { registerSettingsTools } from './tools/settings.js';
import { registerSmartHomeTools } from './tools/smarthome.js';
import { registerSpeechTools } from './tools/speech.js';
import { registerVacationTools } from './tools/vacation.js';

/**
 * The tool surface. `switches` are the plain on/off devices listed at start
 * (`loadSwitchLabels`); undefined serves alexa_control_smart_home with no
 * device list and no `switch` hint.
 */
export function toolRegistrars(switches?: readonly string[]): ToolRegistrar<AlexaClient>[] {
  const registerSmartHome: ToolRegistrar<AlexaClient> = (server, client) => registerSmartHomeTools(server, client, switches);
  return [
    registerHealthcheckTools,
    registerSessionTools,
    registerLoginTools,
    registerDeviceTools,
    registerSpeechTools,
    registerActionTools,
    registerSettingsTools,
    registerRoutineTools,
    registerSmartHome,
    registerVacationTools,
    registerModeTools,
    registerListTools,
    registerNotificationTools,
  ];
}

/** The surface with no device list, as a server whose start-up listing failed serves it. */
export const TOOL_REGISTRARS: ToolRegistrar<AlexaClient>[] = toolRegistrars();
