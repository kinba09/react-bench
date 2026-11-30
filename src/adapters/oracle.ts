import { setTimeout as sleep } from 'node:timers/promises';
import type { OracleContext, PrivilegedAdapter } from '../types.js';
import { benchmarkVersion } from '../provenance.js';

/** Privileged control: this deliberately uses environment state, never a fair visual competitor. */
export class OracleAdapter implements PrivilegedAdapter {
  metadata = { name: 'scripted-playwright-oracle', model: null, access: 'privileged-oracle' as const, adapterVersion: benchmarkVersion,
    client: 'ReactBench offline runner', tool: 'Playwright Chromium mouse',
    contextPolicy: 'Fresh browser context per trial; privileged oracle reads hidden scenario state.' };
  async prepare(_context: OracleContext): Promise<void> {}
  async waitForActive(context: OracleContext): Promise<boolean> {
    while (!context.signal.aborted) {
      const state = await context.oracle.snapshot();
      if (state.phase === 'complete') return false;
      if (state.phase === 'active') return true;
      await sleep(10, undefined, { signal: context.signal });
    }
    return false;
  }
  async run(context: OracleContext): Promise<void> {
    if (!await this.waitForActive(context)) return;
    let state = await context.oracle.snapshot();
    if (state.condition === 'no-go' || state.condition === 'delayed-stop') return;
    if (state.cue) {
      let current: typeof state | undefined = state;
      while (!context.signal.aborted && current?.phase === 'active' && current.cue) {
        await context.input.click(current.target.x, current.target.y);
        if (!await this.waitForActive(context)) return;
        current = await context.oracle.snapshot();
      }
      return;
    }
    const temporalWindow = state.temporalWindow;
    if (temporalWindow) {
      while (!context.signal.aborted && state.phase !== 'complete' && state.nowMs < temporalWindow.centerAtMs) {
        await sleep(Math.min(20, temporalWindow.centerAtMs - state.nowMs), undefined, { signal: context.signal });
        state = await context.oracle.snapshot();
      }
      if (!context.signal.aborted && state.phase !== 'complete') await context.input.click(state.target.x, state.target.y);
      return;
    }
    if (state.target) {
      await context.input.click(state.target.x, state.target.y);
      return;
    }
    const target = state.objects?.find(object => object.id === state.requiredTargetId);
    if (target) await context.input.click(target.x, target.y);
  }
}
