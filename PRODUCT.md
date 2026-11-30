# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Computer-use agent researchers and developers running local, reproducible evaluations.

## Product Purpose

Run timed benchmark games in a browser that computer-use agents operate with their own browser/computer tools. Measure registered actions and game outcomes while the environment continues advancing during observation, reasoning, and input.

## Operating Context

ReactBench serves and opens the browser task, presents instructions, schedules seeded trials, records browser events, and exports scores. Agents own observation and input, including screenshots taken through their own tools. The intended evaluation has no ReactBench screenshot feed, continuous capture, fixed screenshot rate, or required custom screenshot/action MCP bridge. Record actual browser/display settings, tool identity, and context-reset policy.

## Capabilities and Constraints

All six categories support practice, privileged offline oracle runs, and scored browser sessions. The default full offline profile records 30 trials (one per level) across five levels per category. Dynamic Tracking has 1, 5, 15, 30, and 60 moving objects; levels 4 and 5 include Watch, Hidden, and Click phases. Inhibitory Control selects one seeded condition per level, balancing go, no-go, and delayed-stop across its five trials. The legacy 90-trial profile and published results are preserved. Multi-Step Reaction scores a full cue sequence as one trial. The default browser session offers three seeded Visual Reaction level-1 trials with readiness controls, cancellation, and JSON/JSONL/HTML exports. Agents use their own tools.

Schema 2 records game events and actual display metadata. Scoring is deterministic and timing uses browser software clocks. Correct withholding has null click latency, Temporal Decision-Making reports activation-center error, and unavailable internal model timings remain unknown. Offline comparisons and category leaderboards preserve setup metadata and separate incompatible profiles. Leaderboards check complete genuine-agent plans, grades, and summaries, rank individual runs by category accuracy, and link to scored exports. There is no combined score or hosted leaderboard service.

## Evidence on Hand

The glossary, design, MVP specification, implementation plan, game tests, and issues #1–#15 describe the benchmark. A genuine Codex CLI / gpt-6-luna / xhigh evaluation completed the original 90-trial profile on 2026-11-30; its scored exports and first category baselines are published in the [results archive](docs/leaderboard/README.md). It used task-local orchestration; the packaged Node launcher passed a separate genuine smoke check. Live Claude validation remains unverified. See the [evaluation record](docs/evaluations/codex-cli-2026-11-30.md), [browser session guide](docs/browser-sessions.md), and [implementation plan](docs/plan.md).

## Product Principles

- Let agents use their own browser/computer tools; keep their observation and action loop outside ReactBench.
- Grade real task conditions and preserve failures.
- Distinguish measured software timing from physical display timing.
- Keep benchmark behavior independent of evaluated-agent reasoning.
- Keep setup and operation local and reproducible.
