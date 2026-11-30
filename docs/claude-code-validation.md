# Claude Code browser-session validation

ReactBench can hand a scored session URL to Claude Code while Claude Code owns the browser observation and input loop. The supported path here is the local Claude Code CLI with its official Claude in Chrome extension. ReactBench starts the page and records browser events; it does not send screenshots, poll the display, or provide a screenshot/action MCP bridge.

## Prerequisites and authentication

- Install the official [Claude Code CLI](https://code.claude.com/docs/en/quickstart) on the machine that can reach the ReactBench URL.
- For the Chrome integration, use Google Chrome or Microsoft Edge (or a supported Chromium browser), and install Claude in Chrome extension version 1.0.36 or later.
- Sign in to Claude Code with `/login` using a direct Anthropic Pro, Max, Ultra, Team, or Enterprise plan. The Chrome integration is unavailable when Claude Code is authenticated only with an API key, a long-lived setup token, or a third-party provider such as Bedrock, Google Cloud, or Microsoft Foundry.
- Start the CLI with `claude --chrome`. Confirm the extension is connected with `/chrome`; Claude Code asks for site permission when it first opens the local session. The browser and CLI must be on the same machine so the extension can reach the printed loopback URL. WSL is not supported by this browser integration.

Authentication stays in the official Claude Code login flow on the local machine. Do not copy tokens, cookies, browser profiles, or credential files into ReactBench, the repository, command arguments, or result exports. Do not commit local Claude settings or session files.

See Anthropic's current [Chrome integration prerequisites and setup](https://code.claude.com/docs/en/chrome) and [authentication methods](https://code.claude.com/docs/en/authentication) before a live run; plan eligibility and organization policy can change.

## Controlled CI fixture

`tests/claude-code-session.test.mjs` runs with the normal `npm test` suite and makes no Claude or paid-model calls. A scripted Chromium participant opens the same session URL, reads the visible rules, starts a trial, acts through native browser input, waits for the page's pending-action acknowledgement before preparing the next trial, then cancels and verifies partial exports. The test replaces the participant page's screenshot method with a failure.

This fixture checks the browser-session contract, metadata plumbing, completion/cancellation, quiescence, and exports. Its report deliberately labels Playwright and the fixture client; it does not prove Claude Code is installed, authenticated, connected to Chrome, or capable of completing the benchmark.

## Opt-in authenticated run

Use a short, fresh Visual Reaction session first. Run the local server in one terminal:

```sh
npm run session -- --seed claude-smoke-2026-11-29 \
  --output results/claude-smoke-2026-11-29 --no-open --port 0 \
  --agent 'Claude Code' --model '<active model shown by the client>' \
  --client 'Claude Code <version>' --tool 'Claude in Chrome <extension version>' \
  --context-policy 'New Claude Code session for this run; no earlier task transcript'
```

Use the exact model/client/tool versions actually active in the run. If a value is unknown, leave it unknown rather than guessing. The CLI prints a `http://127.0.0.1:<port>/session/<id>` URL and keeps the server running. In a second terminal, start a fresh interactive session with `claude --chrome`, confirm `/chrome` reports the browser connected, then give Claude this task with the printed URL:

This gives the run a new Claude Code conversation, reused across its trials. It does not clear user/project `CLAUDE.md` instructions or Claude Code auto memory; keep them stable and note their presence in the context policy.

> Open the ReactBench session URL in a new tab using Claude in Chrome. Read the visible task rules and session status before pressing Start. Use only your own browser tools to observe the page and click the visible task target. Do not inspect source code, evaluate page JavaScript, read hidden state, inspect network requests or developer tools, or read seeds or host files. Wait for each browser action to finish. After a trial is recorded, confirm pending tool actions have finished before preparing the next trial. Complete the run and report the score shown by the page and any browser-tool failure.

Claude's tool may use its own page-reading or screen-observation actions as needed. Those actions belong to Claude in Chrome; ReactBench does not request or collect screenshots. Give the client time to finish each action before acknowledging quiescence. The session's browser reaction timing is the interval from the software activation event to browser input registration; it includes the agent's complete observation, reasoning, and tool path. It is not isolated model-processing time. The report leaves `modelProcessingMs` unavailable.

The browser page requires one explicit Start per trial. If Claude's action is still running or its completion is uncertain, do not prepare the next trial. Use **Cancel session** in the page or press Ctrl+C in the server terminal to save a partial report. ReactBench cannot cancel arbitrary actions inside Claude Code or attribute a native pointer event to the trial that caused a delayed tool call; cancel the run if the pending action cannot be settled.

The run consumes the signed-in account's Claude Code usage and is subject to its plan and organization limits. Begin with the three level-one trials above; avoid automatic retries that would spend additional usage. A full six-game profile is 90 scored trials and should be planned separately. See Anthropic's [usage and cost guidance](https://code.claude.com/docs/en/costs).

## Validation status in this workspace

Checked on 2026-11-29: `claude` and `claude-code` are not installed or on PATH, and the local `~/.claude` configuration directory is absent. The Chrome/Edge installation and Claude in Chrome extension version could not be verified because `/chrome` is unavailable without the CLI. No genuine authenticated Claude Code session was started. The live Claude Code result is **unavailable in this environment**; fixture success is not evidence of live Claude Code support. Install and authenticate the official client, connect the extension, then run the opt-in procedure above to produce that evidence.
