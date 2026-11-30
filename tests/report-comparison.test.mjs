import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createComparisonReport, loadComparisonReports, renderComparisonReport, writeComparisonReport } from '../dist/comparison.js';
import { createRunReport } from '../dist/run-report.js';
import { writeReport } from '../dist/reporter.js';
import { defaultConfig } from '../dist/registry.js';

const configuration = { category: 'visual-reaction', seed: 'compare-fixture-a', levels: [1], trialsPerLevel: 1,
  initialDelayMs: [100, 100], responseWindowsMs: [1000, 1000, 1000, 1000, 1000] };

function currentRun(overrides = {}) {
  const agent = { name: 'scripted fixture', model: null, access: 'visual', tool: 'Playwright mouse',
    client: 'node fixture', contextPolicy: 'fresh context', ...(overrides.agent ?? {}) };
  const config = { ...configuration, ...(overrides.config ?? {}) };
  const runId = overrides.runId ?? `run-${Math.random().toString(16).slice(2)}`;
  return { schemaVersion: 2, dataOrigin: overrides.dataOrigin ?? 'fixture', status: 'complete', plannedTrials: 1,
    runId, createdAt: '2026-11-29T00:00:00.000Z', category: 'visual-reaction',
    benchmark: { name: 'reactbench', version: '0.1.0', playwrightVersion: '1.60.0', gitCommit: 'abc123', trackedChanges: false },
    comparisonClass: 'visual', agent, config,
    environment: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, browser: 'Chromium', browserVersion: '140',
      headless: true, actionInterface: 'native-browser', platform: 'linux', architecture: 'x64', cpu: 'fixture CPU' },
    summary: { category: 'visual-reaction', total: 1, correct: 1, medianReactionLatencyMs: 210, completionRate: 1,
      p95: { value: null, status: 'insufficient-samples' }, failures: { wrong: 0, premature: 0, expired: 0, omitted: 0 }, byLevel: [] },
    trials: [{ id: `${runId}-trial-1`, scenario: { category: 'visual-reaction', level: 1 }, outcome: 'success',
      timing: { reactionLatencyMs: 210, measuredCaptureHz: undefined }, events: [{ type: 'activated', atMs: 100 }, { type: 'action-registered', atMs: 310 }],
      actions: [], display: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, userAgent: 'fixture browser' } }],
    ...overrides, agent, config };
}

function historicalRun(runId, screenshotsPerSecond) {
  return { schemaVersion: 1, runId, createdAt: '2025-01-01T00:00:00.000Z', category: 'visual-reaction',
    comparisonClass: 'visual', agent: { name: 'historical sampler', model: null, access: 'visual' },
    config: { ...configuration, seed: 'historical-seed', screenshotsPerSecond },
    environment: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, browser: 'Chromium', browserVersion: '120',
      headless: true, actionInterface: 'screenshot-and-click' },
    summary: { total: 1, correct: 1, medianReactionLatencyMs: 230, failures: {} },
    trials: [{ id: `${runId}-trial-1`, scenario: { category: 'visual-reaction', level: 1 }, outcome: 'success',
      observations: [{ capturedAtMs: 100 }], timing: { reactionLatencyMs: 230, measuredCaptureHz: screenshotsPerSecond } }] };
}

async function writeRun(root, name, report) {
  const dir = join(root, name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'results.json'), JSON.stringify(report));
  return dir;
}

test('comparison groups matching browser profiles and keeps origin, seed, display, and schema-1 capture rates separate', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reactbench-comparison-'));
  try {
    const inputs = [
      await writeRun(root, 'fixture-one', currentRun({ runId: 'fixture-one' })),
      await writeRun(root, 'fixture-two', currentRun({ runId: 'fixture-two', agent: { name: 'another setup', tool: 'Browser MCP', contextPolicy: 'reset each trial' } })),
      await writeRun(root, 'different-seed', currentRun({ runId: 'different-seed', config: { seed: 'different-seed' } })),
      await writeRun(root, 'genuine', currentRun({ runId: 'genuine', dataOrigin: 'genuine' })),
      await writeRun(root, 'small-display', currentRun({ runId: 'small-display', trials: [{ ...currentRun().trials[0], display: {
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: 'small display fixture' } }] })),
      await writeRun(root, 'legacy-30', historicalRun('legacy-30', 30)),
      await writeRun(root, 'legacy-60', historicalRun('legacy-60', 60)),
    ];
    const loaded = await loadComparisonReports(inputs);
    const comparison = createComparisonReport(loaded);
    assert.equal(comparison.runs.length, 7);
    assert.equal(comparison.profiles.length, 6);
    assert.equal(comparison.profiles.find(profile => profile.runIds.includes('fixture-one')).runIds.length, 2,
      'tool and context differences remain labelled setup details within the matching cohort');
    const html = renderComparisonReport(comparison);
    assert.match(html, /Accuracy \(correct \/ recorded trials\)/);
    assert.match(html, /Playwright mouse/);
    assert.match(html, /reset each trial/);
    assert.match(html, /fixture/);
    assert.match(html, /genuine/);
    assert.match(html, /historical schema 1 sampler/i);
    assert.match(html, /30 screenshots\/s/);
    assert.match(html, /60 screenshots\/s/);
    assert.match(html, /Insufficient samples/);
    assert.doesNotMatch(html, /<th>Overall|Overall rank:/i);
    const output = join(root, 'comparison');
    await writeComparisonReport(comparison, output);
    assert.equal(JSON.parse(await readFile(join(output, 'comparison.json'), 'utf8')).profiles.length, 6);
    assert.match(await readFile(join(output, 'comparison.html'), 'utf8'), /comparison.json/);
    await assert.rejects(writeComparisonReport(comparison, output), { code: 'EEXIST' });
    assert.equal(JSON.parse(await readFile(join(output, 'comparison.json'), 'utf8')).profiles.length, 6,
      'an existing comparison is preserved');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('comparison reads a session-format results.json export', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reactbench-session-comparison-'));
  const outputDir = join(root, 'public-session-export');
  const agent = { name: 'scripted participant fixture', model: null, access: 'visual', dataOrigin: 'fixture',
    tool: 'fixture browser', client: 'test harness', contextPolicy: 'single session' };
  try {
    const report = createRunReport({ ...defaultConfig, seed: 'public-session-export', levels: [1], trialsPerLevel: 1 }, agent, [],
      { viewport: null, deviceScaleFactor: null, browser: 'Unavailable: no participant connected', browserVersion: null,
        headless: null, actionInterface: 'external-browser-tools' }, 'public-session-export', 'cancelled');
    await writeReport(report, outputDir);
    assert.equal(report.status, 'cancelled');
    const [loaded] = await loadComparisonReports([outputDir]);
    assert.equal(loaded.report.runId, report.runId);
    assert.equal(loaded.report.dataOrigin, 'fixture');
    const comparison = createComparisonReport([
      loaded,
      { sourceName: 'same-public-export-copy', report: { ...loaded.report, runId: 'session-copy', agent: { ...loaded.report.agent, name: 'second setup' } } },
    ]);
    assert.equal(comparison.profiles.length, 1);
    assert.equal(comparison.runs[0].metrics.total, 0);
    assert.match(renderComparisonReport(comparison), /second setup/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('comparison preserves category-specific failures and trial evidence in the source reports', () => {
  const run = currentRun({ category: 'inhibitory-control', config: { category: 'inhibitory-control' },
    trials: [{ id: 'stop-trial', scenario: { category: 'inhibitory-control', level: 1, condition: 'delayed-stop' },
      outcome: 'success', conditionOutcome: 'stop-resisted', timing: { reactionLatencyMs: null }, actions: [], events: [] }],
    summary: { category: 'inhibitory-control', total: 1, correct: 1, medianReactionLatencyMs: null, completionRate: 1,
      p95: { value: null, status: 'insufficient-samples' }, failures: {}, inhibitoryControl: {
        outcomes: { go_success: 0, no_go_withheld: 0, stop_resisted: 1 }, byCondition: [], byLevel: [] }, byLevel: [] } });
  run.category = 'inhibitory-control';
  run.config.category = 'inhibitory-control';
  run.summary.category = 'inhibitory-control';
  const report = createComparisonReport([{ sourceName: 'stop', report: run }, { sourceName: 'stop-copy', report: { ...run, runId: 'stop-copy' } }]);
  assert.match(renderComparisonReport(report), /stop_resisted/);
  assert.match(renderComparisonReport(report), /delayed-stop/);
  assert.equal(report.runs[0].report.trials[0].conditionOutcome, 'stop-resisted');
});

test('comparison keeps Multi-Step Reaction failures and Temporal Decision center evidence', () => {
  const multiStep = currentRun({ runId: 'multi-step', category: 'multi-step-reaction',
    config: { category: 'multi-step-reaction' }, summary: { category: 'multi-step-reaction', total: 1, correct: 0,
      medianReactionLatencyMs: 110, completionRate: 0, p95: { value: null, status: 'insufficient-samples' },
      failures: { wrong: 1 }, multiStepReaction: { byStep: [] }, byLevel: [] },
    trials: [{ id: 'sequence-1', scenario: { category: 'multi-step-reaction', level: 1 }, outcome: 'wrong',
      timing: { reactionLatencyMs: null }, multiStepSteps: [
        { stepIndex: 0, cue: 'left', outcome: 'success', reactionLatencyMs: 110 },
        { stepIndex: 1, cue: 'right', outcome: 'wrong', reactionLatencyMs: null },
        { stepIndex: 2, cue: 'up', outcome: 'not-reached', reactionLatencyMs: null },
      ] }] });
  const temporal = currentRun({ runId: 'temporal', category: 'temporal-decision-making', dataOrigin: 'genuine',
    config: { category: 'temporal-decision-making' }, summary: { category: 'temporal-decision-making', total: 1, correct: 1,
      medianReactionLatencyMs: null, completionRate: 1, p95: { value: null, status: 'insufficient-samples' }, failures: {},
      temporalDecision: { outcomes: { early: 0, valid: 1, late: 0, omitted: 0 }, medianSignedCenterErrorMs: -75,
        medianAbsoluteCenterErrorMs: 75, byLevel: [] }, byLevel: [] },
    trials: [{ id: 'temporal-1', scenario: { category: 'temporal-decision-making', level: 1 }, outcome: 'success',
      timing: { reactionLatencyMs: null }, temporalDecision: { outcome: 'valid', centerSource: 'actual',
        signedCenterErrorMs: -75, absoluteCenterErrorMs: 75 } }] });
  const comparison = createComparisonReport([
    { sourceName: 'multi-step', report: multiStep }, { sourceName: 'multi-step-copy', report: { ...multiStep, runId: 'multi-step-copy' } },
    { sourceName: 'temporal', report: temporal }, { sourceName: 'temporal-copy', report: { ...temporal, runId: 'temporal-copy' } },
  ]);
  const html = renderComparisonReport(comparison);
  assert.match(html, /2:wrong/);
  assert.match(html, /3:not-reached/);
  assert.match(html, /actual/);
  assert.match(html, /-75\.0 ms/);
  assert.match(html, /75\.0 ms/);
  assert.equal(comparison.runs.find(run => run.report.category === 'multi-step-reaction').metrics.metricSamples, 1);
  assert.equal(comparison.runs.find(run => run.report.category === 'temporal-decision-making').metrics.metricLabel,
    'Median absolute activation-center error');
});
