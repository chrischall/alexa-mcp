import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type ListedTool,
  annotationProblems,
  checkManifestRoster,
  checkPackaging,
  checkReleaseFiles,
  listBundleTools,
} from '@chrischall/mcp-utils/test';

const ROOT = join(import.meta.dirname, '..');
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

// These only fail once a tag exists (npm provenance validates repository.url,
// the registry validates the scoped name), so assert them up front.
describe('packaging', () => {
  const pkg = read('package.json');
  let tools: ListedTool[];
  beforeAll(async () => {
    tools = await listBundleTools({ root: ROOT });
  }, 180_000);

  it('passes the fleet packaging checks (package.json, plugin, .mcp.json, server.json, manifest schema)', () => {
    expect(checkPackaging({ root: ROOT, requireFiles: ['.claude-plugin'] })).toEqual([]);
  });

  it('every version-bearing file follows package.json and is registered with release-please', () => {
    expect(checkReleaseFiles({ root: ROOT, versionFiles: ['src/version.ts'] })).toEqual([]);
  });

  it('manifest.json and the README name exactly the served tools', () => {
    expect(checkManifestRoster({ root: ROOT, registered: tools, readme: true, prefix: 'alexa' })).toEqual([]);
  });

  it('every served tool meets the fleet annotation rules', () => {
    expect(annotationProblems(tools)).toEqual([]);
  });

  it('publishes as @chrischall/alexa-mcp with a single alexa-mcp bin', () => {
    expect(pkg.name).toBe('@chrischall/alexa-mcp');
    expect(pkg.repository?.url).toBe('git+https://github.com/chrischall/alexa-mcp.git');
    expect(pkg.bin).toEqual({ 'alexa-mcp': 'dist/index.js' });
  });

  it('the ESM bundle defines __dirname/__filename/require for the CommonJS Alexa libraries', () => {
    // Without these the bundle boots and lists tools fine, then every Alexa call fails with
    // "__dirname is not defined" — caught only by a live call on 2026-10-07, never by a unit test.
    expect(pkg.scripts.bundle).toMatch(/^mcp-utils-bundle\b.*--dirname-shim/);
    const head = readFileSync(join(ROOT, 'dist', 'bundle.js'), 'utf8').slice(0, 1000);
    expect(head).toContain('const __dirname');
    expect(head).toContain('const __filename');
    expect(head).toContain('const require');
  });

  it('stays 0.x on breaking changes', () => {
    expect(read('release-please-config.json').packages['.']['bump-minor-pre-major']).toBe(true);
  });

  it('mint.yaml signs each user in through their own browser, never a shared credential', () => {
    const mint = readFileSync(join(ROOT, 'mint.yaml'), 'utf8');
    expect(mint).toMatch(/perUserChild:\s*true/);
    expect(mint).toMatch(/- tool: alexa_begin_login/);
    expect(mint).toMatch(/- tool: alexa_finish_login/);
    expect(mint).toMatch(/from: signInUrl/);
    expect(mint).toMatch(/hosts: \[www\.amazon\.com\]/);
    expect(mint).not.toMatch(/name: ALEXA_PASSWORD|name: ALEXA_EMAIL/);
    expect(mint).toMatch(/dataDir:\s*true/);
  });

  it('mint.yaml summary fits the catalog limit (200 chars) as one complete sentence set', () => {
    const mint = readFileSync(join(ROOT, 'mint.yaml'), 'utf8');
    const block = mint.match(/^summary: >-\n((?: {2}.*\n)+)/m);
    expect(block, 'summary should be a folded >- block').not.toBeNull();
    const summary = block![1].split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
    expect(summary.length).toBeLessThanOrEqual(200);
    expect(summary).toMatch(/\.$/);
  });

  it('mint.yaml egress covers the alarms API host as well as the web API', () => {
    const mint = readFileSync(join(ROOT, 'mint.yaml'), 'utf8');
    for (const host of ['alexa.amazon.com', 'na-api-alexa.amazon.com', 'api.amazon.com', 'www.amazon.com', 'api.amazonalexa.com']) {
      expect(mint, host).toMatch(new RegExp(`- ${host.replace(/\./g, '\\.')}\\n`));
    }
  });
});
