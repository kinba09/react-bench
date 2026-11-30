import { basename, dirname, join, resolve } from 'node:path';
import { mkdir, open, readFile, rm, stat } from 'node:fs/promises';
import { taskRegistry } from './registry.js';
import type { Category, RunReport, TrialResult } from './types.js';

interface HistoricalSamplerTrial {
  id: string;
  scenario: { category: 'visual-reaction'; level: number; condition?: string };
  outcome: string;
  conditionOutcome?: string;
  observations?: unknown[];
  multiStepSteps?: { stepIndex: number; cue: string; outcome: string; reactionLatencyMs: number | null }[];
  temporalDecision?: { outcome: string; signedCenterErrorMs: number | null; absoluteCenterErrorMs: number | null; centerSource?: string };
  timing: { reactionLatencyMs: number | null; measuredCaptureHz?: number | null; modelProcessingMs?: null };
}

interface HistoricalSamplerReport {
  schemaVersion: 1;
  runId: string;
  createdAt: string;
  category: 'visual-reaction';
  comparisonClass: 'control-only' | 'visual';
  agent: { name: string; model: string | null; access: 'privileged-oracle' | 'visual'; adapterVersion?: string | null; tool?: string; client?: string; contextPolicy?: string };
  config: { category: 'visual-reaction'; seed: string; levels: number[]; trialsPerLevel: number; screenshotsPerSecond: number; [key: string]: unknown };
  environment: { viewport: { width: number; height: number }; deviceScaleFactor: number; browser: string; browserVersion: string; headless: boolean; actionInterface: string; [key: string]: unknown };
  summary: { total: number; correct: number; medianReactionLatencyMs: number | null; p95?: { status?: string; value?: number | null }; failures?: Record<string, number>; byLevel?: unknown[] };
  trials: HistoricalSamplerTrial[];
  [key: string]: unknown;
}

type ComparisonInputReport = RunReport | HistoricalSamplerReport;
type DataOrigin = 'fixture' | 'genuine' | 'oracle' | 'unclassified-visual';

export interface LoadedComparisonRun {
  sourceName: string;
  report: ComparisonInputReport;
}

export interface ComparisonMetrics {
  correct: number;
  total: number;
  accuracy: number | null;
  metricLabel: string;
  metricValueMs: number | null;
  metricSamples: number;
  p95Status: string;
}

export interface ComparisonRun extends LoadedComparisonRun {
  profileId: string;
  dataOrigin: DataOrigin;
  metrics: ComparisonMetrics;
}

export interface ComparisonProfile {
  id: string;
  schemaVersion: 1 | 2;
  category: Category;
  comparisonClass: 'control-only' | 'visual';
  dataOrigin: DataOrigin;
  config: Record<string, unknown>;
  benchmark: Record<string, unknown>;
  browserDisplay: Record<string, unknown>;
  runIds: string[];
}

export interface ComparisonReport {
  schemaVersion: 1;
  createdAt: string;
  profileRule: string[];
  runs: ComparisonRun[];
  profiles: ComparisonProfile[];
}

const categories = new Set(Object.keys(taskRegistry));
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value)
  && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function validateCommon(value: Record<string, unknown>, sourceName: string): void {
  if (!nonempty(value.runId)) throw new Error(`${sourceName}: report is missing runId.`);
  if (!nonempty(value.createdAt)) throw new Error(`${sourceName}: report is missing createdAt.`);
  if (!categories.has(String(value.category))) throw new Error(`${sourceName}: unsupported category.`);
  if (value.comparisonClass !== 'visual' && value.comparisonClass !== 'control-only') {
    throw new Error(`${sourceName}: comparisonClass must be visual or control-only.`);
  }
  if (!isRecord(value.agent) || !nonempty(value.agent.name) || (value.agent.access !== 'visual' && value.agent.access !== 'privileged-oracle')) {
    throw new Error(`${sourceName}: report has invalid agent metadata.`);
  }
  if (!isRecord(value.config) || value.config.category !== value.category || !nonempty(value.config.seed)) {
    throw new Error(`${sourceName}: report has invalid category/configuration metadata.`);
  }
  if (!isRecord(value.environment)) throw new Error(`${sourceName}: report is missing environment metadata.`);
  if (!isRecord(value.summary) || !finite(value.summary.total) || !finite(value.summary.correct)
    || !Array.isArray(value.trials) || value.summary.total !== value.trials.length) {
    throw new Error(`${sourceName}: summary totals do not match the recorded trial array.`);
  }
  for (const [index, trial] of value.trials.entries()) {
    if (!isRecord(trial) || !nonempty(trial.id) || !isRecord(trial.scenario) || trial.scenario.category !== value.category) {
      throw new Error(`${sourceName}: trial ${index + 1} has invalid category/trial metadata.`);
    }
  }
}

function validateReport(value: unknown, sourceName: string): ComparisonInputReport {
  if (!isRecord(value)) throw new Error(`${sourceName}: result file must contain a JSON object.`);
  if (value.schemaVersion === 2) {
    validateCommon(value, sourceName);
    if (value.status !== 'complete' && value.status !== 'cancelled') throw new Error(`${sourceName}: invalid run status.`);
    if (!isRecord(value.benchmark) || !nonempty(value.benchmark.version) || !nonempty(value.benchmark.playwrightVersion)) {
      throw new Error(`${sourceName}: report has invalid benchmark provenance.`);
    }
    if (!isRecord(value.summary) || value.summary.category !== value.category) {
      throw new Error(`${sourceName}: summary category does not match the run category.`);
    }
    if (value.dataOrigin !== undefined && !['fixture', 'genuine', 'oracle', 'unclassified-visual'].includes(String(value.dataOrigin))) {
      throw new Error(`${sourceName}: invalid dataOrigin label.`);
    }
    return value as unknown as RunReport;
  }
  if (value.schemaVersion === 1) {
    validateCommon(value, sourceName);
    if (value.category !== 'visual-reaction' || !isRecord(value.config) || !finite(value.config.screenshotsPerSecond)
      || Number(value.config.screenshotsPerSecond) <= 0) {
      throw new Error(`${sourceName}: schema-1 sampler reports need their original screenshotsPerSecond configuration.`);
    }
    if (!isRecord(value.summary) || !finite(value.summary.medianReactionLatencyMs) && value.summary.medianReactionLatencyMs !== null) {
      throw new Error(`${sourceName}: schema-1 report has invalid reaction summary.`);
    }
    if (!Array.isArray(value.trials) || value.trials.some(trial => !isRecord(trial)
      || !Array.isArray(trial.observations) || !isRecord(trial.timing)
      || (!finite(trial.timing.measuredCaptureHz) && trial.timing.measuredCaptureHz !== null))) {
      throw new Error(`${sourceName}: schema-1 report is missing its original sampler evidence.`);
    }
    return value as unknown as HistoricalSamplerReport;
  }
  throw new Error(`${sourceName}: unsupported report schema ${String(value.schemaVersion)}; accepted schemas are 1 (historical sampler) and 2 (native browser events).`);
}

export async function loadComparisonReports(inputs: string[]): Promise<LoadedComparisonRun[]> {
  const loaded: LoadedComparisonRun[] = [];
  for (const input of inputs) {
    const absolute = resolve(input);
    let file = absolute;
    try { if ((await stat(absolute)).isDirectory()) file = join(absolute, 'results.json'); }
    catch (error) { throw new Error(`Cannot access comparison input ${input}: ${error instanceof Error ? error.message : String(error)}`); }
    let parsed: unknown;
    try { parsed = JSON.parse(await readFile(file, 'utf8')); }
    catch (error) { throw new Error(`Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`); }
    const sourceName = basename(dirname(file)) || basename(file);
    loaded.push({ sourceName, report: validateReport(parsed, sourceName) });
  }
  return loaded;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isRecord(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

function originFor(report: ComparisonInputReport): DataOrigin {
  if (report.comparisonClass === 'control-only') return 'oracle';
  if (report.schemaVersion === 1) return 'unclassified-visual';
  return report.dataOrigin === 'fixture' || report.dataOrigin === 'genuine' ? report.dataOrigin : 'unclassified-visual';
}

function displayProfile(report: ComparisonInputReport): Record<string, unknown> {
  const environment = report.environment;
  if (report.schemaVersion === 1) return {
    viewport: environment.viewport,
    deviceScaleFactor: environment.deviceScaleFactor,
    browser: environment.browser,
    browserVersion: environment.browserVersion,
    headless: environment.headless,
    actionInterface: environment.actionInterface,
    configuredCaptureRateHz: report.config.screenshotsPerSecond,
  };
  const perTrial = [...new Map(report.trials.flatMap(trial => trial.display ? [[stableStringify({
    viewport: trial.display.viewport, deviceScaleFactor: trial.display.deviceScaleFactor, userAgent: trial.display.userAgent,
  }), { viewport: trial.display.viewport, deviceScaleFactor: trial.display.deviceScaleFactor, userAgent: trial.display.userAgent } as Record<string, unknown>]] : [])).entries()]
    .sort(([left], [right]) => left.localeCompare(right)).map(([, profile]) => profile);
  return { viewport: environment.viewport, deviceScaleFactor: environment.deviceScaleFactor,
    browser: environment.browser, browserVersion: environment.browserVersion, headless: environment.headless,
    actionInterface: environment.actionInterface, perTrialDisplays: perTrial };
}

function benchmarkProfile(report: ComparisonInputReport, includeSourceRevision = false): Record<string, unknown> {
  if (report.schemaVersion === 1) return { schemaVersion: 1, measurement: 'historical-sampler', configuredCaptureRateHz: report.config.screenshotsPerSecond };
  return { schemaVersion: 2, name: report.benchmark.name, version: report.benchmark.version,
    playwrightVersion: report.benchmark.playwrightVersion,
    ...(includeSourceRevision ? { gitCommit: report.benchmark.gitCommit, trackedChanges: report.benchmark.trackedChanges } : {}) };
}

function metricFor(report: ComparisonInputReport): ComparisonMetrics {
  const { summary, trials } = report;
  let metricLabel = 'Median successful response latency';
  let metricValueMs = summary.medianReactionLatencyMs;
  let metricSamples = trials.filter(trial => trial.timing.reactionLatencyMs !== null).length;
  if (report.category === 'temporal-decision-making' && report.schemaVersion === 2) {
    metricLabel = 'Median absolute activation-center error';
    metricValueMs = report.summary.temporalDecision?.medianAbsoluteCenterErrorMs ?? null;
    metricSamples = report.trials.filter(trial => trial.temporalDecision?.absoluteCenterErrorMs !== null
      && trial.temporalDecision?.absoluteCenterErrorMs !== undefined).length;
  } else if (report.category === 'multi-step-reaction' && report.schemaVersion === 2) {
    metricLabel = 'Median successful cue-response latency';
    metricSamples = report.trials.flatMap(trial => trial.multiStepSteps ?? [])
      .filter(step => step.reactionLatencyMs !== null).length;
  }
  const total = summary.total;
  return { correct: summary.correct, total, accuracy: total ? summary.correct / total : null,
    metricLabel, metricValueMs, metricSamples,
    p95Status: summary.p95?.status === 'insufficient-samples' ? 'insufficient-samples' : 'unavailable' };
}

function comparisonKey(report: ComparisonInputReport, origin: DataOrigin, includeSourceRevision: boolean): string {
  return stableStringify({ schemaVersion: report.schemaVersion, category: report.category,
    comparisonClass: report.comparisonClass, dataOrigin: origin, config: report.config,
    benchmark: benchmarkProfile(report, includeSourceRevision), browserDisplay: displayProfile(report) });
}

function profileLabel(profile: Omit<ComparisonProfile, 'id' | 'runIds'>): string {
  const seed = typeof profile.config.seed === 'string' ? profile.config.seed : 'unknown seed';
  const legacyCapture = profile.schemaVersion === 1 && finite(profile.config.screenshotsPerSecond)
    ? ` · historical sampler ${profile.config.screenshotsPerSecond} screenshots/s` : '';
  return `${taskRegistry[profile.category].title} · seed ${seed} · ${profile.dataOrigin}${legacyCapture}`;
}

export function createComparisonReport(inputs: LoadedComparisonRun[]): ComparisonReport {
  if (inputs.length < 2) throw new Error('A comparison needs at least two run reports.');
  return groupComparisonReports(inputs);
}

/** Shared compatibility rules for comparisons and per-category leaderboards. */
export function groupComparisonReports(inputs: LoadedComparisonRun[], includeSourceRevision = false): ComparisonReport {
  if (!inputs.length) throw new Error('Provide at least one run report.');
  const seenRunIds = new Set<string>();
  for (const input of inputs) {
    if (seenRunIds.has(input.report.runId)) throw new Error(`Run ${input.report.runId} was supplied more than once.`);
    seenRunIds.add(input.report.runId);
  }
  const profileByKey = new Map<string, ComparisonProfile>();
  const runs: ComparisonRun[] = [];
  for (const input of inputs) {
    const { report } = input;
    const dataOrigin = originFor(report);
    const key = comparisonKey(report, dataOrigin, includeSourceRevision);
    let profile = profileByKey.get(key);
    if (!profile) {
      const id = `profile-${String(profileByKey.size + 1).padStart(2, '0')}`;
      profile = { id, schemaVersion: report.schemaVersion, category: report.category,
        comparisonClass: report.comparisonClass, dataOrigin,
        config: report.config as unknown as Record<string, unknown>,
        benchmark: benchmarkProfile(report, includeSourceRevision), browserDisplay: displayProfile(report), runIds: [] };
      profileByKey.set(key, profile);
    }
    profile.runIds.push(report.runId);
    runs.push({ ...input, profileId: profile.id, dataOrigin, metrics: metricFor(report) });
  }
  const profiles = [...profileByKey.values()];
  return { schemaVersion: 1, createdAt: new Date().toISOString(),
    profileRule: [
      'Runs share a profile only when schema, category, full configuration including seed, access class, data origin, benchmark/Playwright version, and actual browser/display/input profile match.',
      'Agent name, model, client, native tool, and context policy stay visible as the compared complete setup and do not merge or disappear.',
      'Mismatched profiles remain in separate sections. Oracle, fixture, genuine-agent, unclassified, and historical sampler data are not pooled.',
      'P95 remains unavailable/insufficient; no composite score or overall ranking is calculated.',
    ], runs, profiles };
}

const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]!);
const duration = (value: number | null): string => value === null ? 'Unavailable' : `${value.toFixed(1)} ms`;

function runName(run: ComparisonRun): string {
  const agent = run.report.agent;
  return [agent.name, agent.model, agent.client].filter(Boolean).join(' · ');
}

function displayText(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? 'Unavailable';
}

function renderPlot(profile: ComparisonProfile, runs: ComparisonRun[]): string {
  const plotted = runs.filter(run => run.metrics.accuracy !== null && run.metrics.metricValueMs !== null);
  if (!plotted.length) return '<p>No recorded click timing is available for a plot. Trial counts and failures remain in the table.</p>';
  const x0 = 70, y0 = 280, width = 650, height = 210, top = 35;
  const maxMs = Math.max(1, ...plotted.map(run => run.metrics.metricValueMs!)) * 1.1;
  const colors = ['#176b54', '#315bb5', '#a44d11', '#7b3f8c', '#167c9a', '#a1314b', '#586b20', '#595959'];
  const xTicks = [0, 25, 50, 75, 100].map(percent => {
    const x = x0 + width * percent / 100;
    return `<line x1="${x}" y1="${top}" x2="${x}" y2="${y0}" stroke="#e0e4ea"/><text x="${x}" y="${y0 + 23}" text-anchor="middle">${percent}%</text>`;
  }).join('');
  const yTicks = [0, maxMs / 2, maxMs].map(value => {
    const y = y0 - height * value / maxMs;
    return `<line x1="${x0}" y1="${y}" x2="${x0 + width}" y2="${y}" stroke="#e0e4ea"/><text x="${x0 - 10}" y="${y + 4}" text-anchor="end">${value.toFixed(0)}</text>`;
  }).join('');
  const points = plotted.map((run, index) => {
    const x = x0 + width * run.metrics.accuracy!;
    const y = y0 - height * run.metrics.metricValueMs! / maxMs;
    const label = runName(run);
    const color = colors[index % colors.length]!;
    return `<circle cx="${x}" cy="${y}" r="7" fill="${color}"><title>${escape(label)} · ${run.metrics.correct}/${run.metrics.total} · ${escape(duration(run.metrics.metricValueMs))}</title></circle><text x="${x + 9}" y="${y - 8}" fill="${color}">${escape(run.report.agent.name)}</text>`;
  }).join('');
  const label = `${runs[0]?.metrics.metricLabel ?? 'Timing metric'} (ms)`;
  return `<div class="plot-scroll"><svg viewBox="0 0 800 350" role="img" aria-label="Accuracy versus ${escape(label)} for ${escape(profile.id)}">${xTicks}${yTicks}<line x1="${x0}" y1="${top}" x2="${x0}" y2="${y0}" stroke="#566273"/><line x1="${x0}" y1="${y0}" x2="${x0 + width}" y2="${y0}" stroke="#566273"/>${points}<text x="${x0 + width / 2}" y="${y0 + 52}" text-anchor="middle">Accuracy (correct / recorded trials)</text><text transform="translate(18 ${top + height / 2}) rotate(-90)" text-anchor="middle">${escape(label)}</text></svg></div><p>Lower timing values are better. In Temporal Decision-Making, the vertical metric is timing error, not reaction latency.</p>`;
}

function failureLabel(report: ComparisonInputReport): string {
  if (report.schemaVersion === 1) return JSON.stringify(report.summary.failures ?? {});
  if (report.category === 'temporal-decision-making') return JSON.stringify(report.summary.temporalDecision?.outcomes ?? report.summary.failures);
  if (report.category === 'inhibitory-control') return JSON.stringify(report.summary.inhibitoryControl?.outcomes ?? report.summary.failures);
  return JSON.stringify(report.summary.failures);
}

function trialRows(run: ComparisonRun): string {
  const historical = run.report.schemaVersion === 1;
  return run.report.trials.map(trial => {
    const temporal = historical ? (trial as HistoricalSamplerTrial).temporalDecision : (trial as TrialResult).temporalDecision;
    const stepEvidence = historical ? (trial as HistoricalSamplerTrial).multiStepSteps : (trial as TrialResult).multiStepSteps;
    const steps = stepEvidence?.map(step => `${step.stepIndex + 1}:${step.outcome} (${duration(step.reactionLatencyMs)})`).join('; ') ?? '';
    const captureRate = historical ? (trial as HistoricalSamplerTrial).timing.measuredCaptureHz ?? null : null;
    const capture = run.report.schemaVersion === 1
      ? `${(trial as HistoricalSamplerTrial).observations?.length ?? 0} observations · ${captureRate === null ? 'rate unavailable' : `${captureRate.toFixed(1)} Hz`}` : 'Not required';
    const condition = trial.scenario.category === 'inhibitory-control' ? trial.scenario.condition : '—';
    const result = trial.conditionOutcome ?? temporal?.outcome ?? trial.outcome;
    return `<tr><td>${escape(run.report.agent.name)}</td><td>${escape(trial.id)}</td><td>${trial.scenario.level}</td><td>${escape(condition)}</td><td>${escape(result)}</td><td>${duration(trial.timing.reactionLatencyMs)}</td><td>${escape(temporal?.centerSource ?? '—')}</td><td>${duration(temporal?.signedCenterErrorMs ?? null)}</td><td>${duration(temporal?.absoluteCenterErrorMs ?? null)}</td><td>${escape(steps || '—')}</td><td>${escape(capture)}</td></tr>`;
  }).join('');
}

function setupRows(run: ComparisonRun): string {
  const report = run.report;
  const profile = displayProfile(report);
  const host = report.environment;
  const benchmark = report.schemaVersion === 1 ? 'Historical schema 1 · screenshot sampler'
    : `${report.benchmark.version} · Playwright ${report.benchmark.playwrightVersion}`;
  const status = report.schemaVersion === 1 ? 'Historical · status unavailable' : report.status;
  const p95 = run.metrics.p95Status === 'insufficient-samples' ? 'Insufficient samples' : 'Unavailable';
  return `<tr><td>${escape(runName(run))}</td><td>${escape(run.dataOrigin)}</td><td>${escape(status)}</td><td>${run.metrics.correct} / ${run.metrics.total}${run.metrics.total ? ` (${(run.metrics.accuracy! * 100).toFixed(1)}%)` : ' (no recorded trials)'}</td><td>${escape(run.metrics.metricLabel)}: ${duration(run.metrics.metricValueMs)} (n=${run.metrics.metricSamples})</td><td>${escape(p95)}</td><td>${escape(report.agent.tool ?? 'Unavailable')}</td><td>${escape(report.agent.contextPolicy ?? 'Unavailable')}</td><td>${escape(displayText(profile))}</td><td>${escape(report.agent.adapterVersion ?? 'Unavailable')}</td><td>${escape(benchmark)}</td><td>${escape(`${host.platform ?? 'Unavailable'} / ${host.architecture ?? 'Unavailable'} · ${host.cpu ?? 'Unavailable'}`)}</td><td>${escape(report.schemaVersion === 2 ? report.benchmark.gitCommit ?? 'Unavailable' : 'Historical revision unavailable')}</td></tr>`;
}

function renderProfile(profile: ComparisonProfile, runs: ComparisonRun[]): string {
  const title = profileLabel(profile);
  const historicalNote = profile.schemaVersion === 1
    ? `<p class="notice">Historical schema 1 sampler data. Configured capture rate: ${escape(profile.config.screenshotsPerSecond)} screenshots/s. Achieved per-trial rates and observation counts are retained below. This profile is not pooled with schema 2 native-event reports.</p>` : '';
  const comparisonNote = runs.length < 2 ? '<p>Only one run matches this profile; it is shown without pooling it with other profiles.</p>'
    : '<p>Setup differences below are part of the complete agent setup. No overall score or rank is calculated.</p>';
  const setupTable = `<div class="scroll"><table><thead><tr><th>Agent / model / client</th><th>Origin</th><th>Status</th><th>Correct / recorded</th><th>Timing metric and sample count</th><th>P95</th><th>Native browser/computer tool</th><th>Context policy</th><th>Actual display/browser profile</th><th>Adapter</th><th>Benchmark / Playwright</th><th>Runner host</th><th>Source revision</th></tr></thead><tbody>${runs.map(setupRows).join('')}</tbody></table></div>`;
  const failureTable = `<div class="scroll"><table><thead><tr><th>Agent</th><th>Run</th><th>Category failure/condition outcomes</th></tr></thead><tbody>${runs.map(run => `<tr><td>${escape(runName(run))}</td><td>${escape(run.report.runId)}</td><td><code>${escape(failureLabel(run.report))}</code></td></tr>`).join('')}</tbody></table></div>`;
  const trials = `<details><summary>Individual trial evidence (${runs.reduce((count, run) => count + run.report.trials.length, 0)} recorded)</summary><div class="scroll"><table><thead><tr><th>Agent</th><th>Trial</th><th>Level</th><th>Condition</th><th>Outcome</th><th>Reaction latency</th><th>Center source</th><th>Signed center error</th><th>Absolute center error</th><th>Per-step outcomes / latencies</th><th>Historical sampler evidence</th></tr></thead><tbody>${runs.map(trialRows).join('')}</tbody></table></div><p>Exact event traces, metadata, and full step/condition evidence remain in <code>comparison.json</code>. Current reports have no required screenshot records; historical schema 1 rows retain their original observation counts and measured capture rates.</p></details>`;
  return `<section class="profile"><h2>${escape(profile.id)} · ${escape(title)}</h2><p><strong>${escape(taskRegistry[profile.category].title)}</strong> · ${escape(profile.comparisonClass)} · schema ${profile.schemaVersion} · ${runs.length} run${runs.length === 1 ? '' : 's'}</p>${historicalNote}${comparisonNote}${renderPlot(profile, runs)}${setupTable}<h3>Failure and condition breakdown</h3>${failureTable}${trials}<details><summary>Shared configuration and profile rule</summary><pre>${escape(displayText({ config: profile.config, benchmark: profile.benchmark, browserDisplay: profile.browserDisplay }))}</pre></details></section>`;
}

export function renderComparisonReport(comparison: ComparisonReport): string {
  const groups = comparison.profiles.map(profile => renderProfile(profile, comparison.runs.filter(run => run.profileId === profile.id))).join('');
  const originCounts = Object.fromEntries((['genuine', 'fixture', 'oracle', 'unclassified-visual'] as const)
    .map(origin => [origin, comparison.runs.filter(run => run.dataOrigin === origin).length]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ReactBench · Offline run comparison</title><style>
body{font:15px/1.6 system-ui,sans-serif;color:#20252e;background:#f5f6f8;max-width:1280px;margin:40px auto;padding:0 22px}h1{font-size:32px;letter-spacing:-.03em}h2{margin-top:38px;font-size:21px}.profile{background:#fff;margin:30px 0;padding:18px 22px;border:1px solid #dce0e5;border-radius:10px}.notice{padding:12px;background:#fff0d2;border-left:4px solid #a15a00}.scroll,.plot-scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid #dce0e5}th{font-size:12px}td{font-size:13px}code,pre{overflow-wrap:anywhere;white-space:pre-wrap}pre{max-width:1050px}details{margin:18px 0}summary{cursor:pointer;font-weight:650}.plot-scroll svg{width:100%;min-width:690px;max-height:390px;font:12px system-ui,sans-serif}.profile table{margin:12px 0}.rules{background:#fff;padding:16px 22px;border:1px solid #dce0e5;border-radius:8px}a{color:#245b8b}
</style></head><body><p>ReactBench / Offline reports</p><h1>Run comparison</h1><p class="notice">This report compares recorded task outcomes and software timing. It does not infer model reasoning time, create an overall score, or rank agent quality. P95 remains unavailable/insufficient for these initial profiles.</p><p>${comparison.runs.length} runs · ${comparison.profiles.length} distinct profiles · genuine ${originCounts.genuine} · fixture ${originCounts.fixture} · oracle ${originCounts.oracle} · unclassified visual ${originCounts['unclassified-visual']}.</p><p><a href="comparison.json">Machine-readable comparison data (JSON)</a></p><div class="rules"><h2>Compatibility rules</h2><ul>${comparison.profileRule.map(rule => `<li>${escape(rule)}</li>`).join('')}</ul></div>${groups}<footer><p>Generated ${escape(comparison.createdAt)} · Open this file locally; it has no server dependency.</p></footer></body></html>`;
}

export async function writeComparisonReport(comparison: ComparisonReport, outputDir: string): Promise<void> {
  await mkdir(outputDir, { recursive: true });
  const written: string[] = [];
  try {
    for (const [name, content] of [
      ['comparison.json', JSON.stringify(comparison, null, 2) + '\n'],
      ['comparison.html', renderComparisonReport(comparison)],
    ] as const) {
      const file = join(outputDir, name);
      const handle = await open(file, 'wx');
      written.push(file);
      try { await handle.writeFile(content); } finally { await handle.close(); }
    }
  } catch (error) {
    await Promise.all(written.map(file => rm(file, { force: true })));
    throw error;
  }
}
