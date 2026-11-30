# GPT-6 Luna on the standard 30-trial profile

**ReactBench score: 33.3/100 (10 of 30 trials passed).**

The [combined standard-profile results](../standard-30-comparison/README.md) include a later GPT-6.2 Sol run.

This genuine browser-agent run used GPT-6 Luna with xhigh reasoning through Codex CLI 0.158.0 and Playwright MCP 0.0.86. The agent used its own Chromium screenshots and coordinate clicks. The six category sessions used the same seed, browser profile, and declared setup. Each game contributes five trials and counts equally in the score.

| Game | Passed | Trial report | Scored results |
| --- | ---: | --- | --- |
| Visual Reaction | 2 / 5 | [HTML](visual-reaction/report.html) | [JSON](visual-reaction/results.json) |
| Target Acquisition | 4 / 5 | [HTML](target-acquisition/report.html) | [JSON](target-acquisition/results.json) |
| Dynamic Tracking | 0 / 5 | [HTML](dynamic-tracking/report.html) | [JSON](dynamic-tracking/results.json) |
| Inhibitory Control | 4 / 5 | [HTML](inhibitory-control/report.html) | [JSON](inhibitory-control/results.json) |
| Multi-Step Reaction | 0 / 5 | [HTML](multi-step-reaction/report.html) | [JSON](multi-step-reaction/results.json) |
| Temporal Decision-Making | 0 / 5 | [HTML](temporal-decision-making/report.html) | [JSON](temporal-decision-making/results.json) |

Open the [six category leaderboard tables](leaderboard.html), or inspect the [machine-readable leaderboard](leaderboard.json). The score is overall trial accuracy. ReactBench has no calibrated cutoff for good or bad, and this single run does not establish a comparative ranking.
