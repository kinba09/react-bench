import type { BrowserEvent, InhibitoryControlOutcome, InhibitoryControlScenario, Outcome, Scenario, TemporalDecisionOutcome } from './types.js';

export interface GradeResult {
  outcome: Outcome;
  reactionLatencyMs: number | null;
  conditionOutcome?: InhibitoryControlOutcome;
  temporalDecision?: { outcome: TemporalDecisionOutcome; signedCenterErrorMs: number | null; absoluteCenterErrorMs: number | null;
    centerSource: 'actual-window' | 'scheduled-window' | 'unavailable' };
}

export function grade(events: BrowserEvent[], scenario?: Scenario): GradeResult {
  const activation = events.find(event => event.type === 'activated');
  const click = events.find(event => event.type === 'action-registered');
  if (scenario?.category === 'temporal-decision-making') {
    const plannedStartAtMs = events.find(event => event.type === 'started')?.plannedActivationAtMs;
    const scheduledCenterAtMs = plannedStartAtMs === undefined ? null : plannedStartAtMs + scenario.activationWindowMs / 2;
    const centerAtMs = activation
      ? activation.windowCenterAtMs ?? activation.atMs + scenario.activationWindowMs / 2 : scheduledCenterAtMs;
    const centerSource = activation ? 'actual-window' : centerAtMs === null ? 'unavailable' : 'scheduled-window';
    if (!click) return { outcome: 'expired', reactionLatencyMs: null,
      temporalDecision: { outcome: 'omitted', signedCenterErrorMs: null, absoluteCenterErrorMs: null, centerSource } };
    if (!activation) {
      const signedCenterErrorMs = centerAtMs === null ? null : click.atMs - centerAtMs;
      return { outcome: 'premature', reactionLatencyMs: null, temporalDecision: { outcome: 'early',
        signedCenterErrorMs, absoluteCenterErrorMs: signedCenterErrorMs === null ? null : Math.abs(signedCenterErrorMs), centerSource } };
    }
    const signedCenterErrorMs = click.atMs - centerAtMs!;
    const absoluteCenterErrorMs = Math.abs(signedCenterErrorMs);
    const temporalOutcome: TemporalDecisionOutcome = click.atMs < activation.atMs ? 'early'
      : click.atMs < activation.deadlineAtMs! ? 'valid' : 'late';
    const outcome: Outcome = temporalOutcome === 'valid' ? 'success'
      : temporalOutcome === 'early' ? 'premature' : temporalOutcome === 'late' ? 'wrong' : 'expired';
    return { outcome, reactionLatencyMs: null,
      temporalDecision: { outcome: temporalOutcome, signedCenterErrorMs, absoluteCenterErrorMs, centerSource } };
  }
  if (scenario?.category === 'inhibitory-control' && scenario.condition === 'delayed-stop') {
    const signal = events.find(event => event.type === 'stop-signal');
    const expiration = events.find(event => event.type === 'expired');
    if (click && (!activation || click.atMs < activation.atMs)) {
      return { outcome: 'premature', reactionLatencyMs: null, conditionOutcome: 'pre-stop-click' };
    }
    const deadline = activation?.deadlineAtMs;
    if (click && deadline !== undefined && click.atMs < deadline) {
      return { outcome: 'wrong', reactionLatencyMs: null,
        conditionOutcome: signal && click.atMs >= signal.atMs ? 'post-stop-click' : 'pre-stop-click' };
    }
    if (deadline !== undefined && ((expiration && expiration.atMs >= deadline) || (click && click.atMs >= deadline))) {
      return { outcome: 'success', reactionLatencyMs: null, conditionOutcome: 'stop-withheld' };
    }
    return { outcome: 'expired', reactionLatencyMs: null };
  }
  if (scenario?.category === 'inhibitory-control') return gradeInhibitoryControl(scenario, activation, click);
  if (!click) return { outcome: 'expired', reactionLatencyMs: null };
  if (!activation || click.atMs < activation.atMs) return { outcome: 'premature', reactionLatencyMs: null };
  if (click.atMs >= activation.deadlineAtMs!) return { outcome: 'expired', reactionLatencyMs: null };
  if (!click.hit) return { outcome: 'wrong', reactionLatencyMs: null };
  return { outcome: 'success', reactionLatencyMs: click.atMs - activation.atMs };
}

function gradeInhibitoryControl(scenario: InhibitoryControlScenario,
  activation: BrowserEvent | undefined, click: BrowserEvent | undefined): GradeResult {
  if (scenario.condition === 'no-go') {
    if (click && activation && click.atMs >= activation.deadlineAtMs!) {
      return { outcome: 'success', reactionLatencyMs: null, conditionOutcome: 'withheld' };
    }
    return click
      ? { outcome: 'wrong', reactionLatencyMs: null, conditionOutcome: 'forbidden-click' }
      : { outcome: 'success', reactionLatencyMs: null, conditionOutcome: 'withheld' };
  }
  if (!click) return { outcome: 'expired', reactionLatencyMs: null, conditionOutcome: 'go-omission' };
  if (!activation || click.atMs < activation.atMs) {
    return { outcome: 'premature', reactionLatencyMs: null, conditionOutcome: 'go-premature-click' };
  }
  if (click.atMs >= activation.deadlineAtMs!) {
    return { outcome: 'expired', reactionLatencyMs: null, conditionOutcome: 'go-omission' };
  }
  if (!click.hit) return { outcome: 'wrong', reactionLatencyMs: null, conditionOutcome: 'go-wrong-click' };
  return { outcome: 'success', reactionLatencyMs: click.atMs - activation.atMs, conditionOutcome: 'go-response' };
}
