import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defaultConfig, taskRegistry, validateConfig } from './registry.js';
import { runBenchmark } from './runner.js';
import { startServer } from './server.js';
import { startBrowserSession } from './session.js';
import { loadComparisonReports, createComparisonReport, writeComparisonReport } from './comparison.js';
import { runFullProfile } from './full-profile.js';
import { createLeaderboard, scoreAgentSuite, writeLeaderboard } from './leaderboard.js';
import { execFile } from 'node:child_process';

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    target: { type: 'string' }, config: { type: 'string' }, profile: { type: 'string' }, output: { type: 'string' }, seed: { type: 'string' },
    headed: { type: 'boolean', default: false }, port: { type: 'string' }, help: { type: 'boolean' },
    'no-open': { type: 'boolean', default: false }, agent: { type: 'string' }, model: { type: 'string' }, tool: { type: 'string' },
    client: { type: 'string' }, 'context-policy': { type: 'string' }, 'data-origin': { type: 'string' },
  } });
  const command = positionals[0];
  if (values.help || !command) {
    console.log('ReactBench\n\n  session [--config file.json] [--seed seed] [--output directory] [--port 4173] [--no-open] [--agent name] [--model name] [--tool name] [--client name/version] [--context-policy description] [--data-origin fixture|genuine]\n  run [--config file.json] [--profile standard-30|legacy-90] [--seed seed] [--output directory] [--headed]\n  compare [--output directory] results.json|run-directory results.json|run-directory [...]\n  score [--profile standard-30|legacy-90] [--target percent] <six run directories or results.json files>\n  leaderboard [--output new-directory] results.json|run-directory [...]\n  serve [--port 4173]\n\nRun uses the full 30-trial, six-category privileged offline control when --config is omitted. Pass --config to run one category. Session opens a scored browser task for an agent using its own tools. Neither mode captures screenshots. Compare groups compatible runs and preserves incompatible profiles separately.');
    return;
  }
  if (values.target !== undefined && command !== 'score') throw new Error('--target applies only to score.');
  if (command === 'score') {
    const profile = values.profile ?? 'standard-30';
    if (profile !== 'standard-30' && profile !== 'legacy-90') throw new Error('Choose standard-30 or legacy-90.');
    const target = values.target === undefined ? undefined : Number(values.target);
    if (target !== undefined && (!values.target?.trim() || !Number.isFinite(target) || target < 0 || target > 100)) {
      throw new Error('--target must be a percentage from 0 to 100.');
    }
    const result = scoreAgentSuite(await loadComparisonReports(positionals.slice(1)), profile);
    console.log(`ReactBench score (${profile}): ${result.score.toFixed(1)}/100 (${result.correct}/${result.total} trials passed)`);
    if (target !== undefined) console.log(`Target ${target}%: ${result.score >= target ? 'met' : 'below target'}`);
    for (const game of result.games) console.log(`${game.title}: ${game.correct}/${game.total}`);
    return;
  }
  if (values.profile !== undefined && (command !== 'run' || values.config !== undefined
    || !['standard-30', 'legacy-90'].includes(values.profile))) {
    throw new Error('--profile is standard-30 or legacy-90 and applies only to run without --config.');
  }
  if (command === 'leaderboard') {
    const inputs = positionals.slice(1);
    if (!inputs.length) throw new Error('leaderboard requires one or more results.json files or run directories.');
    const board = createLeaderboard(await loadComparisonReports(inputs));
    const outputDir = resolve(values.output ?? `results/leaderboard-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    await writeLeaderboard(board, outputDir);
    console.log(`Created ${board.profiles.length} category/profile tables from ${board.entries.length} runs.\nLeaderboard: ${outputDir}/leaderboard.html`);
    return;
  }
  if (command === 'compare') {
    const inputs = positionals.slice(1);
    if (inputs.length < 2) throw new Error('compare requires at least two results.json files or run directories.');
    const reports = await loadComparisonReports(inputs);
    const comparison = createComparisonReport(reports);
    const outputDir = resolve(values.output ?? `results/comparison-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    await writeComparisonReport(comparison, outputDir);
    console.log(`Compared ${comparison.runs.length} runs in ${comparison.profiles.length} separate profiles.\nResults: ${outputDir}`);
    return;
  }
  if (positionals.length !== 1) throw new Error('Provide one command: session, run, serve, compare, or leaderboard.');
  if (command === 'serve') {
    const port = Number(values.port ?? 4173);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('port must be an integer from 0 to 65535.');
    const server = await startServer(port);
    console.log(`ReactBench practice: ${server.url}`);
    const stop = () => { void server.close().then(() => process.exit(0)); };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    return;
  }
  if (command !== 'run' && command !== 'session') throw new Error(`Unknown command: ${command}`);
  if (command === 'run' && values.config === undefined) {
    const outputDir = resolve(values.output ?? `results/${new Date().toISOString().replace(/[:.]/g, '-')}`);
    const profile = await runFullProfile({ outputDir, seed: values.seed ?? defaultConfig.seed, headed: values.headed ?? false,
      trialProfile: values.profile === 'legacy-90' ? 'legacy-90' : 'standard-30',
      onProgress: event => {
        if (event.type === 'category-start') console.log(`[${event.index}/${event.total}] ${event.title}: running ${event.plannedTrials} trials.`);
        if (event.type === 'category-complete') console.log(`[${event.index}/${event.total}] ${event.title}: ${event.correct} / ${event.recordedTrials} correct.`);
        if (event.type === 'category-failed') console.error(`[${event.index}/${event.total}] ${event.title} failed: ${event.error}`);
      } });
    console.log(`Full offline profile ${profile.status}: ${profile.recordedTrials} / ${profile.plannedTrials} trials across six categories.\nReport: ${outputDir}/report.html`);
    if (profile.status !== 'complete') process.exitCode = 1;
    return;
  }
  const raw: unknown = values.config ? JSON.parse(await readFile(values.config, 'utf8'))
    : command === 'session' ? { ...defaultConfig, levels: [1], trialsPerLevel: 3 } : defaultConfig;
  const config = validateConfig(raw);
  if (values.seed !== undefined) config.seed = values.seed;
  const outputDir = resolve(values.output ?? `results/${new Date().toISOString().replace(/[:.]/g, '-')}`);
  if (command === 'session') {
    const dataOrigin = values['data-origin'];
    if (dataOrigin !== undefined && dataOrigin !== 'fixture' && dataOrigin !== 'genuine') {
      throw new Error('--data-origin must be fixture or genuine.');
    }
    const port = Number(values.port ?? 4173);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('port must be an integer from 0 to 65535.');
    const session = await startBrowserSession({ config, outputDir, port,
      agent: { name: values.agent ?? 'external-browser-agent', model: values.model ?? null, access: 'visual',
        ...(dataOrigin === undefined ? {} : { dataOrigin }),
        tool: values.tool ?? 'unspecified', client: values.client ?? 'unspecified',
        contextPolicy: values['context-policy'] ?? 'Managed by the external agent/operator; not reset by ReactBench.' } });
    const unit = config.category === 'inhibitory-control' && config.conditionSampling !== 'balanced'
      ? `repetition${config.trialsPerLevel === 1 ? '' : 's'} per condition per level`
      : `trial${config.trialsPerLevel === 1 ? '' : 's'} per level`;
    console.log(`ReactBench scored browser session: ${session.url}\n${config.trialsPerLevel} ${unit} · agent uses its own tools · no screenshot capture\nResults: ${outputDir}`);
    const stop = () => { void session.cancel().then(() => session.close()).then(() => process.exit(0)).catch(error => {
      console.error(`Could not save partial results: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
      void session.close();
    }); };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    if (!values['no-open']) {
      const executable = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'rundll32' : 'xdg-open';
      const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', session.url] : [session.url];
      execFile(executable, args, error => { if (error) console.log(`Open the session URL in your agent's browser: ${session.url}`); });
    }
    const report = await session.finished;
    console.log(`${report.status}: ${report.summary.correct} / ${report.trials.length} recorded trials correct.\nResults: ${outputDir}\nThe session remains available for downloads. Press Ctrl+C to stop.`);
    return;
  }
  console.log(`Running ${taskRegistry[config.category].title} · privileged oracle control · 1280 × 720 · scale 1`);
  const report = await runBenchmark({ config, outputDir, headed: values.headed ?? false });
  console.log(`${report.summary.correct} / ${report.summary.total} correct\nSuccessful-response median: ${report.summary.medianReactionLatencyMs?.toFixed(1) ?? 'unavailable'} ms\nP95: insufficient samples\nResults: ${outputDir}`);
}
main().catch((error: unknown) => {
  console.error(`ReactBench: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
