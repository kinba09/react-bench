# Offline run comparisons

Use `compare` to build a local HTML report and a machine-readable JSON file from exported ReactBench run reports:

```sh
npm run compare -- results/run-a results/run-b --output results/comparison-a-b
```

Pass at least two run directories or paths to `results.json`. Each input is read without a server or network connection. The output directory may already exist, but the command will not overwrite `comparison.html` or `comparison.json` if either file is already there. Omit `--output` to create a timestamped directory under `results/`.

## Profiles and setup labels

The report groups runs only when their report schema, task category, complete configuration (including seed), access class, data origin, benchmark and Playwright versions, and recorded browser/display/input profile match. Differences create separate sections rather than pooling their results. Oracle controls, scripted fixtures, genuine agent runs, unclassified visual reports, and historical sampler reports stay distinct.

Within each profile, each run keeps its agent, model, client, native browser/computer tool, context policy, adapter, display settings, benchmark revision, and runner host beside its results. This makes different tool and context setups visible in accuracy-versus-timing views. Use matched seeds, configuration, viewport, display scale, and browser/input setup when you need a controlled cohort.

The accuracy axis is correct trials divided by recorded trials; the report also shows the raw count and category failures. The vertical value is the median successful-response latency for response-time tasks, the successful cue-response median for Multi-Step Reaction, and median absolute activation-center error for Temporal Decision-Making. Its sample count is shown beside the value. Temporal center error is not reaction latency. P95 is marked unavailable or insufficient, and the report does not create a composite score or overall ranking.

Inhibitory Control keeps go/no-go/delayed-stop outcomes and each trial's condition outcome so correct withholding remains distinct from omission or an incorrect stop response. Multi-Step Reaction keeps the per-cue outcome and latency evidence, including steps not reached after an early or failed response. Temporal Decision-Making keeps the center source and signed and absolute error. The HTML presents trial summaries; `comparison.json` retains complete input reports and event traces.

## Data origin and historical reports

Session runs accept `--data-origin fixture` or `--data-origin genuine`. Mark scripted participants as fixtures; use genuine only for runs performed by the actual evaluated agent. The offline privileged oracle is labelled `oracle`. Older visual session reports without an origin label remain `unclassified-visual`; the comparison does not infer provenance from an agent name.

Schema-1 Visual Reaction reports remain historical sampler reports. The comparison requires their saved `screenshotsPerSecond`, observation arrays, and measured per-trial capture rates, displays those original values, and puts each capture-rate configuration in its own profile. It preserves the original input object in JSON and does not convert the report into schema 2 or combine its metrics with browser-event reports. Schema 2 runs do not require or synthesize screenshot cadence.
