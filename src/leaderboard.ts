import { isDeepStrictEqual } from 'node:util';
import { mkdir, open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { groupComparisonReports } from './comparison.js';
import type { ComparisonMetrics, ComparisonProfile, LoadedComparisonRun } from './comparison.js';
import { createPlan, defaultFullProfileConfigs, taskRegistry, validateConfig } from './registry.js';
import type { TrialProfile } from './registry.js';
import { grade } from './grader.js';
import { matchesSeededPlan } from './plan-validation.js';
import { summarize, writeReport } from './reporter.js';
import type { RunReport } from './types.js';

export interface LeaderboardEntry {
  rank: number;
  profileId: string;
  resultPath: string;
  reportPath: string;
  metrics: ComparisonMetrics;
  report: RunReport;
}
export interface Leaderboard {
  schemaVersion: 1;
  createdAt: string;
  rules: string[];
  profiles: ComparisonProfile[];
  entries: LeaderboardEntry[];
}

/** Check saved evidence, not just a submitted summary or a claimed score. */
function checkEvidence(input: LoadedComparisonRun): asserts input is LoadedComparisonRun & { report: RunReport } {
  const report = input.report;
  const fail = (reason: string): never => { throw new Error(`${input.sourceName}: ${reason}`); };
  if (report.schemaVersion !== 2 || report.status !== 'complete' || report.dataOrigin !== 'genuine'
    || report.comparisonClass !== 'visual' || report.agent.access !== 'visual'
    || (report.agent.dataOrigin !== undefined && report.agent.dataOrigin !== 'genuine')) {
    fail('leaderboards require complete schema-2 genuine visual-agent runs; controls, fixtures, and partial runs belong in compare.');
  }
  if (report.schemaVersion !== 2) return;
  for (const key of ['model', 'tool', 'client', 'contextPolicy'] as const) {
    if (!report.agent[key]?.trim() || report.agent[key] === 'unspecified') fail(`missing setup metadata: ${key}.`);
  }
  if (!/^[a-f0-9]{40}$/i.test(report.benchmark.gitCommit ?? '') || report.benchmark.trackedChanges !== false) {
    fail('a clean, identified benchmark source revision is required.');
  }
  const config = validateConfig(report.config);
  const plan = createPlan(config);
  if (report.category !== config.category || report.plannedTrials !== plan.length || report.trials.length !== plan.length
    || !matchesSeededPlan(report.trials.map(trial => trial.scenario), plan)) {
    fail('recorded trials do not match the complete seeded plan.');
  }
  for (const trial of report.trials) {
    const result = grade(trial.events, trial.scenario);
    if (trial.id !== trial.scenario.id || !isDeepStrictEqual(result, {
      outcome: trial.outcome, reactionLatencyMs: trial.timing.reactionLatencyMs,
      ...(trial.conditionOutcome === undefined ? {} : { conditionOutcome: trial.conditionOutcome }),
      ...(trial.multiStepSteps === undefined ? {} : { multiStepSteps: trial.multiStepSteps }),
      ...(trial.temporalDecision === undefined ? {} : { temporalDecision: trial.temporalDecision }),
    })) fail(`trial ${trial.id} does not re-grade to its recorded outcome and timing.`);
    if (!trial.display || !Number.isFinite(trial.display.viewport.width) || trial.display.viewport.width <= 0
      || !Number.isFinite(trial.display.viewport.height) || trial.display.viewport.height <= 0
      || !Number.isFinite(trial.display.deviceScaleFactor) || trial.display.deviceScaleFactor <= 0 || !trial.display.userAgent) {
      fail(`trial ${trial.id} is missing its actual display settings.`);
    }
  }
  if (!isDeepStrictEqual(summarize(report.trials, report.category), report.summary)) {
    fail('summary does not match the recorded trial evidence.');
  }
}

export function createLeaderboard(inputs: LoadedComparisonRun[]): Leaderboard {
  for (const input of inputs) checkEvidence(input);
  const grouped = groupComparisonReports(inputs, true);
  const entries: LeaderboardEntry[] = [];
  for (const profile of grouped.profiles) {
    const runs = grouped.runs.filter(run => run.profileId === profile.id)
      .sort((a, b) => b.metrics.correct - a.metrics.correct || a.report.runId.localeCompare(b.report.runId));
    let rank = 1;
    for (const [index, run] of runs.entries()) {
      if (index && run.metrics.correct !== runs[index - 1]!.metrics.correct) rank = index + 1;
      const folder = `runs/run-${String(entries.length + 1).padStart(3, '0')}`;
      entries.push({ rank, profileId: profile.id, metrics: run.metrics, report: run.report as RunReport,
        resultPath: `${folder}/results.json`, reportPath: `${folder}/report.html` });
    }
  }
  return { schemaVersion: 1, createdAt: grouped.createdAt, profiles: grouped.profiles, entries, rules: [
    'Each table ranks individual runs by correct / total within one compatible category profile. Equal accuracy shares a rank; latency never breaks ties. Every supplied run is shown, without selecting a best attempt or pooling repetitions.',
    'Category, seed, full configuration, source revision, benchmark/Playwright version, access class, and actual browser/display/input profile must match. Different profiles get separate tables.',
    'Only complete, declared genuine schema-2 visual-agent runs with setup metadata and a clean source revision are eligible. Seeded plans, event grades, and summaries are checked locally; this is evidence consistency, not independent authentication of the participant.',
    'Scores describe the complete model, client, browser tool, context policy, and runner setup. A single entry is a baseline, not a competitive ranking. Initial samples do not establish reliable model rankings or P95.',
    'No combined score or overall ranking is calculated. Software reaction timing includes the whole agent loop; internal model-request latency remains unknown unless separately measured.',
  ] };
}

/** Joint success rate for the six category exports explicitly selected by the operator. */
export function scoreAgentSuite(inputs: LoadedComparisonRun[], profile: TrialProfile = 'standard-30') {
  if (inputs.length !== Object.keys(taskRegistry).length) {
    throw new Error('Provide one completed genuine agent report for each of the six games.');
  }
  const board = createLeaderboard(inputs);
  const reference = board.entries[0]!.report;
  const configs = defaultFullProfileConfigs(reference.config.seed, profile);
  const games = configs.map(config => {
    const entry = board.entries.find(candidate => candidate.report.category === config.category);
    if (!entry) throw new Error(`Missing report for ${taskRegistry[config.category].title}.`);
    const report = entry.report;
    if (!matchesSeededPlan(report.trials.map(trial => trial.scenario), createPlan(config))) {
      throw new Error(`The ${config.category} report must match the ${profile} profile and shared seed.`);
    }
    if (!isDeepStrictEqual(report.agent, reference.agent) || !isDeepStrictEqual(report.benchmark, reference.benchmark)) {
      throw new Error('All six reports must share the same declared agent setup and benchmark revision.');
    }
    return { title: taskRegistry[config.category].title, correct: entry.metrics.correct, total: entry.metrics.total };
  });
  if (!board.profiles.every(item => isDeepStrictEqual(item.browserDisplay, board.profiles[0]!.browserDisplay))) {
    throw new Error('All six reports must use matching browser and display settings.');
  }
  const correct = games.reduce((sum, game) => sum + game.correct, 0);
  const total = games.reduce((sum, game) => sum + game.total, 0);
  return { profile, score: 100 * correct / total, correct, total, games };
}

const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]!);
const ms = (value: number | null): string => value === null ? 'Unavailable' : `${value.toFixed(1)} ms`;
const score = (entry: LeaderboardEntry): string => `${entry.metrics.correct} / ${entry.metrics.total} (${(entry.metrics.accuracy! * 100).toFixed(1)}%)`;
function breakdown(report: RunReport): string {
  if (report.category === 'inhibitory-control') return report.summary.inhibitoryControl!.byCondition
    .map(row => `${row.condition}: ${row.correct}/${row.total}`).join(' · ');
  const outcomes = report.category === 'temporal-decision-making' ? report.summary.temporalDecision!.outcomes : report.summary.failures;
  return Object.entries(outcomes).filter(([, count]) => count).map(([outcome, count]) => `${count} ${outcome}`).join(' · ') || 'No failures';
}
function timingNote(category: RunReport['category']): string {
  if (category === 'temporal-decision-making') return 'Median absolute center error across all registered clicks, including early and late failures. Omissions have no timing sample.';
  if (category === 'multi-step-reaction') return 'Median latency of successful individual cues, including cues in sequences that later failed. Accuracy counts complete sequences.';
  if (category === 'inhibitory-control') return 'Median successful go-response latency. Correct no-go and delayed-stop withholding has no click latency; inspect each condition separately.';
  return 'Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.';
}

export function renderLeaderboard(board: Leaderboard): string {
  const navigation = board.profiles.map(profile => `<a href="#${escape(profile.id)}">${escape(taskRegistry[profile.category].title)}</a>`).join('');
  const sections = board.profiles.map(profile => {
    const entries = board.entries.filter(entry => entry.profileId === profile.id);
    const rows = entries.map(entry => `<tr><td data-label="Position">${entries.length === 1 ? 'Baseline' : entry.rank}</td><th scope="row" data-label="Setup">${escape(entry.report.agent.model)}<span>${escape(entry.report.agent.client)}</span></th><td data-label="Correct / total"><strong>${score(entry)}</strong><span class="breakdown">${escape(breakdown(entry.report))}</span></td><td data-label="Timing">${ms(entry.metrics.metricValueMs)}<span>n = ${entry.metrics.metricSamples}</span></td><td data-label="Evidence"><a href="${entry.reportPath}">Trial report</a><br><a href="${entry.resultPath}">Results JSON</a></td></tr>`).join('');
    const evidence = entries.map(entry => {
      const report = entry.report;
      return `<details><summary>${escape(report.agent.model)}: outcomes and full setup</summary><p>${escape(breakdown(report))}</p><dl><dt>Agent</dt><dd>${escape(report.agent.name)}</dd><dt>Browser tool</dt><dd>${escape(report.agent.tool)}</dd><dt>Context</dt><dd>${escape(report.agent.contextPolicy)}</dd><dt>Runner</dt><dd>${escape(`${report.environment.platform} ${report.environment.architecture} · ${report.environment.cpu}`)}</dd><dt>Recorded</dt><dd>${escape(report.createdAt)} · run ${escape(report.runId)}</dd></dl><p>By level: ${report.summary.byLevel.map(row => `L${row.level}: ${row.correct}/${row.total}`).join(' · ')}. P95: insufficient samples.</p></details>`;
    }).join('');
    return `<section id="${profile.id}" aria-labelledby="${profile.id}-title"><h2 id="${profile.id}-title">${escape(taskRegistry[profile.category].title)}</h2><p class="meta">${entries.length === 1 ? 'One recorded baseline' : `${entries.length} recorded runs`} · seed ${escape(profile.config.seed)} · ${escape(profile.id)}</p><table><caption>${escape(timingNote(profile.category))}</caption><thead><tr><th>Position</th><th>Model / client</th><th>Correct / total</th><th>${profile.category === 'temporal-decision-making' ? 'Median error' : 'Median latency'}</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table>${evidence}<details><summary>Shared task, source, and display profile</summary><pre>${escape(JSON.stringify({ config: profile.config, benchmark: profile.benchmark, browserDisplay: profile.browserDisplay }, null, 2))}</pre></details></section>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ReactBench leaderboard</title><style>
*{box-sizing:border-box}html{scroll-padding-top:24px}body{margin:0;background:#f5f6f8;color:#20252e;font:15px/1.6 'Avenir Next','Segoe UI',sans-serif}main{max-width:1120px;margin:48px auto;padding:0 40px}h1{font-size:36px;line-height:1.15;letter-spacing:-.03em;margin:0 0 18px}h2{font-size:24px;line-height:1.25;margin:0 0 8px}h3{font-size:18px;margin-top:28px}p{max-width:74ch}a{color:#245b8b;text-underline-offset:3px}a:hover{text-decoration-thickness:2px}a:focus-visible,summary:focus-visible{outline:3px solid #216eab;outline-offset:4px;border-radius:3px}::selection{background:#344a62;color:white}nav{display:flex;flex-wrap:wrap;gap:8px 22px;margin:26px 0 36px}section{background:#fff;border:1px solid #dce0e5;border-radius:12px;padding:26px;margin:24px 0 32px;scroll-margin-top:24px}.meta,caption{color:#53606e}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}caption{text-align:left;caption-side:bottom;font-size:13px;padding:14px 0 4px;max-width:74ch}th,td{text-align:left;vertical-align:top;padding:15px 10px;border-bottom:1px solid #dce0e5}thead th{font-size:12px}tbody th{font-size:15px}td span,th span{display:block;font-size:12px;font-weight:400;color:#53606e}.breakdown{max-width:28ch;overflow-wrap:anywhere}details{margin-top:18px}summary{cursor:pointer;font-weight:600;min-height:32px}summary:hover{color:#245b8b}dl{display:grid;grid-template-columns:100px 1fr;gap:8px 16px}dt{font-weight:600}dd{margin:0;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}footer{margin-top:40px;font-size:13px;color:#53606e}li{max-width:74ch;margin-bottom:10px}
@media(max-width:650px){main{margin:30px auto;padding:0 16px}h1{font-size:29px}section{padding:20px 16px}h2{font-size:22px}thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}tbody,tr{display:block}tbody th,tbody td{display:grid;grid-template-columns:minmax(95px,36%) 1fr;gap:8px;padding:10px 0;border:0;font-size:14px}tbody th::before,tbody td::before{content:attr(data-label);font-size:12px;font-weight:400;color:#53606e}tbody td span,tbody th span{grid-column:2}tr{padding:8px 0;border-bottom:1px solid #dce0e5}td a{grid-column:2}td br{display:none}dl{grid-template-columns:1fr;gap:3px}dd{margin-bottom:12px}nav{gap:10px 18px}}
</style></head><body><main><h1>ReactBench leaderboard</h1><p>Recorded visual-agent results, one game at a time. Open a trial report to inspect levels, failures, and browser event traces, or download the scored results.</p><p><strong>${board.entries.length} category runs · ${board.entries.reduce((n, entry) => n + entry.metrics.total, 0)} recorded trials.</strong> ${board.profiles.every(profile => profile.runIds.length === 1) ? 'Each profile currently has one baseline. There is no head-to-head comparison yet.' : 'Only matching profiles share a table.'}</p><p><a href="leaderboard.json">Download leaderboard data</a> · <a href="leaderboard.md">Read as Markdown</a></p><nav aria-label="Jump to a game">${navigation}</nav>${sections}<h2>How to read these results</h2><ul>${board.rules.map(rule => `<li>${escape(rule)}</li>`).join('')}</ul><footer>Generated ${escape(board.createdAt)}. This page works offline and uses no external assets.</footer></main></body></html>`;
}

export function renderLeaderboardMarkdown(board: Leaderboard): string {
  const text = (value: string): string => value.replace(/[\r\n]/g, ' ').replace(/[\\`*_{}\[\]<>|]/g, '\\$&');
  return `# ReactBench leaderboard\n\nRecorded visual-agent results. Tables rank individual runs only within matching profiles. A single entry is a baseline; it does not establish a competitive model ranking.\n\n[Open the offline HTML leaderboard](leaderboard.html) · [Machine-readable leaderboard](leaderboard.json)\n\n` + board.profiles.map(profile => {
    const entries = board.entries.filter(entry => entry.profileId === profile.id);
    return `## ${taskRegistry[profile.category].title}\n\nSeed: ${text(String(profile.config.seed))} · ${profile.id}\n\n| Position | Model / client | Correct / total | Timing median (samples) | Evidence |\n| --- | --- | ---: | --- | --- |\n` + entries.map(entry => `| ${entries.length === 1 ? 'Baseline' : entry.rank} | ${text(`${entry.report.agent.model} / ${entry.report.agent.client}`)} | ${score(entry)} | ${ms(entry.metrics.metricValueMs)} (n=${entry.metrics.metricSamples}) | [Report](${entry.reportPath}) · [JSON](${entry.resultPath}) |`).join('\n')
      + `\n\n${timingNote(profile.category)}\n\n` + entries.map(entry => `${text(String(entry.report.agent.model))}: ${text(breakdown(entry.report))}. [Full setup and trial evidence](${entry.reportPath}).`).join('\n\n') + '\n\n';
  }).join('') + `## Reading rules\n\n${board.rules.map(rule => `- ${rule}`).join('\n')}\n`;
}

/** Keep the index compact; complete traces live in the linked run exports. */
export function leaderboardData(board: Leaderboard) {
  return { schemaVersion: board.schemaVersion, createdAt: board.createdAt, rules: board.rules, profiles: board.profiles,
    entries: board.entries.map(({ report, ...entry }) => ({ ...entry, runId: report.runId, createdAt: report.createdAt,
      category: report.category, agent: report.agent, environment: report.environment, summary: report.summary })) };
}

/** Reserve a new directory so an existing leaderboard is never overwritten. */
export async function writeLeaderboard(board: Leaderboard, outputDir: string): Promise<void> {
  await mkdir(join(outputDir, '..'), { recursive: true });
  await mkdir(outputDir);
  try {
    for (const entry of board.entries) {
      await writeReport(entry.report, join(outputDir, entry.resultPath, '..'));
    }
    await writeNew(join(outputDir, 'leaderboard.json'), JSON.stringify(leaderboardData(board), null, 2) + '\n');
    await writeNew(join(outputDir, 'leaderboard.html'), renderLeaderboard(board));
    await writeNew(join(outputDir, 'leaderboard.md'), renderLeaderboardMarkdown(board));
  } catch (error) {
    await rm(outputDir, { recursive: true, force: true });
    throw error;
  }
}
async function writeNew(file: string, content: string): Promise<void> {
  const handle = await open(file, 'wx');
  try { await handle.writeFile(content); } finally { await handle.close(); }
}
