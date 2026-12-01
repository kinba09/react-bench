# Standard 30-trial scores

Each model completed one seeded 30-trial run across the same six games. The single summary score is the percentage of trials passed.

| Rank | Model | Codex CLI | Score |
| ---: | --- | --- | ---: |
| 1 | GPT-6.2 Sol | 0.172.0 | 21/30 (70.0%) |
| 2 | GPT-6.1 Sol | 0.172.0 | 13/30 (43.3%) |
| 2 | GPT-6.1 Terra | 0.172.0 | 13/30 (43.3%) |
| 4 | GPT-6.2 Astra | 0.172.0 | 12/30 (40.0%) |
| 5 | GPT-6 Luna | 0.158.0 | 10/30 (33.3%) |

All runs used xhigh reasoning, Playwright MCP 0.0.86, the `reactbench-v1` seed, and the standard 30-trial profile. Each result reflects the full model, CLI, browser-tool, and runner setup. GPT-6 Luna used an earlier Codex CLI release. These are single runs and do not establish a calibrated good/bad threshold. The generated per-game leaderboard keeps runs with different source revisions in separate profiles.

| Game | GPT-6.2 Sol | GPT-6.1 Sol | GPT-6.1 Terra | GPT-6.2 Astra | GPT-6 Luna |
| --- | ---: | ---: | ---: | ---: | ---: |
| Visual Reaction | [2/5](runs/run-007/report.html) | [0/5](runs/run-020/report.html) | [0/5](runs/run-019/report.html) | [1/5](runs/run-013/report.html) | [2/5](runs/run-001/report.html) |
| Target Acquisition | [5/5](runs/run-008/report.html) | [5/5](runs/run-021/report.html) | [5/5](runs/run-022/report.html) | [5/5](runs/run-014/report.html) | [4/5](runs/run-002/report.html) |
| Dynamic Tracking | [2/5](runs/run-009/report.html) | [0/5](runs/run-024/report.html) | [1/5](runs/run-023/report.html) | [0/5](runs/run-015/report.html) | [0/5](runs/run-003/report.html) |
| Inhibitory Control | [5/5](runs/run-010/report.html) | [4/5](runs/run-025/report.html) | [4/5](runs/run-026/report.html) | [4/5](runs/run-016/report.html) | [4/5](runs/run-004/report.html) |
| Multi-Step Reaction | [5/5](runs/run-011/report.html) | [3/5](runs/run-027/report.html) | [0/5](runs/run-028/report.html) | [0/5](runs/run-017/report.html) | [0/5](runs/run-005/report.html) |
| Temporal Decision-Making | [2/5](runs/run-012/report.html) | [1/5](runs/run-030/report.html) | [3/5](runs/run-029/report.html) | [2/5](runs/run-018/report.html) | [0/5](runs/run-006/report.html) |

The [generated leaderboard](leaderboard.html) shows per-game rankings, timing samples, setup metadata, and trial evidence. The [Markdown tables](leaderboard.md) and [machine-readable results](leaderboard.json) preserve all 30 per-game runs and their source profiles. Local raw Codex logs and screenshots remain in the ignored `results/` folders.
