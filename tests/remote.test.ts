import { readFileSync } from 'node:fs';
import https from 'node:https';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAlexaRemote, toError } from '../src/remote.js';

describe('remote adapter', () => {
  afterEach(() => vi.restoreAllMocks());

  it('init sends the installed alexa-remote2 version in the user agent, and rejects when the request fails', async () => {
    const require = createRequire(import.meta.url);
    const { version } = JSON.parse(readFileSync(require.resolve('alexa-remote2/package.json'), 'utf8')) as { version: string };
    const request = vi.spyOn(https, 'request').mockImplementation(() => {
      throw new Error('network disabled');
    });

    await expect(
      createAlexaRemote({
        registration: {
          localCookie: 'session-id=1; csrf=123',
          refreshToken: 'Atnr|test',
          macDms: { device_private_key: 'k', adp_token: 't' },
          tokenDate: Date.now(),
          dataVersion: 2,
        } as never,
        amazonPage: 'amazon.com',
        acceptLanguage: 'en-US',
        onRegistration: () => {},
      }),
    ).rejects.toThrow('network disabled');

    const options = request.mock.calls[0][0] as unknown as { headers: Record<string, string> };
    expect(options.headers['User-Agent']).toMatch(new RegExp(`AlexaRemote/${version.replaceAll('.', '\\.')}$`));
  });

  it('toError normalises the shapes the library calls back with', () => {
    expect(toError(new Error('a')).message).toBe('a');
    expect(toError(['x', 'y']).message).toBe('x; y');
    expect(toError({ message: 'm' }).message).toBe('m');
    expect(toError('s').message).toBe('s');
  });
});
