import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPlan, defaultFullProfileConfigs, taskRegistry } from '../dist/registry.js';
import { grade } from '../dist/grader.js';
import { runFullProfile } from '../dist/full-profile.js';

test('the default profile repeats the same 90 seeded scenarios across all six tasks', () => {
  const first = defaultFullProfileConfigs('full-profile-repeatability');
  const replay = defaultFullProfileConfigs('full-profile-repeatability');
  assert.deepEqual(first, replay);
  assert.deepEqual(first.map(config => config.category), [
    'visual-reaction', 'target-acquisition', 'dynamic-tracking', 'inhibitory-control', 'multi-step-reaction', 'temporal-decision-making',
  ]);
  assert.equal(first.reduce((total, config) => total + createPlan(config).length, 0), 90);
  for (const config of first) {
    assert.deepEqual(createPlan(config), createPlan({ ...config }));
    assert.equal(config.levels.length, 5);
  }
  const inhibitory = createPlan(first.find(config => config.category === 'inhibitory-control'));
  for (const level of [1, 2, 3, 4, 5]) {
    assert.deepEqual(inhibitory.filter(trial => trial.level === level).map(trial => trial.condition).sort(), ['delayed-stop', 'go', 'no-go']);
  }
  assert.equal(createPlan(first.find(config => config.category === 'multi-step-reaction')).length, 15,
    'a completed sequence is counted as one trial');
});

test('the full default oracle profile runs all 90 trials through Chromium and writes a linked report', { timeout: 900_000 }, async () => {
  const outputDir = await mkdtemp(join(tmpdir(), 'reactbench-full-profile-'));
  try {
    const seed = 'full-profile-chromium-integration';
    const profile = await runFullProfile({ outputDir, seed });
    assert.equal(profile.status, 'complete');
    assert.equal(profile.seed, seed);
    assert.equal(profile.plannedTrials, 90);
    assert.equal(profile.recordedTrials, 90);
    assert.equal(profile.categories.length, 6);
    for (const category of profile.categories) {
      assert.equal(category.status, 'complete');
      assert.equal(category.title, taskRegistry[category.category].title);
      assert.equal(category.plannedTrials, 15);
      assert.equal(category.recordedTrials, 15);
      assert.equal(category.config.seed, seed);
      assert.equal(category.agent.access, 'privileged-oracle');
      assert.equal(category.agent.tool, 'Playwright Chromium mouse');
      assert.match(category.agent.contextPolicy, /fresh browser context per trial/i);
      const report = JSON.parse(await readFile(join(outputDir, category.category, 'results.json'), 'utf8'));
      assert.equal(report.status, 'complete');
      assert.equal(report.dataOrigin, 'oracle');
      assert.equal(report.comparisonClass, 'control-only');
      assert.equal(report.environment.viewport.width, 1280);
      assert.equal(report.environment.viewport.height, 720);
      assert.equal(report.environment.deviceScaleFactor, 1);
      assert.equal(report.environment.actionInterface, 'playwright-mouse');
      assert.deepEqual(report.trials.map(trial => trial.scenario), createPlan(category.config));
      assert.ok(report.trials.every(trial => trial.outcome === 'success'));
      assert.equal(report.summary.correct, 15);
      for (const trial of report.trials) {
        const scored = grade(trial.events, trial.scenario);
        assert.equal(scored.outcome, trial.outcome);
        assert.equal(scored.conditionOutcome, trial.conditionOutcome);
        assert.deepEqual(scored.multiStepSteps, trial.multiStepSteps);
        assert.deepEqual(scored.temporalDecision, trial.temporalDecision);
      }
    }
    const inhibitory = JSON.parse(await readFile(join(outputDir, 'inhibitory-control', 'results.json'), 'utf8'));
    assert.deepEqual(inhibitory.summary.inhibitoryControl.outcomes, {
      'go-response': 5, 'go-omission': 0, 'go-wrong-click': 0, 'go-premature-click': 0,
      'forbidden-click': 0, withheld: 5, 'pre-stop-click': 0, 'post-stop-click': 0, 'stop-withheld': 5,
    });
    const multiStep = JSON.parse(await readFile(join(outputDir, 'multi-step-reaction', 'results.json'), 'utf8'));
    assert.equal(multiStep.trials.length, 15);
    assert.ok(multiStep.trials.every(trial => trial.multiStepSteps.length === trial.scenario.sequence.length));
    const temporal = JSON.parse(await readFile(join(outputDir, 'temporal-decision-making', 'results.json'), 'utf8'));
    assert.ok(temporal.trials.every(trial => trial.temporalDecision.centerSource === 'actual-window'));
    const saved = JSON.parse(await readFile(join(outputDir, 'profile.json'), 'utf8'));
    assert.equal(saved.runId, profile.runId);
    assert.match(await readFile(join(outputDir, 'report.html'), 'utf8'), /Open category report/);
    assert.match(await readFile(join(outputDir, 'report.html'), 'utf8'), /not a visual-agent score/i);
  } finally {
    await rm(outputDir, { recursive: true, force: true });
  }
});
