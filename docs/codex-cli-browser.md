# Run Codex CLI with its own browser

The standalone Playwright MCP route completed a genuine one-trial smoke check and the original 90-trial profile on 2026-11-30. The tested setup was Codex CLI 0.158.0, ChatGPT sign-in, gpt-6-luna with xhigh reasoning, and Playwright MCP 0.0.86. See the [evaluation record](evaluations/codex-cli-2026-11-30.md) for results and limits.

The [published results archive](leaderboard/README.md) includes all six scored exports and readable trial reports. The [category leaderboard](leaderboard/leaderboard.md) shows this first baseline with timing sample counts and complete setup labels.

The participant uses this loop:

```text
Codex CLI → Playwright MCP → Chromium → ReactBench
               screenshots ←         → coordinate input
```

The browser tool belongs to the agent. ReactBench supplies the task, event grading, and exports.

## Set up

From the repository folder:

```sh
npm ci
npm run browsers
npm install --prefix .scratch/codex-browser --no-audit --no-fund \
  --ignore-scripts @playwright/mcp@0.0.86

codex --version
codex login status
codex debug models
```

Install and authenticate the official Codex CLI if needed. Use a model and reasoning effort available to the signed-in account. Supported local authentication and account usage limits belong to Codex; ReactBench never receives credentials. The verified run used ChatGPT sign-in, without a ReactBench API key.

The optional MCP package stays in the ignored `.scratch/` folder. The launcher uses Chromium installed by `npm run browsers`, so a system Chrome installation is unnecessary. `--mcp-cli PATH` and `--browser-executable PATH` support other installation locations. The MCP package is pinned to the tested version.

## Start a smoke session

In terminal 1, replace `MODEL` and `CLI_VERSION` with the selected model and installed CLI version:

```sh
npm run session -- --config configs/codex-cli-smoke.json \
  --output results/codex-smoke-a --no-open --port 0 \
  --agent 'Codex CLI' --model MODEL --client 'Codex CLI CLI_VERSION' \
  --tool 'Playwright MCP 0.0.86 (vision; screenshots and coordinate clicks)' \
  --data-origin genuine \
  --context-policy 'Fresh CLI conversation; xhigh reasoning; one trial; isolated browser'
```

Keep this process running. It prints a loopback session URL. The [smoke configuration](../configs/codex-cli-smoke.json) has one trial and a relaxed 45-second response window. Its score is not comparable to the standard profile.

In terminal 2, use that exact URL:

```sh
node scripts/codex-browser-agent.mjs SESSION_URL \
  --model MODEL --effort xhigh --trials 1 \
  --output results/codex-smoke-a/agent
```

The launcher requires a new agent log directory and will not overwrite an existing one. Add `--dry-run` to inspect the prompt, tool settings, and command without calling the model or opening a browser. `--trials` tells the participant how many trials to finish; it does not change the session configuration.

After the participant finishes, inspect terminal 1 and its `results.json` or `report.html`. A zero launcher exit code only means the CLI process finished normally; the benchmark export establishes task completion and score. Stop terminal 1 with Ctrl+C after inspecting the export.

## Run the standard profile

Use the same two-terminal procedure with each configuration below, a new output directory for each category, and `--trials 5` in the participant command. Keep the model, effort, seed, and browser settings matched across categories.

| Category | Configuration | Trials |
| --- | --- | ---: |
| Visual Reaction | configs/visual-reaction.json | 5 |
| Target Acquisition | configs/target-acquisition.json | 5 |
| Dynamic Tracking | configs/dynamic-tracking.json | 5 |
| Inhibitory Control | configs/inhibitory-control.json | 5 |
| Multi-Step Reaction | configs/multi-step-reaction.json | 5 |
| Temporal Decision-Making | configs/temporal-decision-making.json | 5 |

For example, start terminal 1 with `--config configs/target-acquisition.json --output results/codex-target-a`, then start terminal 2 with `--trials 5 --output results/codex-target-a/agent`. Update the context-policy label to say one fresh CLI conversation and isolated browser per category, with context retained across its five trials. These six sessions now total 30 trials. The recorded 90-trial run retains its original 15-trial configurations in the results archive.

Inhibitory Control selects one seeded condition per level, balancing go, no-go, and delayed-stop across five trials (counts 2, 2, and 1). Each complete Multi-Step sequence counts as one trial. Failed or expired trials remain failures; continue to the next trial without changing deadlines or replaying the outcome. The default `npm run benchmark` command runs the privileged offline oracle, not a Codex participant.

## What the launcher configures

[scripts/codex-browser-agent.mjs](../scripts/codex-browser-agent.mjs) launches an ephemeral CLI conversation in a fresh temporary working directory. It ignores user configuration for that invocation while retaining local Codex authentication, and selects the requested model/effort explicitly.

The standalone MCP process has an isolated Chromium profile and a 1280 × 720 viewport. Automatic DOM snapshots, generated code, and page-provided WebMCP tools are disabled. The browser tool list is limited to navigation, full-viewport screenshots, coordinate clicks, wheel scrolling, and close. Those tools are explicitly approved for the invocation so noninteractive Codex does not fail while trying to ask for permission. Shell execution retains the read-only sandbox, and the participant prompt prohibits shell/source access and hidden-state inspection.

The browser origin filter is a convenience restriction, not a host security boundary. This remains a trusted local evaluation protocol. Other tool use or shell execution appearing in CLI events is flagged in the log audit; do not use such a run as visual-agent evidence.

## Logs and timing

ReactBench writes the category's `results.json`, `trials.jsonl`, and `report.html`. The participant log directory adds:

- `invocation.json` and `participant-prompt.txt`: exact setup and instructions.
- `codex-events.jsonl` and `codex-stderr.log`: CLI events and diagnostics.
- `event-receipt-times.jsonl` and `observation-timing.json`: screenshot-call durations, observation intervals, tool names, and protocol violations.
- `codex-final.txt` and `exit.json`: CLI final message and process outcome.

Reaction latency comes from browser activation to input registration on the same browser clock. Observation logs use a separate launcher clock. Screenshot-call duration measures receipt of CLI tool-start to tool-complete events, including tool and transport overhead. Screenshot intervals include preparation and inter-trial work; they are not an imposed capture rate or an active-trial-only cadence.

Individual model-request latency is not exposed by `codex --json`, so it remains unavailable. Do not label gaps between tool calls as pure model inference time or subtract them from browser-clock reaction latency. Raw logs can contain page screenshots and local paths; review them before sharing.

## Failure and cancellation

- **native pipe closed before response:** earlier runs tried the desktop app's `cua_repl` bridge from a separate CLI process. Use the standalone browser route above. An enabled server entry does not prove a working browser connection.
- **MCP tool call requires approval, but approval policy is never:** the noninteractive CLI cannot display the required prompt. Use the launcher's scoped per-tool settings; do not disable the sandbox globally.
- **Missing Chromium:** run `npm run browsers` or pass its executable path.
- **Timeout or interruption:** the launcher stops its CLI process and records an explicit outcome. It does not cancel the separate ReactBench session. Stop terminal 1 with Ctrl+C to preserve finished trials as an incomplete run.
- **Pending or lost input:** settle or cancel tool actions before acknowledging readiness. If control is lost, cancel the session. Native input has no originating trial/tool-call ID, so arbitrary queued input cannot be attributed or cancelled by ReactBench.
- **Reload during an active trial:** the unfinished browser trace cannot be recovered. Cancel and start a new run.

Credential-free [launcher tests](../tests/codex-browser-launcher.test.mjs) use a fake CLI process to check invocation, logging, failure propagation, and timeout cleanup. [Browser session tests](../tests/session.test.mjs) separately exercise ordinary input, readiness, cancellation, and exports. Fixtures are not genuine Codex results.

## Earlier attempts and references

On 2026-11-25 and 2026-11-29, attempts through the desktop bridge failed before Start. A further 2026-11-30 gpt-6-luna attempt failed with the same native-pipe error and exported a cancelled session with zero recorded trials. The standalone Playwright route then passed a 45-second smoke trial at 4841.3 ms and the full profile. These results validate that exact route, not every Codex browser tool or client installation.

OpenAI documents that the [built-in browser is unavailable in Codex CLI](https://learn.chatgpt.com/docs/browser?surface=cli). The [Codex MCP guide](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) describes independent servers and per-tool policies. Microsoft's [Playwright MCP documentation](https://github.com/microsoft/playwright-mcp) covers vision tools, snapshot modes, and browser executables.
