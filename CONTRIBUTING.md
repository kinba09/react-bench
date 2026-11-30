# Contributing

Thanks for helping improve ReactBench. Keep changes small, testable, and consistent with the benchmark's timing and data limits.

## Set up

Install Node.js 20.11 or newer, then run:

```sh
npm ci
npm run browsers
```

## Make and check a change

1. Open an issue or describe the behavior the change should add or fix.
2. Keep game setup, event collection, grading, and reporting in their existing modules.
3. Add a scripted Chromium test for observable behavior, report evidence, and timing boundaries. Mark scripted results as fixtures; do not present them as genuine model runs.
4. Use `npm run test:profiles` for quick trial-count, seeded-plan, and archive checks; run the relevant test file while iterating, then run the complete checks before opening a pull request:

   ```sh
   npm run typecheck
   npm test
   ```

5. In the pull request, describe the behavior, how to reproduce it, and the checks you ran.

Tests and CI must work without paid-model credentials. Keep oracle controls separate from visual-agent results. Do not invent model/tool timing, claim physical display-onset precision, or add screenshot capture to the required session flow. See [benchmark design](docs/design.md) and the [browser-session guide](docs/browser-sessions.md) for the project contracts.

## Data and reports

Do not commit credentials, private run exports, or genuine agent results without permission. Public example data must be clearly labelled as oracle or fixture evidence and must not imply visual-agent performance.

## License

Contributions are shared under the project's [Apache-2.0 license](LICENSE).
