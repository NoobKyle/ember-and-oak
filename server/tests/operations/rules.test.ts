import { describe, expect, it } from 'vitest';
import { completion, isItemDone, isOutOfRange, runsOn, runStatus } from '../../src/services/operations/checklistMath';
import { canApprove, incidentCloseBlocker, maintenanceMoves, maintenanceTransition, sopRevisionMove, sopStatusFor, taskTransition } from '../../src/services/operations/workflow';

const cooler = { inputType: 'TEMPERATURE', required: true, minValue: 33, maxValue: 41 };
const check = { inputType: 'CHECK', required: true, minValue: null, maxValue: null };

describe('checklist math', () => {
  it('flags readings outside the range; bounds are inclusive and open-ended when missing', () => {
    expect(isOutOfRange(cooler, 41)).toBe(false);
    expect(isOutOfRange(cooler, 41.5)).toBe(true);
    expect(isOutOfRange(cooler, 32)).toBe(true);
    expect(isOutOfRange({ minValue: null, maxValue: 0 }, -20)).toBe(false);
    expect(isOutOfRange(cooler, null)).toBe(false);
  });
  it('a reading counts as done once recorded; a check item when ticked', () => {
    expect(isItemDone(cooler, { done: false, value: 38 })).toBe(true);
    expect(isItemDone(cooler, { done: true, value: null })).toBe(false);
    expect(isItemDone(check, { done: true, value: null })).toBe(true);
  });
  it('completion counts required items only for sign-off', () => {
    const optional = { ...check, required: false };
    const p = completion([
      { rule: check, result: { done: true, value: null } },
      { rule: cooler, result: { done: false, value: 43 } },
      { rule: optional, result: { done: false, value: null } },
    ]);
    expect(p).toMatchObject({ total: 3, done: 2, required: 2, doneRequired: 2, canComplete: true, outOfRange: 1, percent: 67 });
    expect(completion([{ rule: check, result: { done: false, value: null } }]).canComplete).toBe(false);
  });
  it('past unfinished runs are missed; weekly runs fall on Mondays', () => {
    expect(runStatus({ date: '2026-11-26', completedAt: null }, '2026-11-27')).toBe('MISSED');
    expect(runStatus({ date: '2026-11-27', completedAt: null }, '2026-11-27')).toBe('OPEN');
    expect(runStatus({ date: '2026-11-20', completedAt: '2026-11-21T02:00:00Z' }, '2026-11-27')).toBe('COMPLETED');
    expect(runsOn('WEEKLY', '2026-11-23')).toBe(true);
    expect(runsOn('WEEKLY', '2026-11-24')).toBe(false);
    expect(runsOn('DAILY', '2026-11-24')).toBe(true);
  });
});

describe('maintenance workflow', () => {
  it('follows open → assigned → in progress ⇄ waiting for parts → resolved → closed', () => {
    expect(maintenanceTransition('OPEN', 'assign')).toEqual({ ok: true, to: 'ASSIGNED' });
    expect(maintenanceTransition('ASSIGNED', 'start')).toEqual({ ok: true, to: 'IN_PROGRESS' });
    expect(maintenanceTransition('IN_PROGRESS', 'waitingParts')).toEqual({ ok: true, to: 'WAITING_PARTS' });
    expect(maintenanceTransition('WAITING_PARTS', 'start')).toEqual({ ok: true, to: 'IN_PROGRESS' });
    expect(maintenanceTransition('IN_PROGRESS', 'resolve')).toEqual({ ok: true, to: 'RESOLVED' });
    expect(maintenanceTransition('RESOLVED', 'close')).toEqual({ ok: true, to: 'CLOSED' });
  });
  it('reassigning work in progress keeps its status', () => {
    expect(maintenanceTransition('WAITING_PARTS', 'assign')).toEqual({ ok: true, to: 'WAITING_PARTS' });
  });
  it('refuses moves that skip steps or touch closed work', () => {
    expect(maintenanceTransition('OPEN', 'start').ok).toBe(false);
    expect(maintenanceTransition('IN_PROGRESS', 'close').ok).toBe(false);
    expect(maintenanceTransition('CLOSED', 'reopen').ok).toBe(false);
    expect(maintenanceTransition('CANCELLED', 'resolve').ok).toBe(false);
    expect(maintenanceMoves('RESOLVED')).toEqual(['close', 'reopen']);
  });
});

describe('SOP, task and incident rules', () => {
  it('only drafts can be edited or submitted; only reviews can be approved', () => {
    expect(sopRevisionMove('DRAFT', 'submit')).toBe('IN_REVIEW');
    expect(sopRevisionMove('REJECTED', 'edit')).toBe('REJECTED');
    expect(sopRevisionMove('IN_REVIEW', 'approve')).toBe('APPROVED');
    expect(sopRevisionMove('IN_REVIEW', 'edit')).toBeNull();
    expect(sopRevisionMove('APPROVED', 'edit')).toBeNull();
    expect(sopRevisionMove('DRAFT', 'approve')).toBeNull();
  });
  it('an SOP stays approved while a new revision is in review', () => {
    expect(sopStatusFor(true, 'IN_REVIEW', false)).toBe('APPROVED');
    expect(sopStatusFor(false, 'IN_REVIEW', false)).toBe('IN_REVIEW');
    expect(sopStatusFor(true, null, true)).toBe('ARCHIVED');
  });
  it('approvers are managers or the owner', () => {
    expect(canApprove('OWNER')).toBe(true);
    expect(canApprove('MANAGER')).toBe(true);
    expect(canApprove('STAFF')).toBe(false);
    expect(canApprove(null)).toBe(false);
  });
  it('tasks complete from open or in progress only', () => {
    expect(taskTransition('OPEN', 'complete')).toBe('DONE');
    expect(taskTransition('DONE', 'complete')).toBeNull();
    expect(taskTransition('DONE', 'reopen')).toBe('OPEN');
  });
  it('an incident closes only with a corrective action and a finished follow-up', () => {
    expect(incidentCloseBlocker({ correctiveAction: null, followUpRequired: null, followUpTaskStatus: null })).toMatch(/corrective action/);
    expect(incidentCloseBlocker({ correctiveAction: 'Retrained staff', followUpRequired: 'Check in 3 days', followUpTaskStatus: 'OPEN' })).toMatch(/follow-up/);
    expect(incidentCloseBlocker({ correctiveAction: 'Retrained staff', followUpRequired: 'Check in 3 days', followUpTaskStatus: 'DONE' })).toBeNull();
  });
});
