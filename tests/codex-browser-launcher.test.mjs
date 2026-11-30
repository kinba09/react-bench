import assert from 'node:assert/strict';
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const launcher = resolve('scripts/codex-browser-agent.mjs');

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'reactbench-codex-launcher-'));
  const mcp = join(directory, 'mcp');
  await mkdir(mcp);
  await writeFile(join(mcp, 'cli.js'), '// Metadata fixture; no browser is launched.\n');
  await writeFile(join(mcp, 'package.json'), JSON.stringify({ name: '@playwright/mcp', version: '0.0.86' }));
  const browser = join(directory, 'browser');
  await writeFile(browser, 'unused fixture path');
  const fakeCodex = join(directory, 'fake-codex');
  const code = [
    '#!' + process.execPath,
    "if (process.env.REACTBENCH_FIXTURE_WAIT === '1') {",
    '  setInterval(() => {}, 1000);',
    '} else {',
    "  const emit = value => process.stdout.write(JSON.stringify(value) + '\\n');",
    "  const item = { id: 'screenshot-1', type: 'mcp_tool_call', server: 'playwright', tool: 'browser_take_screenshot' };",
    "  emit({ type: 'item.started', item: { ...item, status: 'in_progress' } });",
    '  setTimeout(() => {',
    "    emit({ type: 'item.completed', item: { ...item, status: 'completed', result: { content: [] } } });",
    "    emit({ type: 'item.completed', item: { type: 'agent_message', text: 'Controlled launcher fixture; no scored agent run.' } });",
    "    process.stderr.write('fixture diagnostic\\n');",
    '    process.exitCode = Number(process.env.REACTBENCH_FIXTURE_EXIT ?? 0);',
    '  }, 25);',
    '}',
  ].join('\n');
  await writeFile(fakeCodex, code);
  await chmod(fakeCodex, 0o755);
  const output = join(directory, 'new-parent', 'agent');
  const args = [launcher, 'http://127.0.0.1:4173/session/01234567-89ab-cdef-0123-456789abcdef',
    '--model', 'fixture-model', '--trials', '15', '--mcp-cli', join(mcp, 'cli.js'),
    '--browser-executable', browser, '--codex-executable', fakeCodex, '--output', output];
  return { directory, output, args };
}

test('Codex participant preflight limits the browser tools and makes no model call', async () => {
  const f = await fixture();
  try {
    const result = spawnSync(process.execPath, [...f.args, '--dry-run'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const invocation = JSON.parse(result.stdout);
    assert.ok(invocation.args.includes('--ignore-user-config'));
    assert.ok(invocation.args.includes('--ephemeral'));
    assert.equal(invocation.args[invocation.args.indexOf('--sandbox') + 1], 'read-only');
    const settings = invocation.settings;
    const allowed = settings['mcp_servers.playwright.enabled_tools'];
    assert.deepEqual(allowed, ['browser_navigate', 'browser_take_screenshot', 'browser_mouse_click_xy', 'browser_mouse_wheel', 'browser_close']);
    for (const tool of allowed) assert.equal(settings['mcp_servers.playwright.tools.' + tool + '.approval_mode'], 'approve');
    const browserArgs = settings['mcp_servers.playwright.args'];
    assert.equal(browserArgs[browserArgs.indexOf('--snapshot-mode') + 1], 'none');
    assert.equal(browserArgs[browserArgs.indexOf('--codegen') + 1], 'none');
    assert.equal(browserArgs[browserArgs.indexOf('--allowed-origins') + 1], 'http://127.0.0.1:4173');
    assert.ok(browserArgs.includes('--isolated'));
    assert.ok(browserArgs.includes('--no-webmcp'));
    await assert.rejects(readFile(join(f.output, 'invocation.json')), { code: 'ENOENT' });
  } finally {
    await rm(f.directory, { recursive: true, force: true });
  }
});

test('Codex participant preserves subprocess failure and separate observation timing', async () => {
  const f = await fixture();
  try {
    const result = spawnSync(process.execPath, f.args, { encoding: 'utf8', env: { ...process.env, REACTBENCH_FIXTURE_EXIT: '7' }, timeout: 10_000 });
    assert.equal(result.status, 7, result.stderr);
    const exit = JSON.parse(await readFile(join(f.output, 'exit.json'), 'utf8'));
    assert.equal(exit.code, 7);
    assert.equal(exit.timedOut, false);
    const telemetry = JSON.parse(await readFile(join(f.output, 'observation-timing.json'), 'utf8'));
    assert.equal(telemetry.screenshotCalls.length, 1);
    assert.ok(telemetry.screenshotCalls[0].durationMs >= 0);
    assert.equal(telemetry.modelRequestLatency, null);
    assert.equal(telemetry.modelRequestLatencyStatus, 'not-exposed-by-cli');
    assert.deepEqual(telemetry.protocolViolations, []);
    assert.match(await readFile(join(f.output, 'codex-stderr.log'), 'utf8'), /fixture diagnostic/);
    assert.equal((await readFile(join(f.output, 'event-receipt-times.jsonl'), 'utf8')).trim().split('\n').length, 3);
    const before = await readFile(join(f.output, 'invocation.json'), 'utf8');
    const duplicate = spawnSync(process.execPath, f.args, { encoding: 'utf8' });
    assert.equal(duplicate.status, 1);
    assert.equal(await readFile(join(f.output, 'invocation.json'), 'utf8'), before);
  } finally {
    await rm(f.directory, { recursive: true, force: true });
  }
});

test('Codex participant rejects unrelated URLs before creating run files', () => {
  const result = spawnSync(process.execPath, [launcher, 'https://example.com/session/1234', '--model', 'fixture-model', '--dry-run'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /loopback session URL/);
});

test('Codex participant timeout stops its child and keeps an explicit timeout result', async () => {
  const f = await fixture();
  try {
    const result = spawnSync(process.execPath, [...f.args, '--timeout-seconds', '0.5'], { encoding: 'utf8', env: { ...process.env, REACTBENCH_FIXTURE_WAIT: '1' }, timeout: 15_000 });
    assert.equal(result.status, 124, result.stderr);
    const exit = JSON.parse(await readFile(join(f.output, 'exit.json'), 'utf8'));
    assert.equal(exit.timedOut, true);
    assert.ok(exit.signal);
  } finally {
    await rm(f.directory, { recursive: true, force: true });
  }
});
