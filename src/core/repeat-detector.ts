// Detector de repeticiones v2: separa disposición (PERMIT | DENY | RECORD) y soporta
// política graduada WARN | REVIEW | HALT con exención opcional para sondeos.
import {
  type Disposition,
  type DispositionClass,
  type HookEvent,
  type MachineSnapshot,
  type PolicyReason,
  type StepWarning,
  type TuringMachineDefinition,
} from './types.js';
import { isTerminalState } from './validation.js';

export function buildRepeatKey(
  dispositionClass: DispositionClass,
  snapshot: MachineSnapshot,
  event: HookEvent
): string {
  return JSON.stringify([
    dispositionClass,
    snapshot.state,
    snapshot.head,
    snapshot.tape.map((c) => c.symbol),
    event.action,
    event.phase === 'post' ? event.outcome : null,
    event.fingerprint,
  ]);
}

export interface RepeatDetectorOutput {
  readonly disposition: Disposition;
  readonly policyReason: PolicyReason;
  readonly snapshot: MachineSnapshot;
  readonly warning?: StepWarning;
}

export function applyRepeatDetector(
  def: TuringMachineDefinition,
  dispositionClass: DispositionClass,
  currentDisposition: Disposition,
  currentReason: PolicyReason,
  snapshot: MachineSnapshot,
  event: HookEvent,
  exempt: boolean
): RepeatDetectorOutput {
  if (exempt || isTerminalState(def, snapshot.state)) {
    return { disposition: currentDisposition, policyReason: currentReason, snapshot };
  }

  const key = buildRepeatKey(dispositionClass, snapshot, event);
  const nextHistory = [...snapshot.repeatHistory, key];
  const count = nextHistory.filter((k) => k === key).length;
  const updatedSnapshot: MachineSnapshot = { ...snapshot, repeatHistory: nextHistory };

  if (count < def.limits.repeatThreshold) {
    return { disposition: currentDisposition, policyReason: currentReason, snapshot: updatedSnapshot };
  }

  if (def.limits.repeatPolicy === 'WARN') {
    return {
      disposition: currentDisposition,
      policyReason: currentReason,
      snapshot: updatedSnapshot,
      warning: { code: 'repeat_detected', count, threshold: def.limits.repeatThreshold },
    };
  }

  const haltState = def.haltStates.onLoop;
  const haltedSnapshot: MachineSnapshot = {
    ...updatedSnapshot,
    state: haltState,
    pendingAttempt: null,
  };
  return {
    disposition: def.limits.repeatPolicy === 'REVIEW' ? 'NEEDS_REVIEW' : 'HALT_REJECT',
    policyReason: 'repeat_limit_reached',
    snapshot: haltedSnapshot,
  };
}
