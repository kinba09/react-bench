# Codex CLI browser smoke validation

**Current validated route:** use the [standalone Playwright MCP guide](codex-cli-browser.md). On 2026-11-30, Codex CLI with gpt-6-luna/xhigh completed both a one-trial smoke check and the original 90-trial profile. The [evaluation record](evaluations/codex-cli-2026-11-30.md) gives the exact setup and results. The desktop-bridge procedure below is historical and failed before Start.

This is an opt-in integration check, not a benchmark comparison. It uses one Visual Reaction level 1 trial, a seeded 1.5–2 second initial wait, and a relaxed 45-second response window. Keep it separate from standard profile results.

## Earlier desktop-bridge attempts

On 2026-11-29, Codex CLI 0.158.0 reported `Logged in using ChatGPT` from `codex login status`. The run used `gpt-6-sol` with an explicit model selection. This verifies the local ChatGPT sign-in path used by the CLI; it does not establish an account's subscription entitlement, API billing status, or remaining usage. ReactBench does not receive or store the user's credentials.

`codex mcp list` showed `cua_repl` as enabled and `computer-use` as disabled (the Auth column showed `Unsupported`). In a fresh ephemeral `codex exec` conversation, the CLI attempted `cua.createBrowserTab("iab", "<session URL>", { visible: true })` through `cua_repl` to open the local session in the in-app browser. The call returned `native pipe closed before response`, with no tab state returned. Start was not pressed, and no click was attempted. No alternate browser or screenshot feed was used.

The local one-trial session was then cancelled. Its export records `status: cancelled`, `plannedTrials: 1`, and `recordedTrials: 0` under `results/codex-cli-smoke-2026-11-29/`. The tool transport failure is the concrete reason this attempt could not produce a genuine scored Codex run. The later standalone route validates a different browser setup; the desktop bridge remains unvalidated from a separate CLI process.

An earlier attempt on 2026-11-25 also failed before Start: the browser tool returned `native pipe closed before response`, and the subsequent native-app attempt reported `Computer Use was not approved to use Brave Browser`. Access from a Codex desktop parent chat does not establish that a separate CLI process can use the same browser.

## Historical desktop-bridge procedure

For new runs, follow the [standalone browser procedure](codex-cli-browser.md) instead. These commands are retained to explain the failed attempts.

1. In the terminal that will run Codex, check `codex --version`, `codex login status`, `codex debug models`, and `codex mcp list`. Use a model available to that account. The [smoke profile](../configs/codex-cli-smoke.json) is intentionally not comparable to standard benchmark results.
2. Start a fresh local session. For example:

   ```sh
   npm run session -- --config configs/codex-cli-smoke.json \
     --output results/codex-cli-smoke-run --no-open --port 0 \
     --agent 'Codex CLI' --model MODEL --client 'Codex CLI VERSION' \
     --tool 'ACTUAL BROWSER TOOL' \
     --context-policy 'Fresh CLI conversation; single-trial smoke run'
   ```

   Give the printed session URL to a browser tool running on the same host, or use a host-reachable URL if the browser runs elsewhere. A `127.0.0.1` URL works only from the machine that owns the session listener.
3. Start a fresh, ephemeral Codex CLI conversation with a model available to that account:

   ```sh
   codex exec --ephemeral --json --model MODEL --sandbox read-only \
     --skip-git-repo-check -C /private/tmp -
   ```

   Prompt it to open the printed URL with its own visible browser/computer tool, read the page rules, press Start, observe the live page, and act once. Do not provide screenshots from ReactBench or allow shell commands, source, DOM/canvas inspection, page JavaScript, developer tools, or the session API. If the configured browser tool fails, record the exact error and stop; a desktop browser opened separately is not evidence that the CLI can access it.
4. After a completed or failed attempt, let pending tool actions settle before acknowledging readiness. If control of pending input is lost, cancel the session rather than preparing another trial. Browser events do not carry a native tool-call ID, so ReactBench cannot cancel or attribute arbitrary queued input. `--context-policy` records the operator's policy; it does not reset the CLI context.
5. Keep the JSON, JSONL, and HTML exports with the opt-in run record. Browser activation and click timing come from ReactBench's browser clock. Record external tool timing only when the CLI exposes it; model-processing time remains unavailable otherwise. Account usage/limits are determined by the local Codex authentication and selected model, not by ReactBench.

ReactBench's credential-free [session tests](../tests/session.test.mjs) and [handoff tests](../tests/session-handoff.test.mjs) use controlled browser participants to check scoring, readiness, cancellation, and inter-trial isolation. They validate the session protocol only; they are not Codex runs and must not be presented as agent performance evidence.
