import type { TabLeaseWriteGateV41 } from './tabLeaseWriteGuardV41.js';

/** Capture authority at enqueue, before a takeover switches the owner into SAVING. */
export function beginSessionWriteV42(gate: TabLeaseWriteGateV41) {
  const scope = gate.getActiveOwnerScope();
  const operation = scope?.registerOperation('v41.session');
  return operation ? { context: { scope: operation.scope, drainTaskId: operation.taskId },
    complete: () => operation.complete(), fail: (error: unknown) => operation.fail(error) } : null;
}
