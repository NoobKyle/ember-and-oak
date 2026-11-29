/**
 * Pure workflow rules for operations records: which moves are allowed from which status,
 * and who may make them. Services call these before writing; tests exercise them directly.
 */

// ── Maintenance ─────────────────────────────────────────────────────────────

export type MaintenanceMove = 'assign' | 'start' | 'waitingParts' | 'resolve' | 'close' | 'reopen' | 'cancel';

const MAINTENANCE_MOVES: Record<MaintenanceMove, { from: readonly string[]; to: string | null }> = {
  // Reassigning work already under way keeps its status (to = null).
  assign: { from: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'], to: null },
  start: { from: ['ASSIGNED', 'WAITING_PARTS'], to: 'IN_PROGRESS' },
  waitingParts: { from: ['ASSIGNED', 'IN_PROGRESS'], to: 'WAITING_PARTS' },
  resolve: { from: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'], to: 'RESOLVED' },
  close: { from: ['RESOLVED'], to: 'CLOSED' },
  reopen: { from: ['RESOLVED'], to: 'IN_PROGRESS' },
  cancel: { from: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_PARTS'], to: 'CANCELLED' },
};

/** The status a maintenance request moves to, or an error message explaining why it can't. */
export function maintenanceTransition(status: string, move: MaintenanceMove): { ok: true; to: string } | { ok: false; error: string } {
  const rule = MAINTENANCE_MOVES[move];
  if (!rule.from.includes(status)) {
    return { ok: false, error: `Can't ${MOVE_LABEL[move]} a request that is ${status.toLowerCase().replaceAll('_', ' ')}` };
  }
  if (move === 'assign') return { ok: true, to: status === 'OPEN' ? 'ASSIGNED' : status };
  return { ok: true, to: rule.to! };
}

const MOVE_LABEL: Record<MaintenanceMove, string> = {
  assign: 'assign', start: 'start', waitingParts: 'mark waiting for parts on', resolve: 'resolve', close: 'close', reopen: 'reopen', cancel: 'cancel',
};

/** Moves offered in the UI for a status (resolve is a separate dialog because it records cost). */
export function maintenanceMoves(status: string): MaintenanceMove[] {
  return (Object.keys(MAINTENANCE_MOVES) as MaintenanceMove[]).filter((m) => MAINTENANCE_MOVES[m].from.includes(status));
}

// ── SOPs ────────────────────────────────────────────────────────────────────

export type SopMove = 'edit' | 'submit' | 'approve' | 'requestChanges';

/** Revision-level moves. Approved and superseded revisions are immutable; changes start a new revision. */
export function sopRevisionMove(revisionStatus: string, move: SopMove): string | null {
  switch (move) {
    case 'edit': return revisionStatus === 'DRAFT' || revisionStatus === 'REJECTED' ? revisionStatus : null;
    case 'submit': return revisionStatus === 'DRAFT' || revisionStatus === 'REJECTED' ? 'IN_REVIEW' : null;
    case 'approve': return revisionStatus === 'IN_REVIEW' ? 'APPROVED' : null;
    case 'requestChanges': return revisionStatus === 'IN_REVIEW' ? 'REJECTED' : null;
  }
}

/** The SOP's headline status follows its revisions: approved if any revision is effective. */
export function sopStatusFor(hasEffective: boolean, pendingStatus: string | null, archived: boolean): string {
  if (archived) return 'ARCHIVED';
  if (hasEffective) return 'APPROVED';
  return pendingStatus === 'IN_REVIEW' ? 'IN_REVIEW' : 'DRAFT';
}

export const APPROVER_ROLES = ['OWNER', 'MANAGER'] as const;
export const canApprove = (role: string | null | undefined) => Boolean(role && (APPROVER_ROLES as readonly string[]).includes(role));

// ── Operational tasks ───────────────────────────────────────────────────────

const TASK_MOVES: Record<string, { from: readonly string[]; to: string }> = {
  start: { from: ['OPEN'], to: 'IN_PROGRESS' },
  complete: { from: ['OPEN', 'IN_PROGRESS'], to: 'DONE' },
  cancel: { from: ['OPEN', 'IN_PROGRESS'], to: 'CANCELLED' },
  reopen: { from: ['DONE', 'CANCELLED'], to: 'OPEN' },
};
export function taskTransition(status: string, move: string): string | null {
  const rule = TASK_MOVES[move];
  return rule && rule.from.includes(status) ? rule.to : null;
}

// ── Incidents ───────────────────────────────────────────────────────────────

/**
 * Closing an incident needs a corrective action and, if a follow-up was required,
 * its task done. Returns the blocking reason or null.
 */
export function incidentCloseBlocker(i: { correctiveAction: string | null; followUpRequired: string | null; followUpTaskStatus: string | null }): string | null {
  if (!i.correctiveAction || i.correctiveAction.trim().length < 3) return 'Record the corrective action before closing the incident';
  if (i.followUpRequired && i.followUpTaskStatus !== 'DONE') return 'The follow-up task must be completed before closing';
  return null;
}
