# Build a leaderboard

ReactBench creates an offline leaderboard from saved genuine-agent runs. It does not run a model or require an account to read existing results.

The [current standard-profile results](leaderboard/standard-30-five-models/README.md) show one combined score per model and link to each game report. Its [generated leaderboard](leaderboard/standard-30-five-models/leaderboard.html) ranks per-game results and keeps different source revisions in separate profiles. The [original 90-trial archive](leaderboard/README.md) remains available separately.

New standard runs contain five trials per category (30 total); the published baseline retains its original 15 per category (90 total). Different trial counts and Inhibitory Control sampling policies stay in separate tables. The existing scores are not converted into 30-trial results.

## Create your own

After installing dependencies, give the command one or more category result files or directories:

```sh
npm run leaderboard -- results/agent-a/visual-reaction \
  results/agent-b/visual-reaction --output results/my-leaderboard
```

To rebuild a leaderboard from the included public exports without running an agent:

```sh
npm run leaderboard -- docs/leaderboard/runs/run-*/results.json \
  --output results/published-leaderboard
```

The output directory must be new. It contains `leaderboard.html`, a GitHub-readable `leaderboard.md`, `leaderboard.json`, and a `runs/` folder with each scored JSON export and readable trial report. All links work locally; there are no hosted scripts or external assets. Adding an entry means regenerating a new board with all the desired inputs.

## What qualifies

Entries must be complete schema-2 runs labelled `genuine`, with visual access, a named model, browser tool, client, context policy, actual trial display settings, and a clean identified benchmark source revision. The command reconstructs each seeded plan, re-grades every event trace, and checks the summary against the recorded evidence. It rejects partial runs, modified evidence, fixtures, controls, and historical or unclassified data. Use `npm run compare` to inspect those other kinds of exports.

These checks establish consistency of a submitted record. They cannot authenticate who generated it or prove that a tool policy was followed. The published evaluation separately documents its launcher and protocol audit. Preserve provenance and audit evidence when publishing additional runs.

## How positions work

Each table covers one category and matching seed, full configuration, benchmark source revision and versions, and actual browser/display/input profile. Different profiles stay separate. Model, client, tool, context policy, and host remain visible as parts of the evaluated setup.

Within a table, individual runs sort by accuracy, highest first. Equal accuracy shares a position. Latency does not break ties: successful-response medians can look faster when an agent misses hard trials. Every supplied run is shown, with no best-attempt selection or pooling of repeated runs. A single entry is labelled **Baseline**.

There is no combined score or overall ranking across games. Neither five nor fifteen trials per game establish a stable model ranking or P95. Multi-Step Reaction scores full sequences but reports timing per successful cue, including cues in failed sequences. Inhibitory Control shows each condition separately. Temporal Decision-Making shows center-relative error for all registered clicks, including failed clicks. Withholding and omissions have no fabricated click timings.

Software reaction latency covers the complete agent loop. Screenshot intervals and tool-call durations are separate measurements; internal model-request latency remains unavailable for the published CLI run. See its [timing evidence](evaluations/codex-cli-2026-11-30.md#timing-evidence).
