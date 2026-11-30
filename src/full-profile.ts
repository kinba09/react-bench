import { randomUUID } from 'node:crypto';
import { mkdir, open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createPlan, defaultConfig, defaultFullProfileConfigs, taskRegistry } from './registry.js';
import type { TrialProfile } from './registry.js';
import { runBenchmark } from './runner.js';
import type { BenchmarkConfig, Category, RunReport } from './types.js';

export interface FullProfileCategory {
  category: Category;
  title: string;
  status: 'complete' | 'failed' | 'not-run';
  reportPath: string;
  config: BenchmarkConfig;
  plannedTrials: number;
  recordedTrials: number;
  correct: number | null;
  runId: string | null;
  agent: RunReport['agent'] | null;
  environment: RunReport['environment'] | null;
  error?: string;
}

export interface FullProfileReport {
  schemaVersion: 1;
  profile: 'reactbench-full-offline';
  trialProfile: TrialProfile;
  runId: string;
  createdAt: string;
  seed: string;
  status: 'complete' | 'failed';
  plannedTrials: number;
  recordedTrials: number;
  categories: FullProfileCategory[];
}

export interface FullProfileOptions {
  outputDir: string;
  seed?: string;
  headed?: boolean;
  trialProfile?: TrialProfile;
  onProgress?: (event: FullProfileProgress) => void;
}

export type FullProfileProgress =
  | { type: 'category-start'; index: number; total: number; category: Category; title: string; plannedTrials: number }
  | { type: 'category-complete'; index: number; total: number; category: Category; title: string; recordedTrials: number; correct: number }
  | { type: 'category-failed'; index: number; total: number; category: Category; title: string; error: string };

const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]!);

export function renderFullProfileReport(profile: FullProfileReport): string {
  const rows = profile.categories.map(category => {
    const score = category.correct === null ? '—' : `${category.correct} / ${category.recordedTrials}`;
    const note = category.error ? `<p class="error">${escape(category.error)}</p>` : '';
    return `<tr><th scope="row">${escape(category.title)}</th><td>${escape(category.status)}</td><td>${category.recordedTrials} / ${category.plannedTrials}</td><td>${score}</td><td>${category.status === 'complete' ? `<a href="${escape(category.reportPath)}">Open category report</a>` : 'Unavailable'}${note}</td></tr>`;
  }).join('');
  const status = profile.status === 'complete' ? 'All category runs completed.' : 'The profile stopped after a category run failed. Completed category reports remain available.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ReactBench · Full offline profile</title><style>
body{font:16px/1.6 system-ui,sans-serif;color:#20252e;background:#f5f6f8;max-width:1000px;margin:44px auto;padding:0 24px}h1{font-size:32px;letter-spacing:-.03em}p{max-width:75ch}.card{background:#fff;padding:18px 22px;border:1px solid #dce0e5;border-radius:10px;margin:22px 0}.status{font-weight:700;color:${profile.status === 'complete' ? '#176b54' : '#a1314b'}}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;background:#fff}th,td{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid #dce0e5}th{font-size:14px}td{font-size:14px}.error{color:#8c2630;font-size:13px}code{overflow-wrap:anywhere}a{color:#245b8b}
</style></head><body><p>ReactBench / Offline control</p><h1>Full six-category profile</h1><p class="status">${escape(status)}</p><section class="card"><p><strong>Seed:</strong> <code>${escape(profile.seed)}</code></p><p><strong>Trials recorded:</strong> ${profile.recordedTrials} / ${profile.plannedTrials} across six categories.</p><p>This is a privileged Playwright oracle control. It reads scenario state and is not a visual-agent score. Each category report contains its full run metadata, trial traces, and category-specific evidence. No combined score is calculated.</p><p><a href="profile.json">Open the machine-readable profile manifest</a></p></section><div style="overflow-x:auto"><table><thead><tr><th>Category</th><th>Run status</th><th>Recorded / planned</th><th>Correct / recorded</th><th>Report</th></tr></thead><tbody>${rows}</tbody></table></div><footer><p>Profile ${escape(profile.runId)} · created ${escape(profile.createdAt)}.</p></footer></body></html>`;
}

export async function writeFullProfileReport(profile: FullProfileReport, outputDir: string): Promise<void> {
  await mkdir(outputDir, { recursive: true });
  const written: string[] = [];
  try {
    for (const [name, content] of [
      ['profile.json', JSON.stringify(profile, null, 2) + '\n'],
      ['report.html', renderFullProfileReport(profile)],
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

export async function runFullProfile(options: FullProfileOptions): Promise<FullProfileReport> {
  const seed = options.seed ?? defaultConfig.seed;
  const trialProfile = options.trialProfile ?? 'standard-30';
  const configs = defaultFullProfileConfigs(seed, trialProfile);
  const totalPlanned = configs.reduce((total, config) => total + createPlan(config).length, 0);
  const categories: FullProfileCategory[] = [];
  let failed = false;

  for (const [index, config] of configs.entries()) {
    const category = config.category;
    const reportPath = `${category}/report.html`;
    const plannedTrials = createPlan(config).length;
    if (failed) {
      categories.push({ category, title: taskRegistry[category].title, status: 'not-run', reportPath, config,
        plannedTrials, recordedTrials: 0, correct: null, runId: null, agent: null, environment: null });
      continue;
    }
    options.onProgress?.({ type: 'category-start', index: index + 1, total: configs.length, category,
      title: taskRegistry[category].title, plannedTrials });
    try {
      const report = await runBenchmark({ config, outputDir: join(options.outputDir, category),
        ...(options.headed === undefined ? {} : { headed: options.headed }) });
      categories.push({ category, title: taskRegistry[category].title, status: 'complete', reportPath, config,
        plannedTrials: report.plannedTrials, recordedTrials: report.trials.length, correct: report.summary.correct,
        runId: report.runId, agent: report.agent, environment: report.environment });
      options.onProgress?.({ type: 'category-complete', index: index + 1, total: configs.length, category,
        title: taskRegistry[category].title, recordedTrials: report.trials.length, correct: report.summary.correct });
    } catch (error) {
      failed = true;
      const message = error instanceof Error ? error.message : String(error);
      categories.push({ category, title: taskRegistry[category].title, status: 'failed', reportPath, config,
        plannedTrials, recordedTrials: 0, correct: null, runId: null, agent: null, environment: null,
        error: message });
      options.onProgress?.({ type: 'category-failed', index: index + 1, total: configs.length, category,
        title: taskRegistry[category].title, error: message });
    }
  }

  const profile: FullProfileReport = { schemaVersion: 1, profile: 'reactbench-full-offline', runId: randomUUID(),
    trialProfile, createdAt: new Date().toISOString(), seed, status: failed ? 'failed' : 'complete', plannedTrials: totalPlanned,
    recordedTrials: categories.reduce((total, category) => total + category.recordedTrials, 0), categories };
  await writeFullProfileReport(profile, options.outputDir);
  return profile;
}
