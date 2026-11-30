import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createPlan, defaultFullProfileConfigs, taskRegistry } from '../dist/registry.js';
import { grade } from '../dist/grader.js';
import { matchesSeededPlan } from '../dist/plan-validation.js';

test('the default profile repeats the same 30 seeded scenarios across all six tasks', async () => {
  const first = defaultFullProfileConfigs('full-profile-repeatability');
  const replay = defaultFullProfileConfigs('full-profile-repeatability');
  assert.deepEqual(first, replay);
  assert.deepEqual(first.map(config => config.category), [
    'visual-reaction', 'target-acquisition', 'dynamic-tracking', 'inhibitory-control', 'multi-step-reaction', 'temporal-decision-making',
  ]);
  assert.equal(first.reduce((total, config) => total + createPlan(config).length, 0), 30);
  for (const config of first) {
    const file = JSON.parse(await readFile(new URL(`../configs/${config.category}.json`, import.meta.url), 'utf8'));
    assert.deepEqual({ ...file, seed: config.seed }, config, 'category files match the full-profile defaults');
    assert.deepEqual(createPlan(config), createPlan({ ...config }));
    assert.equal(config.levels.length, 5);
    assert.equal(createPlan(config).length, 5);
    assert.ok(config.levels.every(level => createPlan(config).filter(trial => trial.level === level).length === 1));
  }
  const inhibitory = createPlan(first.find(config => config.category === 'inhibitory-control'));
  for (const level of [1, 2, 3, 4, 5]) {
    assert.equal(inhibitory.filter(trial => trial.level === level).length, 1);
  }
  assert.equal(createPlan(first.find(config => config.category === 'multi-step-reaction')).length, 5,
    'a completed sequence is counted as one trial');
});

test('legacy 90-trial plans reproduce the archived genuine scenarios without changing any export', async () => {
  const root = new URL('../docs/leaderboard/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
  const legacy = defaultFullProfileConfigs('reactbench-v1', 'legacy-90');
  assert.equal(legacy.reduce((count, config) => count + createPlan(config).length, 0), 90);
  for (const entry of manifest.results) {
    const report = JSON.parse(await readFile(new URL(entry.path, root), 'utf8'));
    const config = legacy.find(config => config.category === report.category);
    assert.deepEqual(config, report.config);
    assert.equal(matchesSeededPlan(report.trials.map(trial => trial.scenario), createPlan(config)), true);
  }
});

test('standard inhibitory sampling is reproducible, covers every condition, and stays balanced across seeds', () => {
  const schedules = new Set();
  for (let index = 0; index < 24; index++) {
    const config = defaultFullProfileConfigs(`balance-${index}`).find(config => config.category === 'inhibitory-control');
    const plan = createPlan(config);
    assert.deepEqual(plan, createPlan(config));
    const counts = ['go', 'no-go', 'delayed-stop'].map(condition => plan.filter(trial => trial.condition === condition).length);
    assert.deepEqual(counts.sort(), [1, 2, 2]);
    schedules.add([...plan].sort((a, b) => a.level - b.level).map(trial => trial.condition).join(','));
  }
  assert.ok(schedules.size > 1, 'condition assignments depend on the seed');
  const inhibitory = defaultFullProfileConfigs().find(config => config.category === 'inhibitory-control');
  assert.throws(() => createPlan({ ...inhibitory, conditionSampling: 'unknown' }), /conditionSampling/);
  assert.throws(() => defaultFullProfileConfigs('seed', 'unknown'), /Unknown trial profile/);
  assert.throws(() => execFileSync(process.execPath, ['dist/cli.js', 'run', '--profile', 'unknown'], { stdio: 'pipe' }), /--profile/);
  assert.throws(() => execFileSync(process.execPath, ['dist/cli.js', 'run', '--profile', 'legacy-90', '--config', 'configs/visual-reaction.json'], { stdio: 'pipe' }), /--profile/);
});

test('the full default oracle profile runs all 30 trials through Chromium and writes a linked report', { timeout: 900_000 }, async () => {
  const outputDir = await mkdtemp(join(tmpdir(), 'reactbench-full-profile-'));
  try {
    const seed = 'full-profile-chromium-integration';
    const result = await promisify(execFile)(process.execPath, ['dist/cli.js', 'run', '--seed', seed, '--output', outputDir], { timeout: 600_000 });
    assert.match(result.stdout, /30 \/ 30 trials across six categories/);
    const profile = JSON.parse(await readFile(join(outputDir, 'profile.json'), 'utf8'));
    assert.equal(profile.status, 'complete');
    assert.equal(profile.seed, seed);
    assert.equal(profile.trialProfile, 'standard-30');
    assert.equal(profile.plannedTrials, 30);
    assert.equal(profile.recordedTrials, 30);
    assert.equal(profile.categories.length, 6);
    for (const category of profile.categories) {
      assert.equal(category.status, 'complete');
      assert.equal(category.title, taskRegistry[category.category].title);
      assert.equal(category.plannedTrials, 5);
      assert.equal(category.recordedTrials, 5);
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
      assert.equal(report.summary.correct, 5);
      for (const trial of report.trials) {
        const scored = grade(trial.events, trial.scenario);
        assert.equal(scored.outcome, trial.outcome);
        assert.equal(scored.conditionOutcome, trial.conditionOutcome);
        assert.deepEqual(scored.multiStepSteps, trial.multiStepSteps);
        assert.deepEqual(scored.temporalDecision, trial.temporalDecision);
      }
    }
    const inhibitory = JSON.parse(await readFile(join(outputDir, 'inhibitory-control', 'results.json'), 'utf8'));
    assert.equal(inhibitory.summary.correct, 5);
    assert.deepEqual(inhibitory.summary.inhibitoryControl.byCondition.map(row => row.total).sort(), [1, 2, 2]);
    assert.ok(inhibitory.summary.inhibitoryControl.byCondition.every(row => row.correct === row.total));
    const multiStep = JSON.parse(await readFile(join(outputDir, 'multi-step-reaction', 'results.json'), 'utf8'));
    assert.equal(multiStep.trials.length, 5);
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
