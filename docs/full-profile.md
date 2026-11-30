# Full offline profile

Run all six benchmark categories with the privileged Playwright oracle:

```sh
npm run benchmark -- --seed study-a --output results/study-a
```

When `--config` is omitted, `run` uses the complete profile. It contains 15 trials per category and 90 trials total. All six category configurations use the requested seed. The category order is Visual Reaction, Target Acquisition, Dynamic Tracking, Inhibitory Control, Multi-Step Reaction, and Temporal Decision-Making.

Inhibitory Control has one go, one no-go, and one delayed-stop trial at each of its five levels. A Multi-Step Reaction trial is one complete sequence; its cue-by-cue outcomes remain in that category's trial report. The offline oracle uses a fresh Chromium context for each trial and reads hidden scenario state, so the results are labelled control-only.

## Output

The output folder contains `profile.json` and `report.html` at its root. The HTML index links to the six category reports. Each category folder contains its own `results.json`, `trials.jsonl`, and `report.html`, including configuration, environment metadata, trace grading, failure breakdowns, and category metrics.

`profile.json` records the shared seed, total planned/recorded trial counts, each category's status, and the location of its report. If a category run fails, the profile index is still written with the completed reports, the error, and later categories marked not run. Existing report files are never overwritten; choose a new output directory for each run.

The profile does not calculate one combined accuracy score. The six categories measure different tasks. Use the per-category reports or pass individual category folders to `npm run compare` when comparing runs.

## Single-category runs

Pass `--config` to keep the existing one-category runner path:

```sh
npm run benchmark -- --config configs/dynamic-tracking.json \
  --seed study-a --output results/dynamic-study-a
```

See the [configs directory](../configs) for the six working category examples. `--headed` runs each category with a visible browser window. `--seed` applies the same seed string to every category in a full profile, or to the selected category in a single-category run.
