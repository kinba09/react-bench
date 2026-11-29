import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import test from 'node:test';
import { chromium } from 'playwright';
import { OracleAdapter } from '../dist/adapters/oracle.js';
import { createPlan, defaultMultiStepReactionConfig, multiStepDirections, multiStepReactionInterStepDelayMs,
  multiStepReactionLengths, multiStepReactionStepDurationMs, validateConfig } from '../dist/registry.js';
import { runBenchmark } from '../dist/runner.js';
import { startBrowserSession } from '../dist/session.js';
import { startServer } from '../dist/server.js';

function config(overrides = {}) {
  return { ...defaultMultiStepReactionConfig, levels: [1], trialsPerLevel: 1,
    initialDelayMs: [100, 100], ...overrides };
}

test('the default seeded plan has three reproducible whole-sequence trials at each length', () => {
  const plan = createPlan(defaultMultiStepReactionConfig);
  assert.equal(plan.length, 15);
  assert.deepEqual(createPlan(defaultMultiStepReactionConfig), plan);
  for (const level of [1, 2, 3, 4, 5]) {
    const trials = plan.filter(trial => trial.level === level);
    assert.equal(trials.length, 3);
    assert.ok(trials.every(trial => trial.sequence.length === multiStepReactionLengths[level]));
    assert.ok(trials.every(trial => trial.sequence.every(direction => multiStepDirections.includes(direction))));
    assert.ok(trials.every(trial => trial.stepDurationMs === 5000));
    assert.ok(trials.every(trial => trial.interStepDelayMs === multiStepReactionInterStepDelayMs));
    const expectedBudget = multiStepReactionLengths[level] * multiStepReactionStepDurationMs
      + (multiStepReactionLengths[level] - 1) * multiStepReactionInterStepDelayMs;
    assert.ok(trials.every(trial => trial.responseWindowMs === expectedBudget));
  }
  assert.throws(() => validateConfig({ ...defaultMultiStepReactionConfig, levels: [0] }), /levels/);
});

test('Chromium runner exports ordered per-cue evidence for every sequence length', { timeout: 60_000 }, async () => {
  const output = await mkdtemp(join(tmpdir(), 'reactbench-multi-step-'));
  try {
    const selected = config({ levels: [1, 2, 3, 4, 5], seed: 'multi-step-runner-success' });
    const report = await runBenchmark({ config: selected, outputDir: output });
    assert.equal(report.category, 'multi-step-reaction');
    assert.equal(report.comparisonClass, 'control-only');
    assert.equal(report.summary.correct, 5);
    assert.ok(report.summary.medianReactionLatencyMs >= 0);
    assert.deepEqual(report.summary.byLevel.map(row => row.sequenceLength), [2, 3, 4, 6, 8]);
    assert.ok(report.summary.byLevel.every(row => row.medianReactionLatencyMs >= 0));

    for (const trial of report.trials) {
      const activations = trial.events.filter(event => event.type === 'activated');
      const actions = trial.events.filter(event => event.type === 'action-registered');
      assert.deepEqual(activations.map(event => event.cue), trial.scenario.sequence);
      assert.deepEqual(actions.map(event => event.cue), trial.scenario.sequence);
      assert.deepEqual(activations.map(event => event.stepIndex), trial.scenario.sequence.map((_, index) => index));
      assert.deepEqual(actions.map(event => event.stepIndex), trial.scenario.sequence.map((_, index) => index));
      assert.ok(activations.every(event => event.deadlineAtMs === event.atMs + 5000));
      assert.ok(actions.every((event, index) => event.hit && event.inputTrusted
        && event.cue === trial.scenario.sequence[index]));
      assert.deepEqual(trial.multiStepSteps.map(step => step.cue), trial.scenario.sequence);
      assert.deepEqual(trial.multiStepSteps.map(step => step.outcome), trial.scenario.sequence.map(() => 'success'));
      assert.ok(trial.multiStepSteps.every((step, index) => step.activationAtMs === activations[index].atMs
        && step.actionAtMs === actions[index].atMs
        && step.reactionLatencyMs === actions[index].atMs - activations[index].atMs));
      assert.equal(trial.timing.reactionLatencyMs, null); // Each cue has a separate latency; none is substituted for the whole sequence.
      assert.equal(trial.actions.length, trial.scenario.sequence.length);
    }

    const saved = JSON.parse(await readFile(join(output, 'results.json'), 'utf8'));
    const lines = (await readFile(join(output, 'trials.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(saved, report);
    assert.deepEqual(lines, report.trials);
    const html = await readFile(join(output, 'report.html'), 'utf8');
    assert.match(html, /Multi-Step Reaction/);
    assert.match(html, /Per-step responses/);
    assert.match(html, /Step summary/);
    assert.match(html, /8<\/td>/);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

class SequenceFixtureAdapter extends OracleAdapter {
  constructor(mode, delayMs = 0) { super(); this.mode = mode; this.delayMs = delayMs; }
  metadata = { name: 'multi-step-test-fixture', model: null, access: 'privileged-oracle' };
  async run(context) {
    if (this.mode === 'timeout') return;
    if (this.mode === 'premature') {
      await context.oracle.snapshot();
      await context.input.click(1, 1);
      return;
    }
    while (await this.waitForActive(context)) {
      const state = await context.oracle.snapshot();
      if (!state.cue) return;
      if (this.mode === 'slow-success') await sleep(this.delayMs, undefined, { signal: context.signal });
      if (this.mode === 'wrong-first-step' && state.stepIndex === 0) {
        await context.input.click(1, 1); // Outside the arrow board is an intentional wrong selection.
        await context.input.click(state.target.x, state.target.y); // The first wrong click must already have ended the sequence.
        return;
      }
      await context.input.click(state.target.x, state.target.y);
    }
  }
}

test('the first wrong click ends the sequence and a later correct click cannot rescue it', { timeout: 20_000 }, async () => {
  const report = await runBenchmark({ config: config(), adapterFactory: () => new SequenceFixtureAdapter('wrong-first-step') });
  const trial = report.trials[0];
  assert.equal(trial.outcome, 'wrong');
  assert.equal(trial.actions.length, 1);
  assert.equal(trial.events.filter(event => event.type === 'action-registered').length, 1);
  assert.deepEqual(trial.multiStepSteps.map(step => step.outcome), ['wrong', 'not-reached']);
  assert.equal(trial.multiStepSteps[0].reactionLatencyMs, null);
  assert.deepEqual(report.summary.failures, { premature: 0, wrong: 1, expired: 0 });
});

test('a click before the first cue fails as premature and leaves later cues unplayed', { timeout: 20_000 }, async () => {
  const report = await runBenchmark({ config: config({ initialDelayMs: [1000, 1000] }),
    adapterFactory: () => new SequenceFixtureAdapter('premature') });
  const trial = report.trials[0];
  const action = trial.events.find(event => event.type === 'action-registered');
  assert.equal(trial.outcome, 'premature');
  assert.equal(action.phase, 'waiting');
  assert.equal(action.hit, false);
  assert.equal(trial.actions.length, 1);
  assert.deepEqual(trial.multiStepSteps.map(step => step.outcome), ['premature', 'not-reached']);
  assert.deepEqual(report.summary.failures, { premature: 1, wrong: 0, expired: 0 });
});

test('a step timeout ends the run with expiry evidence and marks later cues not reached', { timeout: 20_000 }, async () => {
  const report = await runBenchmark({ config: config(), adapterFactory: () => new SequenceFixtureAdapter('timeout') });
  const trial = report.trials[0];
  const activation = trial.events.find(event => event.type === 'activated');
  const expiry = trial.events.at(-1);
  assert.equal(trial.outcome, 'expired');
  assert.equal(expiry.type, 'expired');
  assert.equal(expiry.stepIndex, 0);
  assert.ok(expiry.atMs >= activation.deadlineAtMs);
  assert.deepEqual(trial.multiStepSteps.map(step => step.outcome), ['expired', 'not-reached']);
  assert.deepEqual(trial.multiStepSteps.map(step => step.activationAtMs), [activation.atMs, null]);
  assert.deepEqual(report.summary.failures, { premature: 0, wrong: 0, expired: 1 });
});

test('an eight-cue sequence can run beyond one five-second trial window', { timeout: 45_000 }, async () => {
  const report = await runBenchmark({ config: config({ levels: [5], seed: 'multi-step-long-run' }),
    adapterFactory: () => new SequenceFixtureAdapter('slow-success', 1800) });
  const trial = report.trials[0];
  const started = trial.events.find(event => event.type === 'started');
  const lastAction = trial.events.filter(event => event.type === 'action-registered').at(-1);
  assert.equal(trial.scenario.sequence.length, 8);
  assert.equal(trial.scenario.responseWindowMs, 42_450);
  assert.equal(trial.outcome, 'success');
  assert.equal(trial.multiStepSteps.length, 8);
  assert.ok(lastAction.atMs - started.atMs > 15_000);
  assert.ok(trial.multiStepSteps.every(step => step.reactionLatencyMs >= 1700 && step.reactionLatencyMs < 5000));
});

test('practice offers the correct sequence length and runs a complete visible sequence', { timeout: 20_000 }, async () => {
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(server.url);
    await page.selectOption('#practice-category', 'multi-step-reaction');
    assert.deepEqual(await page.locator('#practice-level option').allTextContents(), [
      'Level 1 · 2 cues', 'Level 2 · 3 cues', 'Level 3 · 4 cues', 'Level 4 · 6 cues', 'Level 5 · 8 cues',
    ]);
    await page.selectOption('#practice-level', '1');
    await page.click('#start');
    for (let stepIndex = 0; stepIndex < 2; stepIndex++) {
      await page.waitForFunction(() => /^Click the (up|right|down|left) arrow within five seconds\.$/
        .test(document.querySelector('#instruction').textContent));
      const instruction = await page.locator('#instruction').textContent();
      const direction = instruction.match(/^Click the (up|right|down|left) arrow/)[1];
      const rect = await page.locator('#arena').boundingBox();
      const column = multiStepDirections.indexOf(direction);
      await page.mouse.click(rect.x + rect.width * ((column + 0.5) / multiStepDirections.length), rect.y + rect.height / 2);
    }
    await page.waitForFunction(() => document.querySelector('#instruction').textContent === 'Sequence complete.');
    assert.equal(await page.locator('#result').textContent(), '2 / 2 steps');
  } finally {
    await browser.close();
    await server.close();
  }
});

test('a native browser session follows visible cues in order and exports isolated trials', { timeout: 60_000 }, async () => {
  const output = await mkdtemp(join(tmpdir(), 'reactbench-multi-session-'));
  const selected = { ...config({ levels: [1, 2, 3, 4, 5], trialsPerLevel: 1, seed: 'multi-step-browser-session' }) };
  const session = await startBrowserSession({ config: selected, outputDir: output });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.screenshot = () => { throw new Error('The benchmark must not capture participant screenshots.'); };
    await page.goto(session.url);
    const lengthsByLevel = [2, 3, 4, 6, 8];
    const directions = ['up', 'right', 'down', 'left'];
    for (let trialIndex = 0; trialIndex < 5; trialIndex++) {
      await page.getByRole('button', { name: `Start trial ${trialIndex + 1}`, exact: true }).click();
      const levelText = await page.locator('#level-label').textContent();
      const level = Number(levelText.match(/Level (\d+)/)[1]);
      const sequenceLength = lengthsByLevel[level - 1];
      if (trialIndex === 0) {
        assert.equal(await page.locator('#window-label').textContent(), 'Time per step');
        assert.match(await page.locator('#window').textContent(), /5 s per cue/);
        assert.equal(await page.locator('#attempt-label').textContent(), 'One click per cue');
      }
      for (let stepIndex = 0; stepIndex < sequenceLength; stepIndex++) {
        try {
          await page.waitForFunction(() => /^Click the (up|right|down|left) arrow within five seconds\.$/
            .test(document.querySelector('#instruction').textContent), undefined, { timeout: 8000 });
        } catch (error) {
          const current = await page.locator('#instruction').textContent();
          const status = await page.locator('#status').textContent();
          const message = await page.locator('#session-message').textContent();
          const result = await page.locator('#result').textContent();
          throw new Error(`No cue at trial ${trialIndex + 1}, step ${stepIndex + 1}: status=${status}; instruction=${current}; message=${message}; result=${result}`, { cause: error });
        }
        const instruction = await page.locator('#instruction').textContent();
        const direction = instruction.match(/^Click the (up|right|down|left) arrow/)[1];
        const rect = await page.locator('#arena').boundingBox();
        const column = directions.indexOf(direction);
        await page.mouse.click(rect.x + rect.width * ((column + 0.5) / directions.length), rect.y + rect.height / 2);
      }
      if (trialIndex < 4) {
        await page.getByText(`Trial ${trialIndex + 1} recorded.`, { exact: false }).waitFor();
        await page.getByLabel('Pending tool actions have finished', { exact: true }).check();
        await page.getByRole('button', { name: 'Prepare next trial', exact: true }).click();
        await page.getByRole('button', { name: `Start trial ${trialIndex + 2}`, exact: true }).waitFor({ state: 'visible' });
      }
    }

    await page.getByText('5 / 5 correct. Results saved.', { exact: true }).waitFor();
    const report = await session.finished;
    assert.equal(report.category, 'multi-step-reaction');
    assert.equal(report.comparisonClass, 'visual');
    assert.equal(report.environment.actionInterface, 'external-browser-tools');
    assert.deepEqual(report.summary.byLevel.map(row => row.sequenceLength), lengthsByLevel);
    assert.equal(report.summary.multiStepReaction.byStep.length, lengthsByLevel.reduce((sum, length) => sum + length, 0));
    assert.deepEqual(report.trials.map(trial => trial.multiStepSteps.length), report.trials.map(trial => trial.scenario.sequence.length));
    for (const trial of report.trials) {
      assert.deepEqual(trial.events.filter(event => event.type === 'activated').map(event => event.cue), trial.scenario.sequence);
      assert.deepEqual(trial.events.filter(event => event.type === 'action-registered').map(event => event.cue), trial.scenario.sequence);
      assert.ok(trial.events.filter(event => event.type === 'action-registered').every(event => event.inputTrusted && event.hit));
      assert.equal(trial.multiStepSteps[0].stepIndex, 0);
      assert.deepEqual(trial.multiStepSteps.map(step => step.cue), trial.scenario.sequence);
      assert.ok(trial.multiStepSteps.every(step => step.outcome === 'success' && step.reactionLatencyMs >= 0));
      assert.deepEqual(trial.actions, []);
    }
    const exported = JSON.parse(await readFile(join(output, 'results.json'), 'utf8'));
    assert.deepEqual(exported, report);
    const html = await readFile(join(output, 'report.html'), 'utf8');
    assert.match(html, /Per-step responses/);
    assert.match(html, /The first early or incorrect click fails the sequence/);
  } finally {
    await browser.close();
    await session.close();
    await rm(output, { recursive: true, force: true });
  }
});

test('a matching arrow clicked while waiting is accepted as premature session evidence', { timeout: 20_000 }, async () => {
  const output = await mkdtemp(join(tmpdir(), 'reactbench-multi-step-premature-session-'));
  const selected = config({ initialDelayMs: [1000, 1000], seed: 'multi-step-premature-session' });
  const scenario = createPlan(selected)[0];
  const session = await startBrowserSession({ config: selected, outputDir: output });
  const browser = await chromium.launch();
  let completionStatus;
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.route(`**/api/session/${session.id}/complete`, async route => {
      const response = await route.fetch();
      completionStatus = response.status();
      await route.fulfill({ response });
    });
    await page.goto(session.url);
    await page.getByRole('button', { name: 'Start trial 1', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Get ready'));

    const rect = await page.locator('#arena').boundingBox();
    const objectIndex = multiStepDirections.indexOf(scenario.sequence[0]);
    await page.mouse.click(rect.x + rect.width * ((objectIndex + 0.5) / multiStepDirections.length),
      rect.y + rect.height / 2);

    await page.getByText('0 / 1 correct. Results saved.', { exact: true }).waitFor();
    const report = await session.finished;
    const trial = report.trials[0];
    const action = trial.events.find(event => event.type === 'action-registered');
    assert.equal(completionStatus, 200);
    assert.equal(trial.outcome, 'premature');
    assert.equal(action.phase, 'waiting');
    assert.equal(action.cue, scenario.sequence[0]);
    assert.equal(action.objectIndex, objectIndex);
    assert.equal(action.hit, false);
    assert.deepEqual(trial.multiStepSteps.map(step => step.outcome), ['premature', 'not-reached']);
  } finally {
    await browser.close();
    await session.close();
    await rm(output, { recursive: true, force: true });
  }
});
