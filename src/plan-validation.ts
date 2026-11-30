import { isDeepStrictEqual } from 'node:util';
import type { Scenario } from './types.js';

// Math.sin/cos may differ in their final bits across platforms. Permit only
// negligible rounding of generated tracking velocities (CSS pixels/second).
// https://tc39.es/ecma262/#sec-math.cos
const velocityRoundingTolerance = 1e-12;

export function matchesSeededPlan(recorded: Scenario[], planned: Scenario[]): boolean {
  if (recorded.length !== planned.length) return false;
  return recorded.every((scenario, index) => {
    const expected = planned[index]!;
    if (scenario.category !== 'dynamic-tracking' || expected.category !== 'dynamic-tracking') {
      return isDeepStrictEqual(scenario, expected);
    }
    if (scenario.objects.length !== expected.objects.length) return false;
    for (const [objectIndex, object] of scenario.objects.entries()) {
      const reference = expected.objects[objectIndex]!;
      for (const key of ['velocityX', 'velocityY'] as const) {
        if (!Number.isFinite(object[key]) || Math.abs(object[key] - reference[key]) > velocityRoundingTolerance) return false;
      }
    }
    return isDeepStrictEqual({ ...scenario, objects: scenario.objects.map((object, objectIndex) => ({
      ...object, velocityX: expected.objects[objectIndex]!.velocityX, velocityY: expected.objects[objectIndex]!.velocityY,
    })) }, expected);
  });
}
