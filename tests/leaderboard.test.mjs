import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { loadComparisonReports } from '../dist/comparison.js';
import { createLeaderboard, scoreAgentSuite, leaderboardData, renderLeaderboard, renderLeaderboardMarkdown, writeLeaderboard } from '../dist/leaderboard.js';
import { createPlan, defaultFullProfileConfigs } from '../dist/registry.js';
import { grade } from '../dist/grader.js';
import { summarize } from '../dist/reporter.js';

const archive = new URL('../docs/leaderboard/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', archive), 'utf8'));
const inputs = await loadComparisonReports(manifest.results.map(entry => new URL(entry.path, archive).pathname));
const clone = (index = 0) => structuredClone(inputs[index]);

test('published genuine exports retain their hashes and all 90 trials pass plan, grade, and summary checks', async () => {
  const board = createLeaderboard(inputs);
  assert.deepEqual(board.entries.map(entry => entry.metrics.correct), [2, 12, 0, 10, 4, 0]);
  assert.equal(board.entries.reduce((n, entry) => n + entry.metrics.total, 0), 90);
  assert.equal(board.profiles.length, 6);
  assert.equal(board.entries[4].metrics.metricSamples, 21, 'cue timing is separate from sequence accuracy');
  assert.equal(board.entries[5].metrics.metricSamples, 3, 'late clicks retain center-error samples');
  const published = JSON.parse(await readFile(new URL('leaderboard.json', archive), 'utf8'));
  board.createdAt = published.createdAt;
  assert.deepEqual(published, leaderboardData(board), 'published leaderboard uses the archived exports');
  assert.equal(await readFile(new URL('leaderboard.html', archive), 'utf8'), renderLeaderboard(board));
  assert.equal(await readFile(new URL('leaderboard.md', archive), 'utf8'), renderLeaderboardMarkdown(board));
  for (const entry of manifest.results) {
    const bytes = await readFile(new URL(entry.path, archive));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256);
  }
  const html = renderLeaderboard(board);
  assert.match(html, /There is no head-to-head comparison yet/);
  assert.match(html, /go: 0\/5 · no-go: 5\/5 · delayed-stop: 5\/5/);
  assert.match(html, /including early and late failures/);
});

test('suite score requires six compatible games and keeps the 90-trial archive opt-in', () => {
  const historical = scoreAgentSuite(inputs, 'legacy-90');
  assert.equal(historical.correct, 28);
  assert.equal(historical.total, 90);
  assert.throws(() => scoreAgentSuite(inputs), /standard-30/);
  assert.throws(() => scoreAgentSuite(inputs.slice(1)), /six games/);

  // In-memory test data only. Select matching scenarios to exercise the 30-trial
  // contract without publishing or treating these inputs as a fresh evaluation.
  const fixtures = defaultFullProfileConfigs(inputs[0].report.config.seed).map(config => {
    const input = structuredClone(inputs.find(input => input.report.category === config.category));
    const report = input.report;
    report.trials = createPlan(config).map(scenario => report.trials.find(trial => trial.id === scenario.id));
    report.config = config;
    report.plannedTrials = report.trials.length;
    report.summary = summarize(report.trials, config.category);
    return input;
  });
  const result = scoreAgentSuite(fixtures);
  assert.equal(result.total, 30);
  assert.deepEqual(result.games.map(game => game.total), [5, 5, 5, 5, 5, 5]);
  const passes = fixtures.flatMap(input => input.report.trials).filter(trial => trial.outcome === 'success').length;
  assert.equal(result.score, 100 * passes / 30);
  fixtures[1].report.agent.model = 'different model';
  assert.throws(() => scoreAgentSuite(fixtures), /same declared agent/);
});

test('leaderboard rejects partial, control, fixture, unclassified, incomplete-metadata, and altered evidence', () => {
  for (const mutate of [
    run => { run.status = 'cancelled'; },
    run => { run.dataOrigin = 'fixture'; },
    run => { delete run.dataOrigin; },
    run => { run.comparisonClass = 'control-only'; },
    run => { run.agent.access = 'privileged-oracle'; },
    run => { run.agent.dataOrigin = 'fixture'; },
    run => { run.agent.model = null; },
    run => { run.benchmark.trackedChanges = true; },
    run => { run.benchmark.gitCommit = null; },
    run => { run.trials.pop(); },
    run => { run.trials[0].scenario.seed = 'changed'; },
    run => { run.trials[0].outcome = 'success'; },
    run => { run.summary.correct = 15; },
    run => { run.trials[0].display = undefined; },
  ]) {
    const input = clone(); mutate(input.report);
    assert.throws(() => createLeaderboard([input]));
  }
  assert.throws(() => createLeaderboard([]), /at least one/);
  assert.throws(() => createLeaderboard([clone(), clone()]), /more than once/);
});

test('portable seeded plans accept only negligible tracking velocity rounding and preserve archived evidence', () => {
  const input = clone(2);
  const object = input.report.trials[0].scenario.objects[0];
  object.velocityX += 5e-13;
  const before = JSON.stringify(input.report);
  assert.equal(createLeaderboard([input]).entries.length, 1);
  assert.equal(JSON.stringify(input.report), before, 'checking must not rewrite the recorded trajectory');
  object.velocityX += 2e-12;
  assert.throws(() => createLeaderboard([input]), /seeded plan/);
  const coordinates = clone(2);
  coordinates.report.trials[0].scenario.objects[0].u += 1e-13;
  assert.throws(() => createLeaderboard([coordinates]), /seeded plan/, 'other scenario fields remain exact');
  const order = clone(2);
  order.report.trials.reverse();
  assert.throws(() => createLeaderboard([order]), /seeded plan/);
});

test('only matching profiles rank together, tied accuracy shares rank and latency never breaks ties', () => {
  const first = clone(); first.report.runId = 'a';
  const tied = clone(); tied.report.runId = 'b'; tied.report.agent.model = 'another model';
  // Retain a genuine event trace structure, but produce a distinct success latency.
  const success = tied.report.trials.find(trial => trial.outcome === 'success');
  success.events.find(event => event.type === 'action-registered').atMs -= 1;
  const result = grade(success.events, success.scenario);
  success.timing.reactionLatencyMs = result.reactionLatencyMs;
  tied.report.summary = summarize(tied.report.trials, tied.report.category);
  const lower = clone(); lower.report.runId = 'c';
  const removed = lower.report.trials.find(trial => trial.outcome === 'success');
  removed.events = removed.events.filter(event => event.type !== 'action-registered');
  removed.actions = [];
  Object.assign(removed, grade(removed.events, removed.scenario));
  removed.timing.reactionLatencyMs = null;
  lower.report.summary = summarize(lower.report.trials, lower.report.category);
  const revision = clone(); revision.report.runId = 'd'; revision.report.benchmark.gitCommit = 'a'.repeat(40);
  const display = clone(); display.report.runId = 'e'; display.report.trials[0].display.viewport.width = 1200;
  const board = createLeaderboard([lower, tied, first, revision, display]);
  assert.equal(board.profiles.length, 3);
  assert.deepEqual(board.entries.slice(0, 3).map(entry => [entry.report.runId, entry.rank]), [['a', 1], ['b', 1], ['c', 3]]);
  assert.equal(board.entries[0].metrics.correct, 2);
  assert.equal(board.entries[2].metrics.correct, 1);
});

test('CLI produces a portable linked leaderboard and refuses to overwrite an existing directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reactbench-leaderboard-'));
  try {
    const output = join(root, 'nested', 'board');
    const source = new URL(manifest.results[0].path, archive).pathname;
    execFileSync(process.execPath, ['dist/cli.js', 'leaderboard', source, '--output', output]);
    const json = JSON.parse(await readFile(join(output, 'leaderboard.json'), 'utf8'));
    assert.equal(json.entries.length, 1);
    for (const entry of json.entries) {
      await stat(join(output, entry.resultPath)); await stat(join(output, entry.reportPath));
      const reportHtml = await readFile(join(output, entry.reportPath), 'utf8');
      for (const [, href] of reportHtml.matchAll(/href="([^"]+)"/g)) {
        await stat(join(output, entry.reportPath, '..', href));
      }
    }
    const html = await readFile(join(output, 'leaderboard.html'), 'utf8');
    assert.match(html, /Baseline/);
    assert.match(html, /name="viewport"/);
    assert.doesNotMatch(html, /<script|https?:\/\//);
    await writeFile(join(output, 'keep.txt'), 'existing content');
    await assert.rejects(writeLeaderboard(createLeaderboard(inputs), output), /EEXIST/);
    assert.equal(await readFile(join(output, 'keep.txt'), 'utf8'), 'existing content');
    const hostile = clone(); hostile.report.agent.model = '<script>alert(1)</script>';
    assert.doesNotMatch(renderLeaderboard(createLeaderboard([hostile])), /<script>/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('offline leaderboard stays readable at desktop and mobile sizes with keyboard-operated evidence', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(new URL('leaderboard.html', archive).href);
      assert.equal(await page.locator('section').count(), 6);
      assert.equal(await page.locator('h1').textContent(), 'ReactBench leaderboard');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      const summary = page.locator('details').first().locator('summary');
      await summary.focus(); await page.keyboard.press('Enter');
      assert.equal(await page.locator('details').first().evaluate(element => element.open), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.getByRole('link', { name: 'Temporal Decision-Making', exact: true }).click();
      assert.equal(new URL(page.url()).hash, '#profile-06');
      await page.close();
    }
  } finally { await browser.close(); }
});
