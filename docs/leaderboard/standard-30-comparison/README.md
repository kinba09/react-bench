# Standard 30-trial agent scores

Both agents played the same seeded 30-trial profile with xhigh reasoning and Playwright MCP 0.0.86.

| Model | Codex CLI | Score |
| --- | --- | ---: |
| GPT-6 Luna | 0.158.0 | 10/30 (33.3%) |
| GPT-6.2 Sol | 0.172.0 | 21/30 (70.0%) |

The CLI versions differ, so these results represent two complete agent setups rather than a controlled model-only comparison. Each result is one run. ReactBench has no calibrated cutoff for good or bad.

| Game | GPT-6 Luna | GPT-6.2 Sol |
| --- | ---: | ---: |
| Visual Reaction | [2/5](runs/run-001/report.html) | [2/5](runs/run-007/report.html) |
| Target Acquisition | [4/5](runs/run-002/report.html) | [5/5](runs/run-008/report.html) |
| Dynamic Tracking | [0/5](runs/run-003/report.html) | [2/5](runs/run-009/report.html) |
| Inhibitory Control | [4/5](runs/run-004/report.html) | [5/5](runs/run-010/report.html) |
| Multi-Step Reaction | [0/5](runs/run-005/report.html) | [5/5](runs/run-011/report.html) |
| Temporal Decision-Making | [0/5](runs/run-006/report.html) | [2/5](runs/run-012/report.html) |

Open the [per-game leaderboard](leaderboard.html) or download the [machine-readable results](leaderboard.json). The generated tables keep different Codex CLI versions in separate profiles. Each linked report includes the complete setup and trial evidence.
