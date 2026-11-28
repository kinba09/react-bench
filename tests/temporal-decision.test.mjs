import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { grade } from '../dist/grader.js';
import { OracleAdapter } from '../dist/adapters/oracle.js';
import { createPlan, defaultTemporalDecisionMakingConfig, temporalDecisionWindowWidthsMs, validateConfig } from '../dist/registry.js';
import { runBenchmark } from '../dist/runner.js';
import { startBrowserSession } from '../dist/session.js';

const quickConfig = validateConfig({ ...defaultTemporalDecisionMakingConfig, seed: 'temporal-decision-test',
  levels: [5], trialsPerLevel: 1, initialDelayMs: [300, 300], lateResponseMs: 300 });

function lifecycle(scenario) {
  const startedAtMs = 10;
  const plannedActivationAtMs = startedAtMs + scenario.initialDelayMs;
  return [
    { trialId: scenario.id, type: 'prepared', atMs: 0, clock: 'browser-performance', phase: 'prepared' },
    { trialId: scenario.id, type: 'started', atMs: startedAtMs, plannedActivationAtMs, clock: 'browser-performance', phase: 'waiting' },
  ];
}

function activation(scenario, atMs = 1010) {
  return { trialId: scenario.id, type: 'activated', atMs, plannedActivationAtMs: 10 + scenario.initialDelayMs,
    deadlineAtMs: atMs + scenario.activationWindowMs, windowCenterAtMs: atMs + scenario.activationWindowMs / 2,
    clock: 'browser-performance', phase: 'active' };
}

test('uses the required widths for three seeded trials at each level', () => {
  const config = validateConfig(defaultTemporalDecisionMakingConfig);
  const plan = createPlan(config);
  assert.equal(plan.length, 15);
  for (const level of config.levels) {
    const atLevel = plan.filter(scenario => scenario.level === level);
    assert.equal(atLevel.length, 3);
    assert.ok(atLevel.every(scenario => scenario.activationWindowMs === temporalDecisionWindowWidthsMs[level]));
  }
  assert.deepEqual(plan, createPlan(config));
  assert.throws(() => validateConfig({ ...defaultTemporalDecisionMakingConfig, lateResponseMs: 0 }), /lateResponseMs/);
});

test('grades early, inclusive-open, valid-center, exclusive-close, late, and omitted responses', () => {
  const scenario = createPlan({ ...quickConfig, levels: [1] })[0];
  const plannedStart = 10 + scenario.initialDelayMs;
  const earlyEvents = [...lifecycle(scenario), { trialId: scenario.id, type: 'action-registered', atMs: plannedStart - 1,
    clock: 'browser-performance', phase: 'waiting', hit: true, inputTrusted: true }];
  const early = grade(earlyEvents, scenario);
  assert.equal(early.temporalDecision.outcome, 'early');
  assert.equal(early.temporalDecision.centerSource, 'scheduled-window');
  assert.ok(early.temporalDecision.signedCenterErrorMs < 0);

  const open = activation(scenario, plannedStart);
  const center = open.windowCenterAtMs;
  const atOpen = grade([...lifecycle(scenario), open, { ...open, type: 'action-registered', atMs: open.atMs,
    hit: true, inputTrusted: true }], scenario);
  assert.equal(atOpen.temporalDecision.outcome, 'valid');
  assert.equal(atOpen.temporalDecision.centerSource, 'actual-window');
  assert.equal(atOpen.temporalDecision.signedCenterErrorMs, -scenario.activationWindowMs / 2);
  const atCenter = grade([...lifecycle(scenario), open, { ...open, type: 'action-registered', atMs: center,
    hit: true, inputTrusted: true }], scenario);
  assert.equal(atCenter.temporalDecision.signedCenterErrorMs, 0);
  assert.equal(atCenter.temporalDecision.absoluteCenterErrorMs, 0);
  const justBeforeClose = grade([...lifecycle(scenario), open, { ...open, type: 'action-registered',
    atMs: open.deadlineAtMs - 0.001, hit: true, inputTrusted: true }], scenario);
  assert.equal(justBeforeClose.temporalDecision.outcome, 'valid');
  const atClose = grade([...lifecycle(scenario), open, { ...open, type: 'action-registered', atMs: open.deadlineAtMs,
    hit: true, inputTrusted: true }], scenario);
  assert.equal(atClose.temporalDecision.outcome, 'late');
  assert.ok(atClose.temporalDecision.signedCenterErrorMs > 0);
  const omitted = grade([...lifecycle(scenario), open, { ...open, type: 'expired', atMs: open.deadlineAtMs + scenario.lateResponseMs,
    deadlineAtMs: open.deadlineAtMs + scenario.lateResponseMs, clock: 'browser-performance', phase: 'late' }], scenario);
  assert.equal(omitted.temporalDecision.outcome, 'omitted');
  assert.equal(omitted.temporalDecision.centerSource, 'actual-window');
  assert.equal(omitted.temporalDecision.signedCenterErrorMs, null);
});

class TimedParticipant {
  metadata = { name: 'temporal-outcome-fixture', model: null, access: 'privileged-oracle' };
  constructor(mode) { this.mode = mode; }
  async prepare() {}
  async run(context) {
    let state = await context.oracle.snapshot();
    if (this.mode === 'early') {
      await context.input.click(state.target.x, state.target.y);
      return;
    }
    if (this.mode === 'omitted') return;
    while (!context.signal.aborted && state.phase !== 'complete') {
      if (this.mode === 'late' && state.phase === 'late') break;
      if (this.mode === 'valid' && state.temporalWindow && state.nowMs >= state.temporalWindow.centerAtMs) break;
      await sleep(5, undefined, { signal: context.signal });
      state = await context.oracle.snapshot();
    }
    if (!context.signal.aborted && state.phase !== 'complete') await context.input.click(state.target.x, state.target.y);
  }
}

test('runner exports valid center error and distinct early, late, and omitted evidence', { timeout: 30_000 }, async () => {
  const results = {};
  for (const mode of ['valid', 'early', 'late', 'omitted']) {
    const report = await runBenchmark({ config: quickConfig,
      adapterFactory: () => mode === 'valid' ? new OracleAdapter() : new TimedParticipant(mode) });
    const trial = report.trials[0];
    results[mode] = trial.temporalDecision.outcome;
    assert.equal(trial.timing.reactionLatencyMs, null);
    assert.equal(trial.timing.measurement, 'activation-window-center-to-input-handler');
    assert.equal(report.summary.temporalDecision.outcomes[mode], 1);
    assert.ok(report.trials[0].events.every(event => event.clock === 'browser-performance'));
    if (mode === 'valid') assert.ok(Math.abs(trial.temporalDecision.signedCenterErrorMs) < 120);
    if (mode === 'late') assert.ok(trial.temporalDecision.signedCenterErrorMs > 0);
    if (mode === 'omitted') assert.equal(trial.temporalDecision.absoluteCenterErrorMs, null);
  }
  assert.deepEqual(results, { valid: 'valid', early: 'early', late: 'late', omitted: 'omitted' });
});

test('scored browser session records actual window boundaries and exports center-relative timing', { timeout: 15_000 }, async () => {
  const outputDir = await mkdtemp(join(tmpdir(), 'reactbench-temporal-session-'));
  const session = await startBrowserSession({ config: quickConfig, outputDir });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(session.url);
    await page.getByRole('button', { name: 'Start trial 1', exact: true }).waitFor({ state: 'visible' });
    assert.match(await page.locator('#category-title').textContent(), /Temporal Decision-Making/);
    assert.match(await page.locator('#arena').getAttribute('aria-label'), /center of the green activation window/);
    await page.getByRole('button', { name: 'Start trial 1', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Window open');
    const bounds = await page.locator('#arena').boundingBox();
    await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.56);
    const report = await session.finished;
    const trial = report.trials[0];
    const opened = trial.events.find(event => event.type === 'activated');
    const click = trial.events.find(event => event.type === 'action-registered');
    assert.equal(report.status, 'complete');
    assert.equal(trial.temporalDecision.outcome, 'valid');
    assert.equal(trial.timing.reactionLatencyMs, null);
    assert.equal(trial.temporalDecision.signedCenterErrorMs, click.atMs - opened.windowCenterAtMs);
    assert.equal(trial.temporalDecision.absoluteCenterErrorMs, Math.abs(click.atMs - opened.windowCenterAtMs));
    assert.equal(opened.deadlineAtMs, opened.atMs + trial.scenario.activationWindowMs);
    assert.equal(trial.events.filter(event => event.type === 'phase-transition').length, 0);
    assert.match(await readFile(join(outputDir, 'report.html'), 'utf8'), /Median absolute error/);
  } finally {
    await browser.close();
    await session.close();
    await rm(outputDir, { recursive: true, force: true });
  }
});
