# ReactBench leaderboard

Recorded visual-agent results. Tables rank individual runs only within matching profiles. A single entry is a baseline; it does not establish a competitive model ranking.

[Open the offline HTML leaderboard](leaderboard.html) · [Machine-readable leaderboard](leaderboard.json)

## Visual Reaction

Seed: reactbench-v1 · profile-01

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 2 / 15 (13.3%) | 4532.7 ms (n=2) | [Report](runs/run-001/report.html) · [JSON](runs/run-001/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6-luna: 13 expired. [Full setup and trial evidence](runs/run-001/report.html).

## Target Acquisition

Seed: reactbench-v1 · profile-02

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 12 / 15 (80.0%) | 6318.8 ms (n=12) | [Report](runs/run-002/report.html) · [JSON](runs/run-002/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6-luna: 1 wrong · 2 expired. [Full setup and trial evidence](runs/run-002/report.html).

## Dynamic Tracking

Seed: reactbench-v1 · profile-03

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 0 / 15 (0.0%) | Unavailable (n=0) | [Report](runs/run-003/report.html) · [JSON](runs/run-003/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6-luna: 15 wrong. [Full setup and trial evidence](runs/run-003/report.html).

## Inhibitory Control

Seed: reactbench-v1 · profile-04

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 10 / 15 (66.7%) | Unavailable (n=0) | [Report](runs/run-004/report.html) · [JSON](runs/run-004/results.json) |

Median successful go-response latency. Correct no-go and delayed-stop withholding has no click latency; inspect each condition separately.

gpt-6-luna: go: 0/5 · no-go: 5/5 · delayed-stop: 5/5. [Full setup and trial evidence](runs/run-004/report.html).

## Multi-Step Reaction

Seed: reactbench-v1 · profile-05

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 4 / 15 (26.7%) | 3435.3 ms (n=21) | [Report](runs/run-005/report.html) · [JSON](runs/run-005/results.json) |

Median latency of successful individual cues, including cues in sequences that later failed. Accuracy counts complete sequences.

gpt-6-luna: 11 expired. [Full setup and trial evidence](runs/run-005/report.html).

## Temporal Decision-Making

Seed: reactbench-v1 · profile-06

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 0 / 15 (0.0%) | 2443.3 ms (n=3) | [Report](runs/run-006/report.html) · [JSON](runs/run-006/results.json) |

Median absolute center error across all registered clicks, including early and late failures. Omissions have no timing sample.

gpt-6-luna: 3 late · 12 omitted. [Full setup and trial evidence](runs/run-006/report.html).

## Reading rules

- Each table ranks individual runs by correct / total within one compatible category profile. Equal accuracy shares a rank; latency never breaks ties. Every supplied run is shown, without selecting a best attempt or pooling repetitions.
- Category, seed, full configuration, source revision, benchmark/Playwright version, access class, and actual browser/display/input profile must match. Different profiles get separate tables.
- Only complete, declared genuine schema-2 visual-agent runs with setup metadata and a clean source revision are eligible. Seeded plans, event grades, and summaries are checked locally; this is evidence consistency, not independent authentication of the participant.
- Scores describe the complete model, client, browser tool, context policy, and runner setup. A single entry is a baseline, not a competitive ranking. Initial samples do not establish reliable model rankings or P95.
- No combined score or overall ranking is calculated. Software reaction timing includes the whole agent loop; internal model-request latency remains unknown unless separately measured.
