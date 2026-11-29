import { createPlan, defaultConfig, defaultConfigFor, dynamicTrackingObjectCounts, dynamicTrackingReferenceBandPx, multiStepDirections, multiStepReactionLengths, targetAcquisitionObjectsByLevel, taskRegistry, temporalDecisionTimelineDurationMs, temporalDecisionWindowWidthsMs, validateConfig } from './registry.js';
import { grade } from './grader.js';
import type { AcquisitionObjectState, BrowserEnvironment, BrowserEvent, Category, InhibitoryControlScenario, MovingTargetState, MultiStepDirection, Scenario, SceneSnapshot, TargetSymbol, VisualReactionScenario } from './types.js';

const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;
const context = canvas.getContext('2d')!;
const status = document.querySelector<HTMLElement>('#status')!;
const instruction = document.querySelector<HTMLElement>('#instruction')!;
const progress = document.querySelector<HTMLElement>('#progress')!;
const levelLabel = document.querySelector<HTMLElement>('#level-label')!;
const result = document.querySelector<HTMLElement>('#result')!;
const attemptLabel = document.querySelector<HTMLElement>('#attempt-label')!;
const reference = document.querySelector<HTMLElement>('#reference')!;
const referenceSymbol = document.querySelector<HTMLCanvasElement>('#reference-symbol')!;
const responseWindowLabel = document.querySelector<HTMLElement>('#window-label')!;
const phaseCountdown = document.querySelector<HTMLElement>('#phase-countdown')!;
const categoryTitle = document.querySelector<HTMLElement>('#category-title')!;
const categorySubtitle = document.querySelector<HTMLElement>('#category-subtitle')!;
const controlled = new URLSearchParams(location.search).has('controlled');
const sessionMode = location.pathname.startsWith('/session/');
document.querySelector<HTMLElement>('#practice-controls')!.hidden = controlled || sessionMode;
const access = new URLSearchParams(location.search).get('access');
document.querySelector<HTMLElement>('#mode')!.textContent = !controlled ? 'Local practice'
  : access === 'privileged-oracle' ? 'Oracle control baseline' : 'Visual agent evaluation';
let scenario: Scenario;
let phase: SceneSnapshot['phase'] = 'prepared';
let events: BrowserEvent[] = [];
let target = { x: 0, y: 0, radius: 42 };
let objects: AcquisitionObjectState[] = [];
let motionStartedAtMs: number | null = null;
let lastCountdownSecond: number | null = null;
let referenceValue: SceneSnapshot['reference'] = null;
let plannedActivation = 0;
let plannedStopAtMs: number | null = null;
let stopShown = false;
let watchDeadline = 0;
let hiddenDeadline = 0;
let deadline = 0;
let lateDeadline = 0;
let trialStartedAtMs: number | null = null;
let animation = 0;
let keepTargetsHiddenAfterFinish = false;
let trialComplete: (() => void) | undefined;
let pointerTrialId: string | undefined;
let multiStepIndex = 0;

function reactionTargetAt(trial: VisualReactionScenario | InhibitoryControlScenario, rect: DOMRect): SceneSnapshot['target'] {
  return { x: rect.left + rect.width * trial.target.u,
    y: rect.top + rect.height * trial.target.v, radius: trial.target.radius };
}

function reflectedPosition(value: number, minimum: number, maximum: number): number {
  const span = maximum - minimum;
  if (span <= 0) return minimum;
  const cycle = ((value - minimum) % (span * 2) + span * 2) % (span * 2);
  return cycle <= span ? minimum + cycle : maximum - (cycle - span);
}

function movingTargetsAt(nowMs: number): MovingTargetState[] {
  if (scenario.category !== 'dynamic-tracking') return [];
  const rect = canvas.getBoundingClientRect();
  const elapsedSeconds = Math.max(0, nowMs - (motionStartedAtMs ?? nowMs)) / 1000;
  return scenario.objects.map(object => {
    const localX = reflectedPosition(object.u * rect.width + object.velocityX * elapsedSeconds, object.radius, rect.width - object.radius);
    const playableHeight = Math.max(0, rect.height - dynamicTrackingReferenceBandPx);
    const localY = reflectedPosition(dynamicTrackingReferenceBandPx + object.v * playableHeight + object.velocityY * elapsedSeconds,
      dynamicTrackingReferenceBandPx + object.radius, rect.height - object.radius);
    return { id: object.id, role: object.role, x: rect.left + localX, y: rect.top + localY, radius: object.radius };
  });
}

function drawStar(x: number, y: number, outerRadius: number, innerRadius: number): void {
  context.beginPath();
  for (let point = 0; point < 10; point++) {
    const radius = point % 2 === 0 ? outerRadius : innerRadius;
    const angle = -Math.PI / 2 + point * Math.PI / 5;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (point === 0) context.moveTo(px, py); else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
}

function drawSymbol(targetContext: CanvasRenderingContext2D, symbol: TargetSymbol, x: number, y: number, size: number): void {
  targetContext.save();
  targetContext.translate(x, y);
  targetContext.fillStyle = '#273443';
  targetContext.beginPath();
  const radius = size * 0.39;
  if (symbol === 'circle') {
    targetContext.arc(0, 0, radius, 0, Math.PI * 2);
  } else if (symbol === 'square') {
    targetContext.rect(-radius * 0.75, -radius * 0.75, radius * 1.5, radius * 1.5);
  } else if (symbol === 'triangle' || symbol === 'diamond' || symbol === 'hexagon' || symbol === 'star') {
    const count = symbol === 'triangle' ? 3 : symbol === 'diamond' ? 4 : symbol === 'hexagon' ? 6 : 10;
    for (let index = 0; index < count; index++) {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / count;
      const pointRadius = symbol === 'star' && index % 2 === 1 ? radius * 0.48 : radius;
      const pointX = Math.cos(angle) * pointRadius;
      const pointY = Math.sin(angle) * pointRadius;
      if (!index) targetContext.moveTo(pointX, pointY); else targetContext.lineTo(pointX, pointY);
    }
    targetContext.closePath();
  } else if (symbol === 'cross') {
    const arm = radius * 0.38;
    const reach = radius;
    targetContext.moveTo(-arm, -reach); targetContext.lineTo(arm, -reach);
    targetContext.lineTo(arm, -arm); targetContext.lineTo(reach, -arm);
    targetContext.lineTo(reach, arm); targetContext.lineTo(arm, arm);
    targetContext.lineTo(arm, reach); targetContext.lineTo(-arm, reach);
    targetContext.lineTo(-arm, arm); targetContext.lineTo(-reach, arm);
    targetContext.lineTo(-reach, -arm); targetContext.lineTo(-arm, -arm);
    targetContext.closePath();
  } else if (symbol === 'crescent') {
    targetContext.arc(0, 0, radius, 0, Math.PI * 2);
    targetContext.arc(radius * 0.48, -radius * 0.24, radius * 0.82, 0, Math.PI * 2, true);
    targetContext.fill('evenodd');
    targetContext.restore();
    return;
  } else if (symbol === 'heart') {
    targetContext.moveTo(0, radius * 0.88);
    targetContext.bezierCurveTo(-radius * 0.1, radius * 0.72, -radius * 1.1, radius * 0.1, -radius * 0.9, -radius * 0.42);
    targetContext.bezierCurveTo(-radius * 0.73, -radius * 0.95, -radius * 0.15, -radius * 0.86, 0, -radius * 0.42);
    targetContext.bezierCurveTo(radius * 0.15, -radius * 0.86, radius * 0.73, -radius * 0.95, radius * 0.9, -radius * 0.42);
    targetContext.bezierCurveTo(radius * 1.1, radius * 0.1, radius * 0.1, radius * 0.72, 0, radius * 0.88);
  } else if (symbol === 'flower') {
    const petal = radius * 0.42;
    for (let index = 0; index < 6; index++) {
      const angle = index * Math.PI / 3;
      targetContext.moveTo(Math.cos(angle) * radius * 0.56 + petal, Math.sin(angle) * radius * 0.56);
      targetContext.arc(Math.cos(angle) * radius * 0.56, Math.sin(angle) * radius * 0.56, petal, 0, Math.PI * 2);
    }
    targetContext.moveTo(radius * 0.27, 0);
    targetContext.arc(0, 0, radius * 0.27, 0, Math.PI * 2);
  }
  targetContext.fill();
  targetContext.restore();
}

const directionGlyph: Record<MultiStepDirection, string> = { up: '↑', right: '→', down: '↓', left: '←' };
function multiStepTargetAt(direction: MultiStepDirection, rect: DOMRect): SceneSnapshot['target'] {
  const index = multiStepDirections.indexOf(direction);
  const width = rect.width / multiStepDirections.length;
  return { x: rect.left + width * (index + 0.5), y: rect.top + rect.height / 2, radius: Math.min(width, rect.height) * 0.42 };
}
function drawMultiStep(): void {
  const rect = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.round(rect.width * pixelRatio);
  const height = Math.round(rect.height * pixelRatio);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);
  for (const [index, direction] of multiStepDirections.entries()) {
    const cellWidth = rect.width / multiStepDirections.length;
    const x = index * cellWidth;
    context.fillStyle = '#f8fafc';
    context.strokeStyle = '#dce4ec';
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(x + 5, 18, cellWidth - 10, rect.height - 36, 12);
    context.fill();
    context.stroke();
    context.fillStyle = '#273443';
    context.font = '600 52px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(directionGlyph[direction], x + cellWidth / 2, rect.height / 2 - 10);
    context.fillStyle = '#616a76';
    context.font = '600 12px system-ui, sans-serif';
    context.fillText(direction.toUpperCase(), x + cellWidth / 2, rect.height / 2 + 43);
  }
}

function paintReference(symbol: TargetSymbol): void {
  referenceSymbol.width = 40;
  referenceSymbol.height = 40;
  referenceSymbol.setAttribute('aria-label', `Reference shape: ${symbol}`);
  const referenceContext = referenceSymbol.getContext('2d')!;
  referenceContext.clearRect(0, 0, referenceSymbol.width, referenceSymbol.height);
  drawSymbol(referenceContext, symbol, 20, 20, 27);
}

function acquisitionObjectsAt(scenario: Extract<Scenario, { category: 'target-acquisition' }>, rect: DOMRect): AcquisitionObjectState[] {
  return scenario.objects.map(item => ({ id: item.id, x: rect.left + rect.width * item.u,
    y: rect.top + rect.height * item.v, radius: scenario.objectSizePx / 2, symbol: item.symbol, matching: item.matching }));
}

function draw(nowMs = performance.now()): void {
  const rect = canvas.getBoundingClientRect();
  if (scenario.category === 'multi-step-reaction') {
    drawMultiStep();
    const cue = phase === 'active' ? scenario.sequence[multiStepIndex] : undefined;
    if (cue) target = multiStepTargetAt(cue, rect);
    return;
  }
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.round(rect.width * pixelRatio);
  const height = Math.round(rect.height * pixelRatio);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);
  if (scenario.category === 'temporal-decision-making') {
    const left = 34;
    const right = rect.width - 34;
    const width = Math.max(1, right - left);
    const centerY = rect.height * 0.56;
    const toX = (offsetMs: number) => left + width * Math.max(0, Math.min(1, offsetMs / temporalDecisionTimelineDurationMs));
    const activation = events.find(event => event.type === 'activated');
    const timelineOriginAtMs = trialStartedAtMs;
    const scheduledStartOffsetMs = scenario.initialDelayMs;
    const windowStartOffsetMs = activation && timelineOriginAtMs !== null
      ? activation.atMs - timelineOriginAtMs : scheduledStartOffsetMs;
    const windowEndOffsetMs = activation?.deadlineAtMs !== undefined && timelineOriginAtMs !== null
      ? activation.deadlineAtMs - timelineOriginAtMs : windowStartOffsetMs + scenario.activationWindowMs;
    const windowCenterAtMs = activation?.windowCenterAtMs ?? (activation
      ? activation.atMs + scenario.activationWindowMs / 2 : null);
    const windowCenterOffsetMs = windowCenterAtMs !== null && windowCenterAtMs !== undefined && timelineOriginAtMs !== null
      ? windowCenterAtMs - timelineOriginAtMs : scheduledStartOffsetMs + scenario.activationWindowMs / 2;
    const validStartX = toX(windowStartOffsetMs);
    const validEndX = toX(windowEndOffsetMs);
    const targetCenterX = toX(windowCenterOffsetMs);
    const elapsed = trialStartedAtMs === null ? 0 : Math.max(0, nowMs - trialStartedAtMs);
    const markerX = toX(elapsed);
    context.fillStyle = '#f8fafc';
    context.fillRect(0, 0, rect.width, rect.height);
    context.fillStyle = '#536274';
    context.font = '600 12px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('Progress toward the activation window', rect.width / 2, centerY - 63);
    context.fillStyle = '#ffffff';
    context.strokeStyle = '#cfd8e2';
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(left, centerY - 11, width, 22, 11);
    context.fill();
    context.stroke();
    context.fillStyle = '#d8f0e2';
    context.beginPath();
    context.roundRect(validStartX, centerY - 11, Math.max(3, validEndX - validStartX), 22, 8);
    context.fill();
    context.strokeStyle = '#16804d';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(targetCenterX, centerY - 23);
    context.lineTo(targetCenterX, centerY + 23);
    context.stroke();
    context.fillStyle = '#16804d';
    context.font = '600 11px system-ui, sans-serif';
    context.fillText('CENTER', targetCenterX, centerY - 34);
    context.fillStyle = '#687483';
    context.font = '500 11px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText('START', left, centerY + 43);
    context.textAlign = 'right';
    context.fillText('10 s', right, centerY + 43);
    context.fillStyle = '#243446';
    context.beginPath();
    context.arc(markerX, centerY, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(markerX, centerY, 4, 0, Math.PI * 2);
    context.fill();
    target = { x: rect.left + rect.width / 2, y: rect.top + centerY, radius: 0 };
    objects = [];
    referenceValue = null;
    return;
  }
  if (scenario.category === 'visual-reaction' || scenario.category === 'inhibitory-control') {
    target = reactionTargetAt(scenario, rect);
    objects = [];
    referenceValue = null;
    context.beginPath();
    context.arc(target.x - rect.left, target.y - rect.top, target.radius, 0, Math.PI * 2);
    context.fillStyle = phase === 'complete' ? '#7c8591'
      : scenario.category === 'visual-reaction' ? phase === 'active' ? '#15804c' : '#cc423a'
        : phase === 'active' ? inhibitoryCue(scenario) === 'Go' ? '#15804c' : '#cc423a' : '#aeb6c0';
    context.fill();
    context.beginPath();
    context.arc(target.x - rect.left, target.y - rect.top, 4, 0, Math.PI * 2);
    context.fillStyle = '#ffffff';
    context.fill();
    return;
  }

  if (scenario.category === 'dynamic-tracking') {
    context.fillStyle = '#f8fafc';
    context.fillRect(0, 0, rect.width, rect.height);
    context.fillStyle = '#ffffff';
    context.strokeStyle = '#dce4ec';
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(14, 11, 188, 46, 9);
    context.fill();
    context.stroke();
    context.fillStyle = '#687483';
    context.font = '600 10px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText('REFERENCE', 25, 28);
    context.fillStyle = '#293746';
    context.font = '600 13px system-ui, sans-serif';
    context.fillText('Find the star', 25, 47);
    context.fillStyle = '#f2b544';
  drawStar(177, 34, 14, 6.5);

  if (phase === 'prepared' || phase === 'waiting' || phase === 'hidden' || (phase === 'complete' && keepTargetsHiddenAfterFinish)) return;

  const targets = movingTargetsAt(nowMs).sort((a, b) => Number(a.role === 'required') - Number(b.role === 'required'));
  for (const object of targets) {
    const x = object.x - rect.left;
    const y = object.y - rect.top;
    context.beginPath();
    context.arc(x, y, object.radius, 0, Math.PI * 2);
    context.fillStyle = '#e5edf5';
    context.fill();
    context.strokeStyle = '#55718c';
    context.lineWidth = 2;
    context.stroke();
    if (object.id === scenario.requiredTargetId) {
      context.fillStyle = '#e5a82e';
      drawStar(x, y, 13, 6);
    } else {
      context.beginPath();
      context.arc(x, y, 5, 0, Math.PI * 2);
      context.fillStyle = '#647f98';
      context.fill();
    }
  }
    return;
  }

  objects = acquisitionObjectsAt(scenario, rect);
  const matching = objects.find(item => item.matching)!;
  target = { x: matching.x, y: matching.y, radius: matching.radius };
  referenceValue = scenario.reference;
  if (phase === 'prepared' || phase === 'waiting') return;
  for (const item of objects) {
    const x = item.x - rect.left;
    const y = item.y - rect.top;
    context.beginPath();
    context.arc(x, y, item.radius, 0, Math.PI * 2);
    context.fillStyle = phase === 'complete' ? '#f0f2f5' : '#ffffff';
    context.fill();
    context.strokeStyle = '#aeb6c0';
    context.lineWidth = 1.5;
    context.stroke();
    drawSymbol(context, item.symbol, x, y + 0.5, scenario.objectSizePx * 0.62);
  }
}

function record(type: BrowserEvent['type'], atMs: number, extra: Partial<BrowserEvent> = {}): void {
  events.push({ trialId: scenario.id, type, atMs, clock: 'browser-performance', phase, ...extra });
}
function finish(message: string): void {
  keepTargetsHiddenAfterFinish = phase === 'hidden';
  phase = 'complete';
  cancelAnimationFrame(animation);
  status.textContent = 'Complete';
  phaseCountdown.hidden = true;
  instruction.textContent = message;
  draw();
  document.querySelector<HTMLButtonElement>('#start')!.disabled = false;
  trialComplete?.();
}
function finishExpiredWindow(now: number): void {
  const temporal = scenario.category === 'temporal-decision-making';
  record('expired', now, { deadlineAtMs: temporal ? lateDeadline : deadline,
    ...(scenario.category === 'multi-step-reaction' ? { stepIndex: multiStepIndex, cue: scenario.sequence[multiStepIndex] } : {}) });
  const graded = grade(events, scenario);
  const withheld = graded.conditionOutcome === 'withheld' || graded.conditionOutcome === 'stop-withheld';
  result.textContent = temporal ? 'Omitted' : withheld ? 'Withheld'
    : graded.conditionOutcome === 'go-omission' ? 'Go omission' : 'No response';
  finish(temporal ? 'No click was registered during the activation window or late-response grace.'
    : withheld ? 'Correctly withheld.' : 'Response window expired.');
}

function openTemporalWindow(now: number): void {
  if (scenario.category !== 'temporal-decision-making' || phase !== 'waiting') return;
  phase = 'active';
  deadline = now + scenario.activationWindowMs;
  lateDeadline = deadline + scenario.lateResponseMs;
  record('activated', now, { plannedActivationAtMs: plannedActivation, deadlineAtMs: deadline,
    windowCenterAtMs: now + scenario.activationWindowMs / 2 });
  status.textContent = 'Window open';
  instruction.textContent = 'Click once while the moving marker is inside the green window.';
  draw(now);
}

function closeTemporalWindow(now: number): void {
  if (scenario.category !== 'temporal-decision-making' || phase !== 'active') return;
  phase = 'late';
  record('phase-transition', now, { phaseDeadlineAtMs: lateDeadline });
  status.textContent = 'Window closed';
  instruction.textContent = 'The valid window closed. A click now counts as late.';
  draw(now);
}

function inhibitoryCue(trial: InhibitoryControlScenario): 'Go' | 'No-go' | 'Stop' {
  return trial.condition === 'no-go' ? 'No-go' : stopShown ? 'Stop' : 'Go';
}
function updateInhibitoryCountdown(trial: InhibitoryControlScenario, now: number): void {
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (remaining === lastCountdownSecond) return;
  status.textContent = `${inhibitoryCue(trial)} · ${remaining} s`;
  lastCountdownSecond = remaining;
}
function showInhibitoryCue(trial: InhibitoryControlScenario, now: number): void {
  const cue = inhibitoryCue(trial);
  lastCountdownSecond = null;
  updateInhibitoryCountdown(trial, now);
  instruction.textContent = cue === 'Go' ? 'Green cue: click the target once.'
    : cue === 'Stop' ? 'Stop cue: withhold until the response window ends.'
      : 'Red cue: do not click until the response window ends.';
}
function frame(): void {
  const now = performance.now();
  if (scenario.category === 'dynamic-tracking' && phase === 'watching' && now >= watchDeadline) {
    phase = 'hidden';
    hiddenDeadline = now + scenario.hiddenDurationMs;
    lastCountdownSecond = null;
    record('phase-transition', now, { phaseDeadlineAtMs: hiddenDeadline });
    status.textContent = 'Hidden';
    instruction.textContent = 'The moving field is hidden. Hold the star’s last position in mind.';
  }
  if (scenario.category === 'dynamic-tracking' && phase === 'hidden' && now >= hiddenDeadline) {
    phase = 'active';
    deadline = now + scenario.clickWindowMs;
    lastCountdownSecond = null;
    phaseCountdown.hidden = true;
    record('phase-transition', now, { phaseDeadlineAtMs: deadline });
    record('activated', now, { plannedActivationAtMs: plannedActivation, deadlineAtMs: deadline });
    status.textContent = 'Click';
    instruction.textContent = 'Click the star now. The objects keep moving.';
  } else if (phase === 'waiting' && scenario.category === 'multi-step-reaction' && now >= plannedActivation) {
    phase = 'active';
    deadline = now + scenario.stepDurationMs;
    draw(now);
    record('activated', now, { plannedActivationAtMs: plannedActivation, deadlineAtMs: deadline,
      stepIndex: multiStepIndex, cue: scenario.sequence[multiStepIndex]! });
    status.textContent = `Step ${multiStepIndex + 1} of ${scenario.sequence.length} · ${directionGlyph[scenario.sequence[multiStepIndex]!]}`;
    instruction.textContent = `Click the ${scenario.sequence[multiStepIndex]} arrow within five seconds.`;
  } else if (phase === 'waiting' && now >= plannedActivation) {
    if (scenario.category === 'temporal-decision-making') {
      openTemporalWindow(now);
    } else {
    phase = 'active';
    if (scenario.category === 'dynamic-tracking') motionStartedAtMs = now;
    deadline = now + (scenario.category === 'dynamic-tracking' ? scenario.clickWindowMs : scenario.responseWindowMs);
    if (scenario.category === 'inhibitory-control' && scenario.condition === 'delayed-stop') {
      plannedStopAtMs = now + scenario.plannedStopDelayMs;
    }
    draw(now);
    record('activated', now, { plannedActivationAtMs: plannedActivation, deadlineAtMs: deadline,
      ...(plannedStopAtMs === null ? {} : { plannedStopAtMs }) });
    if (scenario.category === 'dynamic-tracking') {
      status.textContent = 'Moving';
      instruction.textContent = 'Click the star now. The objects keep moving.';
    } else if (scenario.category === 'target-acquisition') {
      status.textContent = 'Find the match';
      instruction.textContent = 'Click the object that matches the reference symbol.';
    } else if (scenario.category === 'inhibitory-control') {
      showInhibitoryCue(scenario, now);
    } else {
      status.textContent = 'Green';
      instruction.textContent = 'Click the target now.';
    }
    }
  }
  if (scenario.category === 'inhibitory-control' && phase === 'active' && !stopShown
    && plannedStopAtMs !== null && now >= plannedStopAtMs && now < deadline) {
    stopShown = true;
    draw(now);
    record('stop-signal', now, { plannedStopAtMs });
    showInhibitoryCue(scenario, now);
  }
  if (scenario.category === 'temporal-decision-making' && phase === 'active' && now >= deadline) closeTemporalWindow(now);
  if (scenario.category === 'temporal-decision-making' && phase === 'late' && now >= lateDeadline) finishExpiredWindow(now);
  if (phase === 'active' && now >= deadline && scenario.category !== 'temporal-decision-making') {
    finishExpiredWindow(now);
  }
  if (phase !== 'complete') {
    if (scenario.category === 'temporal-decision-making') {
      draw(now);
    } else if (scenario.category === 'dynamic-tracking') {
      draw(now);
      if (phase === 'hidden') {
        const remaining = Math.max(0, Math.ceil((hiddenDeadline - now) / 1000));
        if (remaining !== lastCountdownSecond) {
          status.textContent = `Hidden · ${remaining} s`;
          phaseCountdown.textContent = `Reappears in ${remaining} s`;
          phaseCountdown.hidden = false;
          lastCountdownSecond = remaining;
        }
      } else if (phase === 'active') {
        phaseCountdown.hidden = true;
        const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
        if (remaining !== lastCountdownSecond) {
          status.textContent = `${scenario.level >= 4 ? 'Click' : 'Moving'} · ${remaining} s`;
          lastCountdownSecond = remaining;
        }
      }
    } else if (scenario.category === 'inhibitory-control' && phase === 'active') {
      updateInhibitoryCountdown(scenario, now);
    } else if (scenario.category === 'multi-step-reaction' && phase === 'active') {
      const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
      if (remaining !== lastCountdownSecond) {
        status.textContent = `Step ${multiStepIndex + 1} of ${scenario.sequence.length} · ${directionGlyph[scenario.sequence[multiStepIndex]!]} · ${remaining} s`;
        lastCountdownSecond = remaining;
      }
    }
    animation = requestAnimationFrame(frame);
  }
}

function describeTask(category: Category, responseWindowMs: number, stepCount?: number, stepDurationMs?: number): void {
  const task = taskRegistry[category];
  document.querySelector<HTMLElement>('#rules')!.textContent = task.instructions;
  responseWindowLabel.textContent = category === 'multi-step-reaction' ? 'Time per step'
    : category === 'temporal-decision-making' ? 'Valid window width'
      : category === 'target-acquisition' ? 'Time limit' : category === 'dynamic-tracking' ? 'Click window' : 'Response window';
  document.querySelector<HTMLElement>('#window')!.textContent = category === 'multi-step-reaction'
    ? `${(stepDurationMs ?? responseWindowMs) / 1000} s per cue${stepCount ? ` · ${stepCount} cues` : ''}`
    : `${responseWindowMs / 1000} s`;
  attemptLabel.textContent = category === 'multi-step-reaction' ? 'One click per cue' : 'One attempt';
  categoryTitle.textContent = task.title;
  categorySubtitle.textContent = category === 'target-acquisition'
    ? 'Match the reference symbol. Choose once.' : category === 'dynamic-tracking' ? 'Track the star as it moves among distractors.'
      : category === 'temporal-decision-making' ? 'Click near the center of the moving green interval.'
        : category === 'inhibitory-control' ? 'Click on green. Withhold on red.'
          : category === 'multi-step-reaction' ? 'Follow each direction cue in order before its timer expires.'
            : 'Wait for green. Make one precise click.';
  document.title = `${task.title} · ReactBench`;
}

const environment: BrowserEnvironment = {
  prepare(next, index, total) {
    pointerTrialId = undefined;
    cancelAnimationFrame(animation);
    scenario = next;
    multiStepIndex = 0;
    phase = 'prepared';
    trialStartedAtMs = null;
    deadline = 0;
    lateDeadline = 0;
    events = [];
    motionStartedAtMs = null;
    plannedStopAtMs = null;
    stopShown = false;
    lastCountdownSecond = null;
    watchDeadline = 0;
    hiddenDeadline = 0;
    keepTargetsHiddenAfterFinish = false;
    phaseCountdown.hidden = true;
    status.textContent = 'Ready';
    instruction.textContent = taskRegistry[scenario.category].instructions;
    progress.textContent = `Trial ${index} of ${total}`;
    levelLabel.textContent = `Level ${scenario.level}`;
    result.textContent = '—';
    describeTask(scenario.category, scenario.category === 'dynamic-tracking' ? scenario.clickWindowMs
      : scenario.category === 'temporal-decision-making' ? scenario.activationWindowMs : scenario.responseWindowMs,
      scenario.category === 'multi-step-reaction' ? scenario.sequence.length : undefined,
      scenario.category === 'multi-step-reaction' ? scenario.stepDurationMs : undefined);
    canvas.classList.toggle('acquisition', scenario.category === 'target-acquisition');
    canvas.classList.toggle('temporal', scenario.category === 'temporal-decision-making');
    canvas.setAttribute('aria-label', scenario.category === 'target-acquisition'
      ? 'Choose the symbol that matches the reference.' : scenario.category === 'dynamic-tracking' ? 'Click the moving star shown in the reference.'
        : scenario.category === 'inhibitory-control' ? 'Respond to green cues and withhold from red cues.'
          : scenario.category === 'multi-step-reaction' ? 'Click the arrow that matches each cue.'
            : scenario.category === 'temporal-decision-making' ? 'Click when the progress marker reaches the center of the green activation window.'
              : 'Click the circular target only after it turns green.');
    reference.hidden = scenario.category !== 'target-acquisition';
    if (scenario.category === 'target-acquisition') paintReference(scenario.reference.symbol);
    draw();
    record('prepared', performance.now());
    return this.snapshot();
  },
  start() {
    if (phase !== 'prepared') throw new Error('Prepare a trial before starting it.');
    const now = performance.now();
    if (scenario.category === 'temporal-decision-making') {
      phase = 'waiting';
      trialStartedAtMs = now;
      plannedActivation = now + scenario.initialDelayMs;
      record('started', now, { plannedActivationAtMs: plannedActivation });
      status.textContent = 'Approaching window';
      instruction.textContent = 'Watch the marker approach the green interval. Click once near its center.';
    } else if (scenario.category === 'visual-reaction') {
      phase = 'waiting';
      plannedActivation = now + scenario.initialDelayMs;
      record('started', now, { plannedActivationAtMs: plannedActivation });
      status.textContent = 'Red';
      instruction.textContent = 'Wait. The target will turn green.';
    } else if (scenario.category === 'dynamic-tracking' && scenario.level >= 4) {
      phase = 'watching';
      motionStartedAtMs = now;
      watchDeadline = now + scenario.watchDurationMs;
      hiddenDeadline = watchDeadline + scenario.hiddenDurationMs;
      plannedActivation = hiddenDeadline;
      record('started', now, { plannedActivationAtMs: plannedActivation, phaseDeadlineAtMs: watchDeadline });
      status.textContent = 'Watch';
      instruction.textContent = 'Watch the star move. Wait for it to reappear before clicking.';
    } else if (scenario.category === 'inhibitory-control') {
      phase = 'waiting';
      plannedActivation = now + scenario.initialDelayMs;
      record('started', now, { plannedActivationAtMs: plannedActivation });
      status.textContent = 'Ready';
      instruction.textContent = 'Wait for the cue. Green means click; red means withhold.';
    } else if (scenario.category === 'multi-step-reaction') {
      phase = 'waiting';
      plannedActivation = now + scenario.initialDelayMs;
      record('started', now, { plannedActivationAtMs: plannedActivation });
      status.textContent = `Get ready · ${scenario.sequence.length} steps`;
      instruction.textContent = 'Watch for one arrow cue, then click its matching arrow. Each cue has five seconds.';
    } else {
      phase = 'waiting';
      plannedActivation = now + scenario.initialDelayMs;
      record('started', now, { plannedActivationAtMs: plannedActivation });
      status.textContent = 'Get ready';
      instruction.textContent = 'Wait for the field to appear.';
    }
    document.querySelector<HTMLButtonElement>('#start')!.disabled = true;
    draw();
    animation = requestAnimationFrame(frame);
  },
  snapshot() {
    const nowMs = performance.now();
    if (scenario.category === 'multi-step-reaction') {
      const cue = phase === 'active' ? scenario.sequence[multiStepIndex] : undefined;
      const rect = canvas.getBoundingClientRect();
      return structuredClone({ trialId: scenario.id, phase, nowMs, target: cue ? multiStepTargetAt(cue, rect) : target,
        objects: [], reference: null, events, ...(cue ? { cue, stepIndex: multiStepIndex } : {}) });
    }
    if (scenario.category === 'dynamic-tracking') {
      const moving = movingTargetsAt(nowMs);
      const requiredTargetId = scenario.requiredTargetId;
      const required = moving.find(object => object.id === requiredTargetId)!;
      return structuredClone({ trialId: scenario.id, phase, nowMs, target: { x: required.x, y: required.y, radius: required.radius },
        objects: moving, requiredTargetId: scenario.requiredTargetId, reference: null, events });
    }
    if (scenario.category === 'temporal-decision-making') {
      const rect = canvas.getBoundingClientRect();
      const activation = events.find(event => event.type === 'activated');
      const startAtMs = activation?.atMs ?? plannedActivation;
      const endAtMs = activation?.deadlineAtMs ?? startAtMs + scenario.activationWindowMs;
      return structuredClone({ trialId: scenario.id, phase, nowMs,
        target: { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.56, radius: 0 },
        objects: [], reference: null,
        temporalWindow: { plannedStartAtMs: plannedActivation, centerAtMs: startAtMs + scenario.activationWindowMs / 2,
          endAtMs, responseDeadlineAtMs: endAtMs + scenario.lateResponseMs }, events });
    }
    return structuredClone({ trialId: scenario.id, phase, nowMs, target, objects, reference: referenceValue,
      ...(scenario.category === 'inhibitory-control' ? { condition: scenario.condition } : {}), events });
  },
  cancel() {
    pointerTrialId = undefined;
    cancelAnimationFrame(animation);
    phase = 'complete';
    phaseCountdown.hidden = true;
    draw();
  },
};
if (!sessionMode) window.reactBenchEnvironment = environment;
document.addEventListener('pointerdown', event => {
  pointerTrialId = !(event.target as Element).closest('[data-control]')
    && (phase === 'waiting' || phase === 'watching' || phase === 'hidden' || phase === 'active'
      || (scenario.category === 'temporal-decision-making' && phase === 'late')) ? scenario.id : undefined;
});
document.addEventListener('click', event => {
  const originatingTrial = pointerTrialId;
  pointerTrialId = undefined;
  // A release from a gesture begun before this running trial cannot score it.
  if (sessionMode && originatingTrial !== scenario.id) return;
  const prematureDynamicPhase = scenario.category === 'dynamic-tracking'
    && (phase === 'waiting' || phase === 'watching' || phase === 'hidden');
  if ((event.target as Element).closest('[data-control]') || (phase !== 'waiting' && phase !== 'watching' && phase !== 'hidden'
    && phase !== 'active' && !(scenario.category === 'temporal-decision-making' && phase === 'late'))) return;
  const now = performance.now();
  if (scenario.category === 'temporal-decision-making') {
    if (!canvas.contains(event.target as Node)) return;
    if (phase === 'waiting' && now >= plannedActivation) openTemporalWindow(now);
    if (phase === 'active' && now >= deadline) closeTemporalWindow(now);
    if (phase === 'late' && now >= lateDeadline) {
      finishExpiredWindow(now);
      return;
    }
    record('action-registered', now, { x: event.clientX, y: event.clientY, hit: true, inputTrusted: event.isTrusted });
    const graded = grade(events, scenario);
    const error = graded.temporalDecision?.signedCenterErrorMs;
    result.textContent = `${graded.temporalDecision?.outcome ?? graded.outcome}${error === null || error === undefined ? '' : ` · ${error >= 0 ? '+' : ''}${error.toFixed(0)} ms`}`;
    finish(graded.temporalDecision?.outcome === 'valid' ? 'Click registered inside the activation window.'
      : graded.temporalDecision?.outcome === 'early' ? 'Clicked before the activation window opened.'
        : graded.temporalDecision?.outcome === 'late' ? 'Clicked after the activation window closed.' : 'No valid timing response.');
    return;
  }
  if (phase === 'active' && now >= deadline) {
    finishExpiredWindow(now);
    return;
  }
  if (scenario.category === 'multi-step-reaction') {
    const rect = canvas.getBoundingClientRect();
    const inArrowRow = event.clientY >= rect.top + 18 && event.clientY < rect.bottom - 18
      && event.clientX >= rect.left && event.clientX < rect.right;
    const targetIndex = inArrowRow
      ? Math.floor((event.clientX - rect.left) / (rect.width / multiStepDirections.length)) : -1;
    const cue = scenario.sequence[multiStepIndex]!;
    const hit = phase === 'active' && targetIndex >= 0 && multiStepDirections[targetIndex] === cue;
    record('action-registered', now, { x: event.clientX, y: event.clientY, hit, inputTrusted: event.isTrusted,
      objectIndex: targetIndex, stepIndex: multiStepIndex, cue });
    const graded = grade(events, scenario);
    const stepOutcome = graded.multiStepSteps?.[multiStepIndex]?.outcome ?? graded.outcome;
    if (stepOutcome !== 'success') {
      result.textContent = `Step ${multiStepIndex + 1} · ${stepOutcome}`;
      finish(stepOutcome === 'premature' ? 'Too early. Wait for the next arrow cue.'
        : stepOutcome === 'expired' ? 'The cue timed out. Sequence failed.' : 'Incorrect arrow. Sequence failed.');
      return;
    }
    if (multiStepIndex === scenario.sequence.length - 1) {
      result.textContent = `${scenario.sequence.length} / ${scenario.sequence.length} steps`;
      finish('Sequence complete.');
      return;
    }
    multiStepIndex++;
    phase = 'waiting';
    plannedActivation = now + scenario.interStepDelayMs;
    status.textContent = `Step ${multiStepIndex + 1} of ${scenario.sequence.length} · Next cue…`;
    instruction.textContent = 'Wait for the next arrow cue.';
    draw(now);
    return;
  }
  if (scenario.category === 'visual-reaction' || scenario.category === 'inhibitory-control') {
    // Native tools may scroll after observing the cue and before their click arrives.
    target = reactionTargetAt(scenario, canvas.getBoundingClientRect());
  }
  if (scenario.category === 'dynamic-tracking') {
    const objects = prematureDynamicPhase ? [] : movingTargetsAt(now);
    const clicked = prematureDynamicPhase ? undefined
      : objects.find(object => Math.hypot(event.clientX - object.x, event.clientY - object.y) <= object.radius);
    const hit = clicked?.id === scenario.requiredTargetId;
    record('action-registered', now, { x: event.clientX, y: event.clientY, hit, inputTrusted: event.isTrusted,
      objects, requiredTargetId: scenario.requiredTargetId, clickedObjectId: clicked?.id ?? null });
    const { outcome, reactionLatencyMs } = grade(events, scenario);
    result.textContent = reactionLatencyMs === null ? outcome : `${Math.round(reactionLatencyMs)} ms`;
    finish(outcome === 'success' ? 'Required target hit.' : outcome === 'premature' ? 'Too soon. Wait for the moving field.' : 'Incorrect click. This trial is complete.');
    return;
  }

  if (scenario.category === 'inhibitory-control') {
    const hit = inhibitoryCue(scenario) === 'Go' && Math.hypot(event.clientX - target.x, event.clientY - target.y) <= target.radius;
    record('action-registered', now, { x: event.clientX, y: event.clientY, hit, inputTrusted: event.isTrusted });
    const graded = grade(events, scenario);
    result.textContent = graded.reactionLatencyMs === null ? graded.conditionOutcome ?? graded.outcome : `${Math.round(graded.reactionLatencyMs)} ms`;
    finish(graded.conditionOutcome === 'forbidden-click' ? 'A red cue forbids clicking. Trial complete.'
      : graded.conditionOutcome === 'pre-stop-click' ? 'Clicked before the stop cue. Trial complete.'
        : graded.conditionOutcome === 'post-stop-click' ? 'Clicked after the stop cue. Trial complete.'
      : graded.conditionOutcome === 'go-premature-click' ? 'Too soon. Wait for the cue.'
        : graded.conditionOutcome === 'go-wrong-click' ? 'Incorrect target. Trial complete.' : 'Green cue answered. Trial complete.');
    return;
  }

  let objectIndex = -1;
  let hit: boolean;
  if (scenario.category === 'target-acquisition') {
    // The participant can scroll between drawing the board and clicking it.
    const registeredObjects = acquisitionObjectsAt(scenario, canvas.getBoundingClientRect());
    objectIndex = registeredObjects.findIndex(item => Math.hypot(event.clientX - item.x, event.clientY - item.y) <= item.radius);
    hit = objectIndex >= 0 && registeredObjects[objectIndex]!.matching;
  } else {
    hit = Math.hypot(event.clientX - target.x, event.clientY - target.y) <= target.radius;
  }
  record('action-registered', now, { x: event.clientX, y: event.clientY, hit,
    ...(objectIndex >= 0 ? { objectIndex } : {}), inputTrusted: event.isTrusted });
  const { outcome, reactionLatencyMs } = grade(events, scenario);
  result.textContent = reactionLatencyMs === null ? outcome : `${Math.round(reactionLatencyMs)} ms`;
  finish({ success: scenario.category === 'target-acquisition' ? 'Correct match. Trial complete.' : 'Target hit. Trial complete.',
    premature: scenario.category === 'target-acquisition' ? 'Too soon. Wait for “Find the match.”' : 'Too soon. Wait for green.',
    wrong: 'Incorrect choice. Trial complete.', expired: 'Response window expired.' }[outcome]);
});
let practiceIndex = 0;
const practiceCategory = document.querySelector<HTMLSelectElement>('#practice-category')!;
const practiceLevel = document.querySelector<HTMLSelectElement>('#practice-level')!;
function updatePracticeLevels(): void {
  const category = practiceCategory.value as Category;
  const levels = defaultConfigFor(category).levels;
  practiceLevel.replaceChildren(...levels.map(level => {
    const option = document.createElement('option');
    option.value = String(level);
    const seconds = defaultConfig.responseWindowsMs[level - 1]! / 1000;
    option.textContent = category === 'temporal-decision-making' ? `Level ${level} · ${(temporalDecisionWindowWidthsMs[level] / 1000).toString()} s window`
      : category === 'target-acquisition' ? `Level ${level} · ${targetAcquisitionObjectsByLevel[level - 1]} objects`
      : category === 'dynamic-tracking' ? `Level ${level} · ${dynamicTrackingObjectCounts[level as keyof typeof dynamicTrackingObjectCounts]} moving ${level === 1 ? 'object' : 'objects'}`
      : category === 'multi-step-reaction' ? `Level ${level} · ${multiStepReactionLengths[level as keyof typeof multiStepReactionLengths]} cues`
      : `Level ${level} · ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
    return option;
  }));
}
practiceCategory.addEventListener('change', updatePracticeLevels);
updatePracticeLevels();
document.querySelector<HTMLFormElement>('#practice-controls')!.addEventListener('submit', event => event.preventDefault());
document.querySelector<HTMLButtonElement>('#start')!.addEventListener('click', () => {
  const level = Number(practiceLevel.value) as 1 | 2 | 3 | 4 | 5;
  const category = practiceCategory.value as Category;
  const plan = createPlan(validateConfig({ ...defaultConfigFor(category), levels: [level], trialsPerLevel: 1, seed: `practice-${practiceIndex++}` }));
  environment.prepare(plan[0]!, 1, 1);
  environment.start();
});
document.querySelector<HTMLElement>('#rules')!.textContent = taskRegistry['visual-reaction'].instructions;
environment.prepare(createPlan({ ...defaultConfigFor('visual-reaction'), levels: [1], trialsPerLevel: 1 })[0]!, 1, 1);
document.querySelector<HTMLButtonElement>('#start')!.disabled = controlled || sessionMode;
document.querySelector<HTMLElement>('#startup-notice')!.hidden = true;
if (sessionMode) {
  const { connectSession } = await import('./session-client.js');
  await connectSession(environment, describeTask, callback => { trialComplete = callback; });
}
window.addEventListener('resize', () => draw());
