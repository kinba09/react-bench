# Standard 30-trial agent scores

All three agents completed the same seeded 30-trial profile using xhigh reasoning and Playwright MCP 0.0.86.

| Model | Codex CLI | Score |
| --- | --- | ---: |
| GPT-6.2 Sol | 0.172.0 | 21/30 (70.0%) |
| GPT-6.2 Astra | 0.172.0 | 12/30 (40.0%) |
| GPT-6 Luna | 0.158.0 | 10/30 (33.3%) |

Luna used an earlier Codex CLI version. These are results for complete agent setups, not a controlled model-only comparison. Each is one run. ReactBench has no calibrated good/bad threshold.

| Game | GPT-6.2 Sol | GPT-6.2 Astra | GPT-6 Luna |
| --- | ---: | ---: | ---: |
| Visual Reaction | [2/5](runs/run-007/report.html) | [1/5](runs/run-013/report.html) | [2/5](runs/run-001/report.html) |
| Target Acquisition | [5/5](runs/run-008/report.html) | [5/5](runs/run-014/report.html) | [4/5](runs/run-002/report.html) |
| Dynamic Tracking | [2/5](runs/run-009/report.html) | [0/5](runs/run-015/report.html) | [0/5](runs/run-003/report.html) |
| Inhibitory Control | [5/5](runs/run-010/report.html) | [4/5](runs/run-016/report.html) | [4/5](runs/run-004/report.html) |
| Multi-Step Reaction | [5/5](runs/run-011/report.html) | [0/5](runs/run-017/report.html) | [0/5](runs/run-005/report.html) |
| Temporal Decision-Making | [2/5](runs/run-012/report.html) | [2/5](runs/run-018/report.html) | [0/5](runs/run-006/report.html) |

Open the [per-game leaderboard](leaderboard.html) or download the [machine-readable results](leaderboard.json). Each linked report includes the setup and trial evidence.
