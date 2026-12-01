# Published results

This archive preserves the original genuine **2026-11-30 Codex CLI / gpt-6-luna / xhigh** legacy-profile evaluation: six categories, 15 trials each, 90 recorded trials. Later standard-profile runs scored 10/30 (33.3%) with GPT-6 Luna, 21/30 (70.0%) with GPT-6.2 Sol, and 12/30 (40.0%) with GPT-6.2 Astra. See the [three-model standard-profile scores and evidence](standard-30-three-models/README.md).

Read the [leaderboard](leaderboard.md), or open `leaderboard.html` locally for the visual version. The table links to readable trial reports and the complete scored JSON exports. The HTML files work without a server or network access. GitHub displays the Markdown version directly; download or clone the repository to open the HTML pages.

## Download and inspect

| Game | Correct / total | Scored export | Readable report |
| --- | ---: | --- | --- |
| Visual Reaction | 2 / 15 | [JSON](runs/run-001/results.json) | [HTML](runs/run-001/report.html) |
| Target Acquisition | 12 / 15 | [JSON](runs/run-002/results.json) | [HTML](runs/run-002/report.html) |
| Dynamic Tracking | 0 / 15 | [JSON](runs/run-003/results.json) | [HTML](runs/run-003/report.html) |
| Inhibitory Control | 10 / 15 | [JSON](runs/run-004/results.json) | [HTML](runs/run-004/report.html) |
| Multi-Step Reaction | 4 / 15 | [JSON](runs/run-005/results.json) | [HTML](runs/run-005/report.html) |
| Temporal Decision-Making | 0 / 15 | [JSON](runs/run-006/results.json) | [HTML](runs/run-006/report.html) |

Each scored export preserves the original scenarios, seed and order, event traces, registered actions, condition/step evidence, grades, timing, configuration, model/client/tool/context labels, display, hardware, and benchmark revision. The six `results.json` files are byte-for-byte copies of the originals. [manifest.json](manifest.json) records their SHA-256 checksums and provenance; [validation.json](validation.json) records the original validation summary. The test suite independently checks every plan, grade, summary, and checksum.

[observation-timing.json](observation-timing.json) contains separate screenshot-call duration and start-interval aggregates. These use CLI event-receipt times and include transport overhead and inter-trial work. They are not physical capture timestamps or internal inference times. Model-request latency was not exposed and remains null.

Raw CLI conversations, screenshots, and local orchestration logs are not included. The original full evaluation used a task-local Python orchestration prototype; the packaged Node launcher was subsequently smoke-tested separately. See the [evaluation notes](../evaluations/codex-cli-2026-11-30.md) for the exact setup, protocol, audit, and limitations, and the [leaderboard guide](../leaderboard.md) to regenerate or add entries.

Inhibitory Control's score consists of five no-go and five delayed-stop withholds; every go trial was missed. Temporal Decision-Making's three timing-error samples are late clicks, with twelve omissions. No overall agent score is calculated, and these initial samples do not establish comparative model quality.
