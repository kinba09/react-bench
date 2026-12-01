# ReactBench leaderboard

Recorded visual-agent results. Tables rank individual runs only within matching profiles. A single entry is a baseline; it does not establish a competitive model ranking.

[Open the offline HTML leaderboard](leaderboard.html) · [Machine-readable leaderboard](leaderboard.json)

## Visual Reaction

Seed: reactbench-v1 · profile-01

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 2 / 5 (40.0%) | 2990.8 ms (n=2) | [Report](runs/run-001/report.html) · [JSON](runs/run-001/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6-luna: 3 expired. [Full setup and trial evidence](runs/run-001/report.html).

## Target Acquisition

Seed: reactbench-v1 · profile-02

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 4 / 5 (80.0%) | 5733.3 ms (n=4) | [Report](runs/run-002/report.html) · [JSON](runs/run-002/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6-luna: 1 wrong. [Full setup and trial evidence](runs/run-002/report.html).

## Dynamic Tracking

Seed: reactbench-v1 · profile-03

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 0 / 5 (0.0%) | Unavailable (n=0) | [Report](runs/run-003/report.html) · [JSON](runs/run-003/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6-luna: 3 wrong · 2 expired. [Full setup and trial evidence](runs/run-003/report.html).

## Inhibitory Control

Seed: reactbench-v1 · profile-04

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 4 / 5 (80.0%) | Unavailable (n=0) | [Report](runs/run-004/report.html) · [JSON](runs/run-004/results.json) |

Median successful go-response latency. Correct no-go and delayed-stop withholding has no click latency; inspect each condition separately.

gpt-6-luna: go: 0/1 · no-go: 2/2 · delayed-stop: 2/2. [Full setup and trial evidence](runs/run-004/report.html).

## Multi-Step Reaction

Seed: reactbench-v1 · profile-05

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 0 / 5 (0.0%) | 3467.6 ms (n=1) | [Report](runs/run-005/report.html) · [JSON](runs/run-005/results.json) |

Median latency of successful individual cues, including cues in sequences that later failed. Accuracy counts complete sequences.

gpt-6-luna: 5 expired. [Full setup and trial evidence](runs/run-005/report.html).

## Temporal Decision-Making

Seed: reactbench-v1 · profile-06

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6-luna / Codex CLI 0.158.0 | 0 / 5 (0.0%) | Unavailable (n=0) | [Report](runs/run-006/report.html) · [JSON](runs/run-006/results.json) |

Median absolute center error across all registered clicks, including early and late failures. Omissions have no timing sample.

gpt-6-luna: 5 omitted. [Full setup and trial evidence](runs/run-006/report.html).

## Visual Reaction

Seed: reactbench-v1 · profile-07

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-sol / Codex CLI 0.172.0 | 2 / 5 (40.0%) | 2788.7 ms (n=2) | [Report](runs/run-007/report.html) · [JSON](runs/run-007/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.2-sol: 3 expired. [Full setup and trial evidence](runs/run-007/report.html).

## Target Acquisition

Seed: reactbench-v1 · profile-08

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-sol / Codex CLI 0.172.0 | 5 / 5 (100.0%) | 4306.3 ms (n=5) | [Report](runs/run-008/report.html) · [JSON](runs/run-008/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.2-sol: No failures. [Full setup and trial evidence](runs/run-008/report.html).

## Dynamic Tracking

Seed: reactbench-v1 · profile-09

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-sol / Codex CLI 0.172.0 | 2 / 5 (40.0%) | 5542.3 ms (n=2) | [Report](runs/run-009/report.html) · [JSON](runs/run-009/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.2-sol: 3 wrong. [Full setup and trial evidence](runs/run-009/report.html).

## Inhibitory Control

Seed: reactbench-v1 · profile-10

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-sol / Codex CLI 0.172.0 | 5 / 5 (100.0%) | 2900.0 ms (n=1) | [Report](runs/run-010/report.html) · [JSON](runs/run-010/results.json) |

Median successful go-response latency. Correct no-go and delayed-stop withholding has no click latency; inspect each condition separately.

gpt-6.2-sol: go: 1/1 · no-go: 2/2 · delayed-stop: 2/2. [Full setup and trial evidence](runs/run-010/report.html).

## Multi-Step Reaction

Seed: reactbench-v1 · profile-11

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-sol / Codex CLI 0.172.0 | 5 / 5 (100.0%) | 2165.3 ms (n=23) | [Report](runs/run-011/report.html) · [JSON](runs/run-011/results.json) |

Median latency of successful individual cues, including cues in sequences that later failed. Accuracy counts complete sequences.

gpt-6.2-sol: No failures. [Full setup and trial evidence](runs/run-011/report.html).

## Temporal Decision-Making

Seed: reactbench-v1 · profile-12

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-sol / Codex CLI 0.172.0 | 2 / 5 (40.0%) | 1015.7 ms (n=5) | [Report](runs/run-012/report.html) · [JSON](runs/run-012/results.json) |

Median absolute center error across all registered clicks, including early and late failures. Omissions have no timing sample.

gpt-6.2-sol: 2 valid · 3 late. [Full setup and trial evidence](runs/run-012/report.html).

## Visual Reaction

Seed: reactbench-v1 · profile-13

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-astra / Codex CLI 0.172.0 | 1 / 5 (20.0%) | 4960.3 ms (n=1) | [Report](runs/run-013/report.html) · [JSON](runs/run-013/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.2-astra: 4 expired. [Full setup and trial evidence](runs/run-013/report.html).

## Target Acquisition

Seed: reactbench-v1 · profile-14

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-astra / Codex CLI 0.172.0 | 5 / 5 (100.0%) | 3925.9 ms (n=5) | [Report](runs/run-014/report.html) · [JSON](runs/run-014/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.2-astra: No failures. [Full setup and trial evidence](runs/run-014/report.html).

## Dynamic Tracking

Seed: reactbench-v1 · profile-15

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-astra / Codex CLI 0.172.0 | 0 / 5 (0.0%) | Unavailable (n=0) | [Report](runs/run-015/report.html) · [JSON](runs/run-015/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.2-astra: 3 wrong · 2 expired. [Full setup and trial evidence](runs/run-015/report.html).

## Inhibitory Control

Seed: reactbench-v1 · profile-16

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-astra / Codex CLI 0.172.0 | 4 / 5 (80.0%) | Unavailable (n=0) | [Report](runs/run-016/report.html) · [JSON](runs/run-016/results.json) |

Median successful go-response latency. Correct no-go and delayed-stop withholding has no click latency; inspect each condition separately.

gpt-6.2-astra: go: 0/1 · no-go: 2/2 · delayed-stop: 2/2. [Full setup and trial evidence](runs/run-016/report.html).

## Multi-Step Reaction

Seed: reactbench-v1 · profile-17

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-astra / Codex CLI 0.172.0 | 0 / 5 (0.0%) | 3388.8 ms (n=2) | [Report](runs/run-017/report.html) · [JSON](runs/run-017/results.json) |

Median latency of successful individual cues, including cues in sequences that later failed. Accuracy counts complete sequences.

gpt-6.2-astra: 5 expired. [Full setup and trial evidence](runs/run-017/report.html).

## Temporal Decision-Making

Seed: reactbench-v1 · profile-18

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| Baseline | gpt-6.2-astra / Codex CLI 0.172.0 | 2 / 5 (40.0%) | 1390.6 ms (n=5) | [Report](runs/run-018/report.html) · [JSON](runs/run-018/results.json) |

Median absolute center error across all registered clicks, including early and late failures. Omissions have no timing sample.

gpt-6.2-astra: 2 valid · 3 late. [Full setup and trial evidence](runs/run-018/report.html).

## Visual Reaction

Seed: reactbench-v1 · profile-19

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| 1 | gpt-6.1-terra / Codex CLI 0.172.0 | 0 / 5 (0.0%) | Unavailable (n=0) | [Report](runs/run-019/report.html) · [JSON](runs/run-019/results.json) |
| 1 | gpt-6.1-sol / Codex CLI 0.172.0 | 0 / 5 (0.0%) | Unavailable (n=0) | [Report](runs/run-020/report.html) · [JSON](runs/run-020/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.1-terra: 5 expired. [Full setup and trial evidence](runs/run-019/report.html).

gpt-6.1-sol: 5 expired. [Full setup and trial evidence](runs/run-020/report.html).

## Target Acquisition

Seed: reactbench-v1 · profile-20

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| 1 | gpt-6.1-sol / Codex CLI 0.172.0 | 5 / 5 (100.0%) | 3623.3 ms (n=5) | [Report](runs/run-021/report.html) · [JSON](runs/run-021/results.json) |
| 1 | gpt-6.1-terra / Codex CLI 0.172.0 | 5 / 5 (100.0%) | 3334.0 ms (n=5) | [Report](runs/run-022/report.html) · [JSON](runs/run-022/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.1-sol: No failures. [Full setup and trial evidence](runs/run-021/report.html).

gpt-6.1-terra: No failures. [Full setup and trial evidence](runs/run-022/report.html).

## Dynamic Tracking

Seed: reactbench-v1 · profile-21

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| 1 | gpt-6.1-terra / Codex CLI 0.172.0 | 1 / 5 (20.0%) | 3411.6 ms (n=1) | [Report](runs/run-023/report.html) · [JSON](runs/run-023/results.json) |
| 2 | gpt-6.1-sol / Codex CLI 0.172.0 | 0 / 5 (0.0%) | Unavailable (n=0) | [Report](runs/run-024/report.html) · [JSON](runs/run-024/results.json) |

Median activation-to-click latency among successful responses. Failed trials remain in the accuracy denominator.

gpt-6.1-terra: 4 wrong. [Full setup and trial evidence](runs/run-023/report.html).

gpt-6.1-sol: 5 wrong. [Full setup and trial evidence](runs/run-024/report.html).

## Inhibitory Control

Seed: reactbench-v1 · profile-22

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| 1 | gpt-6.1-sol / Codex CLI 0.172.0 | 4 / 5 (80.0%) | Unavailable (n=0) | [Report](runs/run-025/report.html) · [JSON](runs/run-025/results.json) |
| 1 | gpt-6.1-terra / Codex CLI 0.172.0 | 4 / 5 (80.0%) | Unavailable (n=0) | [Report](runs/run-026/report.html) · [JSON](runs/run-026/results.json) |

Median successful go-response latency. Correct no-go and delayed-stop withholding has no click latency; inspect each condition separately.

gpt-6.1-sol: go: 0/1 · no-go: 2/2 · delayed-stop: 2/2. [Full setup and trial evidence](runs/run-025/report.html).

gpt-6.1-terra: go: 0/1 · no-go: 2/2 · delayed-stop: 2/2. [Full setup and trial evidence](runs/run-026/report.html).

## Multi-Step Reaction

Seed: reactbench-v1 · profile-23

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| 1 | gpt-6.1-sol / Codex CLI 0.172.0 | 3 / 5 (60.0%) | 3452.9 ms (n=17) | [Report](runs/run-027/report.html) · [JSON](runs/run-027/results.json) |
| 2 | gpt-6.1-terra / Codex CLI 0.172.0 | 0 / 5 (0.0%) | 3931.2 ms (n=2) | [Report](runs/run-028/report.html) · [JSON](runs/run-028/results.json) |

Median latency of successful individual cues, including cues in sequences that later failed. Accuracy counts complete sequences.

gpt-6.1-sol: 2 expired. [Full setup and trial evidence](runs/run-027/report.html).

gpt-6.1-terra: 5 expired. [Full setup and trial evidence](runs/run-028/report.html).

## Temporal Decision-Making

Seed: reactbench-v1 · profile-24

| Position | Model / client | Correct / total | Timing median (samples) | Evidence |
| --- | --- | ---: | --- | --- |
| 1 | gpt-6.1-terra / Codex CLI 0.172.0 | 3 / 5 (60.0%) | 624.3 ms (n=5) | [Report](runs/run-029/report.html) · [JSON](runs/run-029/results.json) |
| 2 | gpt-6.1-sol / Codex CLI 0.172.0 | 1 / 5 (20.0%) | 1910.5 ms (n=4) | [Report](runs/run-030/report.html) · [JSON](runs/run-030/results.json) |

Median absolute center error across all registered clicks, including early and late failures. Omissions have no timing sample.

gpt-6.1-terra: 3 valid · 2 late. [Full setup and trial evidence](runs/run-029/report.html).

gpt-6.1-sol: 1 valid · 3 late · 1 omitted. [Full setup and trial evidence](runs/run-030/report.html).

## Reading rules

- Each table ranks individual runs by correct / total within one compatible category profile. Equal accuracy shares a rank; latency never breaks ties. Every supplied run is shown, without selecting a best attempt or pooling repetitions.
- Category, seed, full configuration, source revision, benchmark/Playwright version, access class, and actual browser/display/input profile must match. Different profiles get separate tables.
- Only complete, declared genuine schema-2 visual-agent runs with setup metadata and a clean source revision are eligible. Seeded plans, event grades, and summaries are checked locally; this is evidence consistency, not independent authentication of the participant.
- Scores describe the complete model, client, browser tool, context policy, and runner setup. A single entry is a baseline, not a competitive ranking. Initial samples do not establish reliable model rankings or P95.
- No combined score or overall ranking is calculated. Software reaction timing includes the whole agent loop; internal model-request latency remains unknown unless separately measured.
