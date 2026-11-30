export type Level = 1 | 2 | 3 | 4 | 5;
export type DynamicTrackingLevel = 1 | 2 | 3 | 4 | 5;
export type Category = 'visual-reaction' | 'target-acquisition' | 'dynamic-tracking' | 'inhibitory-control' | 'multi-step-reaction' | 'temporal-decision-making';
export type MultiStepDirection = 'up' | 'right' | 'down' | 'left';
export type TargetSymbol = 'triangle' | 'circle' | 'square' | 'diamond' | 'star' | 'cross' | 'hexagon' | 'crescent' | 'heart' | 'flower';
export type Outcome = 'success' | 'premature' | 'wrong' | 'expired';
export type InhibitoryControlCondition = 'go' | 'no-go' | 'delayed-stop';
export type TemporalDecisionOutcome = 'early' | 'valid' | 'late' | 'omitted';
export type InhibitoryControlOutcome = 'go-response' | 'go-omission' | 'go-wrong-click' | 'go-premature-click'
  | 'forbidden-click' | 'withheld' | 'pre-stop-click' | 'post-stop-click' | 'stop-withheld';

interface SharedConfig {
  seed: string;
  levels: Level[];
  trialsPerLevel: number;
}
export interface VisualReactionConfig extends SharedConfig {
  category: 'visual-reaction';
  initialDelayMs: [number, number];
  responseWindowsMs: [number, number, number, number, number];
}
export interface TargetAcquisitionConfig extends SharedConfig {
  category: 'target-acquisition';
  initialDelayMs?: [number, number];
}
export interface DynamicTrackingConfig extends SharedConfig {
  category: 'dynamic-tracking';
  levels: DynamicTrackingLevel[];
  clickWindowMs: number;
  initialDelayMs?: [number, number];
}
export interface InhibitoryControlConfig extends SharedConfig {
  category: 'inhibitory-control';
  conditions?: InhibitoryControlCondition[];
  conditionSampling?: 'all' | 'balanced';
  initialDelayMs: [number, number];
  responseWindowsMs: [number, number, number, number, number];
}
export interface MultiStepReactionConfig extends SharedConfig {
  category: 'multi-step-reaction';
  initialDelayMs?: [number, number];
}
export interface TemporalDecisionMakingConfig extends SharedConfig {
  category: 'temporal-decision-making';
  initialDelayMs: [number, number];
  lateResponseMs: number;
}
export type BenchmarkConfig = VisualReactionConfig | TargetAcquisitionConfig | DynamicTrackingConfig | InhibitoryControlConfig | MultiStepReactionConfig | TemporalDecisionMakingConfig;

interface SharedScenario {
  id: string;
  seed: string;
  level: Level;
  repetition: number;
  responseWindowMs: number;
}
export interface VisualReactionScenario extends SharedScenario {
  category: 'visual-reaction';
  initialDelayMs: number;
  target: { u: number; v: number; radius: number };
}
export interface TargetAcquisitionScenario extends SharedScenario {
  category: 'target-acquisition';
  initialDelayMs: number;
  objectSizePx: 26;
  reference: { symbol: TargetSymbol };
  objects: { id: string; u: number; v: number; symbol: TargetSymbol; matching: boolean }[];
}
export interface MovingObject {
  id: string;
  role: 'required' | 'distractor';
  u: number;
  v: number;
  velocityX: number;
  velocityY: number;
  radius: number;
}
export interface DynamicTrackingScenario {
  id: string;
  category: 'dynamic-tracking';
  seed: string;
  level: DynamicTrackingLevel;
  repetition: number;
  clickWindowMs: number;
  initialDelayMs: number;
  watchDurationMs: number;
  hiddenDurationMs: number;
  requiredTargetId: string;
  objects: MovingObject[];
}
export type InhibitoryControlScenario = SharedScenario & {
  category: 'inhibitory-control';
  initialDelayMs: number;
  target: { u: number; v: number; radius: number };
} & (
  | { condition: 'go' | 'no-go' }
  | { condition: 'delayed-stop'; nominalStopDelayMs: number; plannedStopDelayMs: number }
);
export interface MultiStepReactionScenario extends SharedScenario {
  category: 'multi-step-reaction';
  initialDelayMs: number;
  sequence: MultiStepDirection[];
  stepDurationMs: 5000;
  interStepDelayMs: 350;
}
export type TemporalDecisionMakingScenario = Omit<SharedScenario, 'responseWindowMs'> & {
  category: 'temporal-decision-making';
  initialDelayMs: number;
  activationWindowMs: number;
  lateResponseMs: number;
};
export type Scenario = VisualReactionScenario | TargetAcquisitionScenario | DynamicTrackingScenario | InhibitoryControlScenario | MultiStepReactionScenario | TemporalDecisionMakingScenario;
export interface AcquisitionObjectState { id: string; x: number; y: number; radius: number; symbol: TargetSymbol; matching: boolean }

export type TrialPhase = 'prepared' | 'waiting' | 'watching' | 'hidden' | 'active' | 'late' | 'complete';
export type BrowserEventType = 'prepared' | 'started' | 'phase-transition' | 'activated' | 'stop-signal' | 'action-registered' | 'expired';
export interface MovingTargetState {
  id: string;
  role: MovingObject['role'];
  x: number;
  y: number;
  radius: number;
}
export interface BrowserEvent {
  trialId: string;
  type: BrowserEventType;
  atMs: number;
  clock: 'browser-performance';
  phase: TrialPhase;
  plannedActivationAtMs?: number;
  plannedStopAtMs?: number;
  phaseDeadlineAtMs?: number;
  deadlineAtMs?: number;
  windowCenterAtMs?: number;
  x?: number;
  y?: number;
  hit?: boolean;
  objectIndex?: number;
  inputTrusted?: boolean;
  objects?: MovingTargetState[];
  requiredTargetId?: string;
  clickedObjectId?: string | null;
  stepIndex?: number;
  cue?: MultiStepDirection;
}
export interface SceneSnapshot {
  trialId: string;
  phase: TrialPhase;
  nowMs: number;
  target: { x: number; y: number; radius: number };
  objects: (AcquisitionObjectState | MovingTargetState)[];
  requiredTargetId?: string;
  reference: { symbol: TargetSymbol } | null;
  condition?: InhibitoryControlCondition;
  cue?: MultiStepDirection;
  stepIndex?: number;
  temporalWindow?: { plannedStartAtMs: number; centerAtMs: number; endAtMs: number; responseDeadlineAtMs: number };
  events: BrowserEvent[];
}
export interface ActionRecord {
  id: string;
  type: 'click';
  x: number;
  y: number;
  submittedAtMs: number;
  decisionCompletedAtMs: null;
  dispatchedAtMs: number;
  returnedAtMs: number | null;
  clock: 'runner-performance';
}
export interface VisualContext {
  trialId: string;
  instructions: string;
  signal: AbortSignal;
  input: { click(x: number, y: number): Promise<void> };
}
export interface OracleContext extends VisualContext {
  oracle: { snapshot(): Promise<SceneSnapshot> };
}
export interface AgentMetadata {
  name: string;
  model: string | null;
  adapterVersion?: string | null;
  access: 'privileged-oracle' | 'visual';
  dataOrigin?: 'fixture' | 'genuine';
  tool?: string;
  client?: string;
  contextPolicy?: string;
}
export interface VisualAdapter {
  metadata: AgentMetadata & { access: 'visual' };
  prepare(context: VisualContext): Promise<void>;
  run(context: VisualContext): Promise<void>;
}
export interface PrivilegedAdapter {
  metadata: AgentMetadata & { access: 'privileged-oracle' };
  prepare(context: OracleContext): Promise<void>;
  run(context: OracleContext): Promise<void>;
}
export type AgentAdapter = VisualAdapter | PrivilegedAdapter;
export interface TrialResult {
  id: string;
  scenario: Scenario;
  outcome: Outcome;
  conditionOutcome?: InhibitoryControlOutcome;
  multiStepSteps?: MultiStepStepEvidence[];
  temporalDecision?: {
    outcome: TemporalDecisionOutcome;
    signedCenterErrorMs: number | null;
    absoluteCenterErrorMs: number | null;
    centerSource: 'actual-window' | 'scheduled-window' | 'unavailable';
  };
  events: BrowserEvent[];
  actions: ActionRecord[];
  display?: BrowserDisplay;
  timing: {
    preparationMs: number;
    reactionLatencyMs: number | null;
    modelProcessingMs: null;
    preparationClock: 'runner-performance' | 'browser-performance';
    browserTimeOriginMs: number;
    runnerClock: 'runner-performance';
    reactionClock: 'browser-performance';
    measurement: 'software-activation-to-input-handler' | 'activation-window-center-to-input-handler';
  };
}
export interface MultiStepStepEvidence {
  stepIndex: number;
  cue: MultiStepDirection;
  activationAtMs: number | null;
  actionAtMs: number | null;
  outcome: 'success' | 'wrong' | 'premature' | 'expired' | 'not-reached';
  reactionLatencyMs: number | null;
}
export interface RunSummary {
  category: Category;
  total: number;
  correct: number;
  completionRate: number;
  medianReactionLatencyMs: number | null;
  p95: { value: null; status: 'insufficient-samples' };
  failures: Record<Exclude<Outcome, 'success'>, number>;
  inhibitoryControl?: {
    byCondition: { condition: InhibitoryControlCondition; total: number; correct: number; medianReactionLatencyMs: number | null }[];
    byLevel: { level: Level; byCondition: { condition: InhibitoryControlCondition; total: number; correct: number; medianReactionLatencyMs: number | null }[] }[];
    outcomes: Record<InhibitoryControlOutcome, number>;
  };
  multiStepReaction?: {
    byStep: { level: Level; stepIndex: number; total: number; correct: number; medianReactionLatencyMs: number | null }[];
  };
  byLevel: { level: Level; total: number; correct: number; medianReactionLatencyMs: number | null; objectsPerTrial: number | null; sequenceLength?: number }[];
  temporalDecision?: {
    outcomes: Record<TemporalDecisionOutcome, number>;
    medianSignedCenterErrorMs: number | null;
    medianAbsoluteCenterErrorMs: number | null;
    byLevel: { level: Level; total: number; outcomes: Record<TemporalDecisionOutcome, number>;
      medianSignedCenterErrorMs: number | null; medianAbsoluteCenterErrorMs: number | null }[];
  };
}
export interface RunReport {
  schemaVersion: 2;
  dataOrigin?: 'fixture' | 'genuine' | 'oracle' | 'unclassified-visual';
  status: 'complete' | 'cancelled';
  plannedTrials: number;
  runId: string;
  createdAt: string;
  category: Category;
  benchmark: { name: 'reactbench'; version: string; playwrightVersion: string; gitCommit: string | null; trackedChanges: boolean | null };
  comparisonClass: 'control-only' | 'visual';
  agent: AgentMetadata;
  config: BenchmarkConfig;
  environment: {
    viewport: { width: number; height: number } | null;
    deviceScaleFactor: number | null;
    browser: string;
    browserVersion: string | null;
    headless: boolean | null;
    nodeVersion: string;
    platform: string;
    architecture: string;
    cpu: string;
    cpuCount: number;
    memoryBytes: number;
    actionInterface: 'playwright-mouse' | 'external-browser-tools';
    targetRadiusPx: number;
    acquisitionObjectSizePx: number;
    movementSpeedPxPerSecond: number | null;
  };
  summary: RunSummary;
  trials: TrialResult[];
}

export interface BrowserEnvironment {
  prepare(scenario: Scenario, index: number, total: number): SceneSnapshot;
  start(): void;
  snapshot(): SceneSnapshot;
  cancel(): void;
}

export interface BrowserDisplay {
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  userAgent: string;
}
export interface SessionCompletion {
  clientId: string;
  trialId: string;
  events: BrowserEvent[];
  browserTimeOriginMs: number;
  display: BrowserDisplay;
}
export interface SessionView {
  id: string;
  state: 'ready' | 'active' | 'between-trials' | 'complete' | 'cancelled';
  index: number;
  total: number;
  category: Category;
  level: Level;
  responseWindowMs: number;
  scenario: Scenario | null;
  correct: number;
}
declare global {
  interface Window { reactBenchEnvironment: BrowserEnvironment }
}
