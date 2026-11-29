/** Pure checklist rules: reading ranges, completion and missed runs. */

export interface ItemRule { inputType: string; required: boolean; minValue: number | null; maxValue: number | null }
export interface ItemResult { done: boolean; value: number | null }

/** A reading outside [min, max] is out of range; a missing bound is open-ended. */
export function isOutOfRange(rule: Pick<ItemRule, 'minValue' | 'maxValue'>, value: number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (rule.minValue !== null && value < rule.minValue) return true;
  if (rule.maxValue !== null && value > rule.maxValue) return true;
  return false;
}

/** An item counts as done when checked, or (for readings) when a value is recorded. */
export function isItemDone(rule: Pick<ItemRule, 'inputType'>, r: ItemResult): boolean {
  if (rule.inputType === 'TEMPERATURE' || rule.inputType === 'NUMBER') return r.value !== null;
  return r.done;
}

export function completion(items: Array<{ rule: ItemRule; result: ItemResult }>) {
  const required = items.filter((i) => i.rule.required);
  const doneRequired = required.filter((i) => isItemDone(i.rule, i.result)).length;
  const done = items.filter((i) => isItemDone(i.rule, i.result)).length;
  return {
    total: items.length, done, required: required.length, doneRequired,
    percent: items.length ? Math.round((done / items.length) * 100) : 100,
    canComplete: doneRequired === required.length,
    outOfRange: items.filter((i) => isOutOfRange(i.rule, i.result.value)).length,
  };
}

/** Status of a run as of a business date: a past run with unfinished required items is MISSED. */
export function runStatus(run: { date: string; completedAt: string | null }, today: string): 'OPEN' | 'COMPLETED' | 'MISSED' {
  if (run.completedAt) return 'COMPLETED';
  return run.date < today ? 'MISSED' : 'OPEN';
}

/** Whether a template runs on a date (weekly checklists fall on Mondays). */
export function runsOn(frequency: string, day: string): boolean {
  if (frequency === 'WEEKLY') return new Date(`${day}T12:00:00Z`).getUTCDay() === 1;
  return true;
}
