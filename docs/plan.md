# ReactBench implementation plan

## Direction

ReactBench opens or serves a benchmark game in a browser. Agents work on that page through their own browser/computer tools. ReactBench owns rules, seeded scheduling, deadlines, browser-registered events, deterministic grading, and exports. Agents own observation and task input. Remove the benchmark-owned screenshot feed, continuous sampler requirement, fixed screenshot cadence, and mandatory screenshot/action MCP bridge from external-agent evaluation.

Visual Reaction, Target Acquisition, Dynamic Tracking, Inhibitory Control, Multi-Step Reaction, and Temporal Decision-Making support scored browser sessions with explicit preparation and start controls, native-tool input, cancellation, and result exports. Multi-Step Reaction is implemented in PR #26; Temporal Decision-Making was added in PR #25. The browser-session work is documented in the [session guide](browser-sessions.md). [Native timing validation](timing-validation.md) maps all #10 criteria to implementation and tests. Continuous screenshot capture has been removed from both sessions and the separately labelled offline oracle.

## Scored sessions delivered

- `npm run session` opens the scored page; `--no-open` supports agents that open their own browser.
- Three seeded Visual Reaction trials at level 1 by default. Browser-event clocks drive scoring; agent input bypasses internal adapters.
- Target Acquisition sessions use the existing five levels and seeded boards. The report records each level's object count, outcomes, and reaction latency for successful picks.
- Dynamic Tracking sessions use all five levels. At levels 4 and 5, the report records Watch, Hidden, and Click phases and measures reaction latency from reappearance.
- Inhibitory Control sessions report go responses, no-go withholding, and delayed-stop outcomes, including clicks before or after the stop signal.
- Multi-Step Reaction sessions score 2, 3, 4, 6, and 8 cue sequences and export per-cue evidence.
- Temporal Decision-Making uses 4, 3, 2, 1, and 0.5-second valid intervals. Browser sessions and offline reports retain early, valid, late, and omitted outcomes plus signed and absolute error from the actual window center, or the scheduled center for clicks before activation.
- The participant claims the session on Start. Before preparing the next trial, the participant confirms that pending tool actions have finished. The clock for that trial waits for Start.
- Completed traces are submitted once, retries are idempotent, and export failures offer Retry. Cancellation writes an explicitly incomplete report.
- Schema 2 removes required screenshots/capture cadence. Actual per-trial display settings are exported; native-tool dispatch/model timing is not invented.
- Credential-free Chromium tests cover native-input success/failures, readiness/isolation, participant ownership, cancellation, export retry, and the oracle with capture disabled. Native timing tests add slow observations, late decisions, in-flight mouse calls, stale moving-target clicks, pending input after cancellation, and two viewport/scale profiles.

The default full profile now has 30 trials: six games × five levels × one trial. Inhibitory Control samples one balanced condition per level. The original 90-trial data and explicit `legacy-90` replay remain available; different profiles stay separate in comparisons.

## Next priorities

1. **Validate a genuine Claude Code run — [#13](https://github.com/kinba09/react-bench/issues/13).** The local browser route, prerequisites, repeat procedure, and credential-free lifecycle fixture are documented in [the Claude Code validation guide](claude-code-validation.md). A live authenticated run remains unverified because this workspace has no Claude Code installation or local login. Do not claim live support from the fixture.

   Codex CLI completed a genuine smoke check and all 90 standard trials on 2026-11-30 through standalone Playwright MCP. The [repeat procedure](codex-cli-browser.md) and [evaluation record](evaluations/codex-cli-2026-11-30.md) identify the exact model, tool, context, outcomes, and timing limits. The separate desktop browser bridge remains unvalidated from CLI.

## Parallel work and dependencies

Agree on the session/trial lifecycle and event/result schema before concurrent implementations. Share session/trial IDs, readiness/start/complete/cancel states, browser event clocks, export shape, and metadata for the external tool setup. No observation buffer or screenshot rate belongs in the required session contract.

- **Native timing validation (#10)** builds on the merged session contract in #11. Its acceptance evidence is in [the timing guide](timing-validation.md).
- **Game coverage (#8/#9)** is implemented against the shared session and timing contract: Multi-Step Reaction exports per-cue evidence, and Temporal Decision-Making records actual activation-window boundaries and center-relative error.
- **Claude Code (#13)** uses its official local CLI and Claude in Chrome extension; the fixture is CI-safe and the real run is opt-in. **Codex (#12)** now has a genuine full-profile run through its standalone Playwright MCP browser tool. Client results apply to the declared complete setup; new tools or installations need their own connection check.
- **Reports and complete profile (#14/#15)** use the shared event/result schema. The full profile runs all six categories in real Chromium, re-grades saved traces, and is covered by credential-free CI; genuine paid-client access is not a prerequisite for offline validation.

## Required acceptance evidence

- A scripted browser participant can finish a seeded scored session and export results with no ReactBench screenshot calls, image feed, or image/action adapter.
- Slow observation/reasoning never pauses the game. Missed windows and incorrect actions remain failures.
- Browser activation and input registration use the same clock. External tool/model timings are optional and labelled by source and availability.
- Completed or cancelled trials cannot be rescored. The inter-trial pause, acknowledgement, and explicit Start keep scoring closed until the next trial begins. Native input lacks an originating trial ID, so external tools must settle or cancel pending input before the next trial.
- Fresh agent context is an external launcher/operator policy and is reported honestly. The page does not claim to reset arbitrary agent memory.
- Hidden ground truth and future scenarios are not participant controls. Visual-task rules and privileged-oracle separation remain in force.
- Oracle and external-agent runs are labelled separately; matched game/browser profiles and declared tool/context policies govern comparisons. Missing tool telemetry never prevents game-event scoring.

## Scope of this update

Issues #10 and #11 are closed. Multi-Step Reaction #8 is implemented in PR #26, Temporal Decision-Making #9 in PR #25, and the full offline profile #15 in PR #30. Codex CLI has a genuine 90-trial result with a repeatable standalone browser route. Issue #13 has a documented Claude Code route and controlled fixture; live Claude authentication is unavailable in this workspace. Active-trial page reload cannot recover its unfinished trace, so cancel and start a new run. Further genuine client runs and repeated measurements remain follow-up work.
