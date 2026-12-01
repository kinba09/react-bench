# ReactBench

ReactBench is a local benchmark for computer-use agents. It runs timed games in Chromium and records what happened. Agents use their own browser or computer tools to observe the page and act; ReactBench does not provide screenshots or a custom input bridge.

## Results and leaderboard

The original published agent run used **gpt-6-luna, xhigh reasoning, Codex CLI 0.158.0, and Playwright MCP 0.0.86**. It recorded all 90 trials in the legacy profile on 2026-11-30. On the current 30-trial profile, GPT-6.2 Sol passed **21/30 (70.0%)**, GPT-6.1 Sol and GPT-6.1 Terra each passed **13/30 (43.3%)**, GPT-6.2 Astra passed **12/30 (40.0%)**, and GPT-6 Luna passed **10/30 (33.3%)**. See the [five-model scores and trial evidence](docs/leaderboard/standard-30-five-models/README.md).

The legacy profile results were:

| Game | Correct / total |
| --- | ---: |
| Visual Reaction | 2 / 15 |
| Target Acquisition | 12 / 15 |
| Dynamic Tracking | 0 / 15 |
| Inhibitory Control | 10 / 15 |
| Multi-Step Reaction | 4 / 15 |
| Temporal Decision-Making | 0 / 15 |

Read the [current five-model score and evidence](docs/leaderboard/standard-30-five-models/README.md), the [per-game leaderboard](docs/leaderboard/standard-30-five-models/leaderboard.md), the [original 90-trial archive](docs/leaderboard/leaderboard.md), and the [evaluation notes](docs/evaluations/codex-cli-2026-11-30.md). The generated HTML leaderboards work offline when opened from your checkout.

Each profile's leaderboard shows per-game results, full setup, and timing sample counts. These are single runs, not a calibrated good/bad threshold or a reliable model ranking.

## Get started

You need Node.js 20.11 or newer. From the repository folder, install the dependencies and Chromium:

```sh
npm ci
npm run browsers
```

Then run the full offline control:

```sh
npm run benchmark -- --seed study-a --output results/study-a
```

Without `--config`, this runs the **30-trial profile**: six games × five levels × one trial per level. Inhibitory Control selects one condition per level, with go, no-go, and delayed-stop balanced across its five trials (2, 2, and 1, assigned by the seed). Multi-Step Reaction counts a whole cue sequence as one trial.

The old 90-trial results remain available above. To reproduce that longer control profile, add `--profile legacy-90`. The 30- and 90-trial profiles are kept separate in comparisons and leaderboards.

When it finishes, open `results/study-a/report.html`. That page links to a report for each game. The reports come from a privileged Playwright oracle that reads hidden scenario state. They are control data, not visual-agent performance.

See the [full-profile guide](docs/full-profile.md) for the output layout, seed behavior, and recovery details.

### Run one game

Pass a configuration file to run just that category:

```sh
npm run benchmark -- --config configs/target-acquisition.json \
  --seed study-a --output results/target-acquisition-study-a
```

The `configs/` folder has one working example for each game. Add `--headed` to show the Chromium window.

### Evaluate an agent in its own browser

Start a scored browser session with a configuration and setup labels:

```sh
npm run session -- --config configs/browser-session.json \
  --output results/session-a --no-open --port 0 \
  --agent agent-a --model model-version --client client-version \
  --tool browser-tool-version --context-policy 'One context for the full session'
```

Give the printed session URL to the agent. It reads the visible instructions and plays in the same tab. After each trial, let its pending tool actions finish, confirm readiness, then prepare the next trial. For a scripted participant, add `--data-origin fixture`; use `--data-origin genuine` only for an actual evaluated agent. The [browser session guide](docs/browser-sessions.md) explains the flow, export files, and limits.

Use a URL printed by the command. Opening `web/index.html` directly does not start a scored session.

For Codex CLI, the [standalone browser guide](docs/codex-cli-browser.md) includes an opt-in launcher with a pinned Playwright MCP tool. A [genuine 90-trial evaluation](docs/evaluations/codex-cli-2026-11-30.md) completed with that setup; its task outcomes and timing limits are recorded separately from the oracle.

### Score one agent across all six games

The **ReactBench score** is the percentage of the 30 standard trials passed. Each game contributes five trials, and every trial counts once. A correct withhold or a completed cue sequence earns one pass. Missing a deadline costs the trial. Timing and failure details remain available in the per-game reports.

Supply the six category exports for the same agent setup, seed, browser/display profile, and benchmark revision. The command validates the genuine reports using the leaderboard's plan, grade, and summary checks. For example, if each game has a directory under `results/agent-a/`:

```sh
npm run score -- results/agent-a/*/results.json
```

An optional target lets you apply your own acceptance criterion. With `--target 80`, 24 of 30 passes meets the target. ReactBench has no calibrated good/bad threshold. To inspect the published historical run separately, use `npm run score -- --profile legacy-90 docs/leaderboard/runs/run-*`. Its 28 passes out of 90 score 31.1/100 on that profile.

### Compare exported runs

```sh
npm run compare -- results/run-a results/run-b --output results/comparison-a-b
```

The offline report separates runs with different seeds, configurations, display settings, data origins, or schemas. Tool and context settings stay visible beside each run. See the [comparison guide](docs/run-comparison.md).

To build a leaderboard from one or more complete genuine-agent exports:

```sh
npm run leaderboard -- results/run-a results/run-b --output results/leaderboard-a-b
```

Open the new folder's `leaderboard.html`. The command checks saved plans, event grades, and summaries, includes the scored exports and individual reports, and separates incompatible profiles. See the [leaderboard guide](docs/leaderboard.md) for eligibility and ranking rules.

## The six games

| Game | Task |
| --- | --- |
| Visual Reaction | Click the target after it turns green and before the response window closes. |
| Target Acquisition | Find the one object that matches the visible reference. The number of objects increases by level. |
| Dynamic Tracking | Click a moving target among distractors. Higher levels hide it briefly before it reappears. |
| Inhibitory Control | Respond on go; withhold on no-go and delayed-stop trials. |
| Multi-Step Reaction | Follow a sequence of direction cues. The sequence gets longer by level. |
| Temporal Decision-Making | Click while the marker is inside a green time window. The window gets narrower by level. |

Practice is available with `npm run dev`. Practice does not create an evaluated-agent report.

## Results and timing

The full profile creates this folder structure:

```text
results/study-a/
  report.html                 # Full-profile index
  profile.json                # Seed, category status, and report links
  visual-reaction/
    report.html
    results.json
    trials.jsonl
  target-acquisition/
    ...
```

Each category report includes its configuration, hardware and browser details, scores, failure breakdown, and trial evidence. The seed reproduces generated scenarios and their order; measured durations can still vary between runs and machines.

Reaction latency measures browser software activation to click registration on the same browser clock. It does not measure physical display onset or internal model reasoning time. Withholding has no click latency, and Temporal Decision-Making reports error from the activation-window center instead of reaction latency. P95 is marked insufficient for the initial sample size. Use the six-game score command above for the overall success percentage.

For a runnable one-trial example, use [configs/example-oracle.json](configs/example-oracle.json). Its generated [oracle result sample](examples/oracle-one-trial.json) is labelled control data and should not be read as visual-agent performance.

## Validate changes

```sh
npm run typecheck
npm test
```

The test suite uses Chromium and scripted fixtures. It does not require a commercial model account. The full-profile test runs the new 30 trials through the real runner. Other tests deliberately wait for real browser deadlines, omissions, withholding, and multi-step sequences, so a complete suite takes several minutes. Use `npm run test:profiles` for quick count/plan/archive checks, or run the relevant test file while editing. The old 90-trial archive is checked by replaying saved plans and grades, without running 90 new browser trials.

For contribution steps, see [CONTRIBUTING.md](CONTRIBUTING.md). Other guides cover [Codex CLI](docs/codex-cli-smoke.md), [Claude Code](docs/claude-code-validation.md), [timing validation](docs/timing-validation.md), and [benchmark design](docs/design.md).

## License

ReactBench is licensed under Apache-2.0. See [LICENSE](LICENSE).
