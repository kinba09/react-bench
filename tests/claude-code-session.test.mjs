import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { startBrowserSession } from '../dist/session.js';
import { createPlan, defaultConfig } from '../dist/registry.js';

const config = { ...defaultConfig, seed: 'claude-code-session-fixture', levels: [1], trialsPerLevel: 2,
  initialDelayMs: [100, 100], responseWindowsMs: [1200, 1200, 1200, 1200, 1200] };
const fixtureAgent = {
  name: 'claude-code-session-fixture',
  model: null,
  access: 'visual',
  client: 'Claude Code fixture; not a live Claude Code run',
  tool: 'Playwright Chromium fixture; not Claude in Chrome',
  contextPolicy: 'One fresh Playwright context for this fixture. Wait for the mouse action to finish before acknowledging readiness.',
};

test('Claude Code handoff fixture validates the visible session lifecycle without benchmark screenshots', { timeout: 15_000 }, async () => {
  const outputDir = await mkdtemp(join(tmpdir(), 'reactbench-claude-code-fixture-'));
  const session = await startBrowserSession({ config, outputDir, agent: fixtureAgent });
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.screenshot = () => { throw new Error('ReactBench must not capture participant screenshots.'); };
    await page.goto(session.url);
    await page.waitForFunction(() => document.querySelector('#session-message')?.textContent?.startsWith('Read the rules, then start.') === true);

    assert.match(session.url, /^http:\/\/127\.0\.0\.1:\d+\/session\//);
    assert.match(await page.locator('#session-message').textContent(), /Read the rules, then start/);
    assert.match(await page.locator('#rules').textContent(), /red.*green/i);
    assert.equal(await page.getByRole('button', { name: 'Start trial 1', exact: true }).isEnabled(), true);
    assert.equal(await page.evaluate(() => typeof window.reactBenchEnvironment), 'undefined');

    // The scripted fixture knows the seeded target. A live Claude run must find it from the visible page.
    const scenario = createPlan(config)[0];
    await page.getByRole('button', { name: 'Start trial 1', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Green');
    const bounds = await page.locator('#arena').boundingBox();
    await page.mouse.click(bounds.x + bounds.width * scenario.target.u, bounds.y + bounds.height * scenario.target.v);
    await page.getByText('Trial 1 recorded.', { exact: false }).waitFor();

    await page.getByLabel('Pending tool actions have finished', { exact: true }).check();
    await page.getByRole('button', { name: 'Prepare next trial', exact: true }).click();
    await page.getByRole('button', { name: 'Start trial 2', exact: true }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Start trial 2', exact: true }).click();
    await page.getByRole('button', { name: 'Cancel session', exact: true }).click();

    const report = await session.finished;
    assert.equal(report.status, 'cancelled');
    assert.deepEqual(report.agent, fixtureAgent);
    assert.equal(report.environment.actionInterface, 'external-browser-tools');
    assert.deepEqual(report.environment.viewport, { width: 1280, height: 720 });
    assert.equal(report.environment.deviceScaleFactor, 1);
    assert.equal(report.trials.length, 1);
    assert.equal(report.trials[0].outcome, 'success');
    assert.equal(report.trials[0].timing.modelProcessingMs, null);
    assert.equal(report.trials[0].display.viewport.width, 1280);
    assert.ok(report.trials[0].display.userAgent.includes('Chrome'));
    assert.equal(report.trials[0].events.at(-1).inputTrusted, true);

    assert.deepEqual(JSON.parse(await readFile(join(outputDir, 'results.json'), 'utf8')), report);
    assert.deepEqual((await readFile(join(outputDir, 'trials.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line)), report.trials);
    assert.match(await readFile(join(outputDir, 'report.html'), 'utf8'), /Recorded 1 of 2 planned trials/);
  } finally {
    await browser?.close();
    await session.close();
    await rm(outputDir, { recursive: true, force: true });
  }
});
