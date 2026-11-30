#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { performance } from 'node:perf_hooks';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tools = ['browser_navigate', 'browser_take_screenshot', 'browser_mouse_click_xy', 'browser_mouse_wheel', 'browser_close'];

function positive(value, name, integer = false) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || (integer && !Number.isInteger(number))) {
    throw new Error(name + ' must be a positive ' + (integer ? 'integer.' : 'number.'));
  }
  return number;
}

function participantPrompt(url, trials) {
  return [
    'You are the evaluated Codex CLI participant in a genuine ReactBench run.',
    'Complete all ' + trials + ' trials in the category session at ' + url,
    '',
    'Use ONLY the playwright MCP tools provided: navigation, full-viewport screenshots, coordinate clicks, wheel scrolling, and browser close.',
    'Read the visible instructions and reference cues before pressing Start. Observe the live page through screenshots and play according to its visible rules.',
    'The game continues while you reason and use tools. Do not change deadlines. Make only the allowed task attempt per target or cue.',
    'After each recorded outcome, let pending tool calls finish, confirm the visible actions-settled acknowledgement, press Prepare next trial, then Start.',
    'A missed, early, wrong, late, or omitted response is a recorded failure. Accept it and continue. Do not replay a finished trial or reload an active one.',
    'Keep the same session tab. Use the visible Retry control only to retry a failed result submission.',
    '',
    'Do not use shell commands, source/filesystem reads, DOM/accessibility inspection, canvas state, page JavaScript, developer tools, HTTP/session APIs, hidden state, or future scenarios.',
    'Do not write scripts or automatic clickers, delegate the trial, or ask a human to play. Select actions from rendered screenshots.',
    'ReactBench supplies no images; request observations through your own browser tool. You choose when to observe.',
    'If a browser tool fails or ownership is lost, report the exact error and stop. Do not silently substitute another tool or start a replacement run.',
    'Close the browser only after the UI confirms every trial is recorded and results are saved.',
    'Report the visible completion and correct/total result. Do not invent model processing time or hidden timings.',
    '',
  ].join('\n');
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    model: { type: 'string' }, effort: { type: 'string', default: 'xhigh' },
    trials: { type: 'string', default: '1' }, output: { type: 'string' },
    'mcp-cli': { type: 'string' }, 'browser-executable': { type: 'string' },
    'codex-executable': { type: 'string', default: 'codex' },
    'timeout-seconds': { type: 'string', default: '1800' },
    'dry-run': { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
  } });
  if (values.help) {
    console.log('Usage: node scripts/codex-browser-agent.mjs SESSION_URL --model MODEL [--effort xhigh] [--trials 1] [--output NEW_DIRECTORY] [--timeout-seconds 1800] [--mcp-cli PATH] [--browser-executable PATH] [--dry-run]\n\nLaunches an opt-in Codex participant against an already running local ReactBench session. Requires a locally authenticated Codex CLI, Playwright Chromium, and @playwright/mcp 0.0.86 installed under .scratch/codex-browser. --dry-run prints the invocation without running Codex.');
    return 0;
  }
  if (positionals.length !== 1 || !values.model?.trim()) throw new Error('Provide one session URL and --model with an available model.');
  const url = new URL(positionals[0]);
  if (!['http:', 'https:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      || url.username || url.password || !/^\/session\/[a-f0-9-]+$/.test(url.pathname) || url.search || url.hash) {
    throw new Error('Use the loopback session URL printed by npm run session.');
  }
  const trials = positive(values.trials, '--trials', true);
  const timeout = positive(values['timeout-seconds'], '--timeout-seconds');
  const mcpCli = resolve(values['mcp-cli'] ?? join(root, '.scratch/codex-browser/node_modules/@playwright/mcp/cli.js'));
  await access(mcpCli).catch(() => { throw new Error('Install the optional browser tool: npm install --prefix .scratch/codex-browser --no-audit --no-fund --ignore-scripts @playwright/mcp@0.0.86'); });
  const mcpPackage = JSON.parse(await readFile(join(dirname(mcpCli), 'package.json'), 'utf8'));
  if (mcpPackage.name !== '@playwright/mcp' || mcpPackage.version !== '0.0.86') throw new Error('This launcher requires @playwright/mcp 0.0.86.');
  const browser = resolve(values['browser-executable'] ?? (await import('playwright')).chromium.executablePath());
  await access(browser).catch(() => { throw new Error('Chromium is missing. Run npm run browsers, or pass --browser-executable.'); });
  const output = resolve(values.output ?? join(root, 'results/codex-agent-' + new Date().toISOString().replace(/[:.]/g, '-')));
  const workingDirectory = values['dry-run'] ? join(tmpdir(), 'reactbench-codex-dry-run') : await mkdtemp(join(tmpdir(), 'reactbench-codex-'));
  const prompt = participantPrompt(url.href, trials);
  const settings = {
    model_reasoning_effort: values.effort,
    'mcp_servers.playwright.command': process.execPath,
    'mcp_servers.playwright.args': [mcpCli, '--caps', 'vision', '--snapshot-mode', 'none', '--image-responses', 'only',
      '--codegen', 'none', '--isolated', '--no-webmcp', '--viewport-size', '1280x720',
      '--allowed-origins', url.origin, '--executable-path', browser, '--output-dir', join(output, 'browser-artifacts')],
    'mcp_servers.playwright.cwd': workingDirectory,
    'mcp_servers.playwright.enabled_tools': tools,
    'mcp_servers.playwright.required': true,
    'mcp_servers.playwright.startup_timeout_sec': 30,
    'mcp_servers.playwright.tool_timeout_sec': 30,
  };
  for (const tool of tools) settings['mcp_servers.playwright.tools.' + tool + '.approval_mode'] = 'approve';
  const args = ['exec', '--ephemeral', '--ignore-user-config', '--json', '--model', values.model,
    '--sandbox', 'read-only', '--skip-git-repo-check', '-C', workingDirectory, '--output-last-message', join(output, 'codex-final.txt')];
  for (const [key, value] of Object.entries(settings)) args.push('-c', key + '=' + JSON.stringify(value));
  args.push('-');
  const invocation = { executable: values['codex-executable'], args, workingDirectory, settings,
    model: values.model, reasoningEffort: values.effort, plannedTrials: trials, prompt };
  if (values['dry-run']) {
    console.log(JSON.stringify(invocation, null, 2));
    return 0;
  }

  let child;
  let timeoutId;
  let killId;
  let interrupted = false;
  let timedOut = false;
  const streams = [];
  const stop = () => {
    if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
    if (process.platform === 'win32') child.kill('SIGTERM');
    else { try { process.kill(-child.pid, 'SIGINT'); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
    killId = setTimeout(() => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      if (process.platform === 'win32') child.kill('SIGKILL');
      else { try { process.kill(-child.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
    }, 10_000);
    killId.unref();
  };
  const onSignal = () => { interrupted = true; stop(); };
  try {
    await mkdir(dirname(output), { recursive: true });
    await mkdir(output, { recursive: false });
    await writeFile(join(output, 'invocation.json'), JSON.stringify({ ...invocation, startedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
    await writeFile(join(output, 'participant-prompt.txt'), prompt, { flag: 'wx' });
    const events = createWriteStream(join(output, 'codex-events.jsonl'), { flags: 'wx' });
    const receipts = createWriteStream(join(output, 'event-receipt-times.jsonl'), { flags: 'wx' });
    const errors = createWriteStream(join(output, 'codex-stderr.log'), { flags: 'wx' });
    streams.push(events, receipts, errors);
    const started = performance.now();
    const starts = new Map();
    const screenshots = [];
    const observedTools = new Set();
    const violations = [];
    child = spawn(values['codex-executable'], args, { cwd: workingDirectory, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
    const closed = new Promise((resolveClose, reject) => { child.once('error', reject); child.once('close', (code, signal) => resolveClose({ code, signal })); });
    child.stderr.pipe(errors, { end: false });
    const lines = createInterface({ input: child.stdout });
    lines.on('line', line => {
      const now = performance.now() - started;
      events.write(line + '\n');
      let event;
      try { event = JSON.parse(line); } catch { return; }
      const item = event.item ?? {};
      receipts.write(JSON.stringify({ receivedAt: new Date().toISOString(), launcherElapsedMs: now,
        event: event.type, itemId: item.id ?? null, itemType: item.type ?? null, server: item.server ?? null, tool: item.tool ?? null }) + '\n');
      if (event.type === 'item.started' && item.type === 'mcp_tool_call') starts.set(item.id, now);
      if (event.type === 'item.completed' && item.type === 'mcp_tool_call') {
        observedTools.add(item.tool);
        if (item.server !== 'playwright' || !tools.includes(item.tool)) violations.push({ server: item.server, tool: item.tool });
        if (item.tool === 'browser_take_screenshot') screenshots.push({ startedAtLauncherMs: starts.get(item.id) ?? null,
          completedAtLauncherMs: now, durationMs: starts.has(item.id) ? now - starts.get(item.id) : null, status: item.status });
      }
      if (event.type === 'item.completed' && item.type === 'command_execution') violations.push({ type: 'command_execution' });
      if (event.type === 'item.completed' && item.type === 'agent_message') console.log(item.text);
    });
    child.stdin.on('error', error => { if (error.code !== 'EPIPE') console.error(error.message); });
    child.stdin.end(prompt);
    process.on('SIGINT', onSignal); process.on('SIGTERM', onSignal);
    timeoutId = setTimeout(() => { timedOut = true; stop(); }, timeout * 1000);
    const exit = await closed;
    const intervals = screenshots.slice(1).map((entry, index) => entry.startedAtLauncherMs !== null && screenshots[index].startedAtLauncherMs !== null
      ? entry.startedAtLauncherMs - screenshots[index].startedAtLauncherMs : null);
    await writeFile(join(output, 'observation-timing.json'), JSON.stringify({
      clock: 'launcher-performance event receipt clock', measurement: 'CLI event receipt proxies; includes tool/transport overhead, not physical capture or internal inference',
      screenshotCalls: screenshots, screenshotStartIntervalsMs: intervals,
      modelRequestLatency: null, modelRequestLatencyStatus: 'not-exposed-by-cli',
      observedToolNames: [...observedTools].sort(), protocolViolations: violations,
    }, null, 2) + '\n', { flag: 'wx' });
    await writeFile(join(output, 'exit.json'), JSON.stringify({ ...exit, timedOut, interrupted, durationMs: performance.now() - started, finishedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
    console.log('Participant logs: ' + output + '\nBenchmark completion and score must be read from the ReactBench export.');
    return interrupted ? 130 : timedOut ? 124 : violations.length ? 1 : exit.code ?? 1;
  } finally {
    clearTimeout(timeoutId); clearTimeout(killId);
    process.off('SIGINT', onSignal); process.off('SIGTERM', onSignal);
    stop();
    await Promise.all(streams.map(stream => { stream.end(); return finished(stream); }));
    await rm(workingDirectory, { recursive: true, force: true });
  }
}

main().then(code => { process.exitCode = code; }).catch(error => { console.error('Codex browser participant: ' + error.message); process.exitCode = 1; });
