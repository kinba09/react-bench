# Full offline profile

Run all six benchmark categories with the privileged Playwright oracle:

```sh
npm run benchmark -- --seed study-a --output results/study-a
```

When `--config` is omitted, `run` uses the complete profile. It contains one trial per level, five trials per category, and **30 trials total**. All six category configurations use the requested seed. The category order is Visual Reaction, Target Acquisition, Dynamic Tracking, Inhibitory Control, Multi-Step Reaction, and Temporal Decision-Making.

Inhibitory Control uses `conditionSampling: "balanced"`: one condition per trial, with all three conditions represented across the five levels. The seed shuffles a condition order and cycles through it, producing condition counts of 2, 2, and 1. It does not test all conditions at every level. A Multi-Step Reaction trial is one complete sequence; its cue-by-cue outcomes remain in that category's trial report. The offline oracle uses a fresh Chromium context for each trial and reads hidden scenario state, so the results are labelled control-only.

## Output

The output folder contains `profile.json` and `report.html` at its root. The HTML index links to the six category reports. Each category folder contains its own `results.json`, `trials.jsonl`, and `report.html`, including configuration, environment metadata, trace grading, failure breakdowns, and category metrics.

`profile.json` records the trial profile (`standard-30` or `legacy-90`), shared seed, total planned/recorded trial counts, each category's status, and the location of its report. If a category run fails, the profile index is still written with the completed reports, the error, and later categories marked not run. Existing report files are never overwritten; choose a new output directory for each run.

The profile does not calculate one combined accuracy score. The six categories measure different tasks. Use the per-category reports or pass individual category folders to `npm run compare` when comparing runs.

## Single-category runs

Pass `--config` to keep the existing one-category runner path:

```sh
npm run benchmark -- --config configs/dynamic-tracking.json \
  --seed study-a --output results/dynamic-study-a
```

See the [configs directory](../configs) for the six working category examples. `--headed` runs each category with a visible browser window. `--seed` applies the same seed string to every category in a full profile, or to the selected category in a single-category run.

## Keep or reproduce the original 90-trial profile

The [original genuine results](leaderboard/README.md) remain unchanged, including their reports, event evidence, and checksums. No 30-trial agent results have been recorded yet; the new defaults do not relabel or rescore the old run.

To run the old privileged control explicitly:

```sh
npm run benchmark -- --profile legacy-90 --seed reactbench-v1 \
  --output results/legacy-90-control
```

This restores three trials per level in the other games and one repetition of every Inhibitory Control condition per level. The configuration and seeded scenarios match the original profile. Cross-platform plan validation permits at most `1e-12` CSS pixels/second of rounding in generated Dynamic Tracking velocity components; every other scenario field stays exact, and saved exports are never rewritten. For an external-agent replay, use each archived category's `config` from its scored export and `--trials 15` in the participant launcher.

`--profile` applies only to a full `run` without `--config`. Custom category configurations still control their own counts. For Inhibitory Control, omitted `conditionSampling` or `"all"` preserves the original behavior: `trialsPerLevel` repetitions of every selected condition at every level. `"balanced"` instead creates exactly `trialsPerLevel` trials at each level. The six current configuration files all produce five trials.

Different counts and condition sampling policies produce different comparison profiles. Keep the 30- and 90-trial results in separate leaderboard tables.

## Why the checks take time

Tests use scripted browser participants rather than a paid model, but timed games still run on real browser clocks. Initial waits, withholding windows, omissions, occlusion, and multi-step sequences consume wall time. The suite runs files sequentially to limit timing contention. The previous 90-trial full-profile check took about five minutes on its own; it now exercises 30 trials. Compatibility with the 90-trial archive is checked from its saved evidence without rerunning that longer profile.

For a quick check of counts, seeded plans, and the preserved archive without waiting through browser deadlines:

```sh
npm run test:profiles
```

CI runs this short check before the full browser suite so configuration or archive failures appear early.
